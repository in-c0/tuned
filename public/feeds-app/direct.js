// Sources the browser asks itself. Both publish open, cross-origin APIs, and both turn away the
// shared addresses a server on Cloudflare has to use. Same item shape as src/discover.ts.
const clip = (s, n) => (typeof s === "string" ? s.replace(/<[^>]+>/g, " ").replace(/\b(https?:\/\/|www\.)\S+/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");
const num = (n) => (Number.isFinite(+n) ? +n : 0);
const iso = (s) => { const t = Date.parse(s || ""); return Number.isNaN(t) ? "" : new Date(t).toISOString(); };
const https = (s) => (typeof s === "string" && s.startsWith("https://") ? s : "");
async function json(url, get) {
  const r = await get(url, { signal: AbortSignal.timeout(9000), referrerPolicy: "no-referrer", credentials: "omit" });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export function parsePapers(d) {
  return (d.results || []).map((w) => {
    // OpenAlex ships abstracts as an inverted index; rebuild the opening words only.
    const words = [];
    for (const [word, at] of Object.entries(w.abstract_inverted_index || {})) for (const i of at) if (i < 60) words[i] = word;
    return { id: `oa:${String(w.id).split("/").pop()}`, kind: "paper", source: clip(w.primary_location?.source?.display_name, 60) || "OpenAlex", title: clip(w.title, 220), url: https(w.doi) || https(w.id),
      by: clip((w.authorships || []).slice(0, 3).map((a) => a.author?.display_name).filter(Boolean).join(", "), 120), text: clip(words.filter(Boolean).join(" "), 400), thumb: "", at: iso(w.publication_date), score: num(w.cited_by_count), seconds: 0 };
  }).filter((i) => i.title && i.url);
}
export function parsePodcasts(d) {
  return (d.results || []).map((e) => ({ id: `pc:${e.trackId}`, kind: "podcast", source: "Podcast", title: clip(e.trackName, 200), url: https(e.trackViewUrl), by: clip(e.collectionName, 100), text: clip(e.description, 400),
    thumb: https(e.artworkUrl600) || https(e.artworkUrl160), at: iso(e.releaseDate), score: 0, seconds: Math.round(num(e.trackTimeMillis) / 1000) })).filter((i) => i.title && i.url);
}

export const DIRECT = {
  papers: async (q, get = fetch) => {
    const since = new Date(Date.now() - 3 * 365 * 864e5).toISOString().slice(0, 10);
    return parsePapers(await json(`https://api.openalex.org/works?filter=title_and_abstract.search:${encodeURIComponent(q.replace(/[,|:]/g, " "))},from_publication_date:${since},has_abstract:true,indexed_in:crossref|pubmed|arxiv,type:article|review|preprint&sort=relevance_score:desc&per-page=25`, get));
  },
  podcasts: async (q, get = fetch) => parsePodcasts(await json(`https://itunes.apple.com/search?media=podcast&entity=podcastEpisode&limit=20&term=${encodeURIComponent(q)}`, get)),
};
