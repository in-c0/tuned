// The YouTube channels somebody already has. With the extension (extension/), the page learns their names
// and opens things in the right one. Without it, YouTube's own picker asks, and then goes to the same place.
import { words } from "./rank.js";
let known = { version: "", connected: false, channels: [], readAt: 0, signedOut: false }, listener = () => {};
let taken = () => {}, gotBrought = () => {};
/** What somebody brought from a page of YouTube. Handed over once, and then the extension has forgotten it. */
export const askBrought = () => new Promise((ok) => { gotBrought = ok; say({ do: "brought?" }); setTimeout(() => ok(null), 2500); });
/** Videos somebody stayed with on YouTube, in a channel whose feed may learn from it, and those they took back there. */
export const whenStayed = (fn) => { taken = fn; };
const say = (m) => window.postMessage({ tuned: "page", ...m }, location.origin);
addEventListener("message", (e) => {
  if (e.source !== window || e.origin !== location.origin || e.data?.tuned !== "extension") return;
  if ("brought" in e.data) return void gotBrought(e.data.brought);
  const { version, connected, channels, readAt, signedOut, stayed, unstayed } = e.data, before = JSON.stringify(known);
  known = { version: String(version || ""), connected: !!connected, readAt: +readAt || 0, signedOut: !!signedOut, channels: (Array.isArray(channels) ? channels : []).filter((c) => /^[0-9a-f]{24}$/.test(c?.key)) };
  if (JSON.stringify(known) !== before) listener();
  const good = (l) => (Array.isArray(l) ? l : []).filter((s) => /^[\w-]{11}$/.test(s?.id) && /^[0-9a-f]{24}$/.test(s?.key)).slice(0, 200), a = good(stayed), b = good(unstayed);
  if (a.length || b.length) { taken(a, b); say({ do: "took", stayed: a.map(({ id, key, at }) => ({ id, key, at })), unstayed: b.map(({ id, key, at }) => ({ id, key, at })) }); }
});
export const youtube = () => known;
export const whenKnown = (fn) => { listener = fn; say({ do: "hello" }); };
export const connect = () => say({ do: "connect" });
export const disconnect = () => say({ do: "disconnect" });
/** What a feed is about, so that YouTube can say when a video is for another channel: the words of its subject, those it learned to want, and its makers. */
const top = (o) => Object.entries(o).filter(([, w]) => w >= 0.5).sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 20);
const knows = (f) => ({ subject: [...new Set(words(f.name))].slice(0, 20), words: top(f.profile.terms), makers: [...new Set([...top(f.profile.by), ...f.channels.map((c) => c.name)])].slice(0, 40) });
/** Which interest each channel belongs to, so YouTube itself can show their names. Stays in this browser. */
export const tellInterests = (feeds) => { if (!known.connected) return; const list = feeds.filter((f) => f.yt?.key && !f.away).map((f) => ({ name: f.name, color: f.color, key: f.yt.key, learn: f.ytl === f.yt.key, ...knows(f) })); say({ do: "interests", list }); };
export const here = (yt) => !!yt?.key && known.channels.some((c) => c.key === yt.key);
/** Open `next`, a place on YouTube, as this channel. */
export function openAs(yt, next) {
  if (here(yt)) return say({ do: "go", key: yt.key, name: yt.name, next });
  window.open(`https://www.youtube.com/channel_switcher?next=${encodeURIComponent(next)}`, "_blank", "noopener");
}
/** The one video a link leads to, in any of the shapes YouTube hands out, or null. Words around the link are somebody's sentence, not a link. */
export function linked(said) {
  const t = String(said || "").trim(); if (!t || /\s/.test(t)) return null;
  let u; try { u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); } catch { return null; }
  const at = u.hostname.toLowerCase().replace(/^(www|m|music)\./, ""), v = at === "youtu.be" ? u.pathname.split("/")[1] : at === "youtube.com" || at === "youtube-nocookie.com" ? (u.pathname === "/watch" ? u.searchParams.get("v") : u.pathname.match(/^\/(?:shorts|live|embed|v)\/([^/]+)/)?.[1]) : "";
  return /^[\w-]{11}$/.test(v || "") ? v : null;
}
