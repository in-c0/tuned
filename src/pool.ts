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
import { underDailyLimit, type Channel } from "./interest-channels";

type Env = { DB: D1Database; AI?: AiRunner; YOUTUBE_API_KEY?: string };
/** A search costs 100 of the 10,000 units a day; reading 50 videos costs one. */
export const MAX_SEARCHES_PER_DAY = 90;
const KEEP = 220, DAYS = 14;
type Pool = { items: Found[]; channels: Channel[] };

let ready: Promise<unknown> | null = null;
const ensure = (db: D1Database) => (ready ??= db.prepare("CREATE TABLE IF NOT EXISTS interest_pool (phrase TEXT PRIMARY KEY, pool TEXT NOT NULL, made_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run().catch((e) => { ready = null; throw e; }));
const keyOf = (q: string) => `1|${q.toLowerCase()}`;

export async function pooled(q: string, db: D1Database): Promise<(Pool & { old: boolean }) | null> {
  try {
    await ensure(db);
    const row = await db.prepare("SELECT pool, julianday('now') - julianday(made_at) AS days FROM interest_pool WHERE phrase = ?").bind(keyOf(q)).first<{ pool: string; days: number }>();
    return row ? { ...(JSON.parse(row.pool) as Pool), old: row.days > DAYS } : null;
  } catch { return null; }
}
export async function sweepPool(db: D1Database) { await ensure(db); await db.prepare("DELETE FROM interest_pool WHERE made_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-29 days')").run(); }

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
    if (!(await underDailyLimit(env.DB, "yt-search", MAX_SEARCHES_PER_DAY))) return null;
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
export async function deepen(q: string, intent: Intent, env: Env, address: string, later: (p: Promise<unknown>) => void, seen: (name: string) => void): Promise<Pool | null> {
  const key = env.YOUTUBE_API_KEY;
  if (!key || !env.AI) return null;
  try {
    await ensure(env.DB);
    if (!(await underDailyLimit(env.DB, "yt-search", MAX_SEARCHES_PER_DAY, intent.searches.length))) { seen("pool_capped"); return null; }
    const found = await Promise.allSettled(intent.searches.map((s) => api("search", { part: "id", type: "video", maxResults: "50", safeSearch: "moderate", q: s, fields: "items/id/videoId" }, key)));
    const lists = found.flatMap((f) => (f.status === "fulfilled" ? [(f.value.items ?? []).map((i: any) => String(i.id?.videoId ?? "")).filter((v: string) => /^[\w-]{11}$/.test(v)) as string[]] : []));
    if (!lists.length) { seen("pool_failed"); return null; }
    const ids = [...new Set(Array.from({ length: 50 }, (_, i) => lists.flatMap((l) => l[i] ?? [])).flat())].slice(0, 125);
    const read = async (items: Made[], wait: number) => (await withFit(q, items, env, address, wait, later, seen)).items as Made[];
    const all = await read(await details(ids, key), 14_000), channels = makers(all);
    const save = (items: Made[]) => env.DB.prepare("INSERT OR REPLACE INTO interest_pool (phrase, pool) VALUES (?, ?)").bind(keyOf(q), JSON.stringify({ channels, items: items.filter((i) => i.fit !== 0).sort((a, b) => (b.fit === 2 ? 10 + (b.worth ?? 5) : 0) - (a.fit === 2 ? 10 + (a.worth ?? 5) : 0)).slice(0, KEEP).map(({ channel: _, fit: __, worth: ___, ...i }) => i) })).run();
    await save(all);
    // Who teaches it well has taught more of it than a search shows. Read after the answer has gone out.
    later((async () => {
      const more = await Promise.allSettled(channels.slice(0, 4).map((c) => api("playlistItems", { part: "contentDetails", playlistId: `UU${c.id.slice(2)}`, maxResults: "50", fields: "items/contentDetails/videoId" }, key)));
      const extra = [...new Set(more.flatMap((m) => (m.status === "fulfilled" ? (m.value.items ?? []).map((i: any) => String(i.contentDetails?.videoId ?? "")) : [])))].filter((v) => !ids.includes(v)) as string[];
      if (extra.length) await save([...all, ...(await read(await details(extra, key), 25_000))]);
    })().catch((e) => console.error("pool", String((e as Error)?.message ?? e))));
    return { channels, items: all };
  } catch (e) { seen("pool_failed"); console.error("pool", String((e as Error)?.message ?? e)); return null; }
}
