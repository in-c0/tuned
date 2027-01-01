// The best there is for a sentence, not only the newest.
//
// A channel's public feed holds its 15 newest videos. The lecture somebody asked for is usually older than
// that, and made by someone who also teaches other things. So for a sentence we search YouTube in the
// words the field itself uses (intent.ts), read every result against the whole sentence (fit.ts), and take
// as sources the makers who had more than one that fits. YouTube's terms let API data be kept for 30 days.
import type { AiRunner } from "./context";
import type { Found } from "./discover";
import type { Intent } from "./intent";
import { withFit } from "./fit";
import type { Channel } from "./interest-channels";

type Env = { DB: D1Database; AI?: AiRunner; YOUTUBE_API_KEY?: string };
// YouTube gives 10,000 units a day. A search costs 100 of them; fifty lines of a channel's own list, or the details of fifty
// videos, cost one. So searching is for while there is plenty, and the lists carry the rest of the day: a sentence that
// arrives late gets makers from memory and the best of everything they ever made, and not just their newest fifteen.
// (Until 2027-01-02 the allowance ended after thirty sentences, and the next person's feed was quietly poor: loops/direction/PROBLEMS.md, 11.)
const PLENTY = 3000, SOME = 6000, ALL = 9400;
const KEEP = 220, DAYS = 14;
type Pool = { items: Found[]; channels: Channel[] };

let ready: Promise<unknown> | null = null;
const ensure = (db: D1Database) => (ready ??= db.prepare("CREATE TABLE IF NOT EXISTS interest_pool (phrase TEXT PRIMARY KEY, pool TEXT NOT NULL, made_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run().catch((e) => { ready = null; throw e; }));
let counting: Promise<unknown> | null = null;
/** Take units from today's allowance, or none if that would go past `upTo`. YouTube's day turns at midnight in California. */
export async function spend(db: D1Database, units: number, upTo: number): Promise<boolean> {
  await (counting ??= db.batch([db.prepare("CREATE TABLE IF NOT EXISTS youtube_units (day TEXT PRIMARY KEY, n INTEGER NOT NULL)"), db.prepare("CREATE TABLE IF NOT EXISTS channel_list (id TEXT PRIMARY KEY, items TEXT NOT NULL, made_at TEXT NOT NULL DEFAULT (date('now')))")]).catch((e) => { counting = null; throw e; }));
  return !!(await db.prepare("INSERT INTO youtube_units (day, n) VALUES (date('now', '-8 hours'), ?1) ON CONFLICT(day) DO UPDATE SET n = n + ?1 WHERE n + ?1 <= ?2 RETURNING n").bind(units, upTo).first());
}
/** For finding the channels behind a word or two, which can also be done from memory. */
export const maySearch = (db: D1Database) => spend(db, 100, SOME).catch(() => false);
const keyOf = (q: string) => `1|${q.toLowerCase()}`;

export async function pooled(q: string, db: D1Database): Promise<(Pool & { old: boolean }) | null> {
  try {
    await ensure(db);
    const row = await db.prepare("SELECT pool, julianday('now') - julianday(made_at) AS days FROM interest_pool WHERE phrase = ?").bind(keyOf(q)).first<{ pool: string; days: number }>();
    return row ? { ...(JSON.parse(row.pool) as Pool), old: row.days > DAYS } : null;
  } catch { return null; }
}
export async function sweepPool(db: D1Database) { await ensure(db); await db.prepare("DELETE FROM interest_pool WHERE made_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-29 days')").run(); await spend(db, 0, ALL); await db.batch([db.prepare("DELETE FROM channel_list WHERE made_at < date('now', '-29 days')"), db.prepare("DELETE FROM youtube_units WHERE day < date('now', '-40 days')")]); }

async function api(path: string, params: Record<string, string>, key: string): Promise<any> {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...params, key })}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${path} answered ${r.status}`);
  return r.json();
}
export const seconds = (iso: string) => { const m = iso.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); return m ? +(m[1] ?? 0) * 86400 + +(m[2] ?? 0) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) : 0; };
const clean = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\bhttps?:\/\/\S+/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");

type Made = Found & { channel: string };
async function details(ids: string[], key: string, least = 180): Promise<Made[]> {
  const groups = Array.from({ length: Math.ceil(ids.length / 50) }, (_, i) => ids.slice(i * 50, i * 50 + 50));
  const got = await Promise.allSettled(groups.map((g) => api("videos", { part: "snippet,contentDetails,statistics", id: g.join(","), maxResults: "50" }, key)));
  const by = new Map<string, Made>();
  for (const g of got) if (g.status === "fulfilled") for (const v of g.value.items ?? []) {
    const s = v.snippet ?? {}, long = seconds(String(v.contentDetails?.duration ?? ""));
    // Under three minutes is a Short or a trailer, and something live has no end to judge.
    if (!/^[\w-]{11}$/.test(v.id) || !/^UC[\w-]{22}$/.test(s.channelId) || long < least || (s.liveBroadcastContent && s.liveBroadcastContent !== "none")) continue;
    by.set(v.id, { id: `yt:${v.id}`, kind: "video", source: "YouTube", title: clean(s.title, 200), url: `https://www.youtube.com/watch?v=${v.id}`, by: clean(s.channelTitle, 80), text: clean(s.description, 300), thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, at: String(s.publishedAt ?? ""), score: Number(v.statistics?.viewCount) || 0, seconds: long, channel: s.channelId });
  }
  return ids.flatMap((id) => by.get(id) ?? []);
}

// ---------- everything a maker ever made ----------
type Line = [id: string, title: string];
const PAGES = 4;
/** The last 200 titles of a channel, kept for two weeks and shared by everybody whose interest leads there. */
async function listOf(id: string, db: D1Database, key: string): Promise<Line[]> {
  const row = await db.prepare("SELECT items FROM channel_list WHERE id = ? AND made_at > date('now', '-14 days')").bind(id).first<{ items: string }>();
  if (row) return JSON.parse(row.items) as Line[];
  const out: Line[] = []; let page = "", kind = "UULF"; // long videos only; not every channel has that list
  for (let n = 0; n < PAGES && (await spend(db, 1, ALL)); n++) {
    const ask = () => api("playlistItems", { part: "snippet", playlistId: `${kind}${id.slice(2)}`, maxResults: "50", fields: "nextPageToken,items/snippet(title,resourceId/videoId)", ...(page ? { pageToken: page } : {}) }, key);
    const d = await ask().catch((e) => { if (n) throw e; kind = "UU"; return ask(); });
    for (const i of d.items ?? []) { const v = String(i.snippet?.resourceId?.videoId ?? ""); if (/^[\w-]{11}$/.test(v)) out.push([v, clean(i.snippet?.title, 110)]); }
    if (!(page = String(d.nextPageToken ?? ""))) break;
  }
  if (out.length) await db.prepare("INSERT OR REPLACE INTO channel_list (id, items) VALUES (?, ?)").bind(id, JSON.stringify(out)).run();
  return out;
}
const parts = (x: string) => x.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]{2,}/gu) ?? [];
const COMMON = new Set("the and for with from how what why this that lecture lectures seminar course talk talks video videos tutorial explained introduction beginner beginners advanced part full new best to of in on at by is it an or".split(" "));
/** The titles that sound most like what was asked for. Words rare on the channel say more, so "error correction" counts and "quantum" on a quantum channel does not. */
export function closest(lines: Line[], wanted: string, n: number): string[] {
  const words = [...new Set(parts(wanted))].filter((w) => !COMMON.has(w)), flat = lines.map(([, t]) => ` ${parts(t).join(" ")} `);
  const starts = words.map((w) => ` ${w.length > 5 ? w.slice(0, Math.max(5, w.length - 3)) : w}`), weight = starts.map((w) => Math.log(1 + lines.length / (1 + flat.filter((t) => t.includes(w)).length)));
  return lines.map(([id], i) => ({ id, i, s: starts.reduce((a, w, k) => a + (flat[i].includes(w) ? weight[k] : 0), 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).map((x) => x.id);
}
/** What these makers have on it, whenever they made it; the makers take turns. */
async function fromLists(channels: Channel[], intent: Intent, env: Env, key: string, most: number, not: Set<string>): Promise<string[]> {
  const wanted = [intent.subject, intent.keep, ...intent.searches].join(" "), each = Math.ceil(most / Math.max(1, channels.length)) + 8;
  const got = await Promise.allSettled(channels.map(async (c) => closest((await listOf(c.id, env.DB, key)).filter(([v]) => !not.has(v)), wanted, each)));
  const lists = got.flatMap((g) => (g.status === "fulfilled" ? [g.value] : []));
  return [...new Set(Array.from({ length: each }, (_, i) => lists.flatMap((l) => l[i] ?? [])).flat())].slice(0, most);
}

/** Makers worth following for this: more than one thing that fits, or one that is clearly first hand. */
export function makers(items: Made[]): Channel[] {
  const m = new Map<string, { id: string; name: string; n: number; sum: number; best: number }>();
  for (const i of items) if (i.fit === 2) { const c = m.get(i.channel) ?? { id: i.channel, name: i.by, n: 0, sum: 0, best: 0 }, w = i.worth ?? 5; m.set(i.channel, { ...c, n: c.n + 1, sum: c.sum + w, best: Math.max(c.best, w) }); }
  return [...m.values()].filter((c) => c.n > 1 || c.best >= 8).sort((a, b) => b.sum - a.sum).slice(0, 9).map(({ id, name }) => ({ id, name }));
}

/** What YouTube's own search gives for the very same sentence, or for the few words a person would type instead, best first. Only for comparing ourselves with it (loops/direction). */
export async function plainSearch(q: string, env: Env): Promise<Found[] | null> {
  if (!env.YOUTUBE_API_KEY) return null;
  try {
    await ensure(env.DB);
    const k = `plain2|${q.toLowerCase()}`, row = await env.DB.prepare("SELECT pool FROM interest_pool WHERE phrase = ?").bind(k).first<{ pool: string }>();
    if (row) return JSON.parse(row.pool) as Found[];
    if (!(await spend(env.DB, 101, ALL))) return null;
    const ids = ((await api("search", { part: "id", type: "video", maxResults: "50", safeSearch: "moderate", q, fields: "items/id/videoId" }, env.YOUTUBE_API_KEY)).items ?? []).map((i: any) => String(i.id?.videoId ?? ""));
    // A minute is enough here: YouTube's page lists short ordinary videos too. At three minutes and twenty results, as it was until
    // 2027-01-02, some searches came back empty that fill a page on YouTube, which flattered us.
    const items = (await details(ids, env.YOUTUBE_API_KEY, 60)).map(({ channel: _, ...i }) => i).slice(0, 20);
    if (ids.length && !items.length) return null;
    await env.DB.prepare("INSERT OR REPLACE INTO interest_pool (phrase, pool) VALUES (?, ?)").bind(k, JSON.stringify(items)).run();
    return items;
  } catch { return null; }
}

/** Null when it could not look. */
export async function deepen(q: string, intent: Intent, env: Env, address: string, later: (p: Promise<unknown>) => void, seen: (name: string) => void, fromMemory: () => Promise<Channel[]>): Promise<Pool | null> {
  const key = env.YOUTUBE_API_KEY;
  if (!key || !env.AI) return null;
  try {
    await ensure(env.DB);
    const full = await spend(env.DB, 100 * intent.searches.length, PLENTY), searches = full ? intent.searches : (await spend(env.DB, 100, SOME)) ? intent.searches.slice(0, 1) : [];
    if (!full) seen(searches.length ? "pool_one_search" : "pool_lists");
    const found = await Promise.allSettled(searches.map((s) => api("search", { part: "id", type: "video", maxResults: "50", safeSearch: "moderate", q: s, fields: "items/id/videoId" }, key)));
    const lists = found.flatMap((f) => (f.status === "fulfilled" ? [(f.value.items ?? []).map((i: any) => String(i.id?.videoId ?? "")).filter((v: string) => /^[\w-]{11}$/.test(v)) as string[]] : []));
    let ids = [...new Set(Array.from({ length: 50 }, (_, i) => lists.flatMap((l) => l[i] ?? [])).flat())].slice(0, 125);
    let known: Channel[] = [];
    if (!full || !lists.length) { known = (await fromMemory()).slice(0, 9); ids = [...ids, ...(await fromLists(known, intent, env, key, 125 - ids.length, new Set(ids)))]; }
    if (!ids.length || !(await spend(env.DB, Math.ceil(ids.length / 50), ALL))) { seen("pool_failed"); return null; }
    const read = async (items: Made[], wait: number) => (await withFit(q, items, env, address, wait, later, seen)).items as Made[];
    const all = await read(await details(ids, key), 14_000), best = makers(all), channels = best.length ? best : known;
    const save = (items: Made[]) => env.DB.prepare("INSERT OR REPLACE INTO interest_pool (phrase, pool) VALUES (?, ?)").bind(keyOf(q), JSON.stringify({ channels, items: items.filter((i) => i.fit !== 0).sort((a, b) => (b.fit === 2 ? 10 + (b.worth ?? 5) : 0) - (a.fit === 2 ? 10 + (a.worth ?? 5) : 0)).slice(0, KEEP).map(({ channel: _, fit: __, worth: ___, ...i }) => i) })).run();
    await save(all);
    // Who teaches it well has taught more of it than a search shows. Read after the answer has gone out.
    later((async () => {
      const extra = await fromLists(channels.slice(0, 6), intent, env, key, 100, new Set(ids));
      if (extra.length && !(await spend(env.DB, 2, ALL))) return;
      if (extra.length) await save([...all, ...(await read(await details(extra, key), 25_000))]);
    })().catch((e) => console.error("pool", String((e as Error)?.message ?? e))));
    return { channels, items: all };
  } catch (e) { seen("pool_failed"); console.error("pool", String((e as Error)?.message ?? e)); return null; }
}
