// Where a person's feeds live: this browser, and, only if they ask, one encrypted copy they alone can open.
//
// Everything that reaches the page passes through clean(): storage can be cut short, edited by hand
// or written by an older version, and one damaged feed must not cost anybody the others.
import { DIALS, blank, taught } from "./rank.js";

export const KEY = "tuned.feeds.v1";
const KEEP = "tuned.keep.v1";
export const SOURCE_IDS = ["youtube", "shorts", "papers", "podcasts", "code", "discussions"];
/** A feed learns from its last MAX_LESSONS lessons. */
const MAX_LOG = 300, MAX_DONE = 4000, MAX_LESSONS = 500;
const SETTINGS = ["name", "color", "query", "more", "less", "src", "channels", "people", "pub", "yt", "paths", "auto", "ytl", "open", "pos", "away", ...DIALS.map(([k]) => `dial:${k}`)];
const readSetting = (f, k) => (k.startsWith("dial:") ? f.dials[k.slice(5)] : f[k]);
const writeSetting = (f, k, v) => { if (k.startsWith("dial:")) f.dials[k.slice(5)] = v; else f[k] = v; };

const obj = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
const list = (x) => (Array.isArray(x) ? x : []);
const text = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
const time = (x) => (Number.isFinite(x) && x > 0 ? x : 0);
export const uid = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 12);

function numbers(x, max) {
  const out = {};
  for (const [k, v] of Object.entries(obj(x))) if (Number.isFinite(v) && k !== "__proto__") out[k.slice(0, 200)] = Math.max(-max, Math.min(max, v));
  return out;
}
export function cleanItem(i) {
  const o = obj(i), url = text(o.url, 600);
  if (!text(o.id, 200) || !text(o.title, 400) || !url.startsWith("https://")) return null;
  const t = /^\d{3}$/.test(o.t) ? { t: o.t } : {};
  return { id: text(o.id, 200), kind: ["video", "paper", "code", "podcast", "discussion", "article"].includes(o.kind) ? o.kind : "discussion", source: text(o.source, 80), title: text(o.title, 400), url, by: text(o.by, 200), text: text(o.text, 400),
    thumb: text(o.thumb, 400).startsWith("https://") ? text(o.thumb, 400) : "", at: Number.isNaN(Date.parse(o.at)) ? "" : text(o.at, 40), score: +o.score || 0, seconds: +o.seconds || 0, ...t, ...(o.via ? { via: text(o.via, 80) } : {}), ...([0, 1, 2, 3].includes(o.fit) ? { fit: o.fit } : {}), ...(Number.isFinite(o.worth) ? { worth: o.worth } : {}), ...(o.sent ? { sent: text(o.sent, 80), sentAt: time(o.sentAt) || 1 } : {}) };
}
/** One thing its owner told a feed: more or less of an item (d), or forget a word or maker (f). Lessons are
 *  only ever added or taken back (x), so two devices that both teach can simply be united. */
function cleanLesson(l) {
  const o = obj(l), w = list(o.w).filter((x) => typeof x === "string").map((x) => x.slice(0, 60)).slice(0, 12);
  if (!text(o.k, 260)) return null;
  const base = { k: text(o.k, 260), at: time(o.at) || 1, w, b: text(o.b, 200), ...(o.a ? { a: 1, ...(text(o.i, 200) ? { i: text(o.i, 200) } : {}), ...(text(o.p, 44) ? { p: text(o.p, 44) } : {}), ...(/^UC[\w-]{22}$/.test(o.c?.id) ? { c: { id: o.c.id, name: text(o.c.name, 80) } } : {}), } : {}), ...(o.x ? { x: 1 } : {}) };
  if (o.n) return { ...base, d: 0, n: 1 };
  if (o.set) return { ...base, set: { terms: numbers(obj(o.set).terms, 3), by: numbers(obj(o.set).by, 3) } };
  if (o.f === "terms" || o.f === "by" || o.f === "basics") return { ...base, f: o.f };
  return Number.isFinite(o.d) ? { ...base, d: Math.max(-1, Math.min(1, o.d)) } : null;
}
/** How the server read the sentence in `query`; `q` is the sentence it was read from. */
export const cleanMean = (m) => { const o = obj(m); return text(o.q, 200) && text(o.subject, 90) ? { q: text(o.q, 200), name: text(o.name, 44), subject: text(o.subject, 90), level: ["new", "deep"].includes(o.level) ? o.level : "any", keep: text(o.keep, 80), without: text(o.without, 80) } : null; };
export function cleanFeed(f) {
  const o = obj(f), name = text(o.name, 60).trim();
  if (!name || !/^[\w-]{4,40}$/.test(o.id)) return null;
  const p = obj(o.profile), dials = {};
  for (const [k] of DIALS) { const v = obj(o.dials)[k]; dials[k] = Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 50; }
  const done = Object.entries(numbers(p.done, 1e14)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, MAX_DONE);
  const lessons = list(o.lessons).map(cleanLesson).filter(Boolean).slice(-MAX_LESSONS), terms = numbers(p.terms, 3), by = numbers(p.by, 3);
  // Written before lessons were kept, or by hand: what it knows becomes its first lesson.
  if (!lessons.length && Object.keys({ ...terms, ...by }).length) lessons.push({ k: "before", at: 1, w: [], b: "", set: { terms, by } });
  const shown = {}; for (const [k, v] of Object.entries(obj(p.shown))) if (Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) && k !== "__proto__") shown[k] = v;
  const channels = list(o.channels).filter((c, i, all) => /^UC[\w-]{22}$/.test(c?.id) && all.findIndex((x) => x?.id === c.id) === i).slice(0, 12).map((c) => ({ id: c.id, name: text(c.name, 80) || "YouTube channel", ...(c.own ? { own: 1 } : {}) }));
  // Public Tuned feeds followed in here, and the page its owner made public from it, with the key to change it.
  const people = list(o.people).filter((p, i, all) => /^(@[a-z0-9_-]{2,30}|c:[\w-]{12}|b:[a-z]{2,20})$/.test(p?.ref) && all.findIndex((x) => x?.ref === p.ref) === i).slice(0, 12).map((p) => ({ ref: p.ref, name: text(p.name, 80) || p.ref }));
  const pub = /^[\w-]{12}$/.test(o.pub?.id) && /^[\w-]{24}$/.test(o.pub?.secret) ? { id: o.pub.id, secret: o.pub.secret, curator: text(o.pub.curator, 40), picks: list(o.pub.picks).filter((x) => /^yt:[\w-]{11}$/.test(x)).slice(0, 60) } : null;
  // The YouTube channel its owner keeps for this interest. No key: named by hand, so YouTube's picker asks.
  const yt = text(o.yt?.name, 80) ? { key: /^[0-9a-f]{24}$/.test(o.yt.key) ? o.yt.key : "", name: text(o.yt.name, 80), handle: text(o.yt.handle, 60) } : null;
  const liked = list(o.liked).map((l) => { const item = cleanItem(l?.item); return item && { item, at: time(l.at) || 1 }; }).filter(Boolean).slice(0, 120);
  // Directions its owner let it take beside the sentence, each with the makers found for it.
  const paths = list(o.paths).filter((p, i, all) => text(p?.q, 200).trim() && text(p?.label, 44).trim() && all.findIndex((x) => x?.q === p.q) === i).slice(0, o.open ? 7 : 4).map((p) => ({ q: text(p.q, 200), label: text(p.label, 44), ...(p.seed ? { seed: 1 } : {}), ...(p.grew ? { grew: 1, of: list(p.of).filter((x) => typeof x === "string").map((x) => x.slice(0, 200)).slice(0, 12) } : {}), ...(p.no > 0 ? { no: 1 } : {}), ...(list(p.channels).length ? { channels: list(p.channels).filter((c) => /^UC[\w-]{22}$/.test(c?.id)).slice(0, 9).map((c) => ({ id: c.id, name: text(c.name, 80) })) } : {}) }));
  return {
    people, pub, yt, liked, paths, told: list(o.told).filter((x) => typeof x === "string").map((x) => x.slice(0, 200)).slice(-400), auto: o.auto === 1 ? 1 : o.auto === -1 ? -1 : 0, open: o.open ? 1 : 0, ytl: yt?.key && o.ytl === yt.key ? yt.key : "", pos: +o.pos > 0 ? Math.min(1e6, +o.pos) : 0, away: o.away ? 1 : 0, grown: +o.grown || 0,
    id: o.id, name, color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : "#F2B705", query: text(o.query, 200), more: text(o.more, 200), less: text(o.less, 200), dials,
    src: SOURCE_IDS.filter((s) => list(o.src).includes(s)), channels, set: numbers(o.set, 1e14), lessons,
    profile: { ...taught(lessons), done: Object.fromEntries(done), back: numbers(p.back, 1e14), shown },
    sent: list(o.sent).map(cleanItem).filter((i) => i?.sent).slice(0, 50),
    log: list(o.log).map((l) => { const item = cleanItem(l?.item); return item && { item, did: text(l.did, 90), at: time(l.at) }; }).filter(Boolean).slice(0, MAX_LOG),
    made: time(o.made), last: time(o.last), ...(o.asked ? { asked: time(o.asked) } : {}), ...(o.typed ? { typed: 1 } : {}), ...(time(o.plain) ? { plain: time(o.plain) } : {}), ...(o.loan ? { loan: 1 } : {}), ...(cleanMean(o.mean) ? { mean: cleanMean(o.mean) } : {}),
  };
}
export function cleanState(s) {
  const seen = new Set(), o = obj(s);
  return { feeds: list(o.feeds).map(cleanFeed).filter((f) => f && !seen.has(f.id) && seen.add(f.id)), gone: numbers(o.gone, 1e14) };
}

const later = (a, b) => Math.max(a, b);
const unite = (a, b, pick) => { const out = { ...b }; for (const [k, v] of Object.entries(a)) out[k] = k in out ? pick(v, out[k]) : v; return out; };
/** One feed as two places know it, made into one. The order does not matter, and neither does how often:
 *  each setting is whichever was changed last, lessons and history are united, and something put back
 *  (`back`) beats having been handled before that. */
function mergeFeed(mine, theirs) {
  for (const k of SETTINGS) {
    const a = mine.set[k] || 0, b = theirs.set[k] || 0, x = readSetting(mine, k), y = readSetting(theirs, k);
    if (b > a || (b === a && JSON.stringify(y) > JSON.stringify(x))) { writeSetting(mine, k, structuredClone(y)); if (b) mine.set[k] = b; }
  }
  const lessons = new Map(mine.lessons.map((l) => [l.k, l]));
  for (const l of theirs.lessons) { const m = lessons.get(l.k); if (!m) lessons.set(l.k, l); else if (l.x) lessons.set(l.k, l.a ? l : { ...m, x: 1 }); }
  mine.lessons = [...lessons.values()].sort((a, b) => a.at - b.at || (a.k < b.k ? -1 : 1)).slice(-MAX_LESSONS);
  const done = unite(mine.profile.done, theirs.profile.done, later), back = unite(mine.profile.back, theirs.profile.back, later);
  for (const [id, t] of Object.entries(back)) { if (done[id] > t) delete back[id]; else delete done[id]; }
  const shown = unite(mine.profile.shown, theirs.profile.shown, (a, b) => (a[0] > b[0] || (a[0] === b[0] && a[1] >= b[1]) ? a : b));
  mine.profile = { ...taught(mine.lessons), done, back, shown };
  const log = new Map(); for (const l of [...mine.log, ...theirs.log]) { const m = log.get(l.item.id); if (!m || l.at > m.at) log.set(l.item.id, l); }
  mine.log = [...log.values()].filter((l) => !(back[l.item.id] >= l.at)).sort((a, b) => b.at - a.at || (a.item.id < b.item.id ? -1 : 1)).slice(0, MAX_LOG);
  const sent = new Map(); for (const i of [...mine.sent, ...theirs.sent]) { const m = sent.get(i.id); if (!m || i.sentAt > m.sentAt) sent.set(i.id, i); }
  mine.sent = [...sent.values()].filter((i) => !(Math.max(done[i.id] || 0, back[i.id] || 0) > i.sentAt)).sort((a, b) => b.sentAt - a.sentAt || (a.id < b.id ? -1 : 1)).slice(0, 50);
  const liked = new Map(); for (const l of [...mine.liked, ...theirs.liked]) { const m = liked.get(l.item.id); if (!m || l.at > m.at) liked.set(l.item.id, l); }
  mine.liked = [...liked.values()].sort((a, b) => b.at - a.at || (a.item.id < b.item.id ? -1 : 1)).slice(0, 120);
  mine.last = Math.max(mine.last, theirs.last); mine.made = Math.min(mine.made || theirs.made, theirs.made || mine.made);
  mine.told = [...new Set([...mine.told, ...theirs.told])].slice(-400);
  mine.grown = Math.max(mine.grown || 0, theirs.grown || 0);
  if (!mine.mean && theirs.mean) mine.mean = theirs.mean;
  if (mine.asked || theirs.asked) mine.asked = Math.max(mine.asked || 0, theirs.asked || 0);
}
/** Bring `other` into `state` in place, so the feed on screen stays the same object. A deleted feed stays deleted. */
export function mergeInto(state, other) {
  for (const [id, t] of Object.entries(other.gone)) state.gone[id] = Math.max(state.gone[id] || 0, t);
  for (const theirs of other.feeds) { const mine = state.feeds.find((f) => f.id === theirs.id); if (mine) mergeFeed(mine, theirs); else state.feeds.push(theirs); }
  state.feeds = state.feeds.filter((f) => !state.gone[f.id]);
  return state;
}

export const state = { feeds: [], gone: {} };
/** The feeds in use, in the order their owner gave them. A new one goes last until it is moved. */
export const inUse = () => state.feeds.filter((f) => !f.away).sort((a, b) => (a.pos || 1e9) - (b.pos || 1e9));
let blocked = false, damaged = false;
export const storageBlocked = () => blocked;
export function readStored() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { blocked = true; return cleanState(null); }
  if (!raw) return cleanState(null);
  try {
    const o = JSON.parse(raw), s = cleanState(o);
    if (!Array.isArray(o?.feeds) || o.feeds.length > s.feeds.length) damaged = true;
    return s;
  } catch { damaged = true; try { localStorage.setItem(`${KEY}.damaged`, raw); } catch { /* full */ } return cleanState(null); }
}
export const pull = () => mergeInto(state, readStored());

/** Told after every change, so that nobody has to remember to say it: a feed deleted, archived or switched off. */
let onWrite = () => {};
export const whenWritten = (fn) => { onWrite = fn; };
function write() {
  queueMicrotask(onWrite);
  try { localStorage.setItem(KEY, JSON.stringify(state)); blocked = false; } catch {
    // Full: history is the bulky part, and the only part that can go.
    for (const f of state.feeds) f.log = f.log.slice(0, 30);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { blocked = true; }
  }
}
/** The only way anything changes. Another tab may have written since this one read, so read, change and
 *  write in one breath: storage is synchronous, and no other tab can come in between. Which settings the
 *  change touched is worked out here, so no caller can forget to say. */
export function edit(f, change, quiet = false) {
  pull();
  if (f && !f.temp && !state.feeds.includes(f)) return false; // deleted elsewhere
  const was = f && SETTINGS.map((k) => JSON.stringify(readSetting(f, k)));
  change?.(f);
  // `quiet`: the page filled something in; it was not somebody's choice, so it must not beat one.
  if (f && !quiet) SETTINGS.forEach((k, i) => { if (JSON.stringify(readSetting(f, k)) !== was[i]) f.set[k] = Math.max(Date.now(), (f.set[k] || 0) + 1); });
  if (f?.temp) return true;
  write(); schedule();
  return true;
}
export function add(...feeds) { edit(null, () => { state.feeds.push(...feeds); }); }
export function remove(id) { edit(null, () => { state.gone[id] = Date.now(); state.feeds = state.feeds.filter((f) => f.id !== id); }); }

// ---------- the copy only its owner can open ----------
const b64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const zip = async (bytes, S) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(S)).arrayBuffer());
async function keysFrom(secret) {
  const raw = unb64(secret), h = async (label) => new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array([...new TextEncoder().encode(label), ...raw])));
  return { id: [...(await h("tuned id"))].map((b) => b.toString(16).padStart(2, "0")).join(""), key: await crypto.subtle.importKey("raw", await h("tuned key"), "AES-GCM", false, ["encrypt", "decrypt"]) };
}
async function seal(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), plain = await zip(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream("gzip"));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain)), out = new Uint8Array(12 + c.length);
  out.set(iv); out.set(c, 12); return b64(out);
}
async function unseal(key, blob) {
  const b = unb64(blob), plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, key, b.subarray(12));
  return cleanState(JSON.parse(new TextDecoder().decode(await zip(new Uint8Array(plain), new DecompressionStream("gzip")))));
}

let kept = null; // { secret, rev }
try { const k = JSON.parse(localStorage.getItem(KEEP)); if (/^[\w-]{22}$/.test(k?.secret)) kept = { secret: k.secret, rev: +k.rev || 0 }; } catch { /* none */ }
const remember = () => { try { kept ? localStorage.setItem(KEEP, JSON.stringify(kept)) : localStorage.removeItem(KEEP); } catch { /* lasts for this visit */ } };
export const isKept = () => !!kept;
export const keepLink = () => (kept ? `${location.origin}/feeds#k=${kept.secret}` : "");
export class Deleted extends Error {}
/** The copy behind a link, null when there never was one. A copy its owner deleted is gone for every device. */
export async function peek(secret) {
  const { id, key } = await keysFrom(secret), r = await fetch(`/api/keep/${id}`);
  if (r.status === 404) return null;
  if (r.status === 410) throw new Deleted();
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json();
  return { rev: j.rev, state: await unseal(key, j.blob) };
}
function forgetKey() { kept = null; remember(); }
/** Told when another device deleted the online copy, so that the page can say so. */
let onDeleted = () => {};
export const whenDeleted = (fn) => { onDeleted = fn; };
const deletedElsewhere = () => { forgetKey(); onDeleted(); };
export function adopt(secret, found) { pull(); mergeInto(state, found.state); kept = { secret, rev: found.rev }; sentAs = ""; remember(); write(); schedule(); }
export async function startKeeping() {
  if (!kept) kept = { secret: b64(crypto.getRandomValues(new Uint8Array(16))), rev: 0 };
  try { await push(); } catch (e) { if (!kept?.rev) kept = null; throw e; }
  return keepLink();
}
export async function stopKeeping() { if (!kept) return; const { id } = await keysFrom(kept.secret); const r = await fetch(`/api/keep/${id}`, { method: "DELETE" }); if (!r.ok) throw new Error("delete failed"); forgetKey(); }

let timer, busy = null, again = false, sentAs = "";
function schedule() { if (kept) { clearTimeout(timer); timer = setTimeout(() => push().catch(() => {}), 2500); } }
export function push() { if (busy) { again = true; return busy; } busy = doPush().finally(() => { busy = null; if (again) { again = false; schedule(); } }); return busy; }
const LIMIT = 390_000;
/** History is the bulky part, and the part a copy can do without. */
async function fitted(key) {
  let blob = await seal(key, state);
  for (const [log, done] of [[60, 1000], [10, 200]]) { if (blob.length <= LIMIT) break; blob = await seal(key, { ...state, feeds: state.feeds.map((f) => ({ ...f, log: f.log.slice(0, log), profile: { ...f.profile, done: Object.fromEntries(Object.entries(f.profile.done).sort((a, b) => b[1] - a[1]).slice(0, done)) } })) }); }
  return blob;
}
async function doPush() {
  if (!kept) return;
  const { secret } = kept, { id, key } = await keysFrom(secret);
  for (let i = 0; i < 4 && kept?.secret === secret; i++) {
    const now = JSON.stringify(state); if (kept.rev && now === sentAs) return;
    const r = await fetch(`/api/keep/${id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ rev: kept.rev, blob: await fitted(key) }) });
    if (r.status === 410) return deletedElsewhere();
    if (r.ok) { if (kept) { kept.rev = (await r.json()).rev; remember(); } sentAs = now; return; }
    if (r.status !== 409) throw new Error(String(r.status));
    await fetchInto(secret);
  }
}
/** The same knowledge can be written down in a different order. */
const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : k === "feeds" ? [...v].sort((a, b) => (a.id < b.id ? -1 : 1)) : v));
async function fetchInto(secret) {
  let found; try { found = await peek(secret); } catch (e) { if (e instanceof Deleted) return deletedElsewhere(); throw e; }
  if (!kept) return;
  kept.rev = found ? found.rev : 0;
  if (found) { const theirs = canon(found.state); pull(); mergeInto(state, found.state); write(); if (canon(state) === theirs) sentAs = JSON.stringify(state); }
  remember();
}
/** Pick up what another device did. Resolves true when something changed here. */
export async function sync() {
  if (!kept) return false;
  pull(); const before = JSON.stringify(state);
  await fetchInto(kept.secret); schedule();
  return JSON.stringify(state) !== before;
}
if (typeof localStorage !== "undefined") pull();
// Something was lost here. What is left must never replace the copy, so forget which version this was: the next
// write is then refused, brings the copy back and joins the two. Written down, because the next visit may be first.
if (damaged && kept) { kept.rev = 0; remember(); }
