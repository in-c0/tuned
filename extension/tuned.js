// Between the Tuned page and the extension. The page is told channel names only after its owner pressed
// "Show my channels" there, and it is never told an address, a token or an account number.
(() => {
  const say = (m) => window.postMessage({ tuned: "extension", ...m }, location.origin);
  const keep = chrome.storage.local;
  async function tell() {
    const s = await keep.get(["connected", "channels", "readAt", "signedOut"]);
    say({ version: chrome.runtime.getManifest().version, connected: !!s.connected, channels: s.connected ? s.channels || [] : [], readAt: s.connected ? s.readAt || 0 : 0, signedOut: !!(s.connected && s.signedOut) });
  }
  const errand = (e) => chrome.runtime.sendMessage({ do: "errand", errand: e });
  addEventListener("message", async (e) => {
    if (e.source !== window || e.origin !== location.origin || e.data?.tuned !== "page") return;
    const m = e.data;
    if (m.do === "hello") return tell();
    if (m.do === "connect") { await keep.set({ connected: true }); await tell(); return errand({ what: "read" }); }
    if (m.do === "disconnect") { await keep.clear(); return tell(); }
    if (!(await keep.get("connected")).connected) return;
    if (m.do === "interests" && Array.isArray(m.list)) return keep.set({ interests: m.list.slice(0, 500).map((i) => ({ name: String(i.name).slice(0, 60), color: /^#[0-9a-f]{6}$/i.test(i.color) ? i.color : "#17150F", key: String(i.key).slice(0, 24) })) });
    if (m.do === "go") return errand({ what: "go", key: String(m.key), name: String(m.name || "").slice(0, 80), next: String(m.next || "/").slice(0, 300) });
  });
  chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && (c.channels || c.connected || c.signedOut)) tell(); });
  tell();
})();
