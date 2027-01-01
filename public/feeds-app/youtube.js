// The YouTube channels somebody already has. With the extension (extension/), the page learns their names
// and opens things in the right one. Without it, YouTube's own picker asks, and then goes to the same place.
let known = { version: "", connected: false, channels: [], readAt: 0, signedOut: false }, listener = () => {};
const say = (m) => window.postMessage({ tuned: "page", ...m }, location.origin);
addEventListener("message", (e) => {
  if (e.source !== window || e.origin !== location.origin || e.data?.tuned !== "extension") return;
  const { version, connected, channels, readAt, signedOut } = e.data, before = JSON.stringify(known);
  known = { version: String(version || ""), connected: !!connected, readAt: +readAt || 0, signedOut: !!signedOut, channels: (Array.isArray(channels) ? channels : []).filter((c) => /^[0-9a-f]{24}$/.test(c?.key)) };
  if (JSON.stringify(known) !== before) listener();
});
export const youtube = () => known;
export const whenKnown = (fn) => { listener = fn; say({ do: "hello" }); };
export const connect = () => say({ do: "connect" });
export const disconnect = () => say({ do: "disconnect" });
/** Which interest each channel belongs to, so YouTube itself can show their names. Stays in this browser. */
export const tellInterests = (feeds) => { if (known.connected) say({ do: "interests", list: feeds.filter((f) => f.yt?.key).map((f) => ({ name: f.name, color: f.color, key: f.yt.key })) }); };
export const here = (yt) => !!yt?.key && known.channels.some((c) => c.key === yt.key);
/** Open `next`, a place on YouTube, as this channel. */
export function openAs(yt, next) {
  if (here(yt)) return say({ do: "go", key: yt.key, name: yt.name, next });
  window.open(`https://www.youtube.com/channel_switcher?next=${encodeURIComponent(next)}`, "_blank", "noopener");
}
