// Tuned feeds. Everything personal lives in this browser (store.js), and a feed changes only when its
// owner tells it something. Watching teaches a feed only where its owner said so, and then only what they stayed with.
import { DIALS, blank, relearn, takenBack, learn, unlearn, knew, forget as forgetWord, rank, words, candidates, portable, meaning, about } from "./rank.js";
import * as store from "./store.js";
import { STARTERS } from "./starters.js";
import { TOPICS } from "./topics.js";
import { DIRECT } from "./direct.js";
import { DEMOS } from "./demos.js";
import * as tube from "./youtube.js";

const { state, edit, uid, inUse } = store;
const app = document.getElementById("app");
const COLORS = ["#F2B705", "#2A63F6", "#E8622C", "#12A36D", "#E0549B", "#7A3FF2", "#D7263D", "#0FA3B1", "#B7D416", "#A85832", "#16213F", "#5B6B3A"];
const SRC = [["youtube", "YouTube"], ["shorts", "Shorts"], ["podcasts", "Podcasts"], ["papers", "Research papers"], ["code", "GitHub"], ["discussions", "Hacker News"]];
const KINDS = [["all", "All"], ["watch", "Watch", ["video"]], ["read", "Read", ["paper", "discussion", "code", "article"]], ["listen", "Listen", ["podcast"]], ["seen", "Seen"]];
const PAGE = 18;

// ---------- small things ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** White or ink, whichever reads better on this colour. */
const on = (hex) => (1.05 / (lum(hex) + 0.05) > (lum(hex) + 0.05) / 0.0573 ? "#FFFFFF" : "#17150F");
const paint = (f) => `--c:${f.color};--on:${on(f.color)}`;
const ago = (t) => { if (!t) return ""; const d = (Date.now() - Date.parse(t)) / 864e5; return d < 1 ? "today" : d < 2 ? "yesterday" : d < 30 ? `${Math.floor(d)} days ago` : d < 365 ? `${Math.floor(d / 30)} mo ago` : `${Math.floor(d / 365)} yr ago`; };
const compact = (n) => Intl.NumberFormat("en", { notation: "compact" }).format(n);
const calm = matchMedia("(prefers-reduced-motion:reduce)");
const morph = (fn) => {
  if (!document.startViewTransition || calm.matches) return fn();
  // A transition cut short by the next one is not a failure; the screen itself changed either way.
  const t = document.startViewTransition(fn); t.ready.catch(() => {}); t.finished.catch(() => {});
};
const byId = (id) => state.feeds.find((f) => f.id === id);
/** Aggregate and nameless: which step was reached, once per browser, never which interest or item. */
function reached(name) {
  let ad; try { const k = `tuned.step.${name}`; if (localStorage.getItem(k)) return; localStorage.setItem(k, "1"); ad = localStorage.getItem("tuned.ad"); } catch { return; }
  for (const n of ad ? [name, `ad_${name}`] : [name]) fetch(`/api/pulse/feeds_${n}`, { method: "POST", keepalive: true }).catch(() => {});
}
/** Somebody new, and whether our own ad sent them: the one word in its link, nothing about the person. */
function arrived() { if (state.feeds.length) return; try { if (new URLSearchParams(location.search).get("src") === "ad" && !localStorage.getItem("tuned.step.arrived")) localStorage.setItem("tuned.ad", "1"); } catch { return; } reached("arrived"); }

let tt;
function toast(message, undo, stay = undo ? 9000 : 2800) {
  const e = document.getElementById("toast"), host = document.querySelector("dialog[open]") || document.body;
  if (e.parentElement !== host) host.append(e);
  e.innerHTML = `<span>${esc(message)}</span>${undo ? `<button data-undo aria-keyshortcuts="u">Undo<kbd> U</kbd></button>` : ""}`;
  if (undo) e.querySelector("button").onclick = (ev) => { ev.stopPropagation(); e.classList.remove("on"); undo(); };
  e.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => e.classList.remove("on"), stay);
}
function warnIfBlocked() { if (store.storageBlocked()) toast("This browser blocks storage, so these feeds last until you close the tab."); }

const nextColor = (taken = state.feeds) => COLORS.find((c) => !taken.some((f) => f.color === c)) || COLORS[taken.length % COLORS.length];
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const typed = (f) => Object.assign(f, { typed: 1 });
/** A link to one video is something to watch, not an interest. It opens on its own, and no feed or channel learns from it. */
const alone = (said) => { const v = tube.linked(said); if (v) { document.querySelector("dialog[open]")?.close(); location.hash = `w=${v}`; } else if (tube.isAddress(said)) toast("That is a link, and not to one YouTube video. Say in words what you want to see.", null, 6000); return !!v || tube.isAddress(said); };
/** What somebody once answered for every feed: "all", learn from what I watch; "no", never ask me. */
const watchRule = (v) => { try { if (v) localStorage.setItem("tuned.watch", v); return localStorage.getItem("tuned.watch") || ""; } catch { return ""; } };
function make(name, taken) {
  const s = STARTERS.find((x) => same(x.name, name));
  const said = name.trim(), known = TOPICS.find((t) => same(t, said)) || said.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
  const base = s || { name: known, color: nextColor(taken), query: said, dials: { credible: 50, fresh: 60, hard: 50, odd: 30, fun: 50 }, src: ["youtube", "podcasts"], channels: [] };
  return { id: uid(), name: base.name.slice(0, 60), color: (taken || state.feeds).some((f) => f.color === base.color) ? nextColor(taken) : base.color, query: base.query.slice(0, 200), more: "", less: "", dials: { ...base.dials }, src: [...base.src], channels: base.channels.map((c) => ({ ...c })), profile: blank(), lessons: [], set: {}, paths: [], told: [], grown: 0, people: [], auto: watchRule() === "all" ? 1 : 0, pub: null, yt: null, liked: [], sent: [], log: [], made: Date.now(), last: 0 };
}

// ---------- discovery ----------
const cache = new Map();
/** What a feed took from watching, as long as it has not been taken back. Who to hear more from, which beginnings caught on: all of it is read from here, so nothing stays behind. */
const kept = (f) => f.lessons.filter((l) => l.a && !l.x);
/** Those whose maker was not forgotten by name since. */
const minded = (f) => kept(f).filter((l) => !f.lessons.some((x) => x.f === "by" && !x.x && x.w[0] === l.b && x.at >= l.at));
const heard = (f) => (f.open ? minded(f).flatMap((l) => (l.c ? [l.c] : [])).filter((c, i, all) => all.findIndex((x) => x.id === c.id) === i && !f.channels.some((x) => x.id === c.id)).slice(-8) : []);
const caught = (f, p) => minded(f).some((l) => l.p === p.label);
const sig = (f) => JSON.stringify([f.query, [...f.channels, ...heard(f)].map((c) => c.id), f.src, f.people.map((p) => p.ref), f.paths.map((p) => p.q)]);
/** An interest nobody prepared has no channels yet. Ask once, keep the answer in the feed, where its owner can change it. */
const unsure = new Set(), nearly = new Map();
/** What the feed takes from how its sentence was read. Only for a feed nobody has touched yet: later, its owner decides. */
function understand(f, intent) {
  if (!intent) return;
  edit(f, () => {
    const fresh = !f.mean && !f.set.query, q = f.query.trim(); f.mean = store.cleanMean({ ...intent, q });
    if (!fresh || !f.typed) return;
    if (same(f.name, q.slice(0, 60)) && !state.feeds.some((x) => x !== f && same(x.name, intent.name))) f.name = intent.name;
    if (intent.level === "any" || Object.keys(f.set).some((k) => k.startsWith("dial:"))) return;
    Object.assign(f.dials, intent.level === "deep" ? { hard: 80, credible: 70, fresh: 30 } : { hard: 20, fresh: 40 });
    if (intent.level === "deep" && !f.src.includes("papers") && !f.set.src) f.src = [...f.src, "papers"];
  }, true);
}
/** When the day's model time begins again: midnight UTC. */
const nextTurn = () => (Math.floor(Date.now() / 864e5) + 1) * 864e5;
const plainly = (f) => `Found by its words alone: today’s closer reading is used up, so some of it will miss the point. From ${new Date(nextTurn()).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} it is read properly, by itself.`;
/** Makers its owner brought stay, and those found for it come beside them. */
const beside = (f, found) => { const own = f.channels.filter((c) => c.own); return [...own, ...found.filter((c) => !own.some((o) => o.id === c.id))].slice(0, Math.max(10, own.length)); };
async function equip(f) {
  if (f.channels.length && !f.mean && !f.loan && f.query.trim().split(/\s+/).length > 3) { const r = await fetch(`/api/discover/intent?q=${encodeURIComponent(f.query)}`); if (r.ok) understand(f, (await r.json()).intent); }
  if ((f.channels.length && !f.loan) || f.set.channels || !f.src.includes("youtube") || !f.query.trim() || Date.now() - (f.asked || 0) < 6 * 36e5) return;
  const r = await fetch(`/api/discover/channels?q=${encodeURIComponent(f.query)}`);
  if (!r.ok) throw new Error(String(r.status));
  const { channels, by, near, thin, intent } = await r.json(); understand(f, intent);
  if (!channels.length) reached("typed_empty");
  if (by === "busy") {
    // Nobody was really looked for, so near ones are a loan: used now, asked again next time.
    unsure.add(f.id); if (near) nearly.set(f.id, near);
    if (channels.length) edit(f, () => { f.channels = beside(f, channels); f.loan = 1; }, true);
    return;
  }
  // No model time left today: found by its words, which is weaker. Used now, asked for again after the day turns, and said on the page.
  if (by === "standard") { unsure.delete(f.id); edit(f, () => { f.channels = beside(f, channels); f.loan = 1; f.plain = Date.now(); f.asked = nextTurn() - 6 * 36e5; }, true); return; }
  if (f.plain) edit(f, () => { delete f.plain; }, true);
  unsure.delete(f.id); if (near) nearly.set(f.id, near);
  // Too few to stand for good: kept as a loan, and asked for again another day.
  edit(f, () => { if (channels.length || !f.loan) f.channels = beside(f, channels); if (thin && channels.length) f.loan = 1; else delete f.loan; f.asked = Date.now(); }, true);
}
/** The reading in words, for whoever wrote the sentence to correct. */
const said = (f) => { const m = meaning(f); return m ? [`<b>${esc(m.subject)}</b>`, m.level === "deep" ? "at an advanced level" : m.level === "new" ? "for a beginner" : "", m.keep && esc(m.keep), m.without && `without ${esc(m.without)}`].filter(Boolean).join(", ") : ""; };
async function gather(f) {
  await equip(f).catch(() => { unsure.add(f.id); });
  // While hardly anybody makes videos for it, reading is better than an empty page.
  const bare = f.channels.length < 2 && (f.asked || unsure.has(f.id)) && f.query.trim() ? ["papers", "discussions"].filter((s) => !f.src.includes(s)) : [], src = [...f.src, ...bare];
  const mine = src.filter((s) => DIRECT[s]), theirs = src.filter((s) => !DIRECT[s]), phrase = f.query.trim();
  const makers = [...f.channels, ...heard(f)], q = new URLSearchParams({ q: phrase, yt: makers.map((c) => c.id).join(","), src: theirs.join(",") });
  const server = !theirs.length || (!phrase && !makers.length) ? Promise.resolve({ items: [], sources: [] })
    : fetch(`/api/discover?${q}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(() => ({ items: [], sources: theirs.map((name) => ({ name, ok: false, n: 0 })) }));
  const direct = mine.map((name) => (phrase ? DIRECT[name](about(f)) : Promise.resolve([])).then((items) => ({ items, sources: [{ name, ok: true, n: items.length }] }), () => ({ items: [], sources: [{ name, ok: false, n: 0 }] })));
  // What the people and agents followed in this feed chose. Read against this interest like everything else.
  const chosen = !f.people.length ? Promise.resolve({ items: [], sources: [] }) : fetch(`/api/people?${new URLSearchParams({ ref: f.people.map((p) => p.ref).join(","), q: phrase })}`).then((r) => { if (r.status === 404) return { items: [], sources: [], gone: true }; if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => ({ sources: [], ...d })).catch(() => ({ items: [], sources: [{ name: "people", ok: false, n: 0 }] }));
  // Each direction it was allowed to take is looked up and judged on its own, and only what is about it comes in.
  let waiting = 0;
  const paths = Promise.all((theirs.includes("youtube") ? f.paths : []).map(async (p) => { try {
    if (!p.channels) { const r = await fetch(`/api/discover/channels?q=${encodeURIComponent(p.q)}`), j = await r.json(); if (r.ok && j.by !== "busy") edit(f, () => { const x = f.paths.find((y) => y.q === p.q); if (x) x.channels = j.channels; }, true); p = { ...p, channels: j.channels || [] }; }
    const r = await fetch(`/api/discover?${new URLSearchParams({ q: p.q, yt: p.channels.map((c) => c.id).join(","), src: "youtube" })}`); if (!r.ok) return []; const j = await r.json(); waiting += j.judging || 0;
    return j.items.filter((i) => i.fit === 2 || p.seed && i.fit === undefined).map((i) => ({ ...i, path: p.label, ...(p.seed ? { begin: 1 } : p.grew ? { grew: 1 } : {}) }));
  } catch { return []; } })).then((l) => ({ items: l.flat(), sources: [] }));
  const all = await Promise.all([chosen, server, ...direct, paths]), sources = all.flatMap((r) => r.sources);
  if (sources.length && sources.every((s) => !s.ok)) throw new Error("no source answered");
  // The same thing found twice keeps its own date and views, and who chose it. Somebody's page that is gone is named, not passed over.
  const own = new Map(all.slice(1).flatMap((r) => r.items).map((i) => [i.id, i])), from = all[0].from || [], sameAs = new Set(from.filter((p) => same(p.about || "", f.name) || same(p.about || "", phrase)).map((p) => p.name));
  all[0].items = all[0].items.map((i) => ({ ...i, ...(own.get(i.id) || {}), via: i.via, picked: i.picked, ...(i.fit === undefined ? {} : { fit: i.fit }), ...(sameAs.has(i.via) ? { home: 1 } : {}) }));
  const lost = all[0].gone || from.length ? f.people.filter((p) => !from.some((x) => x.ref === p.ref)).map((p) => p.name) : [];
  // What is next door to the sentence can be the very point of a direction.
  const along = new Map(all.pop().items.map((i) => [i.id, i])); for (const r of all) r.items = r.items.map((i) => { const a = i.fit !== 2 && !i.via && along.get(i.id); if (along.has(i.id)) along.delete(i.id); return a || i; });
  all.push({ items: [...along.values()] });
  return { lost, here: from.filter((p) => f.people.some((x) => x.ref === p.ref)).map((p) => p.name), items: all.flatMap((r) => r.items), sources, judging: (all[0].judging || 0) + (all[1].judging || 0) + waiting };
}
function load(f) {
  const hit = cache.get(f.id);
  if (hit && hit.k === sig(f) && Date.now() - hit.at < 18e5) return hit.p;
  const entry = { at: Date.now(), k: sig(f) };
  entry.p = gather(f).then((d) => { entry.k = sig(f); if (unsure.has(f.id) || d.judging) cache.delete(f.id); return d; });
  cache.set(f.id, entry); entry.p.catch(() => cache.delete(f.id));
  return entry.p;
}

// ---------- wall ----------
let filter = "", wallAt = 0;
const top = `<header class="top"><a class="mark" href="/">tuned.</a>`;
const small = `<p class="note small"><a href="/privacy">What leaves your browser</a> · <a href="/reading">What people are reading</a></p>`;
/** One video as a picture to step into. The first of a page is big, and asks for the big picture where there is one. */
const pic = (i, attrs, tag = "", big = false) => `<button class="pic${big ? " lead1" : ""}" ${attrs} data-id="${esc(i.id)}"><img src="${esc(big ? i.thumb.replace("hqdefault", "maxresdefault") : i.thumb)}" alt="" ${big ? `data-small="${esc(i.thumb)}"` : 'loading="lazy"'}><span>${tag}<b>${esc(i.title)}</b><small>${esc([i.by, i.seconds ? `${Math.round(i.seconds / 60)} min` : "", i.at && i.at.slice(0, 4)].filter(Boolean).join(" · "))}</small></span></button>`;
// YouTube answers a missing big picture with a grey one 120 wide.
document.addEventListener("load", (e) => { const m = e.target; if (m.dataset?.small && m.naturalWidth <= 120) { m.src = m.dataset.small; delete m.dataset.small; } }, true);
document.addEventListener("error", (e) => { const m = e.target; if (m.dataset?.small) { m.src = m.dataset.small; delete m.dataset.small; } }, true);
const blanks = (n) => `<div class="pic lead1 skel"></div>${'<div class="pic skel"></div>'.repeat(n - 1)}`;
/** What people point at on their own sites, newest first, one from each. */
const readingBox = `<section class="reads" id="reads" hidden><h2>People are reading</h2><ul></ul><a class="inl" href="/reading">All of them</a></section>`;
async function reads() {
  const box = document.getElementById("reads"); if (!box) return;
  try { const r = await fetch("/api/people?ref=b:kottke,b:waxy,b:longreads,b:letters,b:willison,b:quarks"), seen = new Set(); if (!r.ok) return;
    const l = (await r.json()).items.sort((a, b) => (b.picked || "").localeCompare(a.picked || "")).filter((i) => !seen.has(i.via) && seen.add(i.via)).slice(0, 4); if (!l.length || !box.isConnected) return;
    box.querySelector("ul").innerHTML = l.map((i) => `<li><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(i.title)}</b><small>${esc(i.source)}, found by ${esc(i.via)}</small></a></li>`).join(""); box.hidden = false; } catch { /* the page does without */ }
}
const quiet = () => { try { return localStorage.getItem("tuned.today") === "no"; } catch { return false; } };
const tile = (f) => `<button class="tile${/\S{12}/.test(f.name) ? " long" : ""}" data-open="${f.id}" style="${paint(f)};view-transition-name:f-${f.id}"><b>${esc(f.name)}</b><img class="peek" alt="" hidden><span class="n"></span></button>`;
const newTile = `<button class="tile plain" data-new><b>New interest</b><span class="plus" aria-hidden="true">+</span></button>`;
const inApp = () => (navigator.userAgent.match(/Instagram|TikTok|musical_ly|FBAN|FBAV|Snapchat|Threads/) || [""])[0].replace(/FBA[NV]/, "Facebook").replace("musical_ly", "TikTok");
const keepNote = () => `<p class="note">Your feeds live only in ${inApp() ? `${esc(inApp())}’s built-in browser, which may forget them` : "this browser"}. <button data-keep>Get your own link</button> to open them anywhere.</p>`;
function wall() {
  document.title = "Tuned — Your interests. Your algorithms.";
  if (!state.feeds.length) return welcome();
  const used = state.feeds.some((f) => f.log.length), many = inUse().length > 8;
  app.innerHTML = `<div class="wrap">${top}<nav><button class="quiet" data-keep>${store.isKept() ? "Kept" : `Keep<span class="wide">&nbsp;my feeds</span>`}</button><button class="quiet" data-tube>YouTube<span class="wide">&nbsp;channels</span></button><button class="quiet" data-people>Follow<span class="wide">&nbsp;others</span></button></nav></header>
  <h1 class="one" tabindex="-1">What are you curious about today?</h1>
  <section class="mine" id="mine" hidden></section>
  <p class="ways"><button class="inl" data-link>Watch a link without teaching any feed</button></p>
  ${used && !store.isKept() ? keepNote() : ""}
  ${many ? `<input class="find" type="search" placeholder="Find one of your ${inUse().length} interests" aria-label="Find an interest" value="${esc(filter)}">` : ""}
  ${!quiet() && inUse().length ? `<section class="today" id="today"><div class="mosaic">${blanks(9)}</div><p class="note">${inUse().length > 1 ? "Today’s picks from your feeds" : "Today’s picks"}. Others tomorrow. <button class="inl" data-no-today>Hide</button></p></section>` : ""}
  <div class="wall">${many ? newTile : ""}${inUse().map(tile).join("")}
  ${many ? "" : newTile}
  <button class="tile plain" data-surprise><b>Surprise me</b><span class="n">Something you never asked for</span></button></div>${readingBox}${state.feeds.length > 1 || state.feeds.some((f) => f.away) ? `<p class="note"><button class="inl" data-arrange>Arrange or archive your feeds</button></p>` : ""}${small}</div>`;
  const apply = () => app.querySelectorAll("[data-open]").forEach((t) => { t.hidden = many && !byId(t.dataset.open)?.name.toLowerCase().includes(filter.toLowerCase()); });
  today(); reads(); channelRow();
  const fi = app.querySelector(".find"); if (fi) { fi.oninput = () => { filter = fi.value; apply(); }; apply(); }
  // Tiles fill in as they scroll into view, so a wall of a hundred does not fire a hundred requests.
  const io = new IntersectionObserver((es) => es.forEach(async (e) => {
    if (!e.isIntersecting) return; io.unobserve(e.target);
    const f = byId(e.target.dataset.open), n = e.target.querySelector(".n");
    try {
      const { items } = await load(f), r = rank(f, items, Date.now(), [], f.last);
      if (e.target.querySelector("b").textContent !== f.name) e.target.querySelector("b").textContent = f.name;
      const fresh = f.last ? r.filter((x) => Date.parse(x.item.picked || x.item.at || 0) > f.last).length : 0;
      n.textContent = !r.length ? "Needs a channel" : fresh ? `${fresh} new` : `${r.length} to explore`;
      const pic = r.find((x) => x.item.thumb && x.item.kind === "video") || r.find((x) => x.item.thumb), img = e.target.querySelector(".peek");
      if (pic) { img.onload = () => { img.hidden = false; }; img.src = pic.item.thumb.replace("hqdefault", "mqdefault"); }
    } catch { n.textContent = "Could not refresh"; }
  }), { rootMargin: "200px" });
  app.querySelectorAll("[data-open]").forEach((t) => io.observe(t));
}

const suggestions = `<datalist id="topics">${TOPICS.map((t) => `<option value="${esc(t)}">`).join("")}</datalist>`;
function welcome() {
  document.title = "Tuned — Your interests. Your algorithms.";
  app.innerHTML = `<div class="wrap first">${top}<nav><button class="quiet" data-people>Follow others</button></nav></header>
  <h1 class="tag" tabindex="-1">Your interests. Your algorithms.</h1>
  <form class="ask" id="ask1"><div class="tabs" role="group" aria-label="Examples">${DEMOS.map((d, n) => `<button type="button" data-demo="${n}">${esc(d.name)}</button>`).join("")}<button type="button" data-own>Yours</button></div>
  <label><span>Show me</span><textarea name="n" rows="1" maxlength="200" autocomplete="off" autocapitalize="off" enterkeyhint="go" spellcheck="false" placeholder="what you are curious about, in your own words" aria-label="What should this feed bring you?"></textarea></label>
  <div class="go1"><button class="big">Make this feed</button><p>No feed ever learns from another. Free, no account.</p></div>
  <p class="ways"><button type="button" class="inl" data-tube>I already keep several YouTube channels</button><button type="button" class="inl" data-empty>Start with nothing, and let it learn from what I watch</button><button type="button" class="inl" data-link>Watch a link without teaching any feed</button></p></form>
  <section class="mine" id="mine" hidden></section>
  <section class="demo" id="demo" aria-label="What that sentence brings"></section>
  <section class="sec" aria-labelledby="or"><h4 id="or">Or just a subject</h4><div class="chips subjects">${STARTERS.map((s, i) => `<button class="chip" data-i="${i}" style="${paint(s)}">${esc(s.name)}</button>`).join("")}</div></section>
  ${readingBox}
  ${small}</div>`;
  demo(); reads(); channelRow();
  const form = app.querySelector("form"), start = (f) => { store.add(f); warnIfBlocked(); reached("started"); open(f.id); };
  app.querySelector(".subjects").onclick = (e) => { const s = STARTERS[e.target.closest("[data-i]")?.dataset.i]; if (s) start(make(s.name)); };
  const own = () => { const n = form.n.value.trim(); return n && !DEMOS.some((d) => d.q === n) ? n : ""; };
  // Whoever wrote something and pressed the button has said what they came for. An example left as it is becomes theirs.
  form.onsubmit = (e) => { e.preventDefault(); const n = form.n.value.trim(); if (!n) return form.n.focus(); if (alone(n)) return; if (own()) { reached("typed"); return start(typed(make(n))); } const f = demoFeed(DEMOS.findIndex((d) => d.q === n)); delete f.temp; demoFeeds.clear(); start(f); };
  form.n.onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
  form.n.onfocus = () => { if (!own()) form.n.select(); };
  form.n.oninput = () => { fit(form.n); mark(); };
}

/** Nine things to begin the day with, from every interest in turn, others tomorrow. What came out since the last visit goes first; otherwise
 *  the day picks among the best. Nothing already watched or turned down comes back: rank leaves it out. */
function today() {
  const box = document.querySelector("#today .mosaic"); if (!box) return; const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), feeds = inUse().sort((a, b) => b.last - a.last).slice(0, 9), each = Math.ceil(9 / feeds.length);
  const got = feeds.map(() => null); let left = feeds.length;
  const show = () => {
    const all = Array.from({ length: each }, (_, k) => got.flatMap((g) => g?.[k] ? [g[k]] : [])).flat(), ids = new Set(), l = all.filter((x) => !ids.has(x.item.id) && ids.add(x.item.id)).sort((a, b) => b.fresh - a.fresh).slice(0, 9); if (!box.isConnected) return;
    if (!l.length) { if (!left) box.parentElement.remove(); return; }
    box.innerHTML = l.map((x, n) => pic(x.item, `data-today="${x.f.id}" style="${paint(x.f)}"`, feeds.length > 1 || x.fresh ? `<i>${feeds.length > 1 ? esc(x.f.name) : ""}${x.fresh ? `${feeds.length > 1 ? " · " : ""}new` : ""}</i>` : "", n === 0)).join("") + (left ? '<div class="pic skel"></div>'.repeat(Math.max(0, 9 - l.length)) : "");
  };
  let clock; feeds.forEach(async (f, n) => {
    try {
      const r = rank(f, (await load(f)).items, Date.now(), [], f.last).filter((x) => x.item.kind === "video" && !x.item.sent), isNew = (x) => !!f.last && Date.parse(x.item.picked || x.item.at || 0) > f.last, news = r.slice(0, 20).filter(isNew), best = r.slice(0, 4 + each * 2).filter((x) => !isNew(x)), at = (day + [...f.id].reduce((a, c) => a + c.charCodeAt(0), 0)) % Math.max(1, best.length);
      got[n] = [...news, ...best.slice(at), ...best.slice(0, at)].slice(0, each).map((x) => ({ f, item: x.item, fresh: isNew(x) }));
    } catch { got[n] = []; }
    // All at once or after a second, so the page does not reshuffle under a finger with every answer.
    left--; clearTimeout(clock); if (!left) show(); else if (!box.dataset.shown) clock = setTimeout(() => { box.dataset.shown = 1; show(); }, 1200);
  });
}

// ---------- somebody's sentence, answered ----------
/** What was tapped to get into a feed leads it, until the wall is seen again. */
let lead = [], autoplay = "";
let demoAt = 0; const demoFeeds = new Map();
const demoFeed = (n) => { if (!demoFeeds.has(n)) { const d = DEMOS[n], f = make(d.q, []); Object.assign(f, { name: d.name, color: d.color, temp: true }); demoFeeds.set(n, f); } return demoFeeds.get(n); };
const fit = (t) => { t.style.height = "auto"; t.style.height = `${t.scrollHeight}px`; };
/** Which example is in the box, or that it is the visitor's own. */
function mark() { const form = document.getElementById("ask1"); if (!form) return; const n = DEMOS.findIndex((d) => d.q === form.n.value.trim()); form.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-pressed", "own" in b.dataset ? n < 0 : +b.dataset.demo === n)); }
/** One sentence, and under it what it brings. Another sentence, and everything under it is another world: that says what this is better than words about it. */
function demo() {
  const box = document.getElementById("demo"), form = document.getElementById("ask1"); if (!box) return; const f = demoFeed(demoAt), mine = demoAt, on = () => box.isConnected && mine === demoAt;
  form.style.cssText = box.style.cssText = paint(f); form.n.value = DEMOS[demoAt].q; fit(form.n); mark();
  const tab = form.querySelector(`[data-demo="${demoAt}"]`), bar = tab.parentElement; bar.scrollTo({ left: tab.offsetLeft - 18, behavior: calm.matches ? "auto" : "smooth" });
  box.setAttribute("aria-busy", "true"); box.innerHTML = `<div class="mosaic">${blanks(9)}</div>`;
  load(f).then(({ items }) => { if (!on()) return; const r = rank(f, items).filter((x) => x.item.kind === "video").slice(0, 9); if (!r.length) throw 0; box.removeAttribute("aria-busy");
    box.innerHTML = `<div class="mosaic">${r.map((x, n) => pic(x.item, "data-demo-open", "", n === 0)).join("")}</div>`;
    const next = DEMOS[demoAt + 1] && demoFeed(demoAt + 1); if (next) load(next).catch(() => {});
  }).catch(() => { if (on()) { box.removeAttribute("aria-busy"); box.innerHTML = `<p class="lead">This example did not load. Yours may.</p>`; } });
}
function openDemo(id) { const f = demoFeed(demoAt); kind = "all"; lead = [f.id, id]; autoplay = id || ""; history.pushState(0, "", "#look"); feedView(f); scrollTo(0, 0); }

// ---------- one feed ----------
const caret = `<svg viewBox="0 0 20 12" aria-hidden="true"><path d="M2 2l8 8 8-8" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const nameOn = (n) => { const e = app.querySelector(".head .nm"); if (e) e.textContent = n; };
let since = 0, current = null, kind = "all", token = 0, shown = PAGE, data = null, playing = null;
const itemsNow = new Map();
function open(id) { const f = byId(id); if (f?.away) { edit(f, () => { f.away = 0; }); afterwards(`${f.name} is back from the archive`); } location.hash = `f=${id}`; }
const list = () => document.getElementById("list");
const others = () => inUse().filter((x) => x !== current).sort((a, b) => b.last - a.last);
async function feedView(f, focus = true) {
  current = f; data = null; playing = null; shown = PAGE; since = f.last; const mine = ++token;
  document.title = `${f.name} — Tuned`;
  app.innerHTML = `<div class="wrap" style="${paint(f)};--vt:f-${f.id}"><section class="head"><div class="headrow"><button class="round" data-home aria-label="All interests">← All</button><span class="tools">${f.yt ? `<button class="round" data-native aria-label="Open YouTube as ${esc(f.yt.name)}">${esc(f.yt.name)} on YouTube ↗</button>` : !f.temp && (tube.youtube().connected || state.feeds.some((x) => x.yt)) ? `<button class="round" data-tube>Link YouTube</button>` : ""}${f.temp ? "" : `<button class="round" data-publish>${f.pub ? "Published" : "Publish"}</button>`}<button class="round" data-algo>${f.temp ? "Keep this feed" : "Algorithm"}</button></span></div>
  <h2 tabindex="-1">${f.temp ? `<span class="nm">${esc(f.name)}</span>` : `<button class="sw" data-switch aria-haspopup="dialog" title="Switch, or press /"><span class="nm">${esc(f.name)}</span>${caret}</button>`}</h2><div class="kinds" role="group" aria-label="Show">${KINDS.filter(([k]) => k !== "seen" || !f.temp).map(([k, n]) => `<button class="round" data-kind="${k}" aria-pressed="${k === kind}">${n}</button>`).join("")}</div></section>
  <p class="status" role="status">${f.open ? "Looking around for you…" : f.channels.length || !f.src.includes("youtube") ? "" : `Finding people who make videos about ${esc(f.name)}…`}</p>
  <div id="ask"></div><div class="list" id="list" aria-busy="true">${'<div class="skel"></div>'.repeat(6)}</div><div class="list" id="seen" hidden></div><div id="foot"></div></div>
  ${f.temp ? "" : `<nav class="zap" aria-label="Switch interest">${inUse().length > 5 ? `<button class="all" data-switch aria-label="Find an interest" title="Press /">Find</button>` : ""}${inUse().map((x) => `<button data-open="${x.id}" style="${paint(x)}" aria-current="${x === f}">${esc(x.name)}</button>`).join("")}</nav>`}`;
  const z = app.querySelector(".zap [aria-current=true]"); if (z) z.parentElement.scrollLeft = z.offsetLeft - (z.parentElement.clientWidth - z.offsetWidth) / 2;
  if (focus) app.querySelector("h2").focus({ preventScroll: true });
  const asking = !f.channels.length && f.src.includes("youtube") && !f.open;
  // Finding people takes a few seconds the first time an interest is ever typed. Say so rather than look stuck.
  // The sentence is understood long before everything found for it has been read. Saying so at once shows that it was, or that it was not.
  if (asking && f.query.trim().split(/\s+/).length > 3) for (const ms of [2500, 5000, 8000]) setTimeout(async () => {
    const on = () => mine === token && !data && !meaning(f); if (!on()) return;
    const r = await fetch(`/api/discover/intent?q=${encodeURIComponent(f.query)}`).catch(() => null), intent = r?.ok ? (await r.json()).intent : null; if (!intent || !on()) return;
    understand(f, intent); nameOn(f.name); app.querySelector(".status").innerHTML = `Looking for ${said(f)}. Reading what has been made about it…`;
  }, ms);
  else if (asking) setTimeout(() => { const s = mine === token && !data && app.querySelector(".status"); if (s) s.textContent = `Still looking. You may be the first to ask for ${f.name}, so this can take 20 seconds.`; }, 5000);
  let got;
  try { got = await load(f); } catch {
    if (mine !== token) return;
    app.querySelector(".status").textContent = ""; list().innerHTML = "";
    document.getElementById("foot").innerHTML = `<p class="msg"><b>Could not reach the sources.</b> Your feed and everything you taught it are safe. <button class="line" data-retry>Try again</button></p>`; return;
  }
  if (mine !== token) return;
  data = got; list().innerHTML = ""; list().removeAttribute("aria-busy");
  if (f.name !== app.querySelector(".head .nm").textContent) { nameOn(f.name); document.title = `${f.name} — Tuned`; const z = app.querySelector(".zap [aria-current=true]"); if (z) z.textContent = f.name; }
  app.querySelector(".status").innerHTML = f.open ? grownInto(f) : f.plain ? plainly(f) : meaning(f) ? `Looking for ${said(f)}. ${f.temp ? "" : `<button class="inl" data-algo>Not quite?</button>`}` : nearly.has(f.id) && f.channels.length ? `Built from ${esc(nearly.get(f.id))} channels. Add your own in Algorithm.` : f.loan && f.asked && f.channels.length ? `We found only ${f.channels.length} ${f.channels.length === 1 ? "channel" : "channels"} for this, so some videos may be near it rather than about it. Add your own in Algorithm.` : asking && f.channels.length ? `Built from ${f.channels.slice(0, 3).map((c) => esc(c.name)).join(", ")}${f.channels.length > 3 ? ` and ${f.channels.length - 3} more` : ""}.${f.temp ? "" : " Change them in Algorithm."}` : "";
  draw();
  // Some of it was still being read. Once that is done, take out what turned out to be about something else.
  if (got.judging) setTimeout(async () => { try { const more = await load(f); if (mine !== token || !data || kind === "seen") return; data = more; draw(scrollY < 200 ? 0 : [...list().children].filter((a) => a.getBoundingClientRect().top < innerHeight).length); } catch { /* the page as it is */ } }, 6000);
  if (autoplay) { const id = autoplay; autoplay = ""; list().querySelector(`[data-id="${CSS.escape(id)}"] [data-play]`)?.click(); }
  const day = Math.floor(Date.now() / 864e5), front = [...list().children].slice(0, 10).map((a) => a.dataset.id);
  edit(f, () => {
    f.last = Date.now();
    // Remember which days something sat at the top untouched, so tomorrow does not open like today.
    const s = f.profile.shown; for (const id of front) { const [d, n] = Array.isArray(s[id]) ? s[id] : [0, 0]; if (d !== day) s[id] = [day, n + 1]; }
    for (const [id, v] of Object.entries(s)) if (!Array.isArray(v) || v[0] < day - 21) delete s[id];
  });
}

const kinds = () => KINDS.find((k) => k[0] === kind)[2];
/** Bring the screen in line with the feed. The first `keep` cards stay where they are, because a person is
 *  looking at them, and the one that is playing never moves: a moved player starts over. */
function draw(keep = 0) {
  const f = current, box = list(); if (!box || !data) return 0;
  const seen = document.getElementById("seen"); seen.hidden = kind !== "seen"; box.hidden = kind === "seen";
  // Out of sight should not go on talking.
  for (const p of (kind === "seen" ? box : seen).querySelectorAll("iframe")) p.contentWindow?.postMessage('{"event":"command","func":"pauseVideo","args":""}', "https://www.youtube-nocookie.com");
  if (kind === "seen") { document.getElementById("ask").innerHTML = ""; drawSeen(f, seen); return 0; }
  const live = [...box.children].filter((a) => a.dataset.id && !a.classList.contains("gone") && !a.classList.contains("fly"));
  const fixed = live.slice(0, keep), pin = playing && live.includes(playing) && !fixed.includes(playing) ? playing : null, at = pin ? live.indexOf(pin) : -1;
  const above = [...fixed, ...(pin ? [pin] : [])].map((a) => itemsNow.get(a.dataset.id)).filter(Boolean);
  const all = rank(f, data.items, Date.now(), above, since).filter((r) => !kinds() || kinds().includes(r.item.kind));
  if (lead[0] === f.id) { const i = all.findIndex((r) => r.item.id === lead[1]); if (i > 0) all.unshift(...all.splice(i, 1)); }
  for (const r of all) itemsNow.set(r.item.id, r.item);
  const have = new Map(live.map((a) => [a.dataset.id, a])), want = [...fixed];
  for (const r of all.slice(0, Math.max(0, shown - above.length))) {
    let a = have.get(r.item.id);
    if (!a || a.dataset.seen) { const t = document.createElement("template"); t.innerHTML = card(r); a = t.content.firstElementChild; }
    want.push(a);
  }
  if (pin) want.splice(Math.min(at, want.length), 0, pin);
  const before = live.map((a) => a.dataset.id), wanted = new Set(want);
  for (const a of [...box.children]) if (!wanted.has(a) && !a.classList.contains("gone") && !a.classList.contains("fly")) a.remove();
  // Insert around whatever is already in place; only what is out of place is touched.
  let cursor = box.firstElementChild;
  for (const a of want) { while (cursor && !wanted.has(cursor)) cursor = cursor.nextElementSibling; if (a === cursor) cursor = cursor.nextElementSibling; else if (a === playing) { while (cursor && cursor !== a) { const x = cursor; cursor = cursor.nextElementSibling; box.append(x); } cursor = a.nextElementSibling; } else box.insertBefore(a, cursor); }
  const down = data.sources.filter((s) => !s.ok).map((s) => (s.name === "people" ? "The people you follow here" : SRC.find((x) => x[0] === s.name)?.[1] || s.name)), foot = [];
  if (all.length + above.length > want.length) foot.push(`<button class="line" data-more>Show more</button>`);
  const nobody = !f.channels.length && f.src.includes("youtube") && !f.temp && !f.open && !f.plain;
  const empty = !want.some((a) => a !== pin);
  if (empty && !nobody) foot.push(down.length && !data.items.length ? `<p class="msg"><b>Nothing came back just now.</b> Your feed is safe. <button class="line" data-again>Try again</button></p>` : emptyMessage(f));
  document.getElementById("ask").innerHTML = nobody && kind !== "listen" && kind !== "read" && !data.items.some((i) => i.kind === "video") ? askForChannel(f, want.length) : couldGrow(f) ? growCard(f) : "";
  if (down.length) foot.push(`<p class="msg">${esc(down.join(" and "))} did not answer just now, so ${down.length > 1 ? "they are" : "it is"} missing from this list.</p>`);
  const none = data.judging ? [] : (data.here || []).filter((n) => !data.items.some((i) => i.via === n && (f.profile.done[i.id] || candidates({ ...f, profile: { ...f.profile, done: {} } }, [i]).length)));
  if (none.length) foot.push(`<p class="msg">Nothing ${esc(none.join(" or "))} chose is about ${esc(f.name)} yet. When something is, it arrives here.</p>`);
  if (data.lost?.length) foot.push(`<p class="msg">${esc(data.lost.join(" and "))} took ${data.lost.length > 1 ? "their pages" : "the page"} down, so nothing more comes from there.</p>`);
  document.getElementById("foot").innerHTML = foot.join("");
  return want.slice(keep, keep + 8).filter((a, i) => { const was = before.indexOf(a.dataset.id); return was < 0 || was > keep + i; }).length;
}
const OFFERS = { read: ["papers", "discussions", "code"], listen: ["podcasts"], watch: ["youtube", "shorts"] };
function emptyMessage(f) {
  const offers = (OFFERS[kind] || []).filter((s) => !f.src.includes(s)).map((s) => `<button class="line" data-turn="${s}">Add ${SRC.find((x) => x[0] === s)[1]}</button>`).join("");
  const any = candidates(f, data.items).length;
  if (kind !== "all" && any) return `<div class="msg"><p><b>Nothing to ${kind === "listen" ? "listen to" : kind} here yet.</b>${offers ? ` ${esc(f.name)} does not look there.` : ""}</p>${offers ? `<div class="row">${offers}</div>` : ""}</div>`;
  return `<p class="msg"><b>You are all caught up.</b> New things arrive as they are published. Another source or channel in Algorithm brings more.</p>`;
}
const askForChannel = (f, reading) => `<form class="msg need"><b>Name one channel you like about ${esc(f.name)}.</b><span>${unsure.has(f.id) ? "We could not look for people who make videos about it just now." : "We found nobody who makes videos about it."} One is enough to start${reading ? ", and here is something to read meanwhile" : ""}.</span>${unsure.has(f.id) ? `<button type="button" class="line" data-again style="justify-self:start">Look again</button>` : ""}<div class="row"><input name="u" placeholder="Channel name or link" aria-label="A YouTube channel" autocapitalize="off"><button class="big">Add</button></div><p class="err" role="alert"></p></form>`;
function meta(i) {
  const n = i.kind === "video" && i.score ? `${compact(i.score)} views` : i.kind === "paper" ? (i.score ? `cited ${compact(i.score)}×` : "") : i.kind === "code" ? `${compact(i.score)} stars` : i.kind === "discussion" && i.score ? `${compact(i.score)} points` : i.seconds ? `${Math.max(1, Math.round(i.seconds / 60))} min` : "";
  return [i.kind === "video" ? "" : i.source, i.by, n, i.at ? ago(i.at) : i.picked ? `chosen ${ago(i.picked)}` : ""].filter(Boolean).map(esc).join(" · ");
}
function face(i) {
  return i.kind === "video"
    ? `<button class="shot" data-play="${esc(i.id.slice(3))}" aria-label="Play ${esc(i.title)}"><img src="${esc(i.thumb)}" alt="" loading="lazy"><span class="play"><svg viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0l10 6-10 6z"/></svg></span></button><h3 class="t">${esc(i.title)}</h3>`
    : `<a class="sheet-read" data-out href="${esc(i.url)}" target="_blank" rel="noopener noreferrer"><h3 class="t">${esc(i.title)}</h3>${i.text ? `<p>${esc(i.text)}</p>` : ""}</a>`;
}
function card({ item: i, why }) {
  const t = esc(i.title), liked = (current.lessons || []).some((l) => l.d > 0 && !l.x && l.k.startsWith(`${i.id}|`)), canSend = current.temp ? inUse().length : inUse().length > 1;
  return `<article class="item" data-id="${esc(i.id)}">${face(i)}<p class="by">${meta(i)}</p>${why.length ? `<p class="why">${esc(why.join(", and "))}</p>` : ""}
  <div class="acts">${canSend ? `<button class="act send" data-send aria-label="Send to another feed: ${t}">Send to…</button>` : ""}<button class="act${liked ? " on" : ""}" data-up aria-pressed="${liked}" aria-label="More like this: ${t}">More</button><button class="act" data-down aria-label="Not here: ${t}">Not here</button><button class="act" data-known aria-label="I know this one: ${t}">Known</button>${current.yt && i.kind === "video" ? `<button class="act" data-native="${esc(i.id.slice(3))}" aria-label="Watch on YouTube as ${esc(current.yt.name)}: ${t}">As ${esc(current.yt.name)} ↗</button>` : ""}</div></article>`;
}
// ---------- growing ----------
const keptHere = (f) => f.liked.filter((l) => isLiked(f, l.item.id)).map((l) => l.item.title);
/** Offered after three things kept since it was last offered. A feed with four directions is two feeds. */
const couldGrow = (f) => !f.temp && kind === "all" && f.paths.length < 4 && keptHere(f).length >= (f.grown || 0) + 3;
const growCard = (f) => `<div class="grow"><p><b>You kept ${keptHere(f).length} things here.</b> This feed can follow where they lead.</p><div class="row"><button class="big" data-grow>See where</button><button class="line" data-grow-no>Not now</button></div><p class="lead">Sends what this feed is for, where it already looks and the titles you kept to our server, once, to ask. They are not stored.</p></div>`;
async function growDialog(f) {
  const d = dialog(`Where ${f.name} could go`, `<p class="lead">From what you kept here. Each one you add is looked for as well, in this feed only.</p><div class="who" data-next><p class="lead">Thinking…</p></div>`, paint(f)), box = d.querySelector("[data-next]");
  const settle = () => edit(f, () => { f.grown = keptHere(f).length; }, true);
  try {
    const r = await fetch("/api/discover/next", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: f.query, kept: keptHere(f).slice(0, 12), has: f.paths.map((p) => p.label) }) }); if (!r.ok) throw 0;
    const { next } = await r.json(); settle(); document.getElementById("ask").innerHTML = "";
    box.innerHTML = next.map((p, n) => `<div><span><b>${esc(p.label)}</b><small>${esc(p.wish)}</small></span><button class="line" data-n="${n}" aria-label="Add ${esc(p.label)}">Add</button></div>`).join("");
    box.onclick = (e) => { const b = e.target.closest("[data-n]"); if (!b) return; const p = next[+b.dataset.n]; b.disabled = true; b.textContent = "Added";
      if (!edit(f, () => { if (f.paths.length < 4 && !f.paths.some((x) => x.q === p.wish)) f.paths.push({ q: p.wish, label: p.label }); })) return gone(); reached("steered"); d.dataset.changed = 1; };
  } catch { box.innerHTML = `<p class="lead">No answer just now. Your feed is as it was.</p>`; }
  d.addEventListener("close", () => { if (d.dataset.changed && current === f) { feedView(f); afterwards(`${f.name} looks there too now`); } });
}
function drawSeen(f, box) {
  const once = new Set(), rows = f.log.filter((l) => !once.has(l.item.id) && once.add(l.item.id));
  box.innerHTML = rows.slice(0, shown).map(({ item: i, did, at }) => { itemsNow.set(i.id, i); return `<article class="item" data-id="${esc(i.id)}" data-seen="1">${face(i)}<p class="by">${esc(did)} ${ago(new Date(at).toISOString())}${meta(i) ? ` · ${meta(i)}` : ""}</p><div class="acts"><button class="act" data-back aria-label="Put back in the feed: ${esc(i.title)}">Put back</button></div></article>`; }).join("");
  document.getElementById("foot").innerHTML = rows.length > shown ? `<button class="line" data-more>Show more</button>` : rows.length ? "" : `<p class="msg"><b>Nothing yet.</b> What you play, open or put aside in ${esc(f.name)} is listed here, for you only.</p>`;
}

// ---------- choosing for others ----------
const isLiked = (f, id) => (f.lessons || []).some((l) => l.d > 0 && !l.x && l.k.startsWith(`${id}|`));
/** Only what its owner said More to can be offered for a page. What was played or skipped never is. */
const candidatesToPublish = (f) => f.liked.filter((l) => l.item.kind === "video" && (isLiked(f, l.item.id) || f.pub?.picks.includes(l.item.id))).map((l) => l.item);
function publishable(f) { return !!f.pub || candidatesToPublish(f).length > 0; }
const showPublish = () => { const b = app.querySelector("[data-publish]"); if (b && current) { b.hidden = !!current.temp; b.textContent = current.pub ? "Published" : "Publish"; } };
function publishDialog(f) {
  if (!publishable(f)) return void dialog(`A page about ${f.name}`, `<p class="lead">Press More on the videos you would show somebody. Then come back here, tick the ones you want, and you get a page others can follow.</p>`, paint(f));
  const link = () => (f.pub ? `${location.origin}/c/${f.pub.id}` : ""), rows = candidatesToPublish(f), was = new Set(f.pub?.picks || []);
  const d = dialog(f.pub ? "Your public page" : `Make a page about ${f.name}?`, `<p class="lead">Tick what you want to show. Anyone with the link will see the page. People can follow what you choose or copy how this feed chooses: its dials, channels, sources, search phrase and the words you asked for or banned. Nothing else leaves this browser.</p>
  <div class="picks">${rows.map((i) => `<label class="pickrow"><input type="checkbox" data-pick value="${esc(i.id)}" ${was.has(i.id) ? "checked" : ""}><img src="${esc(i.thumb.replace("hqdefault", "mqdefault"))}" alt=""><span>${esc(i.title)}</span></label>`).join("")}</div>
  <label class="field">Your name on the page<input name="curator" maxlength="40" autocomplete="nickname" placeholder="Somebody" value="${esc(f.pub?.curator || lastName())}"></label>
  <div class="row"><button class="big" data-publish-go></button></div><p class="err" role="alert"></p>
  <div class="sec" data-live ${f.pub ? "" : "hidden"}><h4>Your page is public. Anyone with this link can see it</h4><div class="row"><input data-public-link readonly aria-label="Link to your page" value="${esc(link())}"><button class="line" data-copy-link>Copy</button></div><div class="row" style="margin-top:10px"><a class="line" data-visit target="_blank" rel="noopener" href="${esc(link())}">See it</a><button class="line bad" data-unpublish>Take it down</button></div></div>`, paint(f));
  const go = d.querySelector("[data-publish-go]"), er = d.querySelector(".err"), ticked = () => [...d.querySelectorAll("[data-pick]:checked")].map((x) => x.value), name = d.querySelector("[name=curator]");
  const label = () => { const n = ticked().length; go.disabled = !n; go.textContent = !n ? "Tick at least one" : f.pub ? `Update the page (${n})` : `Publish ${n} ${n === 1 ? "video" : "videos"}`; }; label();
  d.addEventListener("change", label);
  go.onclick = async () => {
    const picks = ticked(), curator = name.value.trim(); go.disabled = true; er.textContent = "";
    try {
      const r = await fetch(`/api/public${f.pub ? `/${f.pub.id}` : ""}`, { method: f.pub ? "PUT" : "POST", headers: { "content-type": "application/json", ...(f.pub ? { "x-secret": f.pub.secret } : {}) }, body: JSON.stringify({ feed: portable(f), curator, picks }) }), j = await r.json().catch(() => ({}));
      if (r.status === 410) { edit(f, () => { f.pub = null; }); throw new Error("That page was taken down. Publish again to make a new one."); }
      if (!r.ok) throw new Error(j.error || "That did not work. Nothing was changed.");
      const first = !f.pub; try { localStorage.setItem("tuned.name", curator); } catch { /* asked again next time */ }
      edit(f, () => { f.pub = { id: j.id, secret: j.secret || f.pub.secret, curator: j.curator ?? curator, picks: j.picks }; }); reached("published");
      d.querySelector("[data-live]").hidden = false; d.querySelector("[data-public-link]").value = link(); d.querySelector("[data-visit]").href = link(); showPublish(); label(); d.querySelector("h3").textContent = "Your public page";
      if (j.curator !== undefined) { name.value = j.curator; if (curator && !j.curator) er.textContent = "A page cannot carry a web address or the name of a company, so yours has no name for now."; }
      if (!first) toast("Your page is up to date"); else d.querySelector("[data-live]").scrollIntoView({ block: "nearest" });
    } catch (x) { er.textContent = x.message === "Failed to fetch" ? "Tuned could not be reached. Nothing was changed." : x.message; label(); }
  };
  if (f.pub) fetch(`/api/public/${f.pub.id}`).then((r) => (r.status === 410 ? r.json() : null)).then((j) => { if (j?.error === "held") er.textContent = "People reported this page, so nobody can see it until Tuned has looked at it."; }).catch(() => {});
  d.querySelector("[data-copy-link]").onclick = (e) => copy(link(), e.target);
  d.querySelector("[data-public-link]").onfocus = (e) => e.target.select();
  const down = d.querySelector("[data-unpublish]"); down.onclick = async () => {
    if (!f.pub) return; if (!down.dataset.sure) { down.dataset.sure = 1; down.textContent = "Take it down for everybody?"; return; }
    try { await unpublish(f); edit(f, () => { f.pub = null; }); showPublish(); d.close(); toast("Your page is gone. Whoever copied the feed keeps their copy."); } catch { er.textContent = "It could not be taken down just now. Try again."; }
  };
}
async function unpublish(f) { const r = await fetch(`/api/public/${f.pub.id}`, { method: "DELETE", headers: { "x-secret": f.pub.secret } }); if (!r.ok && r.status !== 404) throw new Error(r.status); }
const lastName = () => { try { return localStorage.getItem("tuned.name") || ""; } catch { return ""; } };

// ---------- using what others chose ----------
/** Pressed on a public page, carried here in this tab only: a link by itself can never change anybody's feeds. */
function takeAlong() { let t = null; try { t = JSON.parse(sessionStorage.getItem("tuned.take")); sessionStorage.removeItem("tuned.take"); } catch { /* nothing */ } if (t?.copy) return copyFeed(String(t.copy)); if (t?.ref) return followDialog({ ref: String(t.ref), name: String(t.name || t.ref).slice(0, 80), about: String(t.about || "").slice(0, 60) }); }
async function copyFeed(id) {
  let j; try { const r = await fetch(`/api/public/${encodeURIComponent(id)}`); if (!r.ok) throw new Error(r.status); j = await r.json(); } catch { return toast("That feed could not be copied just now."); }
  const f = store.cleanFeed({ ...j.feed, id: uid(), made: Date.now() }); if (!f) return toast("That page does not hold a feed.");
  // Beside a feed of the same name, a copy that looks the same cannot be told apart.
  if (state.feeds.some((x) => same(x.name, f.name))) f.name = `${f.name.slice(0, 40)}${j.curator ? ` by ${j.curator}` : " 2"}`.slice(0, 60); if (state.feeds.some((x) => x.color === f.color)) f.color = nextColor();
  store.add(f); warnIfBlocked(); reached("copied"); open(f.id); afterwards(`${f.name} is yours now. It learns only from you.`);
}
/** Said once the feed is open: opening one clears whatever was being said. */
const afterwards = (m) => setTimeout(() => toast(m), 400);
function follow(f, p) {
  if (f.people.length >= 12) return toast("Twelve people per feed for now. Remove one in Algorithm first.");
  if (!edit(f, () => { if (!f.people.some((x) => x.ref === p.ref)) f.people = [...f.people, { ref: p.ref, name: p.name }]; })) return gone();
  reached("followed"); if (current === f) feedView(f); else open(f.id); afterwards(`You follow ${p.name} in ${f.name}`);
}
function followDialog(p) {
  const fresh = p.about || "", there = state.feeds.find((f) => same(f.name, fresh)), start = (n) => { const f = make(n); store.add(f); warnIfBlocked(); follow(f, p); };
  if (!state.feeds.length && fresh) return start(fresh);
  const d = dialog(`Where should ${p.name}’s picks go?`, `<p class="lead">They join that feed when they are about its interest. It still learns only from you.</p><div class="targets">${inUse().sort((a, b) => (b === there) - (a === there) || b.last - a.last).map((f) => `<button data-into="${f.id}" style="${paint(f)}">${esc(f.name)}</button>`).join("")}</div>
  ${there ? "" : `<form class="row" style="margin-top:14px"><input name="n" maxlength="60" required value="${esc(fresh)}" placeholder="A new interest" aria-label="A new feed for it"><button class="big">New feed</button></form>`}`);
  d.querySelectorAll("[data-into]").forEach((b) => { b.onclick = () => { const f = byId(b.dataset.into); d.close(); if (f) follow(f, p); }; });
  const form = d.querySelector("form"); if (form) form.onsubmit = (e) => { e.preventDefault(); const n = form.n.value.trim(); if (!n) return; const old = state.feeds.find((f) => same(f.name, n)); d.close(); old ? follow(old, p) : start(n); };
}
async function findPerson(raw) {
  const r = await fetch(`/api/people?ref=${encodeURIComponent(raw)}`).catch(() => { throw new Error("Tuned could not be reached. Check the connection and try again."); }), j = await r.json().catch(() => ({}));
  if (!r.ok || !j.from?.length) throw new Error(j.error || "There is no public Tuned feed by that name."); return { ref: j.from[0].ref, name: j.from[0].name, about: j.from[0].about };
}
/** Somewhere to look: who chose something lately, and a place for a link somebody sent. */
async function peopleDialog() {
  const d = dialog("Follow others", `<p class="lead">What they choose goes into the feed you say, when it is about that interest. Your feed still learns only from you.</p><div class="who" data-who><p class="lead">Looking…</p></div>
  <form class="row" style="margin-top:14px"><input name="u" placeholder="A link to somebody’s page" aria-label="A link to a Tuned page, or a name like @sportstech" autocapitalize="off"><button class="big">Follow</button></form><p class="err" role="alert"></p><p class="lead"><a href="/reading">See what they are reading</a></p>`);
  const er = d.querySelector(".err"), go = (p) => { d.close(); followDialog(p); };
  d.querySelector("form").onsubmit = async (e) => { e.preventDefault(); const u = e.target.u.value.trim(); if (!u) return; er.textContent = ""; try { go(await findPerson(u)); } catch (x) { er.textContent = x.message; } };
  let list = null; try { const r = await fetch("/api/people/list"); if (r.ok) list = (await r.json()).people; } catch { /* said below */ }
  const box = d.querySelector("[data-who]");
  box.innerHTML = list?.length ? list.map((p, n) => `<div><span><b>${esc(p.name)}</b><small>${p.kind === "agent" ? "AI agent" : "Person"}${p.about ? ` · ${esc(p.about)}` : ""} · ${p.site ? `at ${esc(p.site)}, not on Tuned` : `last chose something ${ago(p.latest)}`}</small></span><button class="line" data-n="${n}" aria-label="Follow ${esc(p.name)}">Follow</button></div>`).join("") : `<p class="lead">${list ? "Nobody has chosen anything lately. A link somebody sends you works here." : "The list did not load. A link still works."}</p>`;
  box.onclick = (e) => { const b = e.target.closest("[data-n]"); if (b) go(list[+b.dataset.n]); };
}

// ---------- telling a feed something ----------
/** Somebody who came for one interest may never see the wall, where keeping feeds is offered. */
let told = false;
function tellOnce(a) { if (told || store.isKept() || current.temp) return; told = true; const t = document.createElement("template"); t.innerHTML = keepNote(); a.append(t.content.firstElementChild); }
// ---------- learning from what somebody stays with ----------
// Only where they said so, only into the feed they watched it in, and only what they really watched: the player says how far it got. Opening something
// says nothing, and leaving early says nothing either.
const PLAYER = "https://www.youtube-nocookie.com"; let watch = null;
const WATCHED = 0.5;
function stayWith(a, item, f) {
  if (f.temp) return; const frame = a.querySelector("iframe"), w = watch = { a, item, f: f.id, frame, at: 0, when: Date.now(), secs: new Set(), len: item.seconds || 0, done: false, off: false, state: -1 };
  const hello = () => frame.contentWindow?.postMessage('{"event":"listening","id":1,"channel":"widget"}', PLAYER);
  frame.addEventListener("load", () => { hello(); setTimeout(hello, 1200); });
  if (f.auto === 1) learning(w, `Watch ${item.seconds > 1200 ? "ten minutes" : "half"} of it and ${esc(f.name)} learns from it.`, `<button class="inl" data-w="off">Not from this one</button>`);
}
function learning(w, words, buttons = "") { let p = w.a.querySelector(".learn"); if (!p) { p = document.createElement("p"); p.className = "learn"; p.setAttribute("role", "status"); (w.a.querySelector(".shot") || w.a.lastElementChild).after(p); } p.innerHTML = `${words} ${buttons}`; p.onclick = (e) => { const b = e.target.closest("[data-w]"); if (b) { e.stopPropagation(); answer(w, b.dataset.w); } }; }
addEventListener("message", (e) => {
  const w = watch; if (!w || e.origin !== PLAYER || e.source !== w.frame.contentWindow) return;
  let i; try { i = JSON.parse(e.data).info; } catch { return; } if (!i || typeof i !== "object") return;
  if (i.duration > 0) w.len = i.duration;
  // Which seconds went by while it played. Jumping ahead is not watching, and the same minute twice is one minute.
  if (Number.isFinite(i.currentTime)) { const d = i.currentTime - w.at; const real = (Date.now() - w.when) / 1000; w.when = Date.now(); if (d > 0 && d < 3 && d < real * 2.2 + 0.5) for (let t = Math.floor(w.at); t < i.currentTime; t++) w.secs.add(t); w.at = i.currentTime; }
  if (!w.done && w.len > 0 && w.secs.size >= Math.min(w.len / 2, 600)) { w.done = true; stayed(w); }
});
const askedNow = new Set();
const AWAY = "The titles of what you watched here go to our server to find more like them, and are not kept there.";
function stayed(w) {
  const f = byId(w.f); if (!f || w.off) return;
  if (f.auto === 1) return takeIn(w, f);
  // Asked when there is something to learn from and never before, once a visit for a feed. No is for good.
  if (f.auto || askedNow.has(f.id) || watchRule() === "no") return; askedNow.add(f.id);
  learning(w, `You stayed with this. Should ${f.open ? esc(f.name) : "your feeds"} learn from what you watch? ${f.open ? AWAY : "Each one only from what you watch in it, new ones too."} You can take it back.`, `<span class="row wrapped">${f.open ? "" : `<button class="line" data-w="all">Yes, in every feed</button>`}<button class="line" data-w="here">${f.open ? "Yes" : `Only in ${esc(f.name)}`}</button><button class="line" data-w="no">No</button></span>`);
}
/** Lessons are taken back by being marked, and a mark always wins between two devices. So what is wanted again is taught again. */
const relive = (f, ls) => { const at = Date.now(); f.lessons = [...f.lessons, ...ls.map((l, n) => { const { x, ...y } = l; return { ...y, k: `${l.k.slice(0, l.k.lastIndexOf("|"))}|${at + n}` }; })]; relearn(f); };
/** The history stops saying so, and what was only ever watched on YouTube leaves it. */
const quietly = (f, ls) => { const ids = new Set(ls.filter((l) => l.a).map((l) => l.k.split("|")[0])); f.log = f.log.flatMap((l) => (!ids.has(l.item.id) ? [l] : l.did === "Watched on YouTube" ? (release(f, l.item.id), []) : [l.did === "Stayed with" ? { ...l, did: "Played" } : l])); };
/** Directions that came from nothing but videos since taken back go with them. */
const prune = (f) => { const ids = new Set(kept(f).map((l) => l.k.split("|")[0])); f.paths = f.paths.filter((p) => !p.grew || (p.of || []).some((id) => ids.has(id))); if (f.open && !f.paths.length) f.paths = seeds(5); };
/** Put back what one action took out, and leave alone what has come since. */
const regain = (f, was) => { const gone = was.filter((p) => !f.paths.some((x) => x.q === p.q)); f.paths = [...f.paths.filter((p) => !p.seed || f.paths.length + gone.length <= 7 || caught(f, p)), ...gone].slice(0, 7); };
const refresh = (f, from) => { if (current !== f) return; const s = app.querySelector(".status"); if (s && f.open) s.innerHTML = grownInto(f); load(f).then((d) => { if (current === f && data) { data = d; draw(from); } }).catch(() => {}); };
function answer(w, what) {
  const f = byId(w.f); if (!f) return gone();
  if (what === "off") { w.off = true; learning(w, `${esc(f.name)} takes nothing from this one.`); }
  else if (what === "forget") { edit(f, () => { const ls = kept(f).filter((l) => l.k.startsWith(`${w.item.id}|`)); unlearn(f, w.item, 1, true); quietly(f, ls); prune(f); }); learning(w, "Forgotten."); refresh(f, place(w.a) + 1); }
  else if (what === "no") { if (f.open) edit(f, () => { f.auto = -1; }); else watchRule("no"); learning(w, `Then ${esc(f.name)} learns nothing from it.${f.open ? "" : " You will not be asked again."} Algorithm has a switch for each feed.`); }
  else {
    // A feed without a subject sends titles out, which was not what this question was about. It asks for itself.
    if (what === "all") { watchRule("all"); for (const x of state.feeds) if (!x.auto && !x.open) edit(x, () => { x.auto = 1; }, true); } else edit(f, () => { f.auto = 1; });
    reached("watch_yes"); takeIn(w, f);
  }
  const l = w.a.querySelector(".learn"); if (l && !l.contains(document.activeElement)) { l.tabIndex = -1; (l.querySelector("button") || l).focus({ preventScroll: true }); }
}
function takeIn(w, f) {
  const again = kept(f).some((l) => l.k.startsWith(`${w.item.id}|`));
  if (!again && !edit(f, () => {
    learn(f, w.item, WATCHED, Date.now(), true); note(f, w.item, "Stayed with");
    if (!f.open) return;
    // In a feed without a subject, whoever made it is somebody to hear more from.
    const c = f.paths.flatMap((x) => x.channels || []).find((x) => x.name === w.item.by); Object.assign(f.lessons.at(-1), { i: w.item.title, ...(w.item.path ? { p: w.item.path } : {}), ...(c ? { c: { id: c.id, name: c.name } } : {}) });
  })) return gone();
  const moved = current === f && !again ? draw(place(w.a) + 1) : 0;
  learning(w, again ? `${esc(f.name)} had learned from this already.` : `${esc(f.name)} learned from this.${moved ? ` ${moved} moved up below.` : ""}`, `<button class="inl" data-w="forget">Forget it</button>`);
  if (f.open && !again) becomes(f);
}
// ---------- a feed without a subject ----------
/** What a feed without a subject begins with: things most people can sit down to. */
const WIDE = ["Space", "Ocean life", "Architecture", "Street food", "Cooking", "History", "Pottery", "Woodworking", "Trains", "Archaeology", "Wildlife", "Filmmaking", "Philosophy", "Jazz piano", "Off-grid living", "Japan", "Mushrooms", "Psychology", "Aviation", "Interior design", "Photography", "Animation", "Sailing", "Ancient Rome", "Paleontology", "Restoration", "Birds", "Geography", "Neuroscience", "Coffee", "Baking", "Painting", "Classical music", "Bushcraft", "Urban planning", "Tiny houses", "Chess"];
const seeds = (n, not = []) => { const pool = WIDE.filter((t) => !not.includes(t)), out = []; while (out.length < n && pool.length) { const [q] = pool.splice(0 | Math.random() * pool.length, 1); out.push({ q, label: q, seed: 1 }); } return out; };
function beginOpen(name) { const f = make(name); Object.assign(f, { query: "", open: 1, auto: 1, src: ["youtube"], channels: [], paths: seeds(5), dials: { credible: 50, fresh: 50, hard: 50, odd: 40, fun: 50 } }); store.add(f); warnIfBlocked(); reached("open_feed"); open(f.id); }
const grownInto = (f) => { const g = f.paths.filter((p) => p.grew || caught(f, p)); return g.length ? `Becoming ${g.map((p) => `<b>${esc(p.label)}</b>`).join(", ")}, from what you stayed with. <button class="inl" data-algo>Change</button>` : "A bit of everything to begin with. Stay with what you like, press Not here on what you do not, and it becomes yours."; };
/** After every third thing somebody stayed with, it looks where those three lead. Each title is sent once, whatever comes back, and nothing else with it. */
let asking = false;
async function becomes(f) {
  const unsent = () => kept(f).filter((l) => l.i && !f.told.includes(l.k.split("|")[0])); if (asking || !f.open || f.auto !== 1 || unsent().length < 3) return; asking = true;
  try {
    await store.sync().catch(() => {});
    const fresh = unsent().slice(-12); if (!f.open || f.auto !== 1 || fresh.length < 3) return;
    const keys = new Set(fresh.map((l) => l.k)), of = fresh.map((l) => l.k.split("|")[0]);
    if (!edit(f, () => { f.told = [...f.told, ...of].slice(-400); }, true)) return;
    const r = await fetch("/api/discover/next", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: "", kept: fresh.map((l) => l.i) }) }); if (!r.ok) return;
    const next = (await r.json()).next; let got = [], out = [];
    // Meanwhile it may have been switched off, given a subject, or told to forget what this came from.
    const ok = edit(f, () => {
      if (!f.open || f.auto !== 1 || kept(f).filter((l) => keys.has(l.k)).length < 3) return;
      got = next.filter((n) => !f.paths.some((p) => p.q === n.wish || same(p.label, n.label))).slice(0, 2); if (!got.length) return;
      const keep = [...f.paths]; for (const _ of got) { let i = keep.findIndex((p) => p.seed && !caught(f, p)); if (i < 0 && keep.length > 5) i = keep.length - 1; if (i >= 0) out.push(...keep.splice(i, 1)); }
      f.paths = [...got.map((n) => ({ q: n.wish, label: n.label, grew: 1, of })), ...keep];
    });
    if (!ok || !got.length) return;
    toast(`${f.name} now also looks for ${got.map((n) => n.label).join(" and ")}`, () => { edit(f, () => { const mine = new Set(got.map((n) => n.wish)); f.paths = f.paths.filter((p) => !mine.has(p.q)); regain(f, out); }); refresh(f, playing ? place(playing) + 1 : 0); });
    // Found while the video goes on, so that it is there when it ends.
    refresh(f, playing ? place(playing) + 1 : 0);
  } catch { /* three more, another time */ } finally { asking = false; }
}
/** Two of the same beginning turned down, and none watched: something else takes its place. */
function passOver(f, item) { const p = f.open && f.paths.find((x) => x.label === item.path && x.seed && !caught(f, x)); if (!p) return; edit(f, () => { const x = f.paths.find((y) => y.q === p.q); if (!x) return; x.no = (x.no || 0) + 1; if (x.no > 1) f.paths = [...f.paths.filter((y) => y !== x), ...seeds(1, f.paths.map((y) => y.q))]; }, true); if (!f.paths.some((x) => x.q === p.q)) load(f).then((d) => { if (current === f && data) { data = d; draw(6); } }).catch(() => {}); }

const note = (f, item, did) => { if (did === "Played" && f.log.some((l) => l.item.id === item.id && l.did === "Stayed with")) did = "Stayed with"; f.log = [{ item: { ...item, text: "" }, did, at: Date.now() }, ...f.log.filter((l) => l.item.id !== item.id)].slice(0, 300); };
/** Put something back as if it had not been touched: the lesson is withdrawn, not answered with its opposite. */
const release = (f, id, t = Date.now()) => { delete f.profile.done[id]; f.profile.back[id] = t; };
const putBack = (f, item, delta) => { if (delta) unlearn(f, item, delta); unlearn(f, item, 0); release(f, item.id); f.log = f.log.filter((l) => l.item.id !== item.id); };
const cardOf = (id) => [...list().children].find((a) => a.dataset.id === id);
const place = (a) => [...list().children].filter((x) => !x.matches(".gone,.fly")).indexOf(a);
/** Take a card away, close the gap from there down, and leave the keyboard on the next one. */
function takeAway(a, how) {
  const at = place(a), had = a.contains(document.activeElement);
  a.classList.add(how); a.inert = true; setTimeout(() => a.remove(), calm.matches ? 0 : how === "fly" ? 520 : 300);
  if (playing === a) playing = null;
  draw(at);
  const left = [...list().children].filter((x) => !x.matches(".gone,.fly"));
  if (had) (left[at] || left.at(-1))?.querySelector("button,a")?.focus({ preventScroll: true });
  return at;
}
function restoreCard(f, item, at) {
  if (current !== f || kind === "seen" || !data) return;
  itemsNow.set(item.id, item); draw(at);
  if (!cardOf(item.id)) { const t = document.createElement("template"); t.innerHTML = card({ item, why: [] }); list().insertBefore(t.content.firstElementChild, list().children[at] || null); }
  else if (place(cardOf(item.id)) !== at && cardOf(item.id) !== playing) list().insertBefore(cardOf(item.id), list().children[at] || null);
  cardOf(item.id)?.querySelector("button,a")?.focus({ preventScroll: true });
}
function putAside(a, item, did, delta) {
  const f = current;
  let basic = false; const had = kept(f).filter((l) => l.k.startsWith(`${item.id}|`)), was = f.log.find((l) => l.item.id === item.id); let lost = [];
  if (!edit(f, () => { if (delta < 0) { unlearn(f, item, 1, true); const all = f.paths; prune(f); lost = all.filter((p) => !f.paths.includes(p)); } if (delta) learn(f, item, delta); else basic = knew(f, item); f.profile.done[item.id] = Date.now(); note(f, item, did); })) return gone();
  const at = takeAway(a, "gone"); if (delta < 0) passOver(f, item);
  if (delta || basic) reached("steered");
  toast(delta ? `${f.name} shows less like it` : basic ? "Noted. Fewer beginner pieces here" : "Put under Seen", () => { edit(f, () => { putBack(f, item, delta); if (delta < 0 && had.length) relive(f, had); if (was) f.log = [{ ...was, at: Date.now() + 1 }, ...f.log]; regain(f, lost); }); restoreCard(f, item, at); });
}
const gone = () => { toast("That feed was deleted in another tab."); location.hash = ""; };

// ---------- dialogs ----------
function dialog(title, html, style = "") {
  const back = document.activeElement, d = document.createElement("dialog"); d.style.cssText = style; d.setAttribute("aria-labelledby", "dt");
  d.innerHTML = `<div class="dhead"><h3 id="dt" tabindex="-1">${esc(title)}</h3><button class="x" aria-label="Close">×</button></div>${html}`; document.body.append(d);
  d.addEventListener("close", () => { const t = document.getElementById("toast"); if (d.contains(t)) document.body.append(t); d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); });
  d.addEventListener("click", (e) => { if (e.target === d || e.target.closest(".x")) d.close(); });
  d.showModal(); (d.querySelector("[autofocus]") || d.querySelector("h3")).focus(); return d;
}

function sendDialog(a, item) {
  const from = current, to = others();
  const d = dialog("Where does this belong?", `<p class="lead">${esc(from.name)} forgets it. The feed you pick puts it first and learns from it.</p>${to.length > 8 ? `<input class="find" type="search" placeholder="Find an interest" aria-label="Find an interest">` : ""}<div class="targets">${to.map((f) => `<button data-to="${f.id}" style="${paint(f)}">${esc(f.name)}</button>`).join("")}</div>`);
  const fi = d.querySelector(".find"); if (fi) fi.oninput = () => d.querySelectorAll("[data-to]").forEach((b) => { b.hidden = !b.textContent.toLowerCase().includes(fi.value.toLowerCase()); });
  d.querySelectorAll("[data-to]").forEach((b) => { b.onclick = () => {
    const target = byId(b.dataset.to); if (!target) return d.close();
    const box = b.getBoundingClientRect(), r = a.getBoundingClientRect(), before = target.sent.find((x) => x.id === item.id);
    edit(target, () => { const now = Date.now(); release(target, item.id, now); target.log = target.log.filter((l) => l.item.id !== item.id); target.sent = [{ ...item, fit: undefined, via: undefined, sent: from.name, sentAt: now + 1 }, ...target.sent.filter((x) => x.id !== item.id)].slice(0, 50); learn(target, item, 1); });
    edit(from, () => { from.sent = from.sent.filter((x) => x.id !== item.id); from.profile.done[item.id] = Date.now(); note(from, item, `Sent to ${target.name}`); });
    reached("steered"); d.close();
    a.style.transform = `translate(${box.x - r.x}px,${box.y - r.y}px) scale(.12)`; const at = takeAway(a, "fly");
    toast(`Sent to ${target.name}`, () => { edit(target, () => { unlearn(target, item, 1); target.sent = target.sent.filter((x) => x.id !== item.id); release(target, item.id, Date.now() + 2); if (before) target.sent.push({ ...before, sentAt: Date.now() + 3 }); }); edit(from, () => putBack(from, item, 0)); restoreCard(from, item, at); });
  }; });
}

/** Order, and a place for what somebody is not into just now. Archived is not deleted: everything it learned is there when it comes back. */
function arrangeDialog() {
  const d = dialog("Arrange your feeds", `<ul class="ids arr"></ul><div data-away></div>`), ul = d.querySelector("ul"), box = d.querySelector("[data-away]");
  const row = (f, buttons) => `<li style="${paint(f)}" data-id="${f.id}"><span class="nm1"><i aria-hidden="true"></i><b>${esc(f.name)}</b></span>${buttons}</li>`;
  const draw = () => { const l = inUse(), away = state.feeds.filter((f) => f.away);
    ul.innerHTML = l.map((f, n) => row(f, `<button class="line" data-m="top" ${n ? "" : "disabled"} aria-label="${esc(f.name)} to the top">Top</button><button class="line" data-m="up" ${n ? "" : "disabled"} aria-label="${esc(f.name)} up">↑</button><button class="line" data-m="down" ${n < l.length - 1 ? "" : "disabled"} aria-label="${esc(f.name)} down">↓</button><button class="line" data-m="away" aria-label="Archive ${esc(f.name)}">Archive</button>`)).join("");
    box.innerHTML = away.length ? `<div class="sec"><h4>Archived</h4><ul class="ids arr">${away.map((f) => row(f, `<button class="line" data-m="back" aria-label="Bring back ${esc(f.name)}">Bring back</button>`)).join("")}</ul></div>` : ""; };
  const order = (l) => edit(null, () => l.forEach((f, n) => { if (f.pos !== n + 1) { f.pos = n + 1; f.set.pos = Date.now(); } }));
  draw();
  d.addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (!b) return; const f = byId(b.closest("li").dataset.id), m = b.dataset.m; if (!f) return draw(); const l = inUse(), i = l.indexOf(f);
    if (m === "away" || m === "back") edit(f, () => { f.away = m === "away" ? 1 : 0; }); else { l.splice(i, 1); l.splice(m === "top" ? 0 : m === "up" ? i - 1 : i + 1, 0, f); order(l); }
    draw(); const at = d.querySelector(`li[data-id="${f.id}"]`); (at?.querySelector(`[data-m="${m}"]:not(:disabled)`) || at?.querySelector("button:not(:disabled)"))?.focus(); });
  d.addEventListener("close", () => { if (!current) wall(); });
}
/** A feed can begin as nothing but a name. That it learns from watching is the whole point of it, so that is agreed to here, in words, before it starts. */
/** For a video somebody sent. On a phone the link is on the clipboard, so one press is enough when the browser lets it be read. */
function linkDialog() {
  const d = dialog("Watch a link", `<p class="lead">It plays here on its own. No feed of yours learns from it, and it is not opened in any of your YouTube channels.</p><form><label class="field">YouTube link<input name="u" type="url" inputmode="url" required autocomplete="off" placeholder="https://youtu.be/…"></label><p class="err" role="alert"></p><div class="row wrapped"><button class="big">Watch</button>${navigator.clipboard?.readText ? `<button type="button" class="line" data-paste>Paste and watch</button>` : ""}</div></form>`);
  const i = d.querySelector("input"), er = d.querySelector(".err"), go = () => { if (!tube.linked(i.value)) er.textContent = "That is not a link to one YouTube video."; else alone(i.value); };
  d.querySelector("form").noValidate = true; d.querySelector("form").onsubmit = (e) => { e.preventDefault(); go(); }; i.onpaste = () => setTimeout(() => tube.linked(i.value) && alone(i.value)); i.focus();
  const b = d.querySelector("[data-paste]"); if (b) b.onclick = async () => { try { i.value = (await navigator.clipboard.readText()).trim().slice(0, 300); } catch { er.textContent = "The browser did not allow that. Paste it into the field yourself."; return i.focus(); } go(); };
}
function emptyDialog() {
  let n = "Late night"; for (let i = 2; state.feeds.some((f) => same(f.name, n)); i++) n = `Late night ${i}`;
  const d = dialog("A feed that finds itself", `<p class="lead">It begins with a bit of everything and becomes what you stay with. Nothing to describe.</p><form><label class="field">Call it anything<input name="n" maxlength="60" required value="${esc(n)}" autocomplete="off"></label><p class="lead">It learns from videos you watch half of, or ten minutes of a long one. ${AWAY} You can pause this, or take back any of it.</p><button class="big">Start, and learn from what I watch</button></form>`);
  const i = d.querySelector("input"); i.focus(); i.select(); d.querySelector("form").onsubmit = (e) => { e.preventDefault(); const v = e.target.n.value.trim(); if (!v) return; d.close(); beginOpen(v); };
}
function newDialog() {
  const left = TOPICS.filter((t) => !state.feeds.some((f) => same(f.name, t))), some = STARTERS.map((s) => s.name).filter((n) => !state.feeds.some((f) => same(f.name, n))).slice(0, 8); for (const n of some) { const i = left.findIndex((t) => same(t, n)); if (i >= 0) left.splice(i, 1); }
  while (some.length < 12 && left.length) some.push(left.splice(Math.floor(Math.random() * left.length), 1)[0]);
  const d = dialog("New interest", `<p class="lead">As narrow as you like. “Carburetors” beats “cars”.</p>
  <form><div class="row"><input name="n" maxlength="200" required autofocus autocomplete="off" list="topics" enterkeyhint="go" placeholder="In your own words" aria-label="What should this feed bring you?"><button class="big">Create</button></div></form>${suggestions}
  <div class="sec"><h4>No subject in mind?</h4><button class="line" data-empty>Start empty and let it find out</button></div>
  ${some.length ? `<div class="sec"><h4>Or go somewhere new</h4><div class="chips">${some.map((s) => `<button class="chip" data-s="${esc(s)}">${esc(s)}</button>`).join("")}</div></div>` : ""}`);
  const start = (n, own) => { const old = state.feeds.find((f) => same(f.name, n)); d.close(); if (old) return open(old.id); const f = own ? typed(make(n)) : make(n); store.add(f); warnIfBlocked(); open(f.id); };
  d.querySelector("[data-empty]").onclick = () => { d.close(); emptyDialog(); };
  d.querySelectorAll("[data-s]").forEach((b) => { b.onclick = () => start(b.dataset.s); });
  d.querySelector("form").onsubmit = (e) => { e.preventDefault(); const n = e.target.n.value.trim(); if (!n || alone(n)) return; reached("typed"); start(n, true); };
}

async function addChannel(f, u) {
  if (f.channels.length >= 12) throw new Error("Twelve channels per feed for now. Remove one first.");
  const r = await fetch(`/api/discover/channel?u=${encodeURIComponent(u)}`).catch(() => { throw new Error("Tuned could not be reached. Check the connection and try again."); }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "That did not work.");
  if (!f.channels.some((c) => c.id === j.id)) f.channels.push(j);
  if (!f.src.includes("youtube")) f.src.push("youtube");
  return j.name;
}
/** Left open, it is open the next time: somebody is trying things. */
let drawer = false;
function algoDialog(f) {
  // A draft: another tab may change the feed while this is open, and closing applies only what was changed here.
  const pick = (x) => ({ auto: x.auto,  name: x.name, query: x.query, more: x.more, less: x.less, dials: { ...x.dials }, src: [...x.src], channels: x.channels.map((c) => ({ ...c })), paths: x.paths.map((p) => ({ ...p })), people: x.people.map((p) => ({ ...p })) }), was = pick(f), now = pick(f), forget = [];
  const chips = (o, of) => Object.entries(o).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 40).map(([t, w]) => `<button class="chip ${w < 0 ? "minus" : ""}" data-forget="${of}" data-key="${esc(t)}" aria-label="Forget ${esc(t)}, which you want ${w < 0 ? "less" : "more"} of">${w < 0 ? "−" : "+"} ${esc(t)}</button>`).join("");
  const n = f.profile.basics, learned = (n ? `<button class="chip" data-forget="basics" data-key="basics" aria-label="Forget that you know the basics here">You know the basics${n < 3 ? `, ${n} of 3 sure` : ""}</button>` : "") + chips(f.profile.by, "by") + chips(f.profile.terms, "terms");
  // The drawer says what is in it and what is set there, so a closed one never hides why a feed behaves as it does.
  const count = (k, one, many) => (k ? `${k} ${k > 1 ? many : one}` : ""), inside = () => `Newer, harder, more surprising; sources, sharing. ${[count(now.channels.length, "channel", "channels"), count(now.people.length, "person followed", "people followed"), count(now.paths.length, "direction", "directions"), now.more.trim() ? "words" : ""].filter(Boolean).join(", ")}`;
  const d = dialog(`How ${f.name} chooses`, `<p class="lead">All of it is yours to change.</p>
  <label class="field what">What it should bring you<textarea data-f="query" maxlength="200" rows="2" placeholder="The subject, the level, what to leave out">${esc(f.query)}</textarea></label>${meaning(f) ? `<p class="lead">Read as: ${said(f)}.</p>` : ""}
  <label class="field">Never show these words<input data-f="less" maxlength="200" value="${esc(f.less)}" placeholder="reaction, drama"></label>
  <div class="sec"><div class="swrow"><h4>Learn from what I watch</h4><button class="switch" role="switch" data-auto aria-checked="${f.auto === 1}" aria-label="Learn from what I watch"><i></i></button></div><p class="lead" data-auto-says></p>${f.yt?.key && tube.youtube().connected ? `<div class="swrow" style="margin-top:12px"><h4>Learn from YouTube itself, as ${esc(f.yt.name)}</h4><button class="switch" role="switch" data-ytl aria-checked="${f.ytl === f.yt.key}" aria-label="Learn from what I watch on YouTube as ${esc(f.yt.name)}"><i></i></button></div><p class="lead">From videos you watch half of there, or ten minutes of a long one, in that channel only, whatever the switch above says. The extension notes them on this computer until you open Tuned here.${f.open ? ` ${AWAY.replace("here", "there")}` : ""}</p>` : ""}${watchRule() === "all" ? `<p class="lead">New feeds learn from watching too. <button class="inl" data-a="norule">Stop that</button></p>` : ""}${kept(f).length ? `<button class="line" data-a="unwatch" style="margin-top:10px">Forget what it learned from watching</button>` : ""}</div>
  <div class="sec"><h4>What you taught it</h4>${learned ? `<p class="lead">Tap one to make this feed forget it.</p><div class="chips">${learned}</div>` : `<p class="lead">Nothing yet. More, Not here and Send to teach it. So does Known, on a beginner piece.</p>`}</div>
  ${f.lessons.some((l) => !l.x) ? `<button class="line" data-a="reset" style="margin-top:14px">Forget all it learned</button>` : ""}
  <details class="adv" ${drawer ? "open" : ""}><summary><span>Advanced<small>${inside()}</small></span></summary>
  ${DIALS.map(([k, n, lo, hi]) => `<label class="dial"><span>${n}</span><output>${f.dials[k]}%</output><input type="range" min="0" max="100" step="5" data-dial="${k}" value="${f.dials[k]}" style="--p:${f.dials[k]}%"><small>${esc(lo)}</small><small>${esc(hi)}</small></label>`).join("")}
  <div class="sec"><h4>YouTube channels</h4><div class="chips" id="chs"></div><form class="row" style="margin-top:10px"><input name="u" placeholder="Channel name or link" aria-label="Add a YouTube channel" autocapitalize="off"><button class="line">Add</button></form><p class="err" role="alert"></p></div>
  <div class="sec"><h4>People and agents</h4><p class="lead">What they choose arrives here when it is about ${esc(f.name)}, and is marked with who chose it.</p><div class="chips" id="ppl"></div><form class="row" data-person style="margin-top:10px"><input name="person" placeholder="@sportstech or a link to a Tuned page" aria-label="Follow a public Tuned feed" autocapitalize="off"><button class="line">Follow</button></form><p class="err" data-person-err role="alert"></p></div>
  ${f.paths.length ? `<div class="sec"><h4>Also looks for</h4><div class="chips">${f.paths.map((p) => `<button class="chip" data-path="${esc(p.q)}" aria-label="Stop looking for ${esc(p.label)}" title="${esc(p.q)}">${esc(p.label)} <span aria-hidden="true">×</span></button>`).join("")}</div></div>` : ""}
  <div class="sec"><h4>Sources</h4><div class="chips">${SRC.map(([k, n]) => `<button class="chip" data-src="${k}" aria-pressed="${f.src.includes(k)}">${n}</button>`).join("")}</div></div>
  <label class="field">More of these words<input data-f="more" maxlength="200" value="${esc(f.more)}" placeholder="beginner, interview"></label>
  <div class="sec"><h4>Share how it chooses</h4><p class="lead">A link gives somebody their own copy of these dials, words, sources and channels. What you watched and taught it stays with you${f.open ? ", but the subjects it grew into go along" : ""}.</p><div class="row"><button class="line" data-a="share">Copy algorithm link</button><button class="line" data-a="dup">Duplicate</button></div></div></details>
  <div class="sec"><label class="field">Name<input data-f="name" maxlength="60" value="${esc(f.name)}"></label><button class="line bad" data-a="del">Delete feed</button></div>`, paint(f));
  const says = () => { d.querySelector("[data-auto-says]").textContent = now.auto === 1 ? `On. From videos you watch half of here, or ten minutes of a long one, and only into ${f.name}.${f.open ? ` ${AWAY}` : ""}` : `Off. What you watch moves to Seen and changes nothing.${f.open ? ` On, it learns from videos you watch half of. ${AWAY}` : ""}`; }; says();
  const chs = () => { d.querySelector("#chs").innerHTML = now.channels.map((c) => `<button class="chip" data-ch="${c.id}" aria-label="Remove ${esc(c.name)}">${esc(c.name)} <span aria-hidden="true">×</span></button>`).join("") || (f.open ? "" : `<span class="lead">None. Without one this feed has no videos.</span>`); if (f.open && heard(f).length) d.querySelector("#chs").insertAdjacentHTML("beforeend", `<span class="lead">From watching it also hears from ${heard(f).map((c) => esc(c.name)).join(", ")}. Tap a name under What you taught it to stop that.</span>`); };
  const ppl = () => { d.querySelector("#ppl").innerHTML = now.people.map((p) => `<button class="chip" data-unfollow="${esc(p.ref)}" aria-label="Stop following ${esc(p.name)} here">${esc(p.name)} <span aria-hidden="true">×</span></button>`).join(""); };
  chs(); ppl();
  d.addEventListener("input", (e) => { const t = e.target;
    if (t.dataset.dial) { now.dials[t.dataset.dial] = +t.value; t.style.setProperty("--p", `${t.value}%`); t.parentElement.querySelector("output").textContent = `${t.value}%`; }
    if (t.dataset.f) now[t.dataset.f] = t.value; });
  const adv = d.querySelector(".adv"), told = () => { adv.querySelector("small").textContent = inside(); }; adv.addEventListener("toggle", () => { drawer = adv.open; });
  d.addEventListener("click", () => setTimeout(told)); d.addEventListener("input", told); d.addEventListener("submit", () => setTimeout(told, 1500));
  const apply = () => {
    if (now.query !== was.query && (tube.linked(now.query) || tube.isAddress(now.query))) { now.query = was.query; toast("A link cannot say what a feed should bring, so that was left as it was.", null, 6000); }
    const changed = JSON.stringify(now) !== JSON.stringify(was); if (!changed && !forget.length) return;
    const ok = edit(f, () => { for (const k of Object.keys(now)) if (JSON.stringify(now[k]) !== JSON.stringify(was[k])) f[k] = k === "name" ? now.name.trim() || f.name : now[k]; for (const [of, k] of forget) forgetWord(f, of, k); if (f.open && f.query.trim()) f.open = 0; else if (!f.open && !f.query.trim() && was.query.trim() && f.paths.length) { f.open = 1; f.auto = 0; } if (now.query !== was.query || !f.channels.length && was.channels.length) f.asked = now.channels.length ? f.asked : 0; });
    if (!ok) return gone();
    reached("steered"); if (current !== f) return;
    // Only new sources need fetching. Anything else rearranges what is here, around a video that is playing.
    if (["query", "src", "channels", "people", "paths"].some((k) => JSON.stringify(now[k]) !== JSON.stringify(was[k]))) {
      if (!playing) return void feedView(f);
      const t = token; load(f).then((d) => { if (t === token) { data = d; draw(); } }).catch(() => toast("The new source did not answer just now."));
    }
    nameOn(f.name); document.title = `${f.name} — Tuned`; const z = app.querySelector(".zap [aria-current=true]"); if (z) z.textContent = f.name;
    draw(); (playing || app.querySelector("h2")).scrollIntoView({ block: playing ? "nearest" : "center" });
  };
  let dead = false;
  d.addEventListener("click", async (e) => { const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.src) { const s = b.dataset.src, y = !now.src.includes(s); now.src = y ? [...now.src, s] : now.src.filter((x) => x !== s); b.setAttribute("aria-pressed", y); }
    if ("ytl" in b.dataset) { const on = f.ytl !== f.yt?.key; if (!edit(f, () => { f.ytl = on ? f.yt?.key || "" : ""; })) return gone(); b.setAttribute("aria-checked", on); }
    if ("auto" in b.dataset) { now.auto = was.auto = now.auto === 1 ? -1 : 1; if (!edit(f, () => { f.auto = now.auto; })) return gone(); b.setAttribute("aria-checked", now.auto === 1); says(); }
    if (b.dataset.ch) { now.channels = now.channels.filter((c) => c.id !== b.dataset.ch); chs(); }
    if (b.dataset.path) { now.paths = now.paths.filter((p) => p.q !== b.dataset.path); b.remove(); }
    if (b.dataset.unfollow) { now.people = now.people.filter((p) => p.ref !== b.dataset.unfollow); ppl(); }
    if (b.dataset.forget) { forget.push([b.dataset.forget, b.dataset.key]); b.remove(); }
    const a = b.dataset.a;
    if (a === "share") copy(`${location.origin}/feeds#a=${encode(portable({ ...f, ...now }))}`, b);
    if (a === "dup") { apply(); dead = true; const c = structuredClone(f); c.id = uid(); c.name = `${f.name} 2`; c.color = nextColor(); c.made = Date.now(); c.lessons = f.lessons.map((l) => ({ ...l })); c.pub = null; c.ytl = ""; c.auto = !c.open && watchRule() === "all" ? 1 : 0; store.add(c); d.close(); open(c.id); }
    if (a === "norule") { watchRule("no"); b.parentElement.textContent = "New feeds start with this off."; }
    if (a === "unwatch" || a === "reset") { const ls = f.lessons.filter((l) => !l.x && (a === "reset" || l.a)), all = f.paths; let lost = []; dead = true; d.close();
      const keys = new Set(ls.map((l) => l.k)); if (!edit(f, () => { f.lessons = f.lessons.map((l) => (keys.has(l.k) ? takenBack(l) : l)); relearn(f); quietly(f, ls); prune(f); lost = all.filter((p) => !f.paths.some((x) => x.q === p.q)); })) return gone();
      const again = () => (current === f ? feedView(f) : 0); again(); return toast(a === "reset" ? `${f.name} starts over` : "Forgotten", () => { edit(f, () => { relive(f, ls); regain(f, lost); }); again(); }); }
    if (a === "del") { if (b.dataset.sure) {
      // Its page would otherwise stay up with nobody left who can take it down.
      if (f.pub) { b.disabled = true; try { await unpublish(f); } catch { b.disabled = false; return toast("Its public page could not be taken down just now, so nothing was deleted."); } }
      dead = true; store.remove(f.id); d.close(); location.hash = ""; afterwards(`${f.name} is deleted`); } else { b.dataset.sure = 1; b.textContent = f.pub ? "Delete it, its public page and what you taught it?" : "Delete it and what you taught it?"; } }
  });
  d.querySelector("form").onsubmit = async (e) => { e.preventDefault(); const u = e.target.u.value.trim(), er = d.querySelector(".err"); if (!u) return; er.textContent = "Looking…";
    try { const n = await addChannel(now, u); er.textContent = ""; toast(`Added ${n}`); e.target.reset(); chs(); d.querySelector("[data-src=youtube]").setAttribute("aria-pressed", "true"); } catch (x) { er.textContent = x.message; } };
  d.querySelector("[data-person]").onsubmit = async (e) => { e.preventDefault(); const u = e.target.person.value.trim(), er = d.querySelector("[data-person-err]"); if (!u) return; er.textContent = "Looking…";
    try { const p = await findPerson(u); if (now.people.length >= 12) throw new Error("Twelve per feed for now. Remove one first."); if (!now.people.some((x) => x.ref === p.ref)) { now.people = [...now.people, p]; reached("followed"); } er.textContent = ""; toast(`Following ${p.name} here`); e.target.reset(); ppl(); } catch (x) { er.textContent = x.message; } };
  d.addEventListener("close", () => { if (!dead) apply(); });
}
async function copy(text, b) { const was = b.textContent; try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { prompt("Copy this link", text); } setTimeout(() => { b.textContent = was; }, 2200); }
const encode = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const decode = (s) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
function importDialog(raw) {
  let f = null; try { const o = decode(raw); if (o?.v === 1) f = store.cleanFeed({ ...portable({ ...o, channels: o.channels }), id: uid(), made: Date.now() }); } catch { /* said below */ }
  if (!f) return toast("That link does not hold a feed.");
  if (!f.query && !f.open) f.query = f.name;
  const strong = DIALS.map(([k, n]) => [n, f.dials[k]]).sort((a, b) => b[1] - a[1])[0];
  const d = dialog(`Add “${f.name}”?`, `<p class="lead">Somebody shared how this feed chooses: ${f.channels.length} ${f.channels.length === 1 ? "channel" : "channels"}, and most of all ${esc(strong[0].toLowerCase())}. You get your own copy. It learns only from you, and they never see it.</p><button class="big" autofocus>Add to my feeds</button>`, paint(f));
  d.querySelector(".big").onclick = () => { store.add(f); d.close(); open(f.id); };
}

// ---------- keeping feeds ----------
function keepDialog() {
  const d = dialog("Your feeds, anywhere", `<p class="lead">No account. This link is the key: open it on another phone or computer and your feeds are there, in step with these. ${store.isKept() ? "" : "Making it sends a copy of your feeds to us, scrambled before it leaves this browser. "}We cannot read it. Anyone who has the link can, so treat it like a password.</p>
  <div class="row">${store.isKept() ? "" : `<button class="big" data-make autofocus>Make my link</button>`}<input data-keep-link readonly aria-label="Your link" placeholder="Making your link…" value="${esc(store.keepLink())}" ${store.isKept() ? "" : "hidden"}><button class="big" data-copy ${store.isKept() ? "autofocus" : "hidden"}>Copy</button></div><p class="err" role="alert"></p>
  <div class="sec"><h4>Or a file</h4><div class="row"><button class="line" data-save>Save a file</button><label class="line file">Open a file<input type="file" accept=".json,application/json"></label></div></div>
  <div class="sec" data-stop ${store.isKept() ? "" : "hidden"}><button class="line bad">Delete the online copy</button><p class="lead" style="margin-top:8px">The feeds in this browser stay.</p></div>`);
  const box = d.querySelector("[data-keep-link]"), er = d.querySelector(".err");
  // Nothing leaves before the button that says so is pressed.
  const mk = d.querySelector("[data-make]"); if (mk) mk.onclick = () => { mk.hidden = true; box.hidden = false; const c = d.querySelector("[data-copy]"); c.hidden = false; c.focus(); store.startKeeping().then((l) => { box.value = l; d.querySelector("[data-stop]").hidden = false; }).catch(() => { box.placeholder = "No link right now"; er.textContent = "The link could not be made. Your feeds are safe here; saving a file works too."; }); };
  box.onfocus = () => box.select();
  d.querySelector("[data-copy]").onclick = (e) => box.value && copy(box.value, e.target);
  d.querySelector("[data-save]").onclick = () => { const l = document.createElement("a"); l.href = URL.createObjectURL(new Blob([JSON.stringify({ tuned: 1, feeds: state.feeds }, null, 1)], { type: "application/json" })); l.download = "my-feeds.tuned.json"; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 1000); };
  d.querySelector("[type=file]").onchange = async (e) => { try { const o = JSON.parse(await e.target.files[0].text()), s = store.cleanState(o?.tuned ? { feeds: o.feeds } : { feeds: [{ ...o, id: uid() }] }); if (!s.feeds.length) throw 0;
    // A feed deleted here and brought back from a file is a new feed.
    for (const f of s.feeds) if (state.gone[f.id]) f.id = uid();
    edit(null, () => store.mergeInto(state, s)); d.close(); wall(); toast(`${s.feeds.length} ${s.feeds.length === 1 ? "feed" : "feeds"} opened`); } catch { er.textContent = "That file does not hold any feeds."; } };
  const stop = d.querySelector("[data-stop] button"); stop.onclick = async () => { if (!stop.dataset.sure) { stop.dataset.sure = 1; stop.textContent = "Delete it? The link stops working."; return; } try { await store.stopKeeping(); d.close(); wall(); toast("The online copy is deleted"); } catch { er.textContent = "It could not be deleted just now. Try again."; } };
  d.addEventListener("close", () => { if (!current) wall(); });
}
async function restoreDialog(secret) {
  if (store.keepLink().endsWith(`#k=${secret}`)) return toast("These are the feeds behind that link.");
  if (!/^[\w-]{22}$/.test(secret)) return toast("Part of that link is missing. Copy all of it and try again.");
  let found; try { found = await store.peek(secret); } catch (e) { if (e instanceof store.Deleted) return toast("Its owner deleted what was behind that link.", null, 9000); return toast("Could not open that link just now. Try again in a minute."); }
  if (!found) return toast("That link no longer holds any feeds.", null, 9000);
  const n = found.state.feeds, mine = state.feeds.length;
  const d = dialog(mine ? "Add the feeds behind this link?" : "Open your feeds here?", `<p class="lead">${esc(n.slice(0, 6).map((f) => f.name).join(", ") || "No feeds yet")}${n.length > 6 ? ` and ${n.length - 6} more` : ""}.${mine ? ` They join the ${mine} already in this browser, and from then on both places stay in step.` : ""}</p><p class="lead">Only go on if you made this link yourself. Whoever has it can see and change these feeds.</p><button class="big" data-restore autofocus>${mine ? "Join them" : "Open my feeds"}</button>`);
  d.querySelector("[data-restore]").onclick = () => { store.adopt(secret, found); d.close(); wall(); toast(`${state.feeds.length} feeds are here`); };
}

// ---------- YouTube channels somebody already has ----------
const typedChannel = (name) => ({ key: "", name, handle: "" });
const bind = (f, yt) => { const ok = edit(f, () => { f.yt = yt; }); tube.tellInterests(state.feeds); return ok; };
function tubeDialog() {
  const d = dialog("Your YouTube channels", `<div data-body></div>`); d.dataset.tubeDialog = "";
  const body = d.querySelector("[data-body]");
  const owners = (c) => state.feeds.filter((f) => f.yt && (c.key ? f.yt.key === c.key : !f.yt.key && same(f.yt.name, c.name)));
  const row = (c, i, lost) => `<li class="chan" data-i="${i}">${c.photo ? `<img src="${esc(c.photo)}" alt="" referrerpolicy="no-referrer">` : `<i aria-hidden="true"></i>`}<div><b>${esc(c.name)}</b><small>${esc([c.handle, lost ? "Not signed in here" : c.active ? "On now" : ""].filter(Boolean).join(" · "))}</small></div><button class="line" data-go>Open ↗</button>
    <div class="chips">${owners(c).map((f) => `<button class="chip" data-unbind="${f.id}" style="${paint(f)}" aria-pressed="true" aria-label="Take ${esc(c.name)} away from ${esc(f.name)}">${esc(f.name)} <span aria-hidden="true">×</span></button>`).join("")}<select data-bind aria-label="Feed for ${esc(c.name)}"><option value="">${owners(c).length ? "Also for…" : "Which interest is it for?"}</option><option value="new">A new feed…</option>${state.feeds.filter((f) => !owners(c).includes(f)).map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join("")}</select></div></li>`;
  let rows = [];
  d.redraw = () => {
    const t = tube.youtube(), groups = new Map(); rows = [];
    const list = (cs, lost) => `<ul class="chans">${cs.map((c) => row(c, rows.push(c) - 1, lost)).join("")}</ul>`;
    for (const c of t.channels) groups.set(c.group, [...(groups.get(c.group) || []), c]);
    const named = []; for (const f of state.feeds) if (f.yt && !tube.here(f.yt) && !named.some((c) => c.key === f.yt.key && same(c.name, f.yt.name))) named.push(f.yt);
    const byHand = `<form class="row" data-name><input name="n" maxlength="80" required placeholder="A channel’s name, as on YouTube" aria-label="Channel name"><button class="line">Add</button></form>`;
    body.innerHTML = !t.version
      ? `<p class="lead">Say which channel is for which interest. Its videos then open on YouTube in that channel, with the recommendations you trained there.</p>${named.length ? list(named) : ""}${byHand}<p class="lead" style="margin-top:8px">YouTube asks which channel each time.</p>
        <div class="sec"><h4>Skip the picking</h4><p class="lead">The Tuned extension finds your channels and switches for you. On YouTube, “Watch in…” appears on the video you point at. ${matchMedia("(pointer:coarse)").matches ? "It needs Chrome on a computer: open this page there.</p></div>" : `It is for Chrome on a computer.</p>
        <a class="big" href="/feeds-app/tuned-for-youtube.zip" download>Download the test version</a><ol class="steps"><li>Unzip it.</li><li>Open <b>chrome://extensions</b> and turn on Developer mode.</li><li>Press Load unpacked and choose the folder.</li><li>Reload this page.</li></ol>
        <p class="lead">This is an early version. When a switch does not work, it stops the video and says so. It runs on youtube.com and this page only, does not read your cookies or password, and sends nothing to us.</p></div>`}`
      : !t.connected
        ? `<p class="lead">The extension is here. It opens YouTube for a moment, reads the names of the channels you are signed in to, and comes back. The names stay in this browser.</p><button class="big" data-connect>Show my channels</button>`
        : `${t.signedOut ? `<p class="err" role="alert">YouTube showed no channels. Sign in there, then check again.</p>` : !t.channels.length ? `<p class="lead" role="status">Waiting for YouTube…</p>` : ""}${[...groups.values()].map((cs) => `<div class="sec"><h4>${esc(cs[0].account || "Google account")}</h4>${list(cs)}</div>`).join("")}
          ${named.length ? `<div class="sec"><h4>Not found here</h4>${list(named, true)}</div>` : ""}
          <div class="sec"><div class="row"><button class="line" data-connect>Check again</button><a class="line" href="https://accounts.google.com/AddSession?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2F" target="_blank" rel="noopener noreferrer">Add a Google account</a><button class="line bad" data-disconnect>Disconnect</button></div><p class="lead" style="margin-top:10px">Disconnecting changes nothing on YouTube, and your feeds stay.</p></div>`;
  };
  d.redraw();
  const pick = (e) => rows[+e.target.closest("[data-i]")?.dataset.i];
  /** What a channel is called stays here: "My stuff" finds nothing, and its name was never meant for anybody else. Only what it is for is looked up. */
  const askFor = (c) => {
    body.innerHTML = `<form class="for" data-for><label><b>What is ${esc(c.name)} for?</b><input name="about" maxlength="200" required autofocus placeholder="Quantum physics, no pop science" autocomplete="off"></label><p class="lead">These words are sent to find things for the feed. The channel’s name is not.</p><div class="row"><button class="big">Make the feed</button><button type="button" class="line" data-back>Back</button></div></form>`;
    const fo = body.querySelector("form"); fo.about.focus(); fo.querySelector("[data-back]").onclick = (e) => { e.stopPropagation(); d.redraw(); };
    fo.onsubmit = (e) => { e.preventDefault(); e.stopPropagation(); const q = fo.about.value.trim(); if (alone(q)) return; if (!q) return; const old = state.feeds.find((f) => !f.yt && (same(f.name, q) || same(f.query, q))), f = old || make(q); if (!old) store.add(f); warnIfBlocked(); bind(f, { key: c.key, name: c.name, handle: c.handle || "" }); reached("channel_bound"); d.redraw(); };
  };
  const give = (c, v) => { const yt = { key: c.key, name: c.name, handle: c.handle || "" }; if (v === "new") return askFor(c); if (byId(v)) bind(byId(v), yt); reached("channel_bound"); d.redraw(); };
  d.addEventListener("change", (e) => { if ("bind" in e.target.dataset && e.target.value) { const i = e.target.closest("[data-i]").dataset.i; give(pick(e), e.target.value); body.querySelector(`[data-i="${i}"] select`)?.focus(); } });
  d.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return;
    if ("go" in b.dataset) tube.openAs(pick(e), "/");
    if (b.dataset.unbind) { bind(byId(b.dataset.unbind), null); d.redraw(); }
    if ("connect" in b.dataset) tube.connect();
    if ("disconnect" in b.dataset) { for (const f of state.feeds) if (f.ytl) edit(f, () => { f.ytl = ""; }); tube.disconnect(); } });
  d.addEventListener("submit", (e) => { e.preventDefault(); const n = e.target.n.value.trim(); if (!n) return; give(typedChannel(n), "new"); });
  d.addEventListener("close", () => { if (/^#w=/.test(location.hash)) return; if (!current) { wall(); } else if (!current.temp) feedView(current, false); });
}
/** Everything somebody can be in, in two presses: their feeds, used last first, and the YouTube channels they already keep. What comes from Tuned and
 *  what is YouTube's own is said on every row, because the two are not the same thing. */
function switchDialog() {
  const loose = tube.youtube().channels.filter((c) => !inUse().some((f) => f.yt?.key === c.key));
  const d = dialog("Switch to", `${inUse().length + loose.length > 6 ? `<input class="find" type="search" autofocus placeholder="Find one of ${inUse().length + loose.length}" aria-label="Find an interest">` : ""}
  <ul class="ids">${inUse().sort((a, b) => b.last - a.last).map((f) => `<li style="${paint(f)}"><button data-to="${f.id}" aria-current="${f === current}"><i aria-hidden="true"></i><span><b>${esc(f.name)}</b><small>${f === current ? "You are here" : f.yt ? "Tuned feed, with a YouTube channel" : "Tuned feed"}</small></span></button>${f.yt ? `<button class="yt" data-yt="${f.id}" aria-label="Open YouTube as ${esc(f.yt.name)}">${esc(f.yt.name)}<small>on YouTube ↗</small></button>` : ""}</li>`).join("")}
  ${loose.map((c, i) => `<li><button data-loose="${i}"><i aria-hidden="true">${face1(c)}</i><span><b>${esc(c.name)}</b><small>${esc([c.handle, c.account].filter(Boolean).join(" · "))}${c.handle || c.account ? " · " : ""}YouTube ↗</small></span></button></li>`).join("")}</ul>
  <div class="sec row wrapped"><button class="line" data-make>New feed</button><button class="line" data-channels>Channels and accounts</button></div>`);
  d.querySelector("[data-channels]").onclick = () => { d.close(); tubeDialog(); }; d.querySelector("[data-make]").onclick = () => { d.close(); newDialog(); };
  const fi = d.querySelector(".find"), rows = [...d.querySelectorAll(".ids li")];
  d.querySelector(".ids").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; d.close(); if (b.dataset.to) return b.dataset.to === current?.id ? null : open(b.dataset.to); tube.openAs(b.dataset.yt ? byId(b.dataset.yt)?.yt : loose[+b.dataset.loose], "/"); };
  if (!fi) return;
  fi.oninput = () => rows.forEach((l) => { l.hidden = !l.textContent.toLowerCase().includes(fi.value.toLowerCase()); });
  fi.onkeydown = (e) => { if (e.key === "Enter") rows.find((l) => !l.hidden && !l.querySelector("[aria-current=true]"))?.querySelector("button").click(); };
}
const face1 = (c) => (c.photo ? `<img src="${esc(c.photo)}" alt="" referrerpolicy="no-referrer">` : "");
/** The YouTube channels somebody keeps, each one press away, on the first screen. Those the extension found, and those named by hand. */
function channelRow() {
  const box = document.getElementById("mine"); if (!box) return; const found = tube.youtube().channels, hand = inUse().filter((f) => f.yt && !tube.here(f.yt)).map((f) => f.yt).filter((y, i, all) => all.findIndex((x) => x.key === y.key && same(x.name, y.name)) === i), all = [...found, ...hand];
  box.hidden = !all.length; if (!all.length) return;
  const feedOf = (c) => inUse().filter((f) => f.yt && (c.key ? f.yt.key === c.key : !f.yt.key && same(f.yt.name, c.name)));
  box.innerHTML = `<h2>Your YouTube channels <button class="inl" data-tube>Manage</button></h2><div class="faces">${all.map((c, i) => { const f = feedOf(c)[0]; return `<button data-face="${i}" style="${f ? paint(f) : ""}" aria-label="Open YouTube as ${esc(c.name)}"><i aria-hidden="true">${face1(c)}</i><span><b>${esc(c.name)} ↗</b><small>${[c.active ? "On now" : "", f ? `for ${esc(f.name)}` : esc(c.handle || "")].filter(Boolean).join(" · ") || "YouTube"}</small></span></button>`; }).join("")}</div>`;
  box.onclick = (e) => { const c = all[e.target.closest("[data-face]")?.dataset.face]; if (c) tube.openAs(c, "/"); };
}
/** One video on its own, for something that belongs to no feed. Opening it teaches nothing, and the address
 *  by itself changes nothing: only pressing a feed puts the video there. */
async function watchView(id) {
  document.title = "Watching privately — Tuned";
  app.innerHTML = `<div class="wrap"><section class="head alone"><div class="headrow"><button class="round" data-home aria-label="All interests">← All</button></div><h2 tabindex="-1">Watching privately</h2><p>None of your feeds learn from this unless you save it. YouTube says this player does not influence what it recommends to you.</p></section>
  <div class="solo"><div class="shot"><iframe src="https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1" title="YouTube video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
  <div><h3 class="t" data-title>&nbsp;</h3><p class="by"></p><div class="sec"><h4>Save it to</h4><div class="targets"></div><form class="row" style="margin-top:10px"><input name="n" maxlength="60" required placeholder="A new interest" aria-label="A new feed for it"><button class="line">New feed</button></form></div><div class="sec" data-as hidden></div></div></div></div>`;
  app.querySelector("h2").focus({ preventScroll: true }); scrollTo(0, 0);
  const item = { id: `yt:${id}`, kind: "video", source: "YouTube", title: "", url: `https://www.youtube.com/watch?v=${id}`, by: "", text: "", thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, at: "", score: 0, seconds: 0 };
  const save = (f) => {
    if (!edit(f, () => { const now = Date.now(); release(f, item.id, now); f.log = f.log.filter((l) => l.item.id !== item.id); f.sent = [{ ...item, sent: "YouTube", sentAt: now + 1 }, ...f.sent.filter((x) => x.id !== item.id)].slice(0, 50); learn(f, item, 1); })) return gone();
    reached("steered"); draw(); toast(`First in ${f.name} now`, () => { edit(f, () => { unlearn(f, item, 1); f.sent = f.sent.filter((x) => x.id !== item.id); release(f, item.id, Date.now() + 2); }); draw(); });
  };
  const box = app.querySelector(".targets"), form = app.querySelector("form"), as = app.querySelector("[data-as]");
  const draw = () => { if (!box.isConnected) return; box.innerHTML = inUse().sort((a, b) => b.last - a.last).map((f) => { const has = f.sent.some((x) => x.id === item.id); return `<button data-save="${f.id}" style="${paint(f)}" ${has || !item.title ? "disabled" : ""}><span>${esc(f.name)}${has ? "<small>Saved</small>" : ""}</span></button>`; }).join(""); box.hidden = !inUse().length; form.querySelector("button").disabled = !item.title; };
  // Channels named by hand, as on a phone, are reached through YouTube's own list. It asks which one and then opens the video.
  const into = () => { const cs = tube.youtube().channels, hand = inUse().filter((f) => f.yt && !tube.here(f.yt)).map((f) => f.yt); return [...cs, ...(cs.length ? hand : [{ key: "", name: "a channel I choose there" }])]; };
  as.redraw = () => { as.hidden = false; as.innerHTML = `<h4>Or watch it on YouTube as</h4><div class="chips">${into().map((c, i) => `<button class="chip" data-c="${i}">${esc(c.key && state.feeds.find((f) => f.yt?.key === c.key)?.name || c.name)} ↗</button>`).join("")}</div>`; };
  box.onclick = (e) => { const f = byId(e.target.closest("[data-save]")?.dataset.save); if (f) save(f); };
  as.onclick = (e) => { const c = into()[e.target.closest("[data-c]")?.dataset.c]; if (c) tube.openAs(c, `/watch?v=${id}`); };
  form.onsubmit = (e) => { e.preventDefault(); const n = form.n.value.trim(); if (!n || !item.title || alone(n)) return; let f = state.feeds.find((x) => same(x.name, n)); if (!f) { f = typed(make(n)); store.add(f); warnIfBlocked(); } form.reset(); save(f); };
  draw(); as.redraw();
  try { const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(item.url)}`); if (!r.ok) throw 0; const j = await r.json(); item.title = String(j.title).slice(0, 400); item.by = String(j.author_name || "").slice(0, 200); } catch { item.title = ""; }
  const t = app.querySelector("[data-title]"); if (!t || !box.isConnected) return;
  t.textContent = item.title || "YouTube does not describe this video, so it cannot be saved."; app.querySelector(".by").textContent = item.by; draw();
}

// ---------- events ----------
document.addEventListener("paste", (e) => { if (e.target.closest?.("dialog,.solo") || e.target.value && e.target.selectionEnd - e.target.selectionStart < e.target.value.length) return; const t = e.clipboardData?.getData("text") || ""; if (tube.linked(t) && alone(t)) e.preventDefault(); });
document.addEventListener("click", (e) => {
  const b = e.target.closest("button,a"); if (!b || b.closest("dialog,#toast")) return; const s = b.dataset;
  if (s.open) { if (!current) wallAt = scrollY; return open(s.open); }
  if ("home" in s) { location.hash = ""; return; }
  if ("new" in s) return newDialog();
  if ("keep" in s) return keepDialog();
  if ("tube" in s) return tubeDialog();
  if ("switch" in s) return switchDialog();
  if ("native" in s) return tube.openAs(current.yt, s.native ? `/watch?v=${s.native}` : "/");
  if ("noToday" in s) { try { localStorage.setItem("tuned.today", "no"); } catch {} document.getElementById("today").remove(); return toast("Hidden for good on this device", () => { try { localStorage.removeItem("tuned.today"); } catch {} wall(); }); }
  if ("today" in s) { const f = byId(s.today); if (!f) return gone(); lead = [f.id, s.id]; autoplay = s.id; return open(f.id); }
  if ("demo" in s) { demoAt = +s.demo; demo(); document.querySelector(`[data-demo="${demoAt}"]`)?.focus({ preventScroll: true }); return; }
  if ("own" in s) { const t = document.getElementById("ask1").n; t.value = ""; fit(t); mark(); return t.focus(); }
  if ("demoOpen" in s) return openDemo(s.id);
  if ("arrange" in s) return arrangeDialog();
  if ("empty" in s) return emptyDialog();
  if ("link" in s) return linkDialog();
  if ("people" in s) return peopleDialog();
  if ("grow" in s) return growDialog(current);
  if ("growNo" in s) { edit(current, () => { current.grown = keptHere(current).length; }, true); document.querySelectorAll(".grow").forEach((g) => g.remove()); return; }
  if ("publish" in s) return publishDialog(current);
  if ("algo" in s) return current.temp ? keepTemp() : algoDialog(current);
  if ("retry" in s) return feedView(current);
  if ("again" in s) { cache.delete(current.id); return void feedView(current); }
  if ("more" in s) { if (kind === "seen") { shown += PAGE; return void draw(); } const n = list().children.length; shown += PAGE; draw(n); list().children[n]?.querySelector("button,a")?.focus({ preventScroll: true }); return; }
  if (s.kind) { kind = s.kind; shown = PAGE; app.querySelectorAll("[data-kind]").forEach((x) => x.setAttribute("aria-pressed", x === b)); app.querySelector(".status").textContent = ""; return void draw(); }
  if ("surprise" in s) return surprise();
  if (s.turn) { const f = current; edit(f, () => { if (!f.src.includes(s.turn)) f.src = [...f.src, s.turn]; }); return void feedView(f); }
  const a = b.closest(".item"); if (!a || !current) return;
  const item = itemsNow.get(a.dataset.id), f = current; if (!item) return;
  if (s.play) {
    const wasPlaying = playing; playing = a;
    if (wasPlaying && wasPlaying !== a) { const x = itemsNow.get(wasPlaying.dataset.id), t = document.createElement("template"); t.innerHTML = face(x); wasPlaying.querySelector(".shot")?.replaceWith(t.content.firstElementChild); }
    edit(f, () => { f.profile.done[item.id] = Date.now(); note(f, item, "Played"); }); reached("played"); if (f.typed) reached("typed_played");
    b.outerHTML = `<div class="shot"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(s.play)}?autoplay=1&rel=0&playsinline=1&enablejsapi=1" title="${esc(item.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
    a.querySelector("iframe").focus({ preventScroll: true }); stayWith(a, item, f); tellOnce(a); return;
  }
  if ("out" in s) { edit(f, () => { f.profile.done[item.id] = Date.now(); note(f, item, "Opened"); }); reached("played"); return; }
  if ("send" in s) return sendDialog(a, item);
  if ("up" in s) return more(a, b, item);
  if ("down" in s) return putAside(a, item, "Not here", -1);
  if ("known" in s) return putAside(a, item, "Known", 0);
  if ("back" in s) { edit(f, () => putBack(f, item, -1)); const n = a.nextElementSibling || a.previousElementSibling; a.remove(); (n?.querySelector("[data-back]") || app.querySelector("[data-kind=seen]")).focus({ preventScroll: true }); toast(`Back in ${f.name}`); if (!document.getElementById("seen").children.length) draw(); }
});
function more(a, b, item) {
  const f = current, undo = b.classList.contains("on");
  if (!edit(f, () => { if (undo) unlearn(f, item, 1); else { learn(f, item, 1); f.liked = [{ item: { ...item, text: "" }, at: Date.now() }, ...f.liked.filter((l) => l.item.id !== item.id)].slice(0, 120); } if (undo) f.log = f.log.filter((l) => l.did !== "More" || l.item.id !== item.id); })) return gone();
  b.classList.toggle("on", !undo); b.setAttribute("aria-pressed", !undo);
  const moved = draw(place(a) + 1); reached("steered"); tellOnce(a); showPublish();
  // The offer comes where the finger is, not at the top of a page somebody has scrolled past.
  const g = document.querySelector("#ask .grow"); if (g && !undo) a.append(g);
  toast(undo ? "Taken back" : moved ? `More like it. ${moved} moved up below` : `More like it, as ${f.name} finds it`);
}
function surprise() {
  const pool = TOPICS.filter((t) => !state.feeds.some((f) => same(f.name, t))); if (!pool.length) return toast("You already follow every one of ours. Type your own.");
  const f = make(pool[Math.floor(Math.random() * pool.length)]); f.temp = true; kind = "all"; history.pushState(0, "", "#surprise"); feedView(f); scrollTo(0, 0);
}
function keepTemp() { const f = current; delete f.temp; for (const [n, d] of demoFeeds) if (d === f) demoFeeds.delete(n); store.add(f); open(f.id); toast(`${f.name} is yours now`); }
document.addEventListener("submit", async (e) => {
  if (!e.target.matches(".need")) return; e.preventDefault();
  const f = current, u = e.target.u.value.trim(), er = e.target.querySelector(".err"); if (!u) return; er.textContent = "Looking…";
  const draft = { channels: [...f.channels], src: [...f.src] };
  try { const name = await addChannel(draft, u); toast(`Added ${name}`); edit(f, () => { f.channels = draft.channels; f.src = draft.src; }); feedView(f); } catch (x) { er.textContent = x.message; }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && inUse().length > 1 && !e.target.matches("input,textarea,select") && !document.querySelector("dialog[open]")) { e.preventDefault(); return switchDialog(); }
  if (e.target.matches("input,textarea") || document.querySelector("dialog[open]") || !current || current.temp || !/^#f=/.test(location.hash)) return;
  if (e.key.toLowerCase() === "u" && !e.metaKey && !e.ctrlKey && !e.altKey) return void document.querySelector("#toast.on [data-undo]")?.click();
  if (playing) return e.key === "Escape" ? void (location.hash = "") : undefined;
  const step = inUse().length && { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (step) { const i = inUse().indexOf(current); open(inUse()[(i + step + inUse().length) % inUse().length].id); }
  if (e.key === "Escape") location.hash = "";
});
function route() {
  const h = location.hash; document.getElementById("toast").classList.remove("on");
  document.querySelectorAll("dialog").forEach((d) => d.close());
  const toWall = () => { lead = []; const from = current; current = null; playing = null; token++; wall(); return from; };
  if (h === "#b") { toWall(); return void broughtDialog(); }
  if (h.startsWith("#a=") || h.startsWith("#k=")) { history.replaceState(0, "", "/feeds"); toWall(); return h[1] === "a" ? importDialog(h.slice(3)) : restoreDialog(h.slice(3)); }
  const w = h.match(/^#w=([\w-]{11})$/)?.[1]; if (w) { current = null; playing = null; token++; return void watchView(w); }
  const f = h.startsWith("#f=") && byId(h.slice(3));
  if (f?.away) edit(f, () => { f.away = 0; });
  morph(() => {
    if (f) { if (current !== f) kind = "all"; feedView(f); scrollTo(0, 0); return; }
    const from = toWall(); if (h) history.replaceState(0, "", "/feeds");
    scrollTo(0, from ? wallAt : 0); if (from) app.querySelector(`[data-open="${from.id}"]`)?.focus({ preventScroll: true });
  });
}
addEventListener("hashchange", route); addEventListener("popstate", () => { if (!location.hash && current?.temp) route(); });
/** Another tab or device changed something. Never redraw under somebody's finger: a feed on screen keeps
 *  its cards and simply knows more; the wall, where nothing is half done, is drawn again. */
function refreshed() { if (/^#w=/.test(location.hash)) return; if (current && !current.temp && !state.feeds.includes(current)) return gone(); if (!current && !document.querySelector("dialog[open]")) wall(); }
addEventListener("storage", (e) => { if (e.key === store.KEY) { store.pull(); refreshed(); } });
store.whenDeleted(() => { toast("The online copy was deleted. Your feeds stay in this browser.", null, 9000); if (!current && !document.querySelector("dialog[open]")) wall(); });
const meet = () => store.sync().then((changed) => changed && refreshed()).catch(() => {});
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { meet(); countReturn(); } else if (store.isKept()) store.push().catch(() => {}); });

arrived(); route(); takeAlong(); meet();
/** A channel named by hand, on a phone say, is the one of that name found here, if there is only one. */
function recognise() { for (const f of state.feeds) if (f.yt && !f.yt.key) { const c = tube.youtube().channels.filter((x) => same(x.name, f.yt.name)); if (c.length === 1) edit(f, () => { f.yt = { key: c[0].key, name: c[0].name, handle: c[0].handle }; }, true); } }
/** Looking through what came from YouTube. Nothing is in a feed, and nothing has left the browser, before the button that says so. */
async function broughtDialog() {
  history.replaceState(0, "", "/feeds"); const b = await tube.askBrought(); if (!b) return toast("There is nothing to look through. Press it on YouTube again.", null, 5000);
  const clean = (x, n) => String(x || "").replace(/\s+/g, " ").trim().slice(0, n), makers = (b.makers || []).filter((m) => /^(@[^\s/]{2,40}|UC[\w-]{22})$/.test(m?.ref) && clean(m.name, 80)).slice(0, 300), videos = (b.videos || []).filter((v) => /^[\w-]{11}$/.test(v?.id) && clean(v.title, 200)).slice(0, 200), linked = state.feeds.find((f) => b.key && f.yt?.key === b.key);
  const chosen = new Set(), d = dialog(`From ${clean(b.from, 40) || "YouTube"}`, `<p class="lead">${makers.length} ${makers.length === 1 ? "maker" : "makers"} and ${videos.length} ${videos.length === 1 ? "video" : "videos"} were on that page. They are only in this browser. Tick what belongs to one interest; the rest is forgotten when you close this.</p>
  <label class="field">Into<select data-into>${linked ? `<option value="${linked.id}">${esc(linked.name)}</option>` : ""}<option value="new">A new feed</option>${inUse().filter((f) => f !== linked).map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join("")}</select></label><label class="field" data-newname>What is it about<input name="n" maxlength="200" placeholder="Quantum physics, no pop science" autocomplete="off"></label>
  <input class="find" type="search" placeholder="Find among them" aria-label="Find among them"><button type="button" class="line" data-all hidden></button><ul class="ids bring">${makers.map((m, i) => `<li><label><input type="checkbox" data-m="${i}"><span><b>${esc(clean(m.name, 80))}</b><small>Maker${m.n ? `, ${m.n} on that page` : ""}</small></span></label></li>`).join("")}${videos.map((v, i) => `<li><label><input type="checkbox" data-v="${i}"><span><b>${esc(clean(v.title, 200))}</b><small>${esc(clean(v.by, 80) || "Video")}</small></span></label></li>`).join("")}</ul>
  <div class="bar1"><p class="err" role="alert"></p><button class="big" data-take disabled>Tick something first</button><p class="lead">What you wrote, and the public handles of makers you ticked, are sent to find videos. Titles are not.</p></div>`);
  const into = d.querySelector("[data-into]"), name = d.querySelector("[data-newname]"), go = d.querySelector("[data-take]"), er = d.querySelector(".err"), rows = [...d.querySelectorAll(".bring li")], fi = d.querySelector(".find");
  const say = () => { name.hidden = into.value !== "new"; const n = chosen.size, room = 12 - (byId(into.value)?.channels.length || 0), limit = [...chosen].filter((x) => x[0] === "m").length > room; er.textContent = limit ? room > 0 ? `This feed has room for ${room} ${room === 1 ? "maker" : "makers"}.` : "This feed already has its twelve makers. Tick videos only, or take a maker out in Algorithm." : ""; go.disabled = !n || limit || into.value === "new" && !name.querySelector("input").value.trim(); go.textContent = n ? `Bring ${n}` : "Tick something first"; };
  // What looks like it belongs comes up, and can be ticked in one go. Nothing is ticked for anybody.
  const all = d.querySelector("[data-all]"), ul = d.querySelector(".bring"), by = new Map(); for (const v of videos) by.set(clean(v.by, 80), `${by.get(clean(v.by, 80)) || ""} ${v.title}`);
  let fits = [];
  const sort = () => {
    const f = byId(into.value), said1 = f ? `${f.name} ${meaning(f)?.subject || f.query}` : name.querySelector("input").value, not = new Set(words((said1.match(/\b(no|not|without|except|nothing|never)\b(?!-)[^,.;]*/gi) || []).join(" "))), want = new Set(words(said1).filter((w) => !not.has(w))), n = (t) => words(t).filter((w) => want.has(w)).length;
    const at = new Map(rows.map((l) => { const s = l.querySelector("input").dataset; return [l, want.size ? n("m" in s ? `${makers[+s.m].name} ${by.get(clean(makers[+s.m].name, 80)) || ""}` : videos[+s.v].title) : 0]; }));
    const ruled = (l) => { const s = l.querySelector("input").dataset; return "v" in s && words(videos[+s.v].title).some((w) => not.has(w)); };
    fits = rows.filter((l) => at.get(l) > 0 && !ruled(l)); ul.append(...[...rows].sort((a, b) => at.get(b) - at.get(a) || rows.indexOf(a) - rows.indexOf(b))); all.hidden = !fits.length; all.textContent = `Tick the ${fits.length} that share a word with it`;
  };
  all.onclick = () => { let m = [...chosen].filter((x) => x[0] === "m").length; for (const l of fits) { if (l.hidden) continue; const i = l.querySelector("input"), s = i.dataset; if (i.checked || "m" in s && ++m > 12 - (byId(into.value)?.channels.length || 0)) continue; i.checked = true; chosen.add("m" in s ? `m${s.m}` : `v${s.v}`); } say(); };
  let later; for (const e of [name.querySelector("input"), into]) e.addEventListener("input", () => { clearTimeout(later); later = setTimeout(sort, 250); }); sort();
  fi.oninput = () => rows.forEach((l) => { l.hidden = !l.textContent.toLowerCase().includes(fi.value.toLowerCase()); });
  d.addEventListener("change", (e) => { const s = e.target.dataset, k = "m" in s ? `m${s.m}` : "v" in s ? `v${s.v}` : ""; if (k) e.target.checked ? chosen.add(k) : chosen.delete(k); say(); }); d.addEventListener("input", say); say();
  go.onclick = async () => {
    const ms = [...chosen].filter((x) => x[0] === "m").map((x) => makers[+x.slice(1)]), vs = [...chosen].filter((x) => x[0] === "v").map((x) => videos[+x.slice(1)]); go.disabled = true; go.textContent = "Bringing…";
    const found = [], missed = []; for (const m of ms) { if (/^UC/.test(m.ref)) { found.push({ id: m.ref, name: clean(m.name, 80) }); continue; } try { const r = await fetch(`/api/discover/channel?u=${encodeURIComponent(m.ref)}`); if (r.status === 404 || r.status === 400) { missed.push(clean(m.name, 80)); continue; } if (!r.ok) throw 0; const c = await r.json(); found.push({ id: c.id, name: c.name }); } catch { er.textContent = "The makers could not be looked up just now. Nothing was brought. Try again in a minute."; go.disabled = false; go.textContent = "Try again"; return; } }
    if (!d.open) return; let f = byId(into.value); const isNew = !f; if (isNew) { f = typed(make(name.querySelector("input").value.trim())); store.add(f); warnIfBlocked(); }
    const was = f.channels, wasSrc = f.src, now = Date.now(), ids = [];
    if (!edit(f, () => { f.channels = [...f.channels, ...found.filter((c) => !f.channels.some((x) => x.id === c.id)).map((c) => (isNew ? { ...c, own: 1 } : c))].slice(0, 12); if (isNew && found.length) f.loan = 1; if (!f.src.includes("youtube")) f.src = [...f.src, "youtube"];
      vs.forEach((v, n) => { const item = store.cleanItem({ id: `yt:${v.id}`, kind: "video", source: "YouTube", title: v.title, url: `https://www.youtube.com/watch?v=${v.id}`, by: clean(v.by, 80) }); if (!item || f.lessons.some((l) => l.k.startsWith(`${item.id}|`) && !l.x)) return; learn(f, item, 0.5, now + n); ids.push(f.lessons.at(-1).k); }); }, isNew)) return gone();
    d.close(); reached("brought"); open(f.id); setTimeout(() => toast(`${f.name} starts from ${chosen.size} ${chosen.size === 1 ? "thing" : "things"} you already had${missed.length ? `. Not found: ${missed.slice(0, 3).join(", ")}` : ""}`, () => { if (isNew) { store.remove(f.id); location.hash = ""; return; } edit(f, () => { const k = new Set(ids); f.lessons = f.lessons.filter((l) => !k.has(l.k)); relearn(f); f.channels = was; f.src = wasSrc; }); if (current === f) feedView(f); }, 12000), 500);
  };
}
/** What was watched on YouTube itself, into the feeds of that channel that were told they may. */
tube.whenStayed((stayed, unstayed) => {
  const n = new Map();
  for (const s of stayed) for (const f of state.feeds) {
    if (f.away || f.ytl !== s.key || f.yt?.key !== s.key || kept(f).some((l) => l.k.startsWith(`yt:${s.id}|`))) continue;
    const item = store.cleanItem({ id: `yt:${s.id}`, kind: "video", source: "YouTube", title: s.title, url: `https://www.youtube.com/watch?v=${s.id}`, by: s.by, thumb: `https://i.ytimg.com/vi/${s.id}/hqdefault.jpg`, seconds: s.seconds }); if (!item) continue;
    let new1 = false; if (edit(f, () => { if (f.ytl !== s.key || f.lessons.some((l) => l.k === `${item.id}|${s.at}`) || kept(f).some((l) => l.k.startsWith(`${item.id}|`))) return; new1 = true; learn(f, item, WATCHED, s.at, true); if (f.open) f.lessons.at(-1).i = item.title; f.profile.done[item.id] = Date.now(); note(f, item, "Watched on YouTube"); }) && new1) { n.set(f, (n.get(f) || 0) + 1); if (f.open) becomes(f); }
  }
  for (const s of unstayed) for (const f of state.feeds) { const ls = f.yt?.key === s.key ? kept(f).filter((l) => l.k.startsWith(`yt:${s.id}|`) && l.at <= s.at) : []; if (ls.length) edit(f, () => { const ks = new Set(ls.map((l) => l.k)); f.lessons = f.lessons.map((l) => (ks.has(l.k) ? takenBack(l) : l)); relearn(f); quietly(f, ls); prune(f); }); }
  if (n.size) toast([...n].map(([f, k]) => `${f.name} learned from ${k} ${k === 1 ? "video" : "videos"} you watched on YouTube`).join(". "), null, 6000);
  if (n.size && !current && !document.querySelector("dialog[open]")) wall();
});
store.whenWritten(() => tube.tellInterests(state.feeds));
tube.whenKnown(() => { recognise(); tube.tellInterests(state.feeds); document.querySelector("dialog[data-tube-dialog]")?.redraw(); document.querySelector("[data-as]")?.redraw(); channelRow(); });
if (state.feeds.length) navigator.storage?.persist?.().catch(() => {});
/** A phone keeps a tab for days, so coming back is noticed whenever the page comes to the front. */
function countReturn() {
  if (!state.feeds.length) return; const days = (Date.now() - Math.min(...state.feeds.map((f) => f.made || Date.now()))) / 864e5;
  if (days >= 0.75 && days < 2) reached("back_day1"); if (days >= 0.75 && days < 7.5) reached("back_week1"); if (days >= 6 && days < 9) reached("back_day7");
}
countReturn();
