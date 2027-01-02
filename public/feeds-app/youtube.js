// The YouTube channels somebody already has. With the extension (extension/), the page learns their names
// and opens things in the right one. Without it, YouTube's own picker asks, and then goes to the same place.
let known = { version: "", connected: false, channels: [], readAt: 0, signedOut: false }, listener = () => {};
let taken = () => {};
/** Videos somebody stayed with on YouTube, in a channel whose feed may learn from it, and those they took back there. */
export const whenStayed = (fn) => { taken = fn; };
const say = (m) => window.postMessage({ tuned: "page", ...m }, location.origin);
addEventListener("message", (e) => {
  if (e.source !== window || e.origin !== location.origin || e.data?.tuned !== "extension") return;
  const { version, connected, channels, readAt, signedOut, stayed, unstayed } = e.data, before = JSON.stringify(known);
  known = { version: String(version || ""), connected: !!connected, readAt: +readAt || 0, signedOut: !!signedOut, channels: (Array.isArray(channels) ? channels : []).filter((c) => /^[0-9a-f]{24}$/.test(c?.key)) };
  if (JSON.stringify(known) !== before) listener();
  const good = (l) => (Array.isArray(l) ? l : []).filter((s) => /^[\w-]{11}$/.test(s?.id) && /^[0-9a-f]{24}$/.test(s?.key)).slice(0, 200), a = good(stayed), b = good(unstayed);
  if (a.length || b.length) { taken(a, b); say({ do: "took", stayed: a.map(({ id, key, at }) => ({ id, key, at })), unstayed: b.map(({ id, key }) => ({ id, key })) }); }
});
export const youtube = () => known;
export const whenKnown = (fn) => { listener = fn; say({ do: "hello" }); };
export const connect = () => say({ do: "connect" });
export const disconnect = () => say({ do: "disconnect" });
/** Which interest each channel belongs to, so YouTube itself can show their names. Stays in this browser. */
export const tellInterests = (feeds) => { if (known.connected) say({ do: "interests", list: feeds.filter((f) => f.yt?.key).map((f) => ({ name: f.name, color: f.color, key: f.yt.key, learn: f.ytl === 1 })) }); };
export const here = (yt) => !!yt?.key && known.channels.some((c) => c.key === yt.key);
/** Open `next`, a place on YouTube, as this channel. */
export function openAs(yt, next) {
  if (here(yt)) return say({ do: "go", key: yt.key, name: yt.name, next });
  window.open(`https://www.youtube.com/channel_switcher?next=${encodeURIComponent(next)}`, "_blank", "noopener");
}
