// Discovery for user-owned interest feeds (/feeds).
//
// This module answers one question — "what exists about this interest right now?" — and nothing
// else. It stores nothing about who is asking: an interest's history, dials and learned terms live
// in the visitor's browser (public/feeds-app/feeds.js) and are never sent here. What arrives is a
// search phrase and a list of public YouTube channel ids, and what leaves is a list of public
// links with their provenance. Ranking happens on the device that owns the algorithm.
//
// Research papers and podcasts are not here: OpenAlex and Apple refuse Cloudflare's shared addresses
// (measured in production, 2026-12-31) and both allow browsers, so the page asks them directly
// (public/feeds-app/direct.js).
//
// Every upstream is a documented public endpoint, and a source that fails is REPORTED as failed
// (`sources[].ok`), never silently dropped: an empty lane and a broken lane are different facts.
import { shelfState } from "./shelf";
import { Hono } from "hono";
import type { Context } from "hono";
import { count, isBot } from "./metrics";
import { traitsOf } from "./catalog";
import { channelsFor, connection, rememberedTraits, shown, underDailyLimit } from "./interest-channels";
import type { AiRunner } from "./context";
import { withFit } from "./fit";
import { intentOf, isSentence, nextFor } from "./intent";
import { plainSearch, pooled } from "./pool";
import { inOrder, plainRead } from "./standard";
import { TYPED } from "./bench-searches";

export type Found = {
  id: string;
  kind: "video" | "paper" | "code" | "podcast" | "discussion" | "article";
  source: string;
  title: string;
  url: string;
  by: string;
  text: string;
  thumb: string;
  at: string;
  /** Source-native popularity (views, citations, stars, points). 0 when the source gives none. */
  score: number;
  seconds: number;
  /** Credibility, challenge, entertainment of the maker, 0-9 each; absent when nobody judged it. */
  t?: string;
  /** One of the maker's most watched, rather than one of the newest. */
  top?: 1;
  /** About the interest (2), next door (1), something else (0), or the words do not say (3). Absent: not read. See fit.ts. */
  fit?: 0 | 1 | 2 | 3;
  /** For a sentence only: how much somebody who wrote it would get from this, 0 to 9. */
  worth?: number;
  /** Its place among the unread, 10 to 0 (src/light.ts). */
  near?: number;
  /** Who chose it, when it came from a public feed its owner follows. See people.ts. */
  via?: string;
  /** When they chose it. Not the age of the thing itself, which is then unknown. */
  picked?: string;
};

type Env = { Bindings: { DB: D1Database; AI?: AiRunner; YOUTUBE_API_KEY?: string; PER_ADDRESS?: { limit(o: { key: string }): Promise<{ success: boolean }> } } };
const UA = { "user-agent": "Tuned/1.0 (+https://justtuned.com)" };
const CACHE_SECONDS = 1800;
export const SOURCES = ["youtube", "shorts", "code", "discussions"] as const;
type Source = (typeof SOURCES)[number];
export const MAX_CHANNELS = 10;

const entity = (s: string) => s.replace(/&#(x[0-9a-f]{1,6}|\d{1,7});/gi, (m, d: string) => { const n = /^x/i.test(d) ? parseInt(d.slice(1), 16) : +d; return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : m; });
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
export function unxml(s: string): string {
  return entity(s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e: string) => ENT[e])
    .trim();
}
export const clip = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\bhttps?:\/\/\S+/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");
const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : Number(n) || 0);
const iso = (s: unknown) => {
  const t = Date.parse(String(s ?? ""));
  return Number.isNaN(t) ? "" : new Date(t).toISOString();
};
/** Only https links leave this module: the client puts `url` in an href. */
const https = (s: unknown) => (typeof s === "string" && s.startsWith("https://") ? s : "");

export function cleanQuery(raw: string | undefined): string {
  return (raw ?? "").replace(/[^\p{L}\p{N} ',+.#-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 200).trim();
}
export function cleanChannels(raw: string | undefined): string[] {
  return [...new Set((raw ?? "").split(",").filter((c) => /^UC[\w-]{22}$/.test(c)))].slice(0, MAX_CHANNELS);
}

/** One channel's public Atom feed: its 15 newest uploads with views and description. */
export function parseChannel(xml: string): { name: string; items: Found[] } {
  const name = unxml(xml.match(/<author>\s*<name>([\s\S]*?)<\/name>/)?.[1] ?? "");
  const items: Found[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const vid = e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1];
    if (!vid) continue;
    items.push({
      id: `yt:${vid}`,
      kind: "video",
      source: "YouTube",
      title: clip(unxml(e.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? ""), 200),
      url: `https://www.youtube.com/watch?v=${vid}`,
      by: name,
      text: clip(unxml(e.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] ?? ""), 200),
      thumb: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      at: iso(e.match(/<published>(.*?)<\/published>/)?.[1]),
      score: num(e.match(/<media:statistics views="(\d+)"/)?.[1]),
      seconds: 0,
    });
  }
  return { name, items };
}

async function getJson(url: string, headers: Record<string, string> = {}): Promise<any> {
  const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** YouTube publishes a feed per playlist, and every channel has automatic ones: UULF is its videos
 *  without Shorts, UULP its most watched, UUSH its Shorts. A channel without one answers 404, which
 *  means "none", not "broken". */
const LANES = { new: "UULF", top: "UULP", shorts: "UUSH" } as const;
async function lane(id: string, which: keyof typeof LANES): Promise<Found[]> {
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${LANES[which]}${id.slice(2)}`, {
    headers: UA, signal: AbortSignal.timeout(8000),
    // Shared by everybody who has the channel, so ten thousand visitors are not ten thousand requests.
    cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": CACHE_SECONDS, "404": 600, "500-599": 0 } },
  } as RequestInit);
  if (r.status === 404) throw new NoSuchLane();
  if (!r.ok) throw new Error(String(r.status));
  const { items } = parseChannel(await r.text());
  return which === "top" ? items.map((i) => ({ ...i, top: 1 as const })) : items;
}

async function shorts(channels: string[]): Promise<Found[]> {
  return settle(channels.map((id) => lane(id, "shorts").catch((e) => { if (e instanceof NoSuchLane) return []; throw e; })));
}

class NoSuchLane extends Error {}
/** Some of a list of upstream calls failing is normal; all of them failing is an outage. */
async function settle(jobs: Promise<Found[]>[]): Promise<Found[]> {
  if (!jobs.length) return [];
  const done = await Promise.allSettled(jobs);
  const ok = done.filter((d): d is PromiseFulfilledResult<Found[]> => d.status === "fulfilled");
  // One channel without Shorts is ordinary. Two or more channels without any video at all is YouTube, not them.
  if (!ok.length && jobs.length < 4 && done.every((d) => d.status === "rejected" && d.reason instanceof NoSuchLane)) return [];
  if (!ok.length) throw new Error("all channels failed");
  return ok.flatMap((d) => d.value);
}

async function youtube(channels: string[], db: D1Database): Promise<Found[]> {
  const traits = new Map<string, string>();
  for (const id of channels) { const t = traitsOf(id); if (t) traits.set(id, t); }
  const unknown = channels.filter((id) => !traits.has(id));
  if (unknown.length) for (const [id, t] of await rememberedTraits(db, unknown)) traits.set(id, t);
  const jobs = channels.flatMap((id) => (["new", "top"] as const).map(async (w) => {
    const t = traits.get(id);
    return (await lane(id, w)).map((i) => (t ? { ...i, t } : i));
  }));
  // The newest and the most watched overlap; the first of the two stands.
  return (await settle(jobs)).filter((i, n, all) => all.findIndex((x) => x.id === i.id) === n);
}

async function code(q: string): Promise<Found[]> {
  const d = await getJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&per_page=15`, { accept: "application/vnd.github+json" });
  return (d.items ?? []).map((r: any): Found => ({
    id: `gh:${r.id}`, kind: "code", source: "GitHub", title: clip(r.full_name, 120), url: https(r.html_url), by: clip(r.language, 40),
    text: clip(r.description, 300), thumb: "", at: iso(r.pushed_at), score: num(r.stargazers_count), seconds: 0,
  }));
}

async function discussions(q: string): Promise<Found[]> {
  const d = await getJson(`https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=20&numericFilters=points%3E10&query=${encodeURIComponent(q)}`);
  return (d.hits ?? []).map((h: any): Found => ({
    id: `hn:${h.objectID}`, kind: "discussion", source: "Hacker News", title: clip(h.title, 200), url: `https://news.ycombinator.com/item?id=${encodeURIComponent(h.objectID)}`,
    by: "", text: clip(unxml(String(h.story_text ?? "").replace(/<[^>]+>/g, " ")), 300), thumb: "", at: iso(h.created_at), score: num(h.points), seconds: 0,
  }));
}

/** Fire-and-forget telemetry: one aggregate number, never the query. */
function track(c: Context<Env>, work: Promise<unknown>): void {
  const quiet = work.catch(() => {});
  try { c.executionCtx.waitUntil(quiet); } catch { /* no execution context in tests */ }
}
const bot = (c: Context<Env>) => (isBot(c.req.header("user-agent") ?? "") ? "_bot" : "");

const discover = new Hono<Env>();

discover.get("/", async (c) => {
  track(c, count(c.env.DB, `discover${bot(c)}`));
  const q = cleanQuery(c.req.query("q"));
  const channels = cleanChannels(c.req.query("yt"));
  const want = new Set((c.req.query("src") ?? SOURCES.join(",")).split(","));
  const src = SOURCES.filter((s) => want.has(s));
  if (!q && !channels.length) return c.json({ error: "q or yt required" }, 400);

  const cacheKey = new Request(`https://cache.justtuned.com/discover/6?${new URLSearchParams({ q: q.toLowerCase(), yt: [...channels].sort().join(","), src: src.join(",") })}`);
  const cache = (caches as unknown as { default: Cache }).default;
  type Gathered = { items: Found[]; sources: { name: string; ok: boolean; n: number }[] };
  const hit = await cache.match(cacheKey);
  let got: Gathered;
  if (hit) got = await hit.json<Gathered>();
  else {
    const about = (await intentOf(q, c.env, false))?.subject ?? q;
    const run: Record<Source, () => Promise<Found[]>> = {
      youtube: async () => { const [now, best] = await Promise.all([youtube(channels, c.env.DB), isSentence(q) ? pooled(q, c.env.DB) : null]); // Put together without a model, newest uploads of its makers would come in unread. The words decide about them too.
        if (best?.standard) { const read = (await intentOf(q, c.env, false)) ?? plainRead(q), more = now.filter((n) => !best.items.some((b) => b.id === n.id)); return best.items.some((i) => i.near !== undefined) ? [...best.items, ...inOrder(read, more, 20, 3)] : inOrder(read, [...best.items, ...more], 60, 6); }
        return [...now, ...(best?.items ?? [])]; },
      shorts: () => shorts(channels),
      code: () => (q ? code(about) : Promise.resolve([])),
      discussions: () => (q ? discussions(about) : Promise.resolve([])),
    };
    const done = await Promise.allSettled(src.map((s) => run[s]()));
    const seen = new Set<string>();
    const items = done
      .flatMap((d) => (d.status === "fulfilled" ? d.value : []))
      .filter((i) => i.title && i.url && !seen.has(i.id) && (seen.add(i.id), true));
    got = { items, sources: src.map((name, i) => ({ name, ok: done[i].status === "fulfilled", n: done[i].status === "fulfilled" ? (done[i] as PromiseFulfilledResult<Found[]>).value.length : 0 })) };
    // The owner sees a broken source in the daily counters, by name.
    for (const s of got.sources) if (!s.ok) track(c, count(c.env.DB, `source_failed:${s.name}`));
    // A partial answer is served but kept briefly, so one upstream hiccup is not pinned for half an hour.
    if (items.length) track(c, cache.put(cacheKey, new Response(JSON.stringify(got), { headers: { "content-type": "application/json", "cache-control": `public, max-age=${got.sources.every((s) => s.ok) ? CACHE_SECONDS : 60}` } })));
  }
  // Read against the interest after the shared cache, so that what was still unread last time is there now.
  const { items, judging } = await withFit(q, got.items, c.env, connection(c.req.header("cf-connecting-ip") ?? ""), 5000, (p) => track(c, p), (name) => track(c, count(c.env.DB, name)));
  const res = c.json({ items, sources: got.sources, ...(judging ? { judging } : {}) });
  res.headers.set("cache-control", judging ? "no-store" : `public, max-age=${got.sources.every((s) => s.ok) ? CACHE_SECONDS : 60}`);
  return res;
});

/** The channels an interest starts from, so a person never has to know one. See interest-channels.ts. */
discover.get("/channels", async (c) => {
  track(c, count(c.env.DB, `discover_interest${bot(c)}`));
  const q = cleanQuery(c.req.query("q"));
  if (q.length < 2) return c.json({ error: "q required" }, 400);
  const found = await channelsFor(q, c.env, connection(c.req.header("cf-connecting-ip") ?? ""), (name) => track(c, count(c.env.DB, name)), (p) => track(c, p));
  const res = c.json(found);
  res.headers.set("cache-control", found.by === "list" || found.by === "model" ? "public, max-age=3600" : "no-store");
  return res;
});

discover.get("/shelf", async (c) => c.json(await shelfState(c.env.DB), 200, { "cache-control": "public, max-age=30" }));

/** How a sentence was read, for a feed that came with its channels (a copy, a shared link). Looked up only: reading one costs a lookup. */
discover.get("/intent", async (c) => {
  const q = cleanQuery(c.req.query("q")), i = await intentOf(q, c.env, false);
  // Only for a sentence somebody already asked for, so that comparing cannot be used to spend searches on anything.
  if (i && c.req.query("compare")) return c.json({ intent: shown(i), plain: await plainSearch(c.req.query("compare") === "typed" ? TYPED[q.toLowerCase()] ?? i.subject : q, c.env) });
  return c.json({ intent: i && shown(i) }, 200, { "cache-control": i ? "public, max-age=3600" : "no-store" });
});

/** Where a feed could look next, from what its owner kept, or, in a feed that began empty, stayed with. Only after they agreed to it, and not stored. */
discover.post("/next", async (c) => {
  track(c, count(c.env.DB, `discover_next${bot(c)}`));
  const o = await c.req.text().then((t) => (t.length < 6000 ? JSON.parse(t) : {})).catch(() => ({})) as { q?: unknown; kept?: unknown; has?: unknown };
  const texts = (x: unknown, n: number) => (Array.isArray(x) ? x : []).filter((t): t is string => typeof t === "string").map((t) => t.replace(/\s+/g, " ").trim().slice(0, 140)).filter(Boolean).slice(0, n);
  const q = cleanQuery(typeof o.q === "string" ? o.q : ""), kept = texts(o.kept, 12), address = connection(c.req.header("cf-connecting-ip") ?? "");
  if (kept.length < (q ? 2 : 3)) return c.json({ error: "two kept titles, or three without a sentence, required" }, 400);
  if (!c.env.AI || (address && !(await underDailyLimit(c.env.DB, `next:${address}`, 30))) || !(await underDailyLimit(c.env.DB, "next", 1500))) return c.json({ error: "busy" }, 503);
  const next = await nextFor(q, kept, texts(o.has, 6), c.env);
  return next.length ? c.json({ next }, 200, { "cache-control": "no-store" }) : c.json({ error: "no answer" }, 503);
});

/** Resolve what a person pastes — @handle, channel URL, video URL — to a channel id and name. */
discover.get("/channel", async (c) => {
  track(c, count(c.env.DB, `discover_channel${bot(c)}`));
  const raw = (c.req.query("u") ?? "").trim().slice(0, 200);
  let page = "";
  const id = raw.match(/(UC[\w-]{22})/)?.[1];
  // "@Herons Bonsai" and "Herons Bonsai" both mean the channel whose handle is written in one word.
  const handle = /[/]/.test(raw) ? raw.match(/@([\w.\-·\p{L}]{3,30})/u)?.[1] : raw.replace(/^@/, "").replace(/[\s'’&]+/g, "").match(/^[\w.\-·\p{L}]{3,30}$/u)?.[0];
  const video = raw.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/)?.[1];
  if (!id && handle) page = `https://www.youtube.com/@${encodeURIComponent(handle)}`;
  else if (!id && video) page = `https://www.youtube.com/watch?v=${video}`;
  if (!id && !page) return c.json({ error: "Paste a YouTube @handle, channel link or video link." }, 400);
  try {
    let channel = id;
    if (!channel) {
      const r = await fetch(page, { headers: { ...UA, "accept-language": "en" }, signal: AbortSignal.timeout(8000) });
      const html = await r.text();
      channel = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)?.[1]
        ?? html.match(/<meta itemprop="(?:channelId|identifier)" content="(UC[\w-]{22})"/)?.[1]
        ?? html.match(/"(?:externalId|channelId)":"(UC[\w-]{22})"/)?.[1];
    }
    if (!channel) return c.json({ error: "YouTube has no channel at that exact handle. Open the channel and paste its link." }, 404);
    const f = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channel}`, { headers: UA, signal: AbortSignal.timeout(8000) });
    if (!f.ok) return c.json({ error: "That channel has no public feed." }, 404);
    return c.json({ id: channel, name: parseChannel(await f.text()).name });
  } catch {
    return c.json({ error: "YouTube did not answer. Try again in a minute." }, 502);
  }
});

export default discover;
