// Where a person's feeds live: this browser, and, only if they ask, one encrypted copy they alone can open.
//
// Everything that reaches the page passes through clean(): storage can be cut short, edited by hand
// or written by an older version, and one damaged feed must not cost anybody the others.
import { DIALS, blank } from "./rank.js";

export const KEY = "tuned.feeds.v1";
const KEEP = "tuned.keep.v1";
export const SOURCE_IDS = ["youtube", "shorts", "papers", "podcasts", "code", "discussions"];
const MAX_LOG = 300, MAX_DONE = 4000;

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
  return { id: text(o.id, 200), kind: ["video", "paper", "code", "podcast", "discussion"].includes(o.kind) ? o.kind : "discussion", source: text(o.source, 80), title: text(o.title, 400), url, by: text(o.by, 200), text: text(o.text, 400),
    thumb: text(o.thumb, 400).startsWith("https://") ? text(o.thumb, 400) : "", at: Number.isNaN(Date.parse(o.at)) ? "" : text(o.at, 40), score: +o.score || 0, seconds: +o.seconds || 0, ...t, ...(o.sent ? { sent: text(o.sent, 80) } : {}) };
}
export function cleanFeed(f) {
  const o = obj(f), name = text(o.name, 60).trim();
  if (!name || !/^[\w-]{4,40}$/.test(o.id)) return null;
  const p = obj(o.profile), dials = {};
  for (const [k] of DIALS) { const v = obj(o.dials)[k]; dials[k] = Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 50; }
  const done = Object.entries(numbers(p.done, 1e14)).sort((a, b) => b[1] - a[1]).slice(0, MAX_DONE);
  return {
    id: o.id, name, color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : "#F2B705", query: text(o.query, 80), more: text(o.more, 200), less: text(o.less, 200), dials,
    src: SOURCE_IDS.filter((s) => list(o.src).includes(s)),
    channels: list(o.channels).filter((c, i, all) => /^UC[\w-]{22}$/.test(c?.id) && all.findIndex((x) => x?.id === c.id) === i).slice(0, 12).map((c) => ({ id: c.id, name: text(c.name, 80) || "YouTube channel" })),
    profile: { ...blank(), terms: numbers(p.terms, 3), by: numbers(p.by, 3), done: Object.fromEntries(done), shown: obj(p.shown) },
    sent: list(o.sent).map(cleanItem).filter(Boolean).slice(0, 50),
    log: list(o.log).map((l) => { const item = cleanItem(l?.item); return item && { item, did: text(l.did, 90), at: time(l.at) }; }).filter(Boolean).slice(0, MAX_LOG),
    made: time(o.made), last: time(o.last), u: time(o.u) || 1, ...(o.asked ? { asked: time(o.asked) } : {}),
  };
}
export function cleanState(s) {
  const seen = new Set(), o = obj(s);
  return { feeds: list(o.feeds).map(cleanFeed).filter((f) => f && !seen.has(f.id) && seen.add(f.id)), gone: numbers(o.gone, 1e14) };
}

/** Bring `other` into `state` in place, so the feed on screen stays the same object. The later edit of a
 *  feed wins and a deleted feed stays deleted. `base` says which version of each feed both sides last
 *  agreed on: when this side has not touched a feed since, the other side's is simply the new one;
 *  when both have, what either side handled or watched is kept. */
export function mergeInto(state, other, base = null) {
  for (const [id, t] of Object.entries(other.gone)) state.gone[id] = Math.max(state.gone[id] || 0, t);
  for (const theirs of other.feeds) {
    const mine = state.feeds.find((f) => f.id === theirs.id);
    if (!mine) { state.feeds.push(theirs); continue; }
    if (mine.u === theirs.u) continue;
    const [newer, older] = theirs.u > mine.u ? [theirs, mine] : [mine, theirs];
    if (!base || base[mine.id] === older.u) { if (newer === theirs) replace(mine, theirs); continue; }
    const had = new Set(newer.log.map((l) => l.item.id + l.at));
    const log = [...newer.log, ...older.log.filter((l) => !had.has(l.item.id + l.at))].sort((x, y) => y.at - x.at).slice(0, MAX_LOG);
    replace(mine, { ...newer, u: Math.max(mine.u, theirs.u) + 1, log, profile: { ...newer.profile, done: { ...older.profile.done, ...newer.profile.done } } });
  }
  state.feeds = state.feeds.filter((f) => !state.gone[f.id]);
  return state;
}
function replace(target, source) { const next = { ...source }; for (const k of Object.keys(target)) delete target[k]; Object.assign(target, next); }

export const state = { feeds: [], gone: {} };
let blocked = false;
export const storageBlocked = () => blocked;
export function readStored() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { blocked = true; return cleanState(null); }
  if (!raw) return cleanState(null);
  try { return cleanState(JSON.parse(raw)); } catch { try { localStorage.setItem(`${KEY}.damaged`, raw); } catch { /* full */ } return cleanState(null); }
}
export const pull = () => mergeInto(state, readStored());

function write() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); blocked = false; } catch {
    // Full: history is the bulky part, and the only part that can go.
    for (const f of state.feeds) f.log = f.log.slice(0, 30);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { blocked = true; }
  }
}
/** The only way anything changes. Another tab may have written since this one read, so read, change and
 *  write in one breath: storage is synchronous, and no other tab can come in between. */
export function edit(f, change) {
  pull();
  if (f && !f.temp && !state.feeds.includes(f)) return false; // deleted elsewhere
  change?.(f);
  if (f?.temp) return true;
  if (f) f.u = Math.max(Date.now(), (f.u || 0) + 1);
  write(); schedule();
  return true;
}
export function add(...feeds) { edit(null, () => { for (const f of feeds) { f.u = Date.now(); state.feeds.push(f); } }); }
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

let kept = null; // { secret, rev, base: { feed id: version both sides had } }
try { const k = JSON.parse(localStorage.getItem(KEEP)); if (/^[\w-]{22}$/.test(k?.secret)) kept = { secret: k.secret, rev: +k.rev || 0, base: numbers(k.base, 1e14) }; } catch { /* none */ }
const agree = () => { kept.base = Object.fromEntries(state.feeds.map((f) => [f.id, f.u])); };
const remember = () => { try { kept ? localStorage.setItem(KEEP, JSON.stringify(kept)) : localStorage.removeItem(KEEP); } catch { /* lasts for this visit */ } };
export const isKept = () => !!kept;
export const keepLink = () => (kept ? `${location.origin}/feeds#k=${kept.secret}` : "");
/** Copying feeds to a second key would split them; a browser that already keeps some joins the two. */
export async function peek(secret) {
  const { id, key } = await keysFrom(secret), r = await fetch(`/api/keep/${id}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json();
  return { rev: j.rev, state: await unseal(key, j.blob) };
}
export function adopt(secret, found) { const mine = state.feeds.length; pull(); mergeInto(state, found.state, {}); kept = { secret, rev: found.rev, base: {} }; if (!mine) agree(); remember(); write(); if (mine) schedule(); }
export async function startKeeping() {
  if (!kept) kept = { secret: b64(crypto.getRandomValues(new Uint8Array(16))), rev: 0, base: {} };
  try { await push(); } catch (e) { if (!kept.rev) kept = null; throw e; }
  return keepLink();
}
export async function stopKeeping() { if (!kept) return; const { id } = await keysFrom(kept.secret); const r = await fetch(`/api/keep/${id}`, { method: "DELETE" }); if (!r.ok) throw new Error("delete failed"); kept = null; remember(); }

let timer, busy = null, again = false, sentAs = "";
function schedule() { if (kept?.rev) { clearTimeout(timer); timer = setTimeout(() => push().catch(() => {}), 2500); } }
export function push() { if (busy) { again = true; return busy; } busy = doPush().finally(() => { busy = null; if (again) { again = false; schedule(); } }); return busy; }
async function doPush() {
  const { secret } = kept, { id, key } = await keysFrom(secret);
  for (let i = 0; i < 4; i++) {
    const now = JSON.stringify(state); if (kept?.rev && now === sentAs) return;
    const r = await fetch(`/api/keep/${id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ rev: kept.rev, blob: await seal(key, state) }) });
    if (r.ok) { if (kept) { kept.rev = (await r.json()).rev; kept.base = Object.fromEntries(JSON.parse(now).feeds.map((f) => [f.id, f.u])); remember(); } sentAs = now; return; }
    if (r.status !== 409) throw new Error(String(r.status));
    const theirs = await peek(secret);
    kept.rev = theirs ? theirs.rev : 0;
    if (theirs) { pull(); mergeInto(state, theirs.state, kept.base); write(); }
  }
}
/** Pick up what another device did. Resolves true when something changed here. */
export async function sync() {
  if (!kept?.rev) return false;
  const found = await peek(kept.secret).catch(() => undefined);
  if (!found || found.rev === kept.rev) return false;
  pull(); const before = JSON.stringify(state);
  mergeInto(state, found.state, kept.base); kept.rev = found.rev;
  const after = JSON.stringify(state); if (after === JSON.stringify(found.state)) { agree(); sentAs = after; } remember(); write(); schedule();
  return after !== before;
}
if (typeof localStorage !== "undefined") pull();
