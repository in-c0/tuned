// The algorithm, whole. It runs in the browser that owns it, reads one feed's profile and never
// another's, and can explain every position it hands out. No network, no storage, no globals.

export const DIALS = [
  ["credible", "Scientific credibility"],
  ["fresh", "Learning something new"],
  ["hard", "Intellectual challenge"],
  ["odd", "Unexpected discoveries"],
  ["fun", "Entertainment"],
];
const KIND = {
  video: { credible: 0.4, hard: 0.35, fun: 0.9 },
  paper: { credible: 1, hard: 1, fun: 0.05 },
  code: { credible: 0.45, hard: 0.8, fun: 0.2 },
  podcast: { credible: 0.4, hard: 0.5, fun: 0.6 },
  discussion: { credible: 0.3, hard: 0.5, fun: 0.4 },
};
const STOP = new Set("the and for with that this from your you are was how why what when who will can its his her our not but all one new into about have has more most than then they them their just out over get got make made does did using use via between after before under best top part vol episode video official full here there every really".split(" "));

export const words = (s) =>
  (String(s).toLowerCase().normalize("NFKD").match(/[\p{L}\p{N}]{3,}/gu) || [])
    .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .filter((w) => !STOP.has(w) && !/^\d+$/.test(w));
export const terms = (item) => [...new Set(words(item.title))].slice(0, 10);

export const blank = () => ({ terms: {}, by: {}, done: {} });
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

/** Teach ONE profile. The caller chooses which; nothing here can reach a second one. */
export function learn(profile, item, delta) {
  for (const t of terms(item)) {
    const v = clamp((profile.terms[t] || 0) + delta * 0.6, -3, 3);
    if (Math.abs(v) < 0.05) delete profile.terms[t]; else profile.terms[t] = +v.toFixed(2);
  }
  if (item.by) {
    const v = clamp((profile.by[item.by] || 0) + delta * 0.7, -3, 3);
    if (Math.abs(v) < 0.05) delete profile.by[item.by]; else profile.by[item.by] = +v.toFixed(2);
  }
  return profile;
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Score one item for one feed and say why, largest reason first. */
export function score(feed, item, now = Date.now()) {
  const d = feed.dials, k = KIND[item.kind] || KIND.discussion, p = feed.profile;
  const have = new Set(words(`${item.title} ${item.text}`));
  const inTitle = new Set(words(item.title));
  const q = words(feed.query);
  const hit = q.length ? q.filter((w) => inTitle.has(w)).length / q.length * 0.7 + q.filter((w) => have.has(w)).length / q.length * 0.3 : 0;
  const chosen = item.kind === "video" && (feed.channels || []).some((c) => c.name === item.by);
  const days = item.at ? Math.max(0, (now - Date.parse(item.at)) / 864e5) : 400;
  const more = words(feed.more || "").filter((w) => have.has(w));
  const learned = terms(item).reduce((s, t) => s + (p.terms[t] || 0), 0);
  const known = p.by[item.by] || 0;
  const parts = [
    [hit * 1.1 + (chosen ? 0.7 : 0), chosen ? `you chose ${item.by}` : hit ? `it matches “${feed.query}”` : ""],
    [Math.exp(-days / 45) * 1.4 * (d.fresh / 100), days < 3 && d.fresh >= 60 ? "it is new, and you turned Learning something new up" : ""],
    [(k.credible + (item.kind === "paper" ? Math.min(0.5, Math.log10(1 + item.score) / 5) - 0.35 : 0)) * (d.credible / 100), d.credible >= 60 && item.kind === "paper" ? "it is research, and you turned Scientific credibility up" : ""],
    [k.hard * (d.hard / 100), d.hard >= 60 && k.hard >= 0.8 ? "you turned Intellectual challenge up" : ""],
    [k.fun * (d.fun / 100), d.fun >= 60 && k.fun >= 0.6 ? "you turned Entertainment up" : ""],
    [hash(`${feed.id}|${item.id}|${Math.floor(now / 864e5)}`) * 1.6 * (d.odd / 100), d.odd >= 50 ? "a wildcard for today" : ""],
    [Math.tanh(learned / 3) * 1.3, learned > 0 ? "it is like things you kept here" : "it is like things you removed here"],
    [Math.tanh(known / 2) * 0.8, known > 0 ? `you keep ${item.by} here` : `you skip ${item.by} here`],
    [more.length ? 0.9 : 0, `you asked for more “${more[0]}”`],
    [item.sent ? 5 : 0, `you sent this here from ${item.sent}`],
  ];
  return {
    total: parts.reduce((s, x) => s + x[0], 0),
    why: parts.filter((x) => x[1] && Math.abs(x[0]) > 0.12).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, 2).map((x) => x[1]),
  };
}

/** Order a feed. Already-handled items are gone; “less of” words are a hard no. */
export function rank(feed, items, now = Date.now()) {
  const less = new Set(words(feed.less || ""));
  const seen = new Set();
  const pool = [...(feed.sent || []), ...items]
    .filter((i) => !feed.profile.done[i.id] && !seen.has(i.id) && seen.add(i.id))
    .filter((i) => !less.size || !words(`${i.title} ${i.by}`).some((w) => less.has(w)))
    .map((item) => ({ item, ...score(feed, item, now) }))
    .sort((a, b) => b.total - a.total);
  // Spread sources: each repeat of a maker or format in the recent run costs a little.
  const out = [];
  while (pool.length) {
    const recent = out.slice(-4);
    let best = 0, top = -Infinity;
    for (let i = 0; i < Math.min(pool.length, 40); i++) {
      const c = pool[i];
      const s = c.total - recent.filter((r) => r.item.by === c.item.by).length * 0.5 - recent.filter((r) => r.item.kind === c.item.kind).length * 0.12;
      if (s > top) { top = s; best = i; }
    }
    out.push(pool.splice(best, 1)[0]);
  }
  return out;
}

/** What travels when an algorithm is shared: how it chooses, never what was watched. */
export function portable(feed) {
  const { name, color, query, more, less, dials, src } = feed;
  return { v: 1, name, color, query, more, less, dials, src, channels: feed.channels, terms: feed.profile.terms };
}
const str = (s, n) => (typeof s === "string" ? s.slice(0, n) : "");
export function fromPortable(o, id) {
  if (!o || o.v !== 1 || !str(o.name, 60).trim()) return null;
  const dials = {};
  for (const [k] of DIALS) dials[k] = clamp(Number(o.dials?.[k]) || 0, 0, 100);
  const terms_ = {};
  for (const [t, w] of Object.entries(o.terms || {}).slice(0, 400)) if (/^[\p{L}\p{N}]{3,40}$/u.test(t) && Number.isFinite(w)) terms_[t] = clamp(w, -3, 3);
  return {
    id, name: str(o.name, 60).trim(), color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : "#F2B705", query: str(o.query, 80), more: str(o.more, 200), less: str(o.less, 200), dials,
    src: Array.isArray(o.src) ? o.src.filter((s) => ["youtube", "papers", "code", "podcasts", "discussions"].includes(s)) : ["youtube"],
    channels: (Array.isArray(o.channels) ? o.channels : []).filter((c) => /^UC[\w-]{22}$/.test(c?.id)).slice(0, 10).map((c) => ({ id: c.id, name: str(c.name, 80) })),
    profile: { terms: terms_, by: {}, done: {} }, sent: [], made: Date.now(),
  };
}
