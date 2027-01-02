// People who have published what they read for years, on their own sites, for anybody's feed reader.
//
// Tuned began with "follow what people pay attention to, not what they publish", and its own public feeds had gone quiet. This is the
// same thing already alive elsewhere: a link blog is somebody saying, on purpose and in public, "this was worth my time". So they are
// followed where they are. Each was opened and checked by hand on 2027-01-02: one person or a small named team, updated that week or
// month, pointing at other people's work. We keep the title and the address of what they pointed at, never their words about it, say
// plainly that they are not on Tuned, and take anybody out who asks.
import { clip, unxml, type Found } from "./discover";

type Reader = { name: string; site: string; feed: string; about: string; /** The entry's own address is the thing pointed at; otherwise it is the first outside link in it. */ out?: true };
export const READERS: Record<string, Reader> = {
  kottke: { name: "Jason Kottke", site: "kottke.org", feed: "https://feeds.kottke.org/main", about: "Culture, design and science" },
  waxy: { name: "Andy Baio", site: "waxy.org", feed: "https://waxy.org/feed/", about: "Internet culture, games and art", out: true },
  adactio: { name: "Jeremy Keith", site: "adactio.com", feed: "https://adactio.com/links/rss", about: "The web and how it is made", out: true },
  gruber: { name: "John Gruber", site: "daringfireball.net", feed: "https://daringfireball.net/feeds/main", about: "Apple, design and writing", out: true },
  willison: { name: "Simon Willison", site: "simonwillison.net", feed: "https://simonwillison.net/atom/links/", about: "AI and programming" },
  cowen: { name: "Tyler Cowen and Alex Tabarrok", site: "marginalrevolution.com", feed: "https://marginalrevolution.com/feed", about: "Economics and ideas" },
  swissmiss: { name: "Tina Roth Eisenberg", site: "swiss-miss.com", feed: "https://www.swiss-miss.com/feed", about: "Design and small delights" },
  quarks: { name: "3 Quarks Daily", site: "3quarksdaily.com", feed: "https://3quarksdaily.com/feed", about: "Science, philosophy and literature" },
  letters: { name: "Arts & Letters Daily", site: "aldaily.com", feed: "https://www.aldaily.com/feed/", about: "Essays, criticism and debate", out: true },
  longreads: { name: "The Longreads editors", site: "longreads.com", feed: "https://longreads.com/feed/", about: "Long nonfiction worth an evening" },
  sidebar: { name: "Sidebar", site: "sidebar.io", feed: "https://sidebar.io/feed.xml", about: "Five design links a day", out: true },
};
export type Pointed = { title: string; url: string; host: string; at: string };
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const SKIP = /(^|\.)(amazon\.[a-z.]+|geni\.us|bookshop\.org|patreon\.com|threads\.net|bsky\.app|x\.com|twitter\.com|facebook\.com|instagram\.com|gravatar\.com|wp\.com|substackcdn\.com)$/;
/** What the entries of a feed point at. An entry about nothing outside, or about many things, is an essay or a list and not a pointer. */
export function pointers(xml: string, r: Reader): Pointed[] {
  const own = (h: string) => !h || h === r.site || h.endsWith(`.${r.site}`), out: Pointed[] = [], seen = new Set<string>();
  for (const [e] of xml.matchAll(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/g)) {
    const inner = (t: string) => e.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`))?.[1]?.replace(/<!\[CDATA\[|\]\]>/g, "") ?? "";
    const title = clip(unxml(unxml(inner("title")).replace(/<[^>]+>/g, "")), 180), when = Date.parse(inner("pubDate") || inner("published") || inner("dc:date") || inner("updated"));
    let url = "";
    if (r.out) url = unxml((e.match(/<link\b[^>]*rel="alternate"[^>]*>/)?.[0] ?? e.match(/<link\b[^>]*href=[^>]*>/)?.[0] ?? "").match(/href="([^"]+)"/)?.[1] ?? inner("link")).trim();
    else {
      const body = unxml(inner("content:encoded") || inner("content") || inner("description") || inner("summary")), links = [...new Set([...body.matchAll(/<a\b[^>]*href="(https:\/\/[^"]+)"/g)].map((m) => unxml(m[1])).filter((u) => !own(host(u)) && !SKIP.test(host(u))))];
      if (new Set(links.map(host)).size <= 3) url = links[0] ?? "";
    }
    const h = host(url); if (!title || !url.startsWith("https://") || own(h) || SKIP.test(h) || seen.has(url)) continue;
    seen.add(url); out.push({ title, url: url.slice(0, 600), host: h, at: Number.isNaN(when) ? "" : new Date(when).toISOString() });
  }
  return out.slice(0, 40);
}

let ready: Promise<unknown> | null = null;
const ensure = (db: D1Database) => (ready ??= db.prepare("CREATE TABLE IF NOT EXISTS reader_links (slug TEXT PRIMARY KEY, links TEXT NOT NULL, at TEXT NOT NULL DEFAULT (datetime('now')))").run().catch((e) => { ready = null; throw e; }));
/** What somebody pointed at lately. Their site is asked at most once an hour for everybody together; if it does not answer, the last answer stands. */
export async function linksOf(slug: string, db: D1Database): Promise<Pointed[]> {
  const r = Object.hasOwn(READERS, slug) ? READERS[slug] : null; if (!r) return [];
  await ensure(db);
  const row = await db.prepare("SELECT links, at > datetime('now', '-1 hour') AS fresh FROM reader_links WHERE slug = ?").bind(slug).first<{ links: string; fresh: number }>(), had = row ? JSON.parse(row.links) as Pointed[] : [];
  if (row?.fresh) return had;
  try {
    const a = await fetch(r.feed, { headers: { "user-agent": "Tuned (+https://justtuned.com/reading)", accept: "application/rss+xml, application/atom+xml, application/xml" }, signal: AbortSignal.timeout(7000) });
    if (!a.ok) throw new Error(`${slug} answered ${a.status}`);
    const now = pointers((await a.text()).slice(0, 2_500_000), r), links = now.length ? now : had;
    await db.prepare("INSERT OR REPLACE INTO reader_links (slug, links) VALUES (?, ?)").bind(slug, JSON.stringify(links)).run(); return links;
  } catch (e) { console.error("reader", String((e as Error)?.message ?? e)); if (row) await db.prepare("UPDATE reader_links SET at = datetime('now', '-45 minutes') WHERE slug = ?").bind(slug).run(); return had; }
}
const YT = /^https:\/\/(?:www\.youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/)([\w-]{11})/;
const idOf = (u: string) => { let h = 5381; for (let i = 0; i < u.length; i++) h = (h * 33 ^ u.charCodeAt(i)) >>> 0; return h.toString(36) + u.length.toString(36); };
export async function readerItems(slug: string, db: D1Database): Promise<{ from: { ref: string; name: string; kind: "person"; about: string }; items: Found[] } | null> {
  const r = Object.hasOwn(READERS, slug) ? READERS[slug] : null; if (!r) return null;
  return { from: { ref: `b:${slug}`, name: r.name, kind: "person", about: r.about }, items: (await linksOf(slug, db)).map((p): Found => {
    const v = p.url.match(YT)?.[1];
    return { id: v ? `yt:${v}` : `ln:${idOf(p.url)}`, kind: v ? "video" : "article", source: v ? "YouTube" : p.host, title: p.title, url: p.url, by: "", text: "", thumb: v ? `https://i.ytimg.com/vi/${v}/hqdefault.jpg` : "", at: "", picked: p.at, score: 0, seconds: 0, via: r.name };
  }) };
}
