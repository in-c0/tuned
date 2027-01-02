// Opens tabs for the Tuned page. An errand is known only by a one-time number kept here, so no website can
// make YouTube change channel by linking to it. robots.txt is the lightest page on youtube.com: nothing
// plays there and nothing is recommended, so it is a safe place to change channel before a video opens.
const TUNED = /^https:\/\/(www\.)?justtuned\.com\/(feeds|\?|#|$)/;
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  (async () => {
    if (m.do === "errand" && TUNED.test(sender.url || "")) {
      const n = crypto.randomUUID();
      await chrome.storage.session.set({ [`errand:${n}`]: { ...m.errand, at: Date.now() } });
      await chrome.tabs.create({ url: `https://www.youtube.com/robots.txt#tuned=${n}`, openerTabId: sender.tab.id, index: sender.tab.index + 1 });
      return true;
    }
    if (m.do === "take") {
      const k = `errand:${m.n}`, e = (await chrome.storage.session.get(k))[k];
      await chrome.storage.session.remove(k);
      return e && Date.now() - e.at < 60_000 ? e : null;
    }
    // To look through what was brought: never into a feed by itself.
    // Kept in memory only, for the one tab it was opened for, and gone with it.
    if (m.do === "brought") { const tab = await chrome.tabs.create({ url: "about:blank", openerTabId: sender.tab.id, index: sender.tab.index + 1 }); await chrome.storage.session.set({ [`brought:${tab.id}`]: m.page }); await chrome.tabs.update(tab.id, { url: "https://justtuned.com/feeds#b" }); return true; }
    if (m.do === "brought?" && TUNED.test(sender.url || "")) { const k = `brought:${sender.tab.id}`, p = (await chrome.storage.session.get(k))[k]; await chrome.storage.session.remove(k); return p && Date.now() - p.at < 600_000 ? p : null; }
    if (m.do === "drop") return chrome.storage.session.clear();
    if (m.do === "close") return chrome.tabs.remove(sender.tab.id);
  })().then((r) => reply(r ?? null), () => reply(null));
  return true;
});
chrome.tabs.onRemoved.addListener((id) => chrome.storage.session.remove(`brought:${id}`));
