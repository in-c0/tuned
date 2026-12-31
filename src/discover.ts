// Discovery for user-owned interest feeds (/feeds).
//
// This module answers one question — "what exists about this interest right now?" — and nothing
// else. It stores nothing about who is asking: an interest's history, dials and learned terms live
// in the visitor's browser (public/feeds-app/feeds.js) and are never sent here. What arrives is a
// search phrase and a list of public YouTube channel ids, and what leaves is a list of public
// links with their provenance. Ranking happens on the device that owns the algorithm.
//
// Every upstream is a documented public endpoint, and a source that fails is REPORTED as failed
// (`sources[].ok`), never silently dropped: an empty lane and a broken lane are different facts.
import { Hono } from "hono";
import type { Context } from "hono";
import { count, isBot } from "./metrics";

export type Found = {
  id: string;
  kind: "video" | "paper" | "code" | "podcast" | "discussion";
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
};

type Env = { Bindings: { DB: D1Database; YOUTUBE_API_KEY?: string } };
const UA = { "user-agent": "Tuned/1.0 (+https://justtuned.com)" };
const CACHE_SECONDS = 1800;
export const SOURCES = ["youtube", "papers", "code", "podcasts", "discussions"] as const;
type Source = (typeof SOURCES)[number];
export const MAX_CHANNELS = 10;

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
export function unxml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e: string) => ENT[e])
    .trim();
}
const clip = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");
const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : Number(n) || 0);
const iso = (s: unknown) => {
  const t = Date.parse(String(s ?? ""));
  return Number.isNaN(t) ? "" : new Date(t).toISOString();
};
/** Only https links leave this module: the client puts `url` in an href. */
const https = (s: unknown) => (typeof s === "string" && s.startsWith("https://") ? s : "");

export function cleanQuery(raw: string | undefined): string {
  return (raw ?? "").replace(/[^\p{L}\p{N} '+.#-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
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
      text: clip(unxml(e.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] ?? ""), 400),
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

async function youtube(q: string, channels: string[], key?: string): Promise<Found[]> {
  const jobs = channels.map(async (id) => {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, { headers: UA, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(String(r.status));
    return parseChannel(await r.text()).items;
  });
  // With a Data API key an interest also discovers videos from channels nobody added. Without one
  // this lane is exactly the channels the interest lists, and the page says so.
  if (key && q) {
    jobs.push(
      getJson(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=25&safeSearch=moderate&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`
      ).then((d) =>
        (d.items ?? []).filter((i: any) => /^[\w-]{11}$/.test(i.id?.videoId ?? "")).map((i: any): Found => ({
          id: `yt:${i.id.videoId}`, kind: "video", source: "YouTube", title: clip(unxml(i.snippet?.title ?? ""), 200),
          url: `https://www.youtube.com/watch?v=${i.id.videoId}`, by: clip(i.snippet?.channelTitle, 80), text: clip(i.snippet?.description, 400),
          thumb: `https://i.ytimg.com/vi/${i.id.videoId}/hqdefault.jpg`, at: iso(i.snippet?.publishedAt), score: 0, seconds: 0,
        }))
      )
    );
  }
  if (!jobs.length) return [];
  const done = await Promise.allSettled(jobs);
  const ok = done.filter((d): d is PromiseFulfilledResult<Found[]> => d.status === "fulfilled");
  if (!ok.length) throw new Error("all channels failed");
  return ok.flatMap((d) => d.value);
}

async function papers(q: string): Promise<Found[]> {
  const since = new Date(Date.now() - 3 * 365 * 864e5).toISOString().slice(0, 10);
  const d = await getJson(
    `https://api.openalex.org/works?filter=title_and_abstract.search:${encodeURIComponent(q.replace(/[,|:]/g, " "))},from_publication_date:${since},has_abstract:true,indexed_in:crossref|pubmed|arxiv,type:article|review|preprint&sort=relevance_score:desc&per-page=25`
  );
  return (d.results ?? []).map((w: any): Found => {
    // OpenAlex ships abstracts as an inverted index; rebuild the opening words only.
    const words: string[] = [];
    for (const [word, at] of Object.entries(w.abstract_inverted_index ?? {})) for (const i of at as number[]) if (i < 60) words[i] = word;
    return {
      id: `oa:${String(w.id).split("/").pop()}`, kind: "paper", source: clip(w.primary_location?.source?.display_name, 60) || "OpenAlex",
      title: clip(String(w.title ?? "").replace(/<[^>]+>/g, ""), 220), url: https(w.doi) || https(w.id),
      by: clip((w.authorships ?? []).slice(0, 3).map((a: any) => a.author?.display_name).filter(Boolean).join(", "), 120),
      text: clip(words.filter(Boolean).join(" ").replace(/<[^>]+>/g, ""), 400), thumb: "", at: iso(w.publication_date), score: num(w.cited_by_count), seconds: 0,
    };
  });
}

async function code(q: string): Promise<Found[]> {
  const d = await getJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&per_page=15`, { accept: "application/vnd.github+json" });
  return (d.items ?? []).map((r: any): Found => ({
    id: `gh:${r.id}`, kind: "code", source: "GitHub", title: clip(r.full_name, 120), url: https(r.html_url), by: clip(r.language, 40),
    text: clip(r.description, 300), thumb: "", at: iso(r.pushed_at), score: num(r.stargazers_count), seconds: 0,
  }));
}

async function podcasts(q: string): Promise<Found[]> {
  const d = await getJson(`https://itunes.apple.com/search?media=podcast&entity=podcastEpisode&limit=20&term=${encodeURIComponent(q)}`);
  return (d.results ?? []).map((e: any): Found => ({
    id: `pc:${e.trackId}`, kind: "podcast", source: "Podcast", title: clip(e.trackName, 200), url: https(e.trackViewUrl), by: clip(e.collectionName, 100),
    text: clip(e.description, 400), thumb: https(e.artworkUrl600) || https(e.artworkUrl160), at: iso(e.releaseDate), score: 0, seconds: Math.round(num(e.trackTimeMillis) / 1000),
  }));
}

async function discussions(q: string): Promise<Found[]> {
  const d = await getJson(`https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=20&numericFilters=points%3E10&query=${encodeURIComponent(q)}`);
  return (d.hits ?? []).map((h: any): Found => ({
    id: `hn:${h.objectID}`, kind: "discussion", source: "Hacker News", title: clip(h.title, 200), url: `https://news.ycombinator.com/item?id=${encodeURIComponent(h.objectID)}`,
    by: `${num(h.points)} points, ${num(h.num_comments)} comments`, text: clip(String(h.story_text ?? "").replace(/<[^>]+>/g, " "), 300), thumb: "", at: iso(h.created_at), score: num(h.points), seconds: 0,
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

  const cacheKey = new Request(`https://cache.justtuned.com/discover/2?${new URLSearchParams({ q: q.toLowerCase(), yt: [...channels].sort().join(","), src: src.join(",") })}`);
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(cacheKey);
  if (hit) return new Response(hit.body, hit);

  const run: Record<Source, () => Promise<Found[]>> = {
    youtube: () => youtube(q, channels, c.env.YOUTUBE_API_KEY),
    papers: () => (q ? papers(q) : Promise.resolve([])),
    code: () => (q ? code(q) : Promise.resolve([])),
    podcasts: () => (q ? podcasts(q) : Promise.resolve([])),
    discussions: () => (q ? discussions(q) : Promise.resolve([])),
  };
  const done = await Promise.allSettled(src.map((s) => run[s]()));
  const seen = new Set<string>();
  const items = done
    .flatMap((d) => (d.status === "fulfilled" ? d.value : []))
    .filter((i) => i.title && i.url && !seen.has(i.id) && (seen.add(i.id), true));
  const sources = src.map((name, i) => ({ name, ok: done[i].status === "fulfilled", n: done[i].status === "fulfilled" ? (done[i] as PromiseFulfilledResult<Found[]>).value.length : 0 }));
  const allOk = sources.every((s) => s.ok);
  const res = c.json({ items, sources, search: !!c.env.YOUTUBE_API_KEY });
  // A partial answer is served but kept briefly, so one upstream hiccup is not pinned for half an hour.
  res.headers.set("cache-control", `public, max-age=${allOk ? CACHE_SECONDS : 60}`);
  if (items.length) track(c, cache.put(cacheKey, res.clone()));
  return res;
});

/** Resolve what a person pastes — @handle, channel URL, video URL — to a channel id and name. */
discover.get("/channel", async (c) => {
  track(c, count(c.env.DB, `discover_channel${bot(c)}`));
  const raw = (c.req.query("u") ?? "").trim().slice(0, 200);
  let page = "";
  const id = raw.match(/(UC[\w-]{22})/)?.[1];
  const handle = raw.match(/@([\w.-]{3,30})/)?.[1];
  const video = raw.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/)?.[1];
  if (!id && handle) page = `https://www.youtube.com/@${handle}`;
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
    if (!channel) return c.json({ error: "YouTube did not return a channel for that. Try the channel link instead." }, 404);
    const f = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channel}`, { headers: UA, signal: AbortSignal.timeout(8000) });
    if (!f.ok) return c.json({ error: "That channel has no public feed." }, 404);
    return c.json({ id: channel, name: parseChannel(await f.text()).name });
  } catch {
    return c.json({ error: "YouTube did not answer. Try again in a minute." }, 502);
  }
});

export default discover;
