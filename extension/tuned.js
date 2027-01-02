// Between the Tuned page and the extension. The page is told channel names only after its owner pressed
// "Show my channels" there, and it is never told an address, a token or an account number.
(() => {
  const say = (m) => window.postMessage({ tuned: "extension", ...m }, location.origin);
  const keep = chrome.storage.local;
  async function tell() {
    const s = await keep.get(["connected", "channels", "readAt", "signedOut", "stayed", "unstayed"]);
    say({ version: chrome.runtime.getManifest().version, connected: !!s.connected, channels: s.connected ? s.channels || [] : [], readAt: s.connected ? s.readAt || 0 : 0, signedOut: !!(s.connected && s.signedOut), stayed: s.connected ? s.stayed || [] : [], unstayed: s.connected ? s.unstayed || [] : [] });
  }
  const errand = (e) => chrome.runtime.sendMessage({ do: "errand", errand: e });
  addEventListener("message", async (e) => {
    if (e.source !== window || e.origin !== location.origin || e.data?.tuned !== "page") return;
    const m = e.data;
    if (m.do === "hello") return tell();
    if (m.do === "connect") { await keep.set({ connected: true }); await tell(); return errand({ what: "read" }); }
    if (m.do === "disconnect") { await keep.clear(); return tell(); }
    if (!(await keep.get("connected")).connected) return;
    if (m.do === "interests" && Array.isArray(m.list)) return keep.set({ interests: m.list.slice(0, 500).map((i) => ({ name: String(i.name).slice(0, 60), learn: i.learn === true, subject: (Array.isArray(i.subject) ? i.subject : []).slice(0, 20).map((w) => String(w).slice(0, 40)), words: (Array.isArray(i.words) ? i.words : []).slice(0, 40).map((w) => String(w).slice(0, 40)), makers: (Array.isArray(i.makers) ? i.makers : []).slice(0, 40).map((m) => String(m).slice(0, 80)), color: /^#[0-9a-f]{6}$/i.test(i.color) ? i.color : "#17150F", key: String(i.key).slice(0, 24) })) });
    // The page has put these into its feeds, so they need not be kept here any longer.
    if (m.do === "took" && Array.isArray(m.stayed) && Array.isArray(m.unstayed)) { const s = await keep.get(["stayed", "unstayed"]), not = (l) => (x) => !l.some((y) => y.id === x.id && y.key === x.key && (y.at ?? 0) === (x.at ?? 0)); return keep.set({ stayed: (s.stayed || []).filter(not(m.stayed)), unstayed: (s.unstayed || []).filter(not(m.unstayed)) }); }
    if (m.do === "brought?") { const { brought } = await keep.get("brought"); await keep.remove("brought"); return say({ brought: brought && Date.now() - brought.at < 600_000 ? brought : null }); }
    if (m.do === "go") return errand({ what: "go", key: String(m.key), name: String(m.name || "").slice(0, 80), next: String(m.next || "/").slice(0, 300) });
  });
  chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && (c.channels || c.connected || c.signedOut || c.stayed?.newValue?.length || c.unstayed?.newValue?.length)) tell(); });
  tell();
})();
