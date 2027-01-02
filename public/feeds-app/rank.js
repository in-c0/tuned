// The algorithm, whole. It runs in the browser that owns it, reads one feed's profile and never
// another's, and can explain every position it hands out. No network, no storage, no globals.

/** key, name, what 0 asks for, what 100 asks for */
export const DIALS = [
  ["credible", "Scientific credibility", "Anyone's take", "Evidence first"],
  ["fresh", "Learning something new", "Proven favourites", "Just out"],
  ["hard", "Intellectual challenge", "Easy to follow", "Makes you think"],
  ["odd", "Unexpected discoveries", "Stay on topic", "Surprise me"],
  ["fun", "Entertainment", "Straight to the point", "Pure fun"],
];
/** Where nobody has judged the maker, the format stands in. */
const KIND = { video: "545", paper: "991", code: "571", podcast: "455", discussion: "454", article: "655" };
const STOP = new Set("the and for with that this from your you are was how why what when who will can its his her our not but all one new into about have has more most than then they them their just out over get got make made does did using use via between after before under best top part vol episode video official full here there every really is it of to in on at by we my me us or an as be do so if no up go vs pt ep he im ve re ll don".split(" "));

/** Words titles are padded with. They match like any other, but nobody means them when they say More. */
const NOISE = new Set("january february april june july august september october november december entire process edition fundamental new old good great better worst perfect real right wrong first last next year years day days week month time times today ever never always big small thing things way ways people look looking need know want start stop end tip tips guide tutorial review complete ultimate easy simple beginner beginners introduction explained lesson lessons live shorts trailer update news recap highlights challenge vlog qa feat ft part series season chapter hour hours minute minutes min sec 4k hd story actually finally happened happens inside without through something everything anything nothing everyone someone another every each many much some any other same different step steps show shows watch see show can cant won doesnt didnt isnt mistake mistakes secret secrets truth reason reasons question questions answer answers watch probably heard hear add added adding again almost already also always maybe instead still yet even around another together too quite pretty very lot lots bit kind sort try trying tried give gives got take takes taking come comes coming went done keep keeps put puts say says said tell told talk talking think thinks thought feel feels believe love loved hate amazing awesome crazy insane huge massive tiny little free buy buying bought cost cheap expensive".split(" "));

const flat = (s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").normalize("NFC");
/** Scripts written without plural s or, for two of them, without spaces. Their words match anywhere in a text. */
const EAST = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const stem = (w) => {
  if (EAST.test(w) || w.length < 4) return w;
  if (/(ss|us|is|ics)$/.test(w)) return w;
  if (/[^aeiou]ies$/.test(w) && w.length > 5) return `${w.slice(0, -3)}y`;
  if (/(ch|sh|x|z|ss)es$/.test(w)) return w.slice(0, -2);
  return w.endsWith("s") ? w.slice(0, -1) : w;
};
export const words = (s) =>
  (flat(s).match(/[\p{L}\p{N}]+/gu) || [])
    .filter((w) => (w.length > 1 || EAST.test(w)) && !STOP.has(w) && !/^\d+$/.test(w))
    .map(stem);
export const terms = (item) => [...new Set(words(item.title))].slice(0, 10);
/** A tester for "is this word in that text", the same for every script. */
const reader = (s) => { const set = new Set(words(s)), raw = flat(s); return (w) => set.has(w) || (EAST.test(w) && raw.includes(w)); };
/** What a person typed into "never show", taken literally: whole words, however short. */
const banned = (s) => flat(s).split(/[,\n]/).flatMap((p) => { const w = p.trim(); return w ? [w] : []; }).flatMap((p) => (s.includes(",") ? [p] : p.split(/\s+/)));
const contains = (text, w) => (EAST.test(w) ? text.includes(w) : ` ${text.replace(/[^\p{L}\p{N}]+/gu, " ")} `.includes(` ${w.replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `) || ` ${text.replace(/[^\p{L}\p{N}]+/gu, " ")} `.includes(` ${w.replace(/[^\p{L}\p{N}]+/gu, " ").trim()}s `));

export const blank = () => ({ terms: {}, by: {}, done: {}, back: {}, shown: {} });
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
/** How a sentence was read (src/intent.ts), as long as it is still the sentence this feed has. */
export const meaning = (feed) => (feed.mean && feed.mean.q === feed.query.trim() ? feed.mean : null);
export const about = (feed) => meaning(feed)?.subject || feed.query.trim();
/** The interest's own words. Turning down one tennis video is not turning down tennis. */
export const own = (feed) => new Set(words(`${feed.name} ${about(feed)} ${feed.more || ""}`));

const sharedStart = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
const near = (mine, joined, t) => sharedStart(joined, t) > 5 || mine.has(t) || joined.includes(t) && t.length > 5 || [...mine].some((m) => Math.min(m.length, t.length) > 3 && (t.startsWith(m) || m.startsWith(t)));
/** Teach ONE feed. The caller chooses which; nothing here can reach a second one. */
export const relearn = (feed) => Object.assign(feed.profile, { ...taught(feed.lessons) });
export function learn(feed, item, delta, at = Date.now(), watched = false) {
  // In a sentence every word was chosen. Turning down one teardown is not turning down teardowns.
  const mine = new Set([...own(feed), ...words(feed.query)]), joined = [...own(feed)].join("");
  feed.lessons = [...(feed.lessons || []), { k: `${item.id}|${at}`, at, d: delta, w: terms(item).filter((t) => !NOISE.has(t) && !/^\d/.test(t) && !near(mine, joined, t)), b: item.by || "", ...(watched ? { a: 1 } : {}) }];
  Object.assign(feed.profile, taught(feed.lessons)); return feed.profile;
}
/** Something that says of itself that it is for people who are new to this. */
export const isBasic = (item) => /\b(beginner'?s?|basics|for dummies|101|intro(duction)? to|getting started|get started|first steps|start here|for (absolute|complete) beginners|step by step|made easy|simply explained|explained simply|in simple terms|for kids)\b/i.test(item.title);
/** "I know this one", said of a beginner's piece, says how far somebody is. Of anything else it says only that they saw it. */
export function knew(feed, item, at = Date.now()) {
  if (!isBasic(item)) return false;
  feed.lessons = [...(feed.lessons || []), { k: `${item.id}|${at}`, at, d: 0, n: 1, w: [], b: "" }]; Object.assign(feed.profile, taught(feed.lessons)); return true;
}
/** What came from watching leaves nothing behind but that it was taken back: no words, no maker, no title. */
export const takenBack = (l) => (l.a ? { k: l.k, at: l.at, d: l.d, w: [], b: "", a: 1, x: 1 } : { ...l, x: 1 });
/** Take back what one item taught: the lesson itself, not an opposite one on top. */
export function unlearn(feed, item, delta, watched = false) {
  feed.lessons = feed.lessons.map((l) => (l.k.startsWith(`${item.id}|`) && !l.f && !!l.a === watched && Math.sign(l.d) === Math.sign(delta) ? takenBack(l) : l));
  Object.assign(feed.profile, taught(feed.lessons));
}
export function forget(feed, of, key, at = Date.now()) {
  feed.lessons = [...feed.lessons, { k: `${of}:${key}|${at}`, at, f: of, w: [key], b: "" }]; Object.assign(feed.profile, taught(feed.lessons));
}
/** What a feed knows is nothing but its lessons, in order. */
export function taught(lessons) {
  const terms = {}, by = {}, once = new Map(); let basics = 0;
  const add = (o, k, d) => { const v = clamp((o[k] || 0) + d, -3, 3); if (Math.abs(v) < 0.05) delete o[k]; else o[k] = +v.toFixed(2); };
  for (const l of lessons) {
    if (l.x) continue;
    if (l.n) { basics = Math.min(3, basics + 1); continue; }
    if (l.f === "basics") { basics = 0; continue; }
    if (l.set) { Object.assign(terms, l.set.terms); Object.assign(by, l.set.by); } else if (l.f) { delete (l.f === "by" ? by : terms)[l.w[0]]; if (l.f !== "by") once.delete(l.w[0]); }
    // One thing turned down says "not this" and not why. A word counts against others when it was in two of them; then it counts for both.
    else { for (const t of l.w) { if (l.d < 0 && !(terms[t] < 0) && (once.get(t) ?? l.k.split("|")[0]) === l.k.split("|")[0]) once.set(t, l.k.split("|")[0]); else add(terms, t, l.d * (l.d < 0 && !(terms[t] < 0) ? 1.2 : 0.6)); } if (l.b) add(by, l.b, l.d * 0.7); }
  }
  return { terms, by, basics };
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// What the words of one item add to what is known about its maker.
const CUES = {
  credible: [/\b(stud(y|ies)|research|evidence|paper|professor|scientists?|clinical|data|references?|sources?:|doi\.org|peer.reviewed)\b/i, /\b(shocking|insane|secret|destroy(s|ed)?|you won.t believe|miracle|hack)\b|!!|[\u{1F525}\u{1F631}]/iu],
  hard: [/\b(theor(y|em)|lecture|explained|analysis|deep.dive|why|proof|principles?|advanced|mechanism|history of|engineering|physics|masterclass)\b/i, /\b(easy|easily|simple|quick|beginners?|basics|for kids|tips?|top \d+|\d+ (ways|things|minutes?)|vlog|haul|trailer|giveaway)\b/i],
  fun: [/\b(challenge|funny|vs\.?|epic|crazy|i (tried|built|made|spent)|world.s|adventure|story|reacts?|best of|worst)\b|!/i, /\b(lecture|lesson|webinar|tutorial|conference|course|chapter|q&a|update|podcast)\b/i],
};
/** credible, hard, fun as 0-1. */
export function traits(item) {
  const t = /^\d{3}$/.test(item.t || "") ? item.t : KIND[item.kind] || KIND.discussion, s = `${item.title} ${item.text}`, out = {};
  ["credible", "hard", "fun"].forEach((k, i) => { out[k] = clamp(+t[i] / 9 + (CUES[k][0].test(s) ? 0.2 : 0) - (CUES[k][1].test(s) ? 0.28 : 0), 0, 1); });
  return out;
}
const age = (item, now) => (item.at ? Math.max(0, (now - Date.parse(item.at)) / 864e5) : 400);

/** Where each item stands among what this feed could show today, 0-1. A dial then always has something
 *  to choose between, even in a feed whose makers are much alike. */
function standing(items, now) {
  const at = new Map(items.map((i) => [i.id, { is: traits(i) }])), n = Math.max(1, items.length - 1);
  const is = (i) => at.get(i.id).is;
  for (const [k, of] of [["credible", (i) => is(i).credible], ["hard", (i) => is(i).hard], ["fun", (i) => is(i).fun], ["fresh", (i) => -age(i, now)]]) {
    const sorted = items.map((i) => [of(i), i.id]).sort((a, b) => a[0] - b[0]);
    for (let a = 0; a < sorted.length;) { let b = a; while (b + 1 < sorted.length && sorted[b + 1][0] === sorted[a][0]) b++; for (let j = a; j <= b; j++) at.get(sorted[j][1])[k] = (a + b) / 2 / n; a = b + 1; }
  }
  return at;
}

/** Score one item for one feed and say why, largest reason first. */
export function score(feed, item, now = Date.now(), stand = null, since = 0) {
  const d = feed.dials, p = feed.profile, st = stand || { ...traits(item), fresh: Math.exp(-age(item, now) / 45) };
  const has = reader(`${item.title} ${item.text}`), title = reader(item.title);
  const q = words(about(feed)), meant = meaning(feed);
  const hit = q.length ? q.filter(title).length / q.length * 0.7 + q.filter(has).length / q.length * 0.3 : 0;
  const chosen = item.kind === "video" && (feed.channels || []).some((c) => c.name === item.by);
  const days = age(item, now), more = words(feed.more || "").filter(has);
  const learned = terms(item).reduce((s, t) => s + (p.terms[t] || 0), 0), known = p.by[item.by] || 0;
  const want = (k) => (d[k] - 50) / 50, pull = (k, x = st[k]) => want(k) * (x - 0.5) * 2.2;
  const day = Math.floor(now / 864e5), seen = p.shown?.[item.id], ignored = seen ? Math.min(3, seen[1] - (seen[0] === day ? 1 : 0)) : 0;
  // A reason has to be true of the thing itself, not only by comparison with its neighbours.
  const is = st.is || st, says = (k, hi, lo) => (want(k) >= 0.2 && st[k] > 0.6 && (is[k] ?? 1) >= 0.7 ? hi : want(k) <= -0.2 && st[k] < 0.4 && (is[k] ?? 0) <= 0.45 ? lo : "");
  const parts = [
    // Read on its own against the interest (src/fit.ts). A neighbour is for people who like surprises.
    [item.fit === 1 ? -0.5 - 3 * (1 - d.odd / 100) : 0, ""],
    [item.fit === 2 ? 0.5 : 0, item.fit === 2 && !item.path && (meant || hit <= 0.6) ? (meant ? (item.worth ?? 5) >= 7 ? "it fits what you asked for" : "it is the nearest we found to what you asked for" : `it is about ${feed.name}`) : ""],
    // A direction its owner let this feed take.
    [item.path ? 0.4 : 0, item.path ? item.begin ? `${item.path} is one of the things this feed began with` : item.grew ? `you stayed with things like it (${item.path})` : `it is about ${item.path}, which you added` : ""],
    // For a sentence every item also has how much somebody who wrote it would get from it.
    [Number.isFinite(item.worth) ? (item.worth - 5) * 0.4 : 0, ""],
    // Not read, but put in order by small models when there was no time to read.
    [item.fit === undefined && Number.isFinite(item.near) ? (item.near - 5) * 0.8 : 0, ""],
    // Search results mention the words by definition, so for them it says little.
    [hit * (1.4 + 1.6 * (1 - d.odd / 100)) * (item.kind === "video" ? 1 : 0.45), hit > 0.6 && !meant && (item.fit === 2 || item.fit === undefined) ? `it is about ${feed.name}` : ""],
    [chosen ? 0.9 : 0, ""],
    [Math.exp(-days / 30) * 0.7, days < 4 && want("fresh") < 0.2 ? "it just came out" : ""],
    [since && (item.picked || item.at) && Date.parse(item.picked || item.at) > since ? 0.9 : 0, "it is new since you were last here"],
    [item.top ? 0.35 - want("fresh") * 0.6 : 0, item.top && want("fresh") <= 0.4 ? `it is one of ${item.by}'s most watched` : ""],
    [pull("credible"), says("credible", "it leans on evidence", "it is somebody's own take")],
    [pull("fresh"), says("fresh", days < 4 ? "it just came out" : "it is recent", "it is an older one")],
    [pull("hard"), says("hard", "it makes you think", "it is easy to follow")],
    [pull("fun"), says("fun", "it is fun to watch", "it gets to the point")],
    [hash(`${feed.id}|${item.id}|${day}`) * 2.2 * (d.odd / 100) ** 1.5, d.odd >= 50 ? "it is a wildcard for today" : ""],
    [Math.tanh(learned / 3) * 1.3, learned > 0 ? "it is like things you kept here" : "it is like things you removed here"],
    [Math.tanh(known / 2) * 0.9, known > 0 ? `you keep ${item.by} here` : `you skip ${item.by} here`],
    [more.length ? 0.9 : 0, `you asked for more “${more[0]}”`],
    [-0.4 * ignored, ""],
    // Each beginner's piece somebody already knew makes the next one less use to them.
    [p.basics && isBasic(item) ? -0.8 * p.basics : 0, ""],
    // Somebody its owner chose to follow picked it by hand, which says more than any of the above.
    [item.via ? 1.6 : 0, item.via ? `chosen by ${item.via}` : ""],
    [item.sent ? 8 : 0, `you sent this here from ${item.sent}`],
  ];
  const why = parts.filter((x) => x[1] && (item.sent && x[0] === 8 || Math.abs(x[0]) > 0.12)).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, 2).map((x) => x[1]);
  // When the words do not say why it is here, the maker does.
  if (chosen && hit < 0.3 && item.fit !== 2 && !item.sent) why.splice(0, why.length, `${item.by} is one of this feed's channels`, ...why.slice(0, 1));
  if (item.via && !item.sent) why.splice(0, why.length, `chosen by ${item.via}`, ...why.filter((w) => !w.startsWith("chosen by")).slice(0, 1));
  if (!why.length && item.by) why.push(`it is the latest from ${item.by}`.replace("the latest from", item.kind === "video" ? "by" : "from"));
  return { total: parts.reduce((s, x) => s + x[0], 0), why };
}

/** What this feed could show at all: not handled, not banned, not a repeat, and on topic. */
export function candidates(feed, items) {
  const less = banned(feed.less || ""), q = words(about(feed)), ids = new Set(), titles = new Set();
  return [...(feed.sent || []), ...items].filter((i) => {
    // Whoever made it: something about another subject has no place here unless its owner sent it.
    if (feed.profile.done[i.id] || ids.has(i.id) || (i.fit === 0 && !i.sent)) return false;
    ids.add(i.id);
    if (less.length) { const t = flat(`${i.title} ${i.by}`); if (less.some((w) => contains(t, w))) return false; }
    const same = `${i.by}|${flat(i.title)}`; if (titles.has(same)) return false; titles.add(same);
    // A search engine's idea of a match is loose; a chosen channel's video is on topic by choice.
    // What somebody else chose comes in only when it is about this: read and found so, chosen for the same interest, or saying so itself.
    if (i.via && !i.sent) return i.fit === 2 || i.fit !== 1 && (i.home || [words(feed.name), q].some((w) => w.length > 0 && w.every(reader(`${i.title} ${i.text}`))));
    if (i.sent || i.kind === "video" || !q.length) return true;
    const title = reader(i.title), all = reader(`${i.title} ${i.text}`);
    // Two words mean both: "fly tying" is not a no-fly zone.
    return (q.length < 3 ? q.every(title) : q.filter(title).length * 2 >= q.length) || q.every(all);
  });
}

/** How much one title repeats another, 0 to 1. The feed's own words and those most of it shares say nothing, so in a feed about synapses "synapse" is free
 *  and the sixth lecture on long-term potentiation is not. Nothing is hidden: the next one comes a little later. */
function echoes(items, mine) {
  const words = new Map(items.map((i) => [i.id, new Set(terms({ title: i.title }).filter((t) => !NOISE.has(t) && !mine.has(t)))])), df = {};
  for (const w of words.values()) for (const t of w) df[t] = (df[t] || 0) + 1;
  const weight = (t) => Math.max(0, 1 - df[t] / (0.3 * items.length)), sum = (w) => { let n = 0; for (const t of w) n += weight(t); return n; }, size = new Map([...words].map(([id, w]) => [id, sum(w)]));
  return (a, b) => { const x = words.get(a.id), y = words.get(b.id); if (!x || !y) return 0; let n = 0; for (const t of x) if (y.has(t)) n += weight(t); return n ? n / Math.max(1.5, Math.min(size.get(a.id), size.get(b.id))) : 0; };
}

/** Order a feed. `after` holds what is already on screen above, so that the spread carries on from it. */
export function rank(feed, items, now = Date.now(), after = [], since = 0) {
  const all = candidates(feed, items), stand = standing(all, now), liked = new Set((feed.lessons || []).filter((l) => l.d > 0 && !l.x).map((l) => l.k.slice(0, l.k.lastIndexOf("|")))), skip = new Set(after.map((i) => i.id));
  const pool = all.filter((i) => !skip.has(i.id)).map((item) => ({ item, ...score(feed, item, now, stand.get(item.id), since) }))
    // More was about others like it. Without this, the thing itself would win every time.
    .map((r) => (liked.has(r.item.id) && !r.item.sent ? { ...r, total: r.total - 2 } : r)).sort((a, b) => b.total - a.total);
  // Spread: each repeat of a maker in the recent run costs more than the one before.
  const out = [], run = after.slice(-6).map((item) => ({ item })), alike = echoes(pool.map((r) => r.item).concat(after.slice(-6)), own(feed));
  while (pool.length) {
    let best = 0, top = -Infinity;
    const recent = run.slice(-6);
    for (let i = 0; i < Math.min(pool.length, 90); i++) {
      const c = pool[i];
      const s = c.total - [0, 0.6, 1.5, 3, 5, 7, 9][recent.filter((r) => r.item.by === c.item.by).length] - [0, 1.4, 3, 5, 7, 9, 9][c.item.via && !c.item.sent ? recent.filter((r) => r.item.via === c.item.via).length : 0] - (c.item.kind === "video" ? 0 : recent.filter((r) => r.item.kind === c.item.kind).length * 0.4) - (c.item.begin ? [0, 1, 3, 5, 7, 9, 9][recent.filter((r) => r.item.path === c.item.path).length] : 0) - (c.item.sent ? 0 : Math.min(3, recent.reduce((n, r) => n + alike(c.item, r.item), 0)));
      if (s > top) { top = s; best = i; }
    }
    const [x] = pool.splice(best, 1); out.push(x); run.push(x);
  }
  // Somebody who follows a person sees at once that it worked; the rest of their picks are spread, so one person never fills a feed.
  if (!after.length) { const i = out.findIndex((x) => x.item.via && !x.item.sent); if (i > 1) out.splice(1, 0, ...out.splice(i, 1)); }
  // The same for each direction the feed was allowed to take: one of it is near the top.
  if (!after.length) (feed.paths || []).forEach((p, n) => { const i = out.findIndex((x) => x.item.path === p.label); if (i > 3 + n) out.splice(1 + n * 2, 0, ...out.splice(i, 1)); });
  // The tile said something is new. One such thing is therefore in sight, whatever else the dials prefer.
  if (since && !after.length) { const i = out.findIndex((x) => Date.parse(x.item.picked || x.item.at || 0) > since); if (i > 2) out.splice(2, 0, ...out.splice(i, 1)); }
  return out;
}

/** What travels when an algorithm is shared: the choices, never what was learned from anybody's taps. */
export function portable(feed) {
  const { name, color, query, more, less, dials, src, channels } = feed, paths = (feed.paths || []).map(({ q, label }) => ({ q, label }));
  return { v: 1, name, color, query, more, less, dials, src, channels: channels.map(({ id, name }) => ({ id, name })), ...(paths.length ? { paths } : {}), ...(feed.open ? { open: 1 } : {}) };
}
