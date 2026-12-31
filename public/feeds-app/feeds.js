// Tuned feeds. Everything personal lives in this browser: see portable() in rank.js for the only
// thing that can ever leave it, and only when its owner copies a link.
import { DIALS, blank, learn, rank, portable, fromPortable } from "./rank.js";
import { STARTERS } from "./starters.js";
import { DIRECT } from "./direct.js";

const KEY = "tuned.feeds.v1";
const app = document.getElementById("app");
const COLORS = ["#F2B705", "#2F6BFF", "#E8622C", "#12A36D", "#E0549B", "#7A3FF2", "#D7263D", "#0FA3B1", "#B7D416", "#B5653A", "#16213F", "#5B6B3A"];
const SRC = [["youtube", "YouTube"], ["papers", "Research papers"], ["podcasts", "Podcasts"], ["code", "GitHub"], ["discussions", "Hacker News"]];
const KINDS = [["all", "All"], ["watch", "Watch", ["video"]], ["read", "Read", ["paper", "discussion", "code"]], ["listen", "Listen", ["podcast"]]];

let state = { feeds: [] };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.feeds)) state = s; } catch { /* private mode: feeds last for this visit */ }
let saveFailed = false;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { if (!saveFailed) { saveFailed = true; toast("This browser blocks storage, so feeds last only until you close the tab."); } } };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const on = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#17150F" : "#FFFFFF"; };
const paint = (f) => `--c:${f.color};--on:${on(f.color)}`;
const uid = () => Math.random().toString(36).slice(2, 10);
const ago = (t) => { if (!t) return ""; const d = (Date.now() - Date.parse(t)) / 864e5; return d < 1 ? "today" : d < 2 ? "yesterday" : d < 30 ? `${Math.floor(d)} days ago` : d < 365 ? `${Math.floor(d / 30)} mo ago` : `${Math.floor(d / 365)} yr ago`; };
const compact = (n) => Intl.NumberFormat("en", { notation: "compact" }).format(n);
let tt; function toast(m) { const e = document.getElementById("toast"); e.textContent = m; e.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => e.classList.remove("on"), 2600); }
const morph = (fn) => (document.startViewTransition && !matchMedia("(prefers-reduced-motion:reduce)").matches ? document.startViewTransition(fn) : fn());

const make = (s) => ({ id: uid(), name: s.name, color: s.color, query: s.query, more: "", less: "", dials: { ...s.dials }, src: [...s.src], channels: s.channels.map((c) => ({ ...c })), profile: blank(), sent: [], made: Date.now() });
const byId = (id) => state.feeds.find((f) => f.id === id);
const nextColor = () => COLORS.find((c) => !state.feeds.some((f) => f.color === c)) || COLORS[state.feeds.length % COLORS.length];

// ---------- discovery ----------
const cache = new Map();
function sig(f) { return JSON.stringify([f.query, f.channels.map((c) => c.id), f.src]); }
async function gather(f) {
  const mine = f.src.filter((s) => DIRECT[s]), theirs = f.src.filter((s) => !DIRECT[s]), phrase = f.query.trim();
  const q = new URLSearchParams({ q: phrase, yt: f.src.includes("youtube") ? f.channels.map((c) => c.id).join(",") : "", src: theirs.join(",") });
  const server = !theirs.length || (!phrase && !f.channels.length) ? Promise.resolve({ items: [], sources: [] })
    : fetch(`/api/discover?${q}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(() => ({ items: [], sources: theirs.map((name) => ({ name, ok: false, n: 0 })) }));
  const direct = mine.map((name) => (phrase ? DIRECT[name](phrase) : Promise.resolve([])).then((items) => ({ items, sources: [{ name, ok: true, n: items.length }] }), () => ({ items: [], sources: [{ name, ok: false, n: 0 }] })));
  const all = await Promise.all([server, ...direct]), sources = all.flatMap((r) => r.sources);
  if (sources.length && sources.every((s) => !s.ok)) throw new Error("no source answered");
  return { items: all.flatMap((r) => r.items), sources };
}
async function load(f) {
  const k = sig(f), hit = cache.get(f.id);
  if (hit && hit.k === k) return hit.p;
  const p = gather(f);
  cache.set(f.id, { k, p }); p.catch(() => cache.delete(f.id));
  return p;
}

// ---------- wall ----------
let filter = "";
function tile(f) {
  return `<button class="tile" data-open="${f.id}" style="${paint(f)};view-transition-name:f-${f.id}"><b>${esc(f.name)}</b><img class="peek" alt="" hidden><span class="n"></span></button>`;
}
function wall() {
  document.title = "Tuned — Your interests. Your algorithms.";
  if (!state.feeds.length) return welcome();
  app.innerHTML = `<div class="wrap"><header class="top"><a class="mark" href="/feeds">tuned.</a><a class="quiet" href="/">Follow people’s feeds</a></header>
  <h1>What are you curious about today?</h1>
  ${state.feeds.length > 8 ? `<input class="find" type="search" placeholder="Find one of your ${state.feeds.length} interests" aria-label="Find an interest" value="${esc(filter)}">` : ""}
  <div class="wall">${state.feeds.map(tile).join("")}
  <button class="tile plain" data-surprise><b>Surprise me</b><span class="n">Something outside your interests</span></button>
  <button class="tile plain" data-new><b>New interest</b><span class="plus" aria-hidden="true">+</span></button></div></div>`;
  const apply = () => app.querySelectorAll("[data-open]").forEach((t) => { t.hidden = !byId(t.dataset.open).name.toLowerCase().includes(filter.toLowerCase()); });
  const fi = app.querySelector(".find"); if (fi) { fi.oninput = () => { filter = fi.value; apply(); }; apply(); }
  // Tiles fill in as they scroll into view, so a wall of a hundred does not fire a hundred requests.
  const io = new IntersectionObserver((es) => es.forEach(async (e) => {
    if (!e.isIntersecting) return; io.unobserve(e.target);
    const f = byId(e.target.dataset.open), n = e.target.querySelector(".n");
    try {
      const { items } = await load(f), r = rank(f, items);
      const fresh = f.last ? r.filter((x) => x.item.at && Date.parse(x.item.at) > f.last).length : r.length;
      n.textContent = f.last ? (fresh ? `${fresh} new` : "Nothing new yet") : `${r.length} waiting`;
      const pic = r.find((x) => x.item.thumb), img = e.target.querySelector(".peek");
      if (pic) { img.onload = () => { img.hidden = false; }; img.src = pic.item.thumb; }
    } catch { n.textContent = "Could not refresh"; }
  }), { rootMargin: "200px" });
  app.querySelectorAll("[data-open]").forEach((t) => io.observe(t));
}

function welcome() {
  const pick = new Set();
  app.innerHTML = `<div class="wrap"><header class="top"><a class="mark" href="/feeds">tuned.</a><a class="quiet" href="/">Follow people’s feeds</a></header>
  <h1>Your interests. Your algorithms.</h1>
  <p class="sub">Pick a few. Each one gets its own feed that learns only from what you do inside it. No account, and what you watch stays in this browser.</p>
  <div class="wall">${STARTERS.map((s, i) => `<button class="tile" data-i="${i}" aria-pressed="false" style="${paint(s)}"><b>${esc(s.name)}</b><span class="n">Add</span></button>`).join("")}
  <button class="tile plain" data-new><b>Something else</b><span class="plus" aria-hidden="true">+</span></button></div>
  <div class="zap" style="justify-content:center"><button class="big" id="go" disabled style="--c:var(--ink);--on:var(--paper);opacity:1">Pick at least one</button></div></div>`;
  const go = document.getElementById("go");
  app.querySelectorAll("[data-i]").forEach((b) => { b.onclick = () => {
    const i = +b.dataset.i, yes = !pick.has(i); yes ? pick.add(i) : pick.delete(i);
    b.setAttribute("aria-pressed", yes); b.querySelector(".n").textContent = yes ? "Added" : "Add"; b.style.boxShadow = yes ? "inset 0 0 0 7px var(--ink)" : "";
    go.disabled = !pick.size; go.textContent = pick.size ? `Start ${pick.size} ${pick.size > 1 ? "feeds" : "feed"}` : "Pick at least one";
  }; });
  go.onclick = () => { state.feeds = [...pick].map((i) => make(STARTERS[i])); save(); morph(wall); scrollTo(0, 0); };
}

// ---------- one feed ----------
let current = null, kind = "all", token = 0;
function open(id) { location.hash = `f=${id}`; }
async function feedView(f) {
  current = f; const mine = ++token; const last = f.last;
  document.title = `${f.name} — Tuned`;
  app.innerHTML = `<div class="wrap" style="${paint(f)};--vt:f-${f.id}"><section class="head"><div class="headrow"><button class="round" data-home aria-label="All interests">← All</button><button class="round" data-algo>Algorithm</button></div>
  <h2>${esc(f.name)}</h2><div class="kinds" role="group" aria-label="Format">${KINDS.map(([k, n]) => `<button class="round" data-kind="${k}" aria-pressed="${k === kind}">${n}</button>`).join("")}</div></section>
  <div class="list" id="list">${'<div class="skel"></div>'.repeat(6)}</div><div id="foot"></div></div>
  ${f.temp ? "" : `<nav class="zap" aria-label="Switch interest">${state.feeds.map((x) => `<button data-open="${x.id}" style="${paint(x)}" aria-current="${x.id === f.id}">${esc(x.name)}</button>`).join("")}</nav>`}`;
  app.querySelector(".zap [aria-current=true]")?.scrollIntoView({ inline: "center", block: "nearest" });
  let data;
  try { data = await load(f); } catch {
    if (mine !== token) return;
    document.getElementById("list").innerHTML = ""; document.getElementById("foot").innerHTML = `<p class="msg"><b>Could not reach the sources.</b> Your feed and everything it learned are safe in this browser. <button class="line" data-retry>Try again</button></p>`; return;
  }
  if (mine !== token) return;
  f.last = Date.now(); if (!f.temp) save();
  draw(f, data, last);
}
let shown = 18;
function draw(f, data) {
  const kinds = KINDS.find((k) => k[0] === kind)[2];
  const all = rank(f, data.items).filter((r) => !kinds || kinds.includes(r.item.kind));
  const list = document.getElementById("list"); if (!list) return;
  list.innerHTML = all.slice(0, shown).map((r) => card(r)).join("");
  const down = data.sources.filter((s) => !s.ok).map((s) => SRC.find((x) => x[0] === s.name)[1]);
  const foot = [];
  if (all.length > shown) foot.push(`<button class="line" data-more>Show more</button>`);
  if (!all.length) foot.push(`<p class="msg"><b>Nothing left here.</b> ${f.channels.length ? "Turn on another source or loosen a word in Algorithm." : "Add a YouTube channel or turn on another source in Algorithm."}</p>`);
  if (down.length) foot.push(`<p class="msg">${esc(down.join(" and "))} did not answer just now, so ${down.length > 1 ? "they are" : "it is"} missing from this list.</p>`);
  document.getElementById("foot").innerHTML = foot.join("");
  list._items = new Map(all.map((r) => [r.item.id, r.item])); list._data = data;
}
function meta(i) {
  const n = i.kind === "video" && i.score ? `${compact(i.score)} views` : i.kind === "paper" ? (i.score ? `cited ${compact(i.score)}×` : "") : i.kind === "code" ? `${compact(i.score)} stars` : i.seconds ? `${Math.max(1, Math.round(i.seconds / 60))} min` : "";
  return [i.source, i.by, n, ago(i.at)].filter(Boolean).map(esc).join(" · ");
}
function card({ item: i, why }) {
  const visual = i.kind === "video"
    ? `<button class="shot" data-play="${esc(i.id.slice(3))}" aria-label="Play ${esc(i.title)}"><img src="${esc(i.thumb)}" alt="" loading="lazy"><span class="play"><svg viewBox="0 0 10 12"><path d="M0 0l10 6-10 6z"/></svg></span></button><p class="t">${esc(i.title)}</p>`
    : `<a class="sheet-read" data-out href="${esc(i.url)}" target="_blank" rel="noopener noreferrer"><span class="t">${esc(i.title)}</span>${i.text ? `<p>${esc(i.text)}</p>` : ""}</a>`;
  const others = !current.temp && state.feeds.length > 1;
  return `<article class="item" data-id="${esc(i.id)}">${visual}<p class="by">${meta(i)}</p>${why.length ? `<p class="why">${esc(why.join(", "))}</p>` : ""}
  <div class="acts">${others || current.temp ? `<button class="act send" data-send>Send to…</button>` : ""}<button class="act" data-up>More</button><button class="act" data-down>Not here</button><button class="act" data-known>Known</button></div></article>`;
}
const itemOf = (el) => { const a = el.closest(".item"); return [a, document.getElementById("list")._items.get(a.dataset.id)]; };
function leave(a, cls = "gone") { a.classList.add(cls); setTimeout(() => { a.remove(); }, 320); }

// ---------- dialogs ----------
function dialog(html, style = "") {
  const d = document.createElement("dialog"); d.style.cssText = style; d.innerHTML = html; document.body.append(d);
  d.addEventListener("close", () => d.remove()); d.addEventListener("click", (e) => { if (e.target === d || e.target.closest(".x")) d.close(); });
  d.showModal(); return d;
}
const dhead = (t) => `<div class="dhead"><h3>${esc(t)}</h3><button class="x" aria-label="Close">×</button></div>`;

function sendDialog(a, item) {
  const from = current;
  const d = dialog(`${dhead("Where does this belong?")}<p class="lead">${esc(from.name)} learns nothing from it. The feed you pick does.</p><div class="targets">${state.feeds.filter((f) => f.id !== from.id).map((f) => `<button data-to="${f.id}" style="${paint(f)}">${esc(f.name)}</button>`).join("")}</div>`);
  d.querySelectorAll("[data-to]").forEach((b) => { b.onclick = () => {
    const to = byId(b.dataset.to), box = b.getBoundingClientRect(), r = a.getBoundingClientRect();
    to.sent = [{ ...item, sent: from.name }, ...(to.sent || []).filter((x) => x.id !== item.id)].slice(0, 50);
    delete to.profile.done[item.id]; learn(to.profile, item, 1); from.profile.done[item.id] = Date.now(); save(); d.close();
    a.style.transform = `translate(${box.x - r.x}px,${box.y - r.y}px) scale(.12)`; leave(a, "fly"); toast(`Sent to ${to.name}`);
  }; });
}

function newDialog() {
  const left = STARTERS.filter((s) => !state.feeds.some((f) => f.name === s.name));
  const d = dialog(`${dhead("New interest")}<p class="lead">As specific as you like. “Carburetors” beats “cars”.</p>
  <form><div class="row"><input name="n" maxlength="60" required placeholder="What do you want to go deep on?" aria-label="Interest"><button class="big">Create</button></div></form>
  ${left.length ? `<div class="sec"><h4>Or start from one</h4><div class="chips">${left.map((s) => `<button class="chip" data-s="${esc(s.name)}">${esc(s.name)}</button>`).join("")}</div></div>` : ""}`);
  const add = (f) => { state.feeds.push(f); save(); d.close(); open(f.id); };
  d.querySelectorAll("[data-s]").forEach((b) => { b.onclick = () => add(make(STARTERS.find((s) => s.name === b.dataset.s))); });
  d.querySelector("form").onsubmit = (e) => { e.preventDefault(); const n = e.target.n.value.trim(); if (!n) return;
    const s = STARTERS.find((x) => x.name.toLowerCase() === n.toLowerCase());
    add(make(s || { name: n, color: nextColor(), query: n, dials: { credible: 50, fresh: 60, hard: 40, odd: 30, fun: 50 }, src: ["youtube", "podcasts", "papers", "discussions"], channels: [] })); };
}

function algoDialog(f) {
  const before = JSON.stringify(f);
  const learned = Object.entries(f.profile.terms).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 40);
  const d = dialog(`${dhead(`How ${f.name} chooses`)}<p class="lead">This is the whole algorithm. Change any of it.</p>
  ${DIALS.map(([k, n]) => `<label class="dial"><span>${n}</span><output>${f.dials[k]}%</output><input type="range" min="0" max="100" step="5" data-dial="${k}" value="${f.dials[k]}" style="--p:${f.dials[k]}%"></label>`).join("")}
  <label class="field">Search phrase<input data-f="query" maxlength="80" value="${esc(f.query)}"></label>
  <label class="field">More of these words<input data-f="more" maxlength="200" value="${esc(f.more)}" placeholder="beginner, interview"></label>
  <label class="field">Never show these words<input data-f="less" maxlength="200" value="${esc(f.less)}" placeholder="reaction, drama"></label>
  <div class="sec"><h4>Sources</h4><div class="chips">${SRC.map(([k, n]) => `<button class="chip" data-src="${k}" aria-pressed="${f.src.includes(k)}">${n}</button>`).join("")}</div></div>
  <div class="sec"><h4>YouTube channels</h4><div class="chips" id="chs"></div><form class="row" style="margin-top:10px"><input name="u" placeholder="@handle or a video link" aria-label="Add a YouTube channel"><button class="line">Add</button></form><p class="err" role="alert"></p></div>
  <div class="sec"><h4>What it has learned</h4>${learned.length ? `<p class="lead">Tap a word to make this feed forget it.</p><div class="chips">${learned.map(([t, w]) => `<button class="chip ${w < 0 ? "minus" : ""}" data-term="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : `<p class="lead">Nothing yet. It learns from More, Not here and what you send in.</p>`}</div>
  <div class="sec row"><button class="line" data-a="share">Copy algorithm link</button><button class="line" data-a="dup">Duplicate</button><button class="line" data-a="file">Export file</button><button class="line bad" data-a="del">Delete feed</button></div>
  <p class="lead" style="margin-top:10px">A copied link carries how this feed chooses. It never includes what you watched.</p>`, paint(f));
  const chs = () => { d.querySelector("#chs").innerHTML = f.channels.map((c) => `<button class="chip" data-ch="${c.id}" aria-label="Remove ${esc(c.name)}">${esc(c.name)} <span aria-hidden="true">×</span></button>`).join("") || `<span class="lead">None yet. Add one to see videos here.</span>`; };
  chs();
  d.addEventListener("input", (e) => { const t = e.target;
    if (t.dataset.dial) { f.dials[t.dataset.dial] = +t.value; t.style.setProperty("--p", `${t.value}%`); t.parentElement.querySelector("output").textContent = `${t.value}%`; }
    if (t.dataset.f) f[t.dataset.f] = t.value; });
  d.addEventListener("click", async (e) => { const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.src) { const s = b.dataset.src, y = !f.src.includes(s); f.src = y ? [...f.src, s] : f.src.filter((x) => x !== s); b.setAttribute("aria-pressed", y); }
    if (b.dataset.ch) { f.channels = f.channels.filter((c) => c.id !== b.dataset.ch); chs(); }
    if (b.dataset.term) { delete f.profile.terms[b.dataset.term]; b.remove(); }
    const a = b.dataset.a;
    if (a === "share") { const l = `${location.origin}/feeds#a=${encode(portable(f))}`; try { await navigator.clipboard.writeText(l); toast("Link copied"); } catch { prompt("Copy this link", l); } }
    if (a === "dup") { const c = structuredClone(f); c.id = uid(); c.name = `${f.name} 2`; c.color = nextColor(); state.feeds.push(c); d.close(); open(c.id); }
    if (a === "file") { const l = document.createElement("a"); l.href = URL.createObjectURL(new Blob([JSON.stringify(portable(f), null, 2)], { type: "application/json" })); l.download = `${f.name.replace(/[^\w-]+/g, "-").toLowerCase()}.tuned.json`; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 1000); }
    if (a === "del") { if (b.dataset.sure) { state.feeds = state.feeds.filter((x) => x !== f); save(); d.close(); location.hash = ""; } else { b.dataset.sure = 1; b.textContent = "Delete it and what it learned?"; } }
  });
  d.querySelector("form").onsubmit = async (e) => { e.preventDefault(); const u = e.target.u.value.trim(), er = d.querySelector(".err"); if (!u) return; er.textContent = "";
    if (f.channels.length >= 10) { er.textContent = "Ten channels per feed for now. Remove one first."; return; }
    try { const r = await fetch(`/api/discover/channel?u=${encodeURIComponent(u)}`), j = await r.json(); if (!r.ok) throw new Error(j.error); if (!f.channels.some((c) => c.id === j.id)) f.channels.push(j); if (!f.src.includes("youtube")) f.src.push("youtube"); e.target.reset(); chs(); } catch (x) { er.textContent = x.message || "That did not work."; } };
  d.addEventListener("close", () => { if (JSON.stringify(f) !== before && byId(f.id)) { save(); if (current === f) feedView(f); } });
}
const encode = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const decode = (s) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
function importDialog(o) {
  const f = fromPortable(o, uid());
  if (!f) return toast("That link does not contain a feed.");
  const d = dialog(`${dhead(`Add “${f.name}”?`)}<p class="lead">Someone shared how this feed chooses. You get your own copy, and it learns only from you.</p><button class="big">Add to my feeds</button>`, paint(f));
  d.querySelector(".big").onclick = () => { state.feeds.push(f); save(); d.close(); open(f.id); };
}

// ---------- events ----------
document.addEventListener("click", (e) => {
  const b = e.target.closest("button,a"); if (!b || b.closest("dialog")) return; const s = b.dataset;
  if (s.open) return open(s.open);
  if ("home" in s) { location.hash = ""; return; }
  if ("new" in s) return newDialog();
  if ("algo" in s) return current.temp ? keepTemp() : algoDialog(current);
  if ("retry" in s) return feedView(current);
  if ("more" in s) { shown += 18; return draw(current, document.getElementById("list")._data); }
  if (s.kind) { kind = s.kind; shown = 18; app.querySelectorAll("[data-kind]").forEach((x) => x.setAttribute("aria-pressed", x === b)); const l = document.getElementById("list"); if (l._data) draw(current, l._data); return; }
  if ("surprise" in s) { const have = new Set(state.feeds.map((f) => f.name)), pool = STARTERS.filter((x) => !have.has(x.name)); const t = pool[Math.floor(Math.random() * pool.length)]; if (!t) return toast("You already follow every starter. Make a new one."); const f = make(t); f.temp = true; kind = "all"; shown = 18; history.pushState(0, "", "#surprise"); feedView(f); const g = app.querySelector("[data-algo]"); g.textContent = "Keep this feed"; scrollTo(0, 0); return; }
  if (!b.closest(".item")) return;
  const [a, item] = itemOf(b), f = current;
  if (s.play) { f.profile.done[item.id] = Date.now(); learn(f.profile, item, 0.5); persist(f);
    b.outerHTML = `<div class="shot"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(s.play)}?autoplay=1&rel=0" title="${esc(item.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`; return; }
  if ("out" in s) { f.profile.done[item.id] = Date.now(); learn(f.profile, item, 0.5); persist(f); return; }
  if ("send" in s) return f.temp && !state.feeds.length ? toast("Make a feed first") : sendDialog(a, item);
  if ("up" in s) { if (b.classList.contains("on")) return; learn(f.profile, item, 1); b.classList.add("on"); b.textContent = "Got it"; persist(f); return; }
  if ("down" in s) { learn(f.profile, item, -1); f.profile.done[item.id] = Date.now(); persist(f); leave(a); return toast(`${f.name} will show less like it`); }
  if ("known" in s) { f.profile.done[item.id] = Date.now(); persist(f); leave(a); return; }
});
function persist(f) { if (!f.temp) save(); }
function keepTemp() { const f = current; delete f.temp; state.feeds.push(f); save(); open(f.id); toast(`${f.name} is yours now`); }
document.addEventListener("keydown", (e) => {
  if (e.target.matches("input,textarea") || document.querySelector("dialog[open]") || !current || current.temp || !/^#f=/.test(location.hash)) return;
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (step) { const i = state.feeds.indexOf(current); open(state.feeds[(i + step + state.feeds.length) % state.feeds.length].id); }
  if (e.key === "Escape") location.hash = "";
});
function route() {
  const h = location.hash;
  document.querySelectorAll("dialog").forEach((d) => d.close());
  if (h.startsWith("#a=")) { let o = null; try { o = decode(h.slice(3)); } catch { /* handled below */ } history.replaceState(0, "", "/feeds"); current = null; wall(); return importDialog(o); }
  const f = h.startsWith("#f=") && byId(h.slice(3));
  shown = 18;
  morph(() => { if (f) { if (current !== f) kind = "all"; feedView(f); } else { current = null; token++; wall(); } scrollTo(0, 0); });
}
addEventListener("hashchange", route); addEventListener("popstate", () => { if (!location.hash && current?.temp) route(); });
addEventListener("storage", (e) => { if (e.key === KEY && e.newValue) { try { state = JSON.parse(e.newValue); } catch { return; } if (!current) wall(); else current = byId(current.id) || current; } });
route();
