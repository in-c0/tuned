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
import { nearest } from "./light";
import { inOrder, plainRead } from "./standard";
import type { Channel } from "./interest-channels";
import { ALL, PLENTY, SOME, api, clean, closest, fromShelf, listOf, spend, sweepShelf } from "./shelf";

type Env = { DB: D1Database; AI?: AiRunner; YOUTUBE_API_KEY?: string };
const KEEP = 220, DAYS = 14, MOST = 125;
/** So many titles on the shelf with the subject's own words in them, and no search is needed. */
const ENOUGH = 60;
/** `standard`: put together without a model, so it is made again as soon as there is one. */
type Pool = { items: Found[]; channels: Channel[]; standard?: 1 };

let ready: Promise<unknown> | null = null;
const ensure = (db: D1Database) => (ready ??= db.prepare("CREATE TABLE IF NOT EXISTS interest_pool (phrase TEXT PRIMARY KEY, pool TEXT NOT NULL, made_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))").run().catch((e) => { ready = null; throw e; }));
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
export async function sweepPool(db: D1Database) { await ensure(db); await db.prepare("DELETE FROM interest_pool WHERE made_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-29 days')").run(); await sweepShelf(db); }

export const seconds = (iso: string) => { const m = iso.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); return m ? +(m[1] ?? 0) * 86400 + +(m[2] ?? 0) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) : 0; };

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

const wantedOf = (i: Intent) => [i.keep, ...i.searches].join(" ");
/** What these makers have on it, whenever they made it. */
async function fromLists(channels: Channel[], intent: Intent, env: Env, key: string, most: number, not: Set<string>): Promise<string[]> {
  const got = await Promise.allSettled(channels.map(async (c) => (await listOf(c.id, env.DB, key)).map(([v, t]) => [v, t, c.id] as [string, string, string])));
  return closest(got.flatMap((g) => (g.status === "fulfilled" ? g.value : [])).filter(([v]) => !not.has(v)), `${intent.subject} ${wantedOf(intent)}`, most, Math.ceil(most / Math.max(1, channels.length)) + 10);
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

/** Without the large model: one search in the sentence's own words, or only the shelf, in the order two small ones give, or of its words. */
const FIRST = 60;
async function keepStandard(q: string, read: Intent, raw: Made[], env: Env): Promise<Pool | null> {
  const db = env.DB, best: (Made & { near?: number })[] = (await nearest(q, read.without, raw, env.AI, FIRST, 6)) ?? inOrder(read, raw, FIRST), n = new Map<string, number>(); for (const i of best.slice(0, 40)) n.set(i.channel, (n.get(i.channel) ?? 0) + 1);
  if (!best.length) return null;
  const channels = [...n].filter(([, k]) => k > 1).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => ({ id, name: best.find((i) => i.channel === id)!.by }));
  const pool: Pool = { channels, items: best.map(({ channel: _, ...i }) => i), standard: 1 };
  await db.prepare("INSERT OR REPLACE INTO interest_pool (phrase, pool) VALUES (?, ?)").bind(keyOf(q), JSON.stringify(pool)).run();
  return pool;
}
export async function standard(q: string, env: Env, seen: (name: string) => void): Promise<Pool | null> {
  const key = env.YOUTUBE_API_KEY; if (!key) return null;
  try {
    await ensure(env.DB); const read = plainRead(q), shelf = await fromShelf(read.subject, "", env.DB, 75).catch(() => ({ ids: [] as string[], strong: 0 }));
    const found = (await spend(env.DB, 100, SOME)) ? ((await api("search", { part: "id", type: "video", maxResults: "50", safeSearch: "moderate", q: read.searches[0], fields: "items/id/videoId" }, key).catch(() => ({}))).items ?? []).map((i: any) => String(i.id?.videoId ?? "")).filter((v: string) => /^[\w-]{11}$/.test(v)) as string[] : [];
    const ids = [...new Set([...found, ...shelf.ids])]; if (!ids.length || !(await spend(env.DB, Math.ceil(ids.length / 50), ALL))) return null;
    seen("pool_standard"); return await keepStandard(q, read, await details(ids, key), env);
  } catch (e) { console.error("standard", String((e as Error)?.message ?? e)); return null; }
}

/** Null when it could not look. */
export async function deepen(q: string, intent: Intent, env: Env, address: string, later: (p: Promise<unknown>) => void, seen: (name: string) => void, fromMemory: () => Promise<Channel[]>): Promise<Pool | null> {
  const key = env.YOUTUBE_API_KEY;
  if (!key || !env.AI) return null;
  try {
    await ensure(env.DB);
    const mix = (lists: string[][], most: number, not = new Set<string>()) => [...new Set(Array.from({ length: 50 }, (_, i) => lists.flatMap((l) => l[i] ?? [])).flat())].filter((v) => !not.has(v)).slice(0, most);
    const search = async (searches: string[]) => (await Promise.allSettled(searches.map((s) => api("search", { part: "id", type: "video", maxResults: "50", safeSearch: "moderate", q: s, fields: "items/id/videoId" }, key))))
      .flatMap((f) => (f.status === "fulfilled" ? [(f.value.items ?? []).map((i: any) => String(i.id?.videoId ?? "")).filter((v: string) => /^[\w-]{11}$/.test(v)) as string[]] : []));
    // First what is already on the shelf, which costs nothing. Only where that is thin is YouTube searched, and where no search is left, memory says who to read.
    const shelf = await fromShelf(intent.subject, wantedOf(intent), env.DB, MOST).catch(() => ({ ids: [] as string[], strong: 0 }));
    let ids = shelf.ids, searched = false;
    if (shelf.strong < ENOUGH) {
      const full = await spend(env.DB, 100 * intent.searches.length, PLENTY), one = !full && await spend(env.DB, 100, SOME), lists = full || one ? await search(full ? intent.searches : intent.searches.slice(0, 1)) : [];
      searched = lists.length > 0; seen(full ? "pool_searched" : one ? "pool_one_search" : "pool_lists");
      ids = mix(lists, 125);
      if (!full || !lists.length) ids = [...ids, ...(await fromLists(await fromMemory(), intent, env, key, 125 - ids.length, new Set(ids)))];
      // The best of the shelf goes in among them.
      ids = [...new Set([...ids.slice(0, 50), ...shelf.ids.slice(0, 40), ...ids.slice(50)])].slice(0, 150);
    } else seen("pool_shelf");
    const look = async (v: string[]) => (v.length && (await spend(env.DB, Math.ceil(v.length / 50), ALL)) ? details(v, key) : []);
    const read = async (items: Made[], wait: number, enough?: number) => (await withFit(q, items, env, address, wait, later, seen, enough)).items as Made[];
    const raw = await look(ids); if (!raw.length) { seen("pool_failed"); return null; }
    // Half of them read is enough to begin with; the rest is ready by the next look.
    const all = await read(raw, 14_000, 50), channels = makers(all);
    // The reading did not happen at all, so the words decide for now.
    if (!all.some((i) => i.fit !== undefined)) { seen("pool_standard"); return await keepStandard(q, intent, raw, env); }
    const save = (items: Made[]) => env.DB.prepare("INSERT OR REPLACE INTO interest_pool (phrase, pool) VALUES (?, ?)").bind(keyOf(q), JSON.stringify({ channels: makers(items), items: items.filter((i) => i.fit !== 0).sort((a, b) => (b.fit === 2 ? 10 + (b.worth ?? 5) : 0) - (a.fit === 2 ? 10 + (a.worth ?? 5) : 0)).slice(0, KEEP).map(({ channel: _, fit: __, worth: ___, ...i }) => i) })).run();
    await save(all);
    later((async () => {
      const first = all.filter((i) => i.fit === 2).length >= 25 ? all : await read(raw, 25_000), good = first.filter((i) => i.fit === 2 && (i.worth ?? 0) >= 7).length, had = new Set(ids);
      // The shelf promised more than it held: now it is worth a search.
      const more = !searched && good < 20 && await spend(env.DB, 100, SOME) ? mix(await search(intent.searches.slice(0, 1)), 50, had) : [];
      more.forEach((v) => had.add(v));
      // Who teaches it well has taught more of it than a search shows. This also puts them on the shelf for the next person.
      const extra = [...more, ...(await fromLists(makers(first).slice(0, 6), intent, env, key, 100 - more.length, had))];
      await save([...first, ...(good < 20 ? await read(await look(extra), 25_000) : await look(extra))]);
    })().catch((e) => console.error("pool", String((e as Error)?.message ?? e))));
    return { channels, items: all };
  } catch (e) { seen("pool_failed"); console.error("pool", String((e as Error)?.message ?? e)); return null; }
}
