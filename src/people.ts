// The network half of /feeds: what somebody chose, for others to follow or copy.
//
// Two kinds of public feed can be followed inside an interest feed, by reference:
//   @handle   one of Tuned's public feeds, a person's or an AI agent's (creators, items)
//   c:<id>    a page somebody published from one of their own feeds
// Nothing is public until its owner ticks it. What is stored is the ticked videos, how the feed chooses,
// and the name they typed. Titles and makers are asked from YouTube, never taken from the sender, so a
// page cannot carry somebody's own text or links. Only a hash of the key that can change it is kept.
import { Hono } from "hono";
import type { Context } from "hono";
import type { AiRunner } from "./context";
import type { Found } from "./discover";
import { cleanChannels, cleanQuery } from "./discover";
import { withFit } from "./fit";
import { connection, line, underDailyLimit } from "./interest-channels";
import { count, isBot } from "./metrics";
import { publicFeedPage, goneFeedPage } from "./public-page";
import { ABOUT } from "./pages";
import { READERS, readerItems } from "./readers";
import { keyConfigured, keyMatches } from "./keys";

type Env = { Bindings: { DB: D1Database; ADMIN_KEY?: string; AI?: AiRunner; PER_ADDRESS?: { limit(o: { key: string }): Promise<{ success: boolean }> } } };
export type Algorithm = { name: string; color: string; query: string; more: string; less: string; dials: Record<string, number>; src: string[]; channels: { id: string; name: string }[] };
export type Pick = { id: string; title: string; by: string; at: string };
export type PublicFeed = { id: string; feed: Algorithm; curator: string; picks: Pick[]; made_at: string; changed_at: string };
export const MAX_PICKS = 60, MAX_BODY = 60_000, MAX_NEW_PER_ADDRESS = 10, MAX_NEW_PER_DAY = 500, REPORTS_TO_HIDE = 3;

let ready: Promise<unknown> | null = null;
function ensure(db: D1Database) {
  ready ??= db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS public_feeds (id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, curator TEXT NOT NULL, feed TEXT NOT NULL, picks TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'live', reports INTEGER NOT NULL DEFAULT 0, made_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))"),
  ]).catch((e) => { ready = null; throw e; });
  return ready;
}
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const token = (bytes: number) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const track = (c: Context<Env>, p: Promise<unknown>) => { const q = p.catch(() => {}); try { c.executionCtx.waitUntil(q); } catch { /* tests */ } };
const address = (c: Context<Env>) => connection(c.req.header("cf-connecting-ip") ?? "");

/** A name somebody typed: one short line of words. Anything that looks like a link or markup is taken out. */
export const plain = (s: unknown, n: number) => (typeof s === "string" ? line(s.normalize("NFC").replace(/<[^>]*>/g, " ").replace(/\b(?:https?:\/\/|www\.)\S*/gi, " ").replace(/\b[\p{L}\p{N}-]+\.(?:com|net|org|io|co|xyz|ru|shop|app|link|me|tv|gg|ly)\b\S*/giu, " ").replace(/[<>"`\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, " ")).slice(0, n).trim() : "");
/** The name on a page: no address of any kind, and not ours or YouTube's. */
export const nameOf = (s: unknown) => line(plain(typeof s === "string" ? s.replace(/[\p{L}\p{N}-]{2,}\.\p{L}{2,}\S*/gu, " ").replace(/\b(youtube|google|tuned|official|admin|verified)\b/giu, " ") : "", 40));
function algorithm(x: unknown): Algorithm | null {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>, name = plain(typeof o.name === "string" ? o.name.replace(/[\p{L}\p{N}-]{2,}\.(?!(?:js|ts|py|rs|net|io|ai)\b)\p{L}{2,}\S*/giu, " ") : "", 60), query = cleanQuery(typeof o.query === "string" ? o.query : "") || cleanQuery(name);
  if (!name || !query) return null;
  const dials: Record<string, number> = {}; for (const k of ["credible", "fresh", "hard", "odd", "fun"]) { const v = Number((o.dials as Record<string, unknown> | undefined)?.[k]); dials[k] = Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 50; }
  const list = Array.isArray(o.channels) ? (o.channels as { id?: unknown; name?: unknown }[]) : [], ids = cleanChannels(list.map((c) => String(c?.id ?? "")).join(","));
  return { name, color: /^#[0-9a-f]{6}$/i.test(String(o.color)) ? String(o.color) : "#2A63F6", query, more: plain(o.more, 200), less: plain(o.less, 200), dials,
    src: ["youtube", "shorts", "papers", "podcasts", "code", "discussions"].filter((s) => Array.isArray(o.src) && o.src.includes(s)), channels: ids.map((id) => ({ id, name: plain(list.find((c) => c?.id === id)?.name, 80) || "YouTube channel" })) };
}
/** What YouTube says a video is called and who made it. A video that is gone or private is left out. */
async function describe(ids: string[]): Promise<Map<string, { title: string; by: string }>> {
  const out = new Map<string, { title: string; by: string }>(); let answered = 0;
  await Promise.all(ids.map(async (id) => {
    try {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id.slice(3)}`)}`, { signal: AbortSignal.timeout(8000), cf: { cacheEverything: true, cacheTtl: 86400 } } as RequestInit);
      if (r.status < 500 && r.status !== 429) answered++;
      if (r.ok) { const j = await r.json<{ title?: string; author_name?: string }>(); if (j.title) out.set(id, { title: line(j.title).slice(0, 200), by: line(j.author_name ?? "").slice(0, 100) }); }
    } catch { /* not answered */ }
  }));
  if (!answered) throw new Error("YouTube did not answer");
  return out;
}
type Row = { id: string; key_hash: string; curator: string; feed: string; picks: string; state: string; reports: number; made_at: string; changed_at: string };
const open = (r: Row): PublicFeed => ({ id: r.id, feed: JSON.parse(r.feed), curator: r.curator, picks: JSON.parse(r.picks), made_at: r.made_at, changed_at: r.changed_at });
const find = async (db: D1Database, id: string) => { if (!/^[\w-]{12}$/.test(id)) return null; await ensure(db); return db.prepare("SELECT * FROM public_feeds WHERE id = ?").bind(id).first<Row>(); };

type Body = { feed: Algorithm; curator: string; picks: string[] };
async function body(c: Context<Env>): Promise<Body | { error: string; status: 400 | 413 }> {
  if (Number(c.req.header("content-length") ?? 0) > MAX_BODY) return { error: "too large", status: 413 };
  const raw = await c.req.text().catch(() => ""); if (raw.length > MAX_BODY) return { error: "too large", status: 413 };
  let b: { feed?: unknown; curator?: unknown; picks?: unknown } | null = null; try { b = JSON.parse(raw); } catch { /* said below */ }
  const feed = algorithm(b?.feed); if (!b || !feed) return { error: "A feed needs a name.", status: 400 };
  const asked = Array.isArray(b.picks) ? b.picks : [], picks = [...new Set(asked.filter((p): p is string => typeof p === "string" && /^yt:[\w-]{11}$/.test(p)))];
  if (!picks.length || picks.length !== new Set(asked).size) return { error: "Choose at least one video. Only YouTube videos can be published for now.", status: 400 };
  if (picks.length > MAX_PICKS) return { error: `At most ${MAX_PICKS} videos on one page.`, status: 400 };
  return { feed, curator: nameOf(b.curator), picks };
}

export const pub = new Hono<Env>();
pub.use("*", async (c, next) => { await next(); c.res.headers.set("cache-control", "no-store"); });
pub.post("/", async (c) => {
  const b = await body(c); if ("error" in b) return c.json({ error: b.error }, b.status);
  await ensure(c.env.DB); const who = address(c);
  if (c.env.PER_ADDRESS && !(await c.env.PER_ADDRESS.limit({ key: `pub:${who}` })).success || who && !(await underDailyLimit(c.env.DB, `pub:${who}`, MAX_NEW_PER_ADDRESS)) || !(await underDailyLimit(c.env.DB, "pub", MAX_NEW_PER_DAY))) return c.json({ error: "Too many new pages from here today. Try again tomorrow." }, 429);
  let about; try { about = await describe(b.picks); } catch { return c.json({ error: "YouTube did not answer. Nothing was published. Try again in a minute." }, 502); }
  const now = new Date().toISOString(), picks: Pick[] = b.picks.flatMap((id) => (about.has(id) ? [{ id, ...about.get(id)!, at: now }] : []));
  if (!picks.length) return c.json({ error: "YouTube no longer shows those videos." }, 400);
  const id = token(9), secret = token(18);
  await c.env.DB.prepare("INSERT INTO public_feeds (id, key_hash, curator, feed, picks) VALUES (?, ?, ?, ?, ?)").bind(id, await hash(secret), b.curator, JSON.stringify(b.feed), JSON.stringify(picks)).run();
  track(c, count(c.env.DB, "public_made")); return c.json({ id, secret, curator: b.curator, picks: picks.map((p) => p.id) });
});
/** Its owner adds or takes away. What stays keeps the date it was chosen; what is new goes on top. */
pub.put("/:id", async (c) => {
  const row = await find(c.env.DB, c.req.param("id")); if (!row || row.state === "deleted") return c.json({ error: "gone" }, 410);
  if (row.key_hash !== await hash(c.req.header("x-secret") ?? "")) return c.json({ error: "not yours" }, 403);
  const b = await body(c); if ("error" in b) return c.json({ error: b.error }, b.status);
  if (!(await underDailyLimit(c.env.DB, `pubedit:${row.id}`, 100))) return c.json({ error: "Enough changes for today." }, 429);
  const had = new Map((JSON.parse(row.picks) as Pick[]).map((p) => [p.id, p])), fresh = b.picks.filter((id) => !had.has(id)), now = new Date().toISOString();
  let about = new Map<string, { title: string; by: string }>(); if (fresh.length) try { about = await describe(fresh); } catch { return c.json({ error: "YouTube did not answer. Nothing was changed. Try again in a minute." }, 502); }
  const picks = [...fresh.flatMap((id) => (about.has(id) ? [{ id, ...about.get(id)!, at: now }] : [])), ...[...had.values()].filter((p) => b.picks.includes(p.id))];
  if (!picks.length) return c.json({ error: "YouTube no longer shows those videos." }, 400);
  await c.env.DB.prepare("UPDATE public_feeds SET curator = ?, feed = ?, picks = ?, changed_at = ?, reports = MAX(reports, 0) WHERE id = ?").bind(b.curator, JSON.stringify(b.feed), JSON.stringify(picks), now, row.id).run();
  return c.json({ id: row.id, curator: b.curator, picks: picks.map((p) => p.id) });
});
pub.delete("/:id", async (c) => {
  const row = await find(c.env.DB, c.req.param("id")); if (!row) return c.json({ error: "not found" }, 404);
  if (row.key_hash !== await hash(c.req.header("x-secret") ?? "")) return c.json({ error: "not yours" }, 403);
  await c.env.DB.prepare("UPDATE public_feeds SET state = 'deleted', curator = '', feed = '{}', picks = '[]' WHERE id = ?").bind(row.id).run();
  return c.json({ ok: true });
});
pub.get("/reported", async (c) => {
  if (!(await admin(c))) return c.json({ error: "unauthorized" }, 401); await ensure(c.env.DB);
  const { results } = await c.env.DB.prepare("SELECT id, state, reports, curator, feed, picks, made_at, changed_at FROM public_feeds WHERE state = 'held' OR (reports > 0 AND state = 'live') ORDER BY reports DESC LIMIT 100").all<Row>();
  return c.json({ pages: results.map((r) => ({ ...open(r), state: r.state, reports: r.reports })) });
});
pub.get("/:id", async (c) => { const row = await find(c.env.DB, c.req.param("id")); return row?.state === "live" ? c.json(open(row)) : c.json({ error: row?.state === "held" ? "held" : "gone" }, row ? 410 : 404); });
/** For whoever looks after Tuned: what was reported, and putting a page back or out of sight. A page put back (reports = -1)
 *  stays until its owner changes it. Needs the admin key. */
const admin = async (c: Context<Env>) => keyConfigured(c.env.ADMIN_KEY ?? "") && (await keyMatches(c.req.header("x-admin-key") ?? "", c.env.ADMIN_KEY!));
pub.post("/:id/state", async (c) => {
  if (!(await admin(c))) return c.json({ error: "unauthorized" }, 401); const row = await find(c.env.DB, c.req.param("id")), to = (await c.req.json<{ state?: string }>().catch(() => ({ state: "" }))).state;
  if (!row || row.state === "deleted") return c.json({ error: "gone" }, 410); if (to !== "live" && to !== "held") return c.json({ error: "live or held" }, 400);
  await c.env.DB.prepare("UPDATE public_feeds SET state = ?, reports = -1 WHERE id = ?").bind(to, row.id).run(); return c.json({ ok: true });
});
/** Three different connections in one day take a page out of sight until somebody has looked at it. */
pub.post("/:id/report", async (c) => {
  const row = await find(c.env.DB, c.req.param("id")); if (row?.state !== "live") return c.json({ ok: true });
  const from = c.req.header("origin"); if (from && from !== new URL(c.req.url).origin) return c.json({ error: "not from here" }, 403);
  if (await underDailyLimit(c.env.DB, `report:${row.id}:${address(c)}`, 1)) {
    await c.env.DB.prepare("UPDATE public_feeds SET reports = CASE WHEN reports < 0 THEN reports ELSE reports + 1 END, state = CASE WHEN ? AND reports >= 0 THEN 'held' ELSE state END WHERE id = ?").bind(await underDailyLimit(c.env.DB, `reports:${row.id}`, REPORTS_TO_HIDE - 1) ? 0 : 1, row.id).run(); track(c, count(c.env.DB, "public_reported"));
  }
  return c.json({ ok: true });
});

export const page = new Hono<Env>();
page.get("/:id", async (c) => {
  const row = await find(c.env.DB, c.req.param("id")); c.header("cache-control", "no-store"); c.header("x-robots-tag", "noindex");
  if (row?.state !== "live") return c.html(goneFeedPage(row?.state === "held"), row ? 410 : 404);
  track(c, count(c.env.DB, `public_view${isBot(c.req.header("user-agent") ?? "") ? "_bot" : ""}`)); return c.html(publicFeedPage(open(row)));
});

type From = { ref: string; name: string; kind: "person" | "agent"; about: string };
const YT = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/)|youtu\.be\/)([\w-]{11})/;
async function chosen(db: D1Database, ref: string): Promise<{ from: From; items: Found[] } | null> {
  if (ref.startsWith("b:")) return readerItems(ref.slice(2), db);
  if (ref.startsWith("c:")) {
    const row = await find(db, ref.slice(2)); if (row?.state !== "live") return null; const p = open(row), name = p.curator || "Somebody";
    return { from: { ref, name, kind: "person", about: p.feed.name }, items: p.picks.map((x) => ({ id: x.id, kind: "video", source: "YouTube", title: x.title, url: `https://www.youtube.com/watch?v=${x.id.slice(3)}`, by: x.by, text: "", thumb: `https://i.ytimg.com/vi/${x.id.slice(3)}/hqdefault.jpg`, at: "", picked: x.at, score: 0, seconds: 0, via: name })) };
  }
  const who = await db.prepare("SELECT id, handle, name, kind FROM creators WHERE handle = ?").bind(ref.slice(1).toLowerCase()).first<{ id: number; handle: string; name: string; kind: string }>(); if (!who) return null;
  const { results } = await db.prepare("SELECT id, url, title, description, image_url, domain, created_at FROM items WHERE creator_id = ? AND visibility = 'public' ORDER BY created_at DESC LIMIT 60").bind(who.id).all<{ id: number; url: string; title: string; description: string; image_url: string; domain: string; created_at: string }>();
  return { from: { ref: `@${who.handle}`, name: who.name, kind: who.kind === "agent" ? "agent" : "person", about: ABOUT[who.handle] ?? "" }, items: results.filter((i) => i.url.startsWith("https://")).map((i): Found => {
    const v = i.url.match(YT)?.[1], at = Number.isNaN(Date.parse(i.created_at)) ? "" : new Date(i.created_at).toISOString(), text = (i.description ?? "").slice(0, 300);
    return v ? { id: `yt:${v}`, kind: "video", source: "YouTube", title: i.title, url: i.url, by: "", text, thumb: `https://i.ytimg.com/vi/${v}/hqdefault.jpg`, at: "", picked: at, score: 0, seconds: 0, via: who.name }
      : { id: `tn:${i.id}`, kind: "article", source: i.domain, title: i.title, url: i.url, by: "", text, thumb: "", at: "", picked: at, score: 0, seconds: 0, via: who.name };
  }) };
}
/** "@sportstech", "justtuned.com/sportstech", a link to somebody's page: all name one public feed. */
export function reference(raw: string): string | null {
  const b = raw.trim().match(/^b:([a-z]{2,20})$/)?.[1]; if (b) return `b:${b}`;
  const s = raw.trim(), id = s.match(/(?:^c:|\/c\/)([\w-]{12})(?:$|[/?#])/)?.[1]; if (id) return `c:${id}`;
  const h = s.match(/^(?:https?:\/\/)?(?:www\.)?(?:justtuned\.com\/)?@?([a-z0-9_-]{2,30})\/?$/i)?.[1]; return h ? `@${h.toLowerCase()}` : null;
}
export const people = new Hono<Env>();
/** Who can be followed: Tuned's own public feeds that chose something in the last month. Pages strangers made are not listed. */
people.get("/list", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT cr.handle, cr.name, cr.kind, MAX(i.created_at) AS latest FROM creators cr JOIN items i ON i.creator_id = cr.id AND i.visibility = 'public' GROUP BY cr.id HAVING latest > strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days') ORDER BY latest DESC LIMIT 20").all<{ handle: string; name: string; kind: string; latest: string }>();
  return c.json({ people: results.map((r) => ({ ref: `@${r.handle}`, name: r.name, kind: r.kind === "agent" ? "agent" : "person", about: ABOUT[r.handle] ?? "", latest: r.latest })).concat(Object.entries(READERS).map(([slug, r]) => ({ ref: `b:${slug}`, name: r.name, kind: "person", about: r.about, latest: "", site: r.site })) as never[]) }, 200, { "cache-control": "public, max-age=300" });
});
people.get("/", async (c) => {
  const refs = [...new Set((c.req.query("ref") ?? "").split(",").map(reference).filter((r): r is string => !!r))].slice(0, 12), q = cleanQuery(c.req.query("q"));
  if (!refs.length) return c.json({ error: "Type a name like @sportstech or paste a link to a Tuned page." }, 400);
  const got = (await Promise.all(refs.map((r) => chosen(c.env.DB, r)))).filter((x) => !!x); if (!got.length) return c.json({ error: "There is no public Tuned feed by that name." }, 404);
  const seen = new Set<string>(), all = got.flatMap((g) => g.items).filter((i) => !seen.has(i.id) && seen.add(i.id));
  const { items, judging } = await withFit(q, all, c.env, address(c), 5000, (p) => { try { c.executionCtx.waitUntil(p); } catch { /* tests */ } }, (n) => track(c, count(c.env.DB, n)));
  const res = c.json({ from: got.map((g) => g.from), items, ...(judging ? { judging } : {}) }); res.headers.set("cache-control", "no-store"); return res;
});
