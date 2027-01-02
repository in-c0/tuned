// On YouTube: says which channel is watching, and opens a video in the channel it belongs to.
// YouTube has one active channel per browser profile. So after a switch this asks YouTube which channel is
// on before it opens the video, and when another tab switches, this tab starts nothing new until asked.
// It does nothing at all before "Show my channels" was pressed on Tuned.
(() => {
  // YouTube's own pages on the way through a switch. What to check on arrival is left for the page after them.
  if (window.top !== window || location.pathname === "/signin") return;
  const { parse, named, shared, place, door, activeOf, videoOf, belongs, shown, picker } = TunedCore;
  const keep = chrome.storage.local, SWITCH = "tuned.switch", BACK = "tuned.back", ASKED = "tuned.asked";
  const note = (k, v) => { try { v ? sessionStorage.setItem(k, JSON.stringify(v)) : sessionStorage.removeItem(k); } catch { /* lasts for this page */ } };
  const noted = (k) => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } };
  const here = () => location.pathname + location.search;

  // ---------- nothing plays until the channel is known ----------
  let arriving = noted(SWITCH); note(SWITCH, null);
  if (arriving && Date.now() - arriving.at > 300_000) arriving = null;
  // A link from a message, a mail or another site opens in whichever channel happens to be on. That is stopped until somebody says where it belongs.
  // Coming from YouTube itself or from Tuned, going back and reloading are left alone.
  const from = (() => { try { return new URL(document.referrer).hostname; } catch { return ""; } })();
  let outside = !arriving && !!videoOf(location.href) && performance.getEntriesByType("navigation")[0]?.type === "navigate" && !/(^|\.)(youtube\.com|justtuned\.com)$/.test(from);
  // Asked and not answered: loading the page again is no answer. Once the address was left, the question is over.
  if (noted(ASKED) === here() && performance.getEntriesByType("navigation")[0]?.type === "reload") outside = !arriving; else note(ASKED, null);
  let holding = !!arriving || outside;
  // The player's own keys must not start or enlarge what is stopped.
  for (const k of ["keydown", "keypress", "keyup"]) addEventListener(k, (e) => { if (!outside || !over.firstChild || e.target === host || e.key.length > 1 && !/^(Arrow|Enter|Home|End)/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); e.preventDefault(); over.querySelector("button")?.focus(); }, true);
  const held = new Set(), PREVIEW = "ytd-video-preview,#video-preview,#inline-preview-player";
  const pause = (v) => { if (!v.paused) { v.pause(); held.add(v); } };
  const hold = (e) => { if (!holding || !(e.target instanceof HTMLMediaElement)) return; e.target.pause(); held.add(e.target); if (moved && !e.target.closest(PREVIEW)) ask(); };
  const stop = () => { holding = true; document.querySelectorAll("video,audio").forEach(pause); };
  document.addEventListener("play", hold, true); document.addEventListener("playing", hold, true);
  function release(play = true) { holding = false; if (play) for (const v of held) v.play().catch(() => {}); held.clear(); }

  // ---------- channels ----------
  let channels = [], interests = [], mine = null, moved = null, lost = false;
  /** Ask YouTube now. Names only are kept; the addresses for switching are asked for again every time. */
  async function read() {
    const r = await fetch("/getAccountSwitcherEndpoint", { credentials: "same-origin", signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
    if (!r.ok) throw new Error(String(r.status));
    const list = await named(parse(await r.text()));
    if (!list.length) throw new Error("no channels");
    if (!(await keep.get("connected")).connected) throw new Error("disconnected");
    channels = list;
    await keep.set({ channels: list.map(shared), readAt: Date.now(), active: activeOf(list)?.key || "", signedOut: false });
    return list;
  }
  const feedsOf = (key) => interests.filter((i) => i.key === key);
  const label = (c) => feedsOf(c.key).map((i) => i.name).join(", ") || c.name;
  const color = (c) => feedsOf(c.key)[0]?.color || "#17150F";

  async function go(key, next, name) {
    const to = place(next); if (!to) return;
    const sent = outside; outside = false; note(ASKED, null); stop(); cover(`Switching to ${name}…`);
    let list; try { list = await read(); } catch { return stuck("YouTube did not say which channels you are signed in to.", to); }
    const c = list.find((x) => x.key === key), now = activeOf(list);
    if (!c) return stuck(`${name} is not among the channels signed in here.`, to);
    if (now && now.key !== key) note(BACK, { key: now.key, url: !sent && place(here()) || "/" });
    if (now?.key === key) {
      if (to !== here()) return location.assign(to);
      if (mine?.key !== key) return location.reload(); // opened in another channel: everything on it is that one's
      cover(null); moved = null; release(); return paint();
    }
    const url = door(c.go); if (!url) return stuck("YouTube changed how switching works.", to);
    note(SWITCH, { key, name, next: to, at: Date.now() });
    location.assign(url);
  }

  // ---------- screen ----------
  const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.startsWith("on") ? e.addEventListener(k.slice(2), v) : k === "style" ? e.style.cssText = v : k in e ? e[k] = v : e.setAttribute(k, v); e.append(...kids.filter((x) => x != null && x !== false)); return e; };
  const CSS = `
:host{all:initial}*{box-sizing:border-box;margin:0}[hidden]{display:none!important}
.ui{font:500 15px/1.25 ui-sans-serif,system-ui,sans-serif;color:#17150F;letter-spacing:-.01em}
button,input{font:inherit;color:inherit;letter-spacing:inherit}button{border:0;background:none;cursor:pointer;text-align:left}
:focus-visible{outline:3px solid #2A63F6;outline-offset:2px}
.bar{position:fixed;left:16px;bottom:16px;display:flex;gap:6px;z-index:2147483000;max-width:calc(100vw - 32px)}
.pill{min-height:44px;padding:0 16px;border-radius:22px;background:#F4F0E6;box-shadow:0 2px 14px #0005;font-weight:650;display:flex;align-items:center;gap:10px;min-width:0}
.pill span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pill small{font-size:13px;color:#6B6558;font-weight:500}
.bar.told{bottom:68px}.pill button{font-weight:650;min-height:44px;text-decoration:underline;text-underline-offset:3px}.pill.warn{background:#F2B705}.pill.warn small{color:#17150F}
.dot{width:14px;height:14px;border-radius:50%;flex:none;background:var(--c)}
.grab{position:fixed;z-index:2147483000;min-height:36px;padding:0 13px;border-radius:18px;background:#F4F0E6;box-shadow:0 2px 10px #0006;font-weight:650;font-size:14px}
.grab:hover,.pill:hover{background:#fff}.grab.meant{box-shadow:0 0 0 3px var(--c),0 2px 12px #0007;max-width:min(300px,80vw);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.back{position:fixed;inset:0;background:#17150F88;z-index:2147483001;display:grid;place-items:center;padding:16px}
.panel{background:#F4F0E6;border-radius:26px;width:min(460px,100%);max-height:min(680px,92vh);overflow:auto;padding:22px 20px 20px}
h2{font-size:25px;line-height:1.05;letter-spacing:-.035em;font-weight:750}
.about{color:#6B6558;margin-top:6px;overflow-wrap:anywhere}
input{width:100%;border:0;border-bottom:2px solid #17150F;background:none;padding:10px 0;font-size:17px;margin-top:10px}
ul{list-style:none;padding:0;margin:14px 0 0;display:grid;gap:4px}
.row{display:grid;grid-template-columns:36px 1fr auto;gap:12px;align-items:center;width:100%;min-height:56px;padding:8px 10px;border-radius:16px}
.row:hover,.row:focus-visible{background:#FFFDF7}.row b{display:block;font-weight:700;font-size:17px;overflow-wrap:anywhere}.row small{color:#6B6558;font-size:13px}
.face{width:36px;height:36px;border-radius:50%;background:var(--c);display:block;object-fit:cover;box-shadow:0 0 0 3px var(--c)}
.foot{border-top:1px solid #DCD5C4;margin-top:14px;padding-top:12px;display:grid;gap:8px}
.big,.line{min-height:46px;border-radius:23px;padding:0 18px;font-weight:650;text-align:center}.big{background:#17150F;color:#F4F0E6}.line{box-shadow:inset 0 0 0 1.5px #17150F}
.cover{position:fixed;inset:0;background:#F4F0E6;z-index:2147483002;display:grid;place-content:center;gap:14px;padding:24px;text-align:left}
.cover h2{font-size:clamp(30px,5vw,52px);max-width:16ch}.cover p{max-width:44ch;font-size:17px;color:#6B6558}.cover div{display:flex;flex-wrap:wrap;gap:8px}`;
  const host = document.createElement("tuned-for-youtube"), root = host.attachShadow({ mode: "closed" });
  const ui = h("div", { className: "ui" }), bar = h("div", { className: "bar", hidden: true }), over = h("div"), told = h("div", { className: "bar told" }), grab = h("button", { className: "grab", hidden: true }, "Watch in…");
  const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet];
  ui.append(bar, told, grab, over); root.append(ui); document.documentElement.append(host);

  function cover(title, lines = [], actions = []) {
    over.replaceChildren(); if (!title) return;
    over.append(h("div", { className: "cover", role: "alert" }, h("h2", {}, title), ...lines.map((l) => h("p", {}, l)), actions.length ? h("div", {}, ...actions) : null));
    over.querySelector("button")?.focus();
  }
  const act = (name, fn, kind = "line") => h("button", { className: kind, onclick: fn }, name);
  /** Something did not work. Nothing plays, and the way YouTube itself offers is one press away. */
  function stuck(why, next) { cover("Not switched", [why, "Nothing is playing."], [act("Choose on YouTube", () => location.assign(picker(next)), "big"), act("Stay here", () => { if (location.pathname === "/robots.txt") return location.assign("/"); cover(null); release(false); paint(); })]); }

  function panel(next) {
    const v = next && videoOf(next), elsewhere = v && v !== videoOf(location.href), list = h("ul"), before = document.activeElement;
    const title = h("h2", {}, outside ? "Which channel is this for?" : v ? "Watch in…" : "Switch channel");
    const close = () => { if (outside) return; over.replaceChildren(); before?.focus?.(); };
    const draw = (q = "") => list.replaceChildren(...[...channels].sort((a, b) => (outside ? b.active - a.active : 0) || !!feedsOf(b.key).length - !!feedsOf(a.key).length).filter((c) => `${label(c)} ${c.name} ${c.handle}`.toLowerCase().includes(q.toLowerCase())).map((c) => {
      const face = c.photo ? h("img", { className: "face", src: shared(c).photo, alt: "", style: `--c:${color(c)}` }) : h("i", { className: "face", style: `--c:${color(c)}` });
      return h("li", {}, h("button", { className: "row", onclick: () => go(c.key, next || here(), label(c)) }, face, h("span", {}, h("b", {}, label(c)), h("small", {}, [feedsOf(c.key).length ? c.name : "", c.handle, shared(c).account].filter(Boolean).join(" · "))), c.active ? h("small", {}, "On now") : null));
    }));
    draw();
    const find = channels.length > 8 && h("input", { type: "search", placeholder: `Find one of ${channels.length}`, "aria-label": "Find a channel", oninput: (e) => draw(e.target.value) });
    const box = h("div", { className: "panel", role: "dialog", "aria-modal": "true", "aria-label": title.textContent }, title, mine && v && !elsewhere && !outside ? h("p", { className: "about" }, `It is already open here, so ${label(mine)} may have counted it. To undo that, take it out of its history before you switch.`) : outside ? h("p", { className: "about" }, "The link came from outside YouTube. The video is stopped until you choose.") : null, find, list,
      h("div", { className: "foot" }, outside ? act("None of them: watch privately", () => { note(ASKED, null); location.replace(`https://justtuned.com/feeds#w=${v}`); }, "big") : null, outside ? act("Don’t ask about links", () => { asks = false; keep.set({ asks: false }); const on = activeOf(channels) || mine; go(on.key, here(), label(on)); }) : null, elsewhere ? act("Watch privately, or save for later", () => { close(); window.open(`https://justtuned.com/feeds#w=${v}`, "_blank", "noopener"); }) : null, mine && v && !elsewhere && !outside ? act(`Open the history of ${label(mine)}`, async () => { close(); let on; try { on = activeOf(await read()); } catch { stop(); return stuck("YouTube did not say which channel is on, so this could be another one's history.", here()); } on?.key === mine.key ? window.open("/feed/history", "_blank", "noopener") : go(mine.key, "/feed/history", label(mine)); }) : null, asks || outside ? null : act("Ask first when a link comes from elsewhere", () => { asks = true; keep.set({ asks: true }); close(); }), PLACES[location.pathname] && !v ? act(`Start a feed from ${PLACES[location.pathname]}`, () => { close(); bring(); }) : null, outside ? null : act("Close", close)));
    box.addEventListener("keydown", (e) => {
      e.stopPropagation();
      const all = [...box.querySelectorAll("button,input")], i = all.indexOf(root.activeElement), step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (e.key === "Escape") close();
      if (step) { e.preventDefault(); all[(i + step + all.length) % all.length].focus(); }
      if (e.key === "Tab") { const end = e.shiftKey ? 0 : all.length - 1; if (i === end) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); } }
    });
    over.replaceChildren(h("div", { className: "back", onmousedown: (e) => { if (outside && e.target === e.currentTarget) e.preventDefault(); }, onclick: (e) => { if (e.target === e.currentTarget) close(); } }, box));
    (find || list.querySelector("button"))?.focus();
  }

  /** What somebody already has: only when they press it, only what this page shows them now, and nothing goes anywhere until they have looked through it on Tuned. */
  const PLACES = { "/feed/channels": "your subscriptions", "/feed/subscriptions": "your subscriptions", "/feed/history": "your history", "/": "what YouTube shows you", "/playlist": "this playlist" };
  /** What a link is called, and nothing that lies around it: on YouTube one link can hold the picture, its length and "Watch later", or a channel's whole description. */
  const NAMED = "#video-title,h3,ytd-channel-name #text,#channel-title #text,#channel-title,.yt-lockup-metadata-view-model__title";
  const nameOf = (a) => { const e = a.matches(NAMED) ? a : a.closest("h3") || a.querySelector(NAMED); return (e ? e.getAttribute("title") || e.textContent : a.title || (!a.childElementCount ? a.textContent : videoOf(a.href) ? "" : [...a.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(" ").trim() || a.querySelector("span,yt-formatted-string")?.textContent || "")).replace(/, [\d.,]+ ?(thousand|million|billion|[KMB])? views$/i, ""); };
  async function bring() {
    const shownNow = (q) => [...document.querySelectorAll(q)].find((e) => e.getClientRects().length), root1 = location.pathname === "/playlist" && shownNow("ytd-playlist-video-list-renderer") || shownNow("ytd-browse #primary") || shownNow("main") || document.body;
    const links = [...root1.querySelectorAll("a[href]")].filter((a) => !a.closest("ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-promoted-video-renderer,ytd-playlist-header-renderer,ytd-playlist-sidebar-renderer")).map((a) => ({ href: a.href, text: nameOf(a), card: a.closest(`${CARD},ytd-channel-renderer`) })), cards = new Map(), got = shown(links.map((l) => ({ ...l, card: l.card ? cards.get(l.card) ?? (cards.set(l.card, cards.size + 1), cards.size) : 0 })));
    if (!got.videos.length && !got.makers.length) return cover("Nothing to bring from here", ["Scroll until you see what you want to bring, then press it again."], [act("Close", () => cover(null))]);
    await chrome.runtime.sendMessage({ do: "brought", page: { ...got, from: PLACES[location.pathname] || "this page", key: mine?.key || "", at: Date.now() } });
  }
  /** A link from elsewhere: nothing goes on playing until it is said which channel it is for, or none. */
  let asks = true;
  function where() { note(ASKED, here()); panel(here()); }
  /** Something was about to start here after YouTube moved to another channel in another tab. */
  function ask() {
    if (over.firstChild) return;
    cover(`YouTube is on ${label(moved)} now`, [`It changed in another tab. This page was opened in ${label(mine)}.`], [act(`Switch back to ${label(mine)}`, () => go(mine.key, here(), label(mine)), "big"), act(`Watch in ${label(moved)}`, () => location.reload())]);
  }
  /** `moved`: the channel YouTube has moved to since this page was opened, in another tab. */
  function paint() {
    const other = moved;
    if (lost) { bar.replaceChildren(h("button", { className: "pill warn", onclick: () => location.assign(picker(here())) }, h("span", {}, "Channel unknown"), h("small", {}, "See your channels on YouTube"))); bar.hidden = false; return; }
    if (!mine || channels.length < 2 && !PLACES[location.pathname]) { bar.hidden = true; return; }
    const back = noted(BACK), home = back && channels.find((c) => c.key === back.key), kids = [];
    if (other) kids.push(h("button", { className: "pill warn", onclick: () => go(mine.key, here(), label(mine)) }, h("span", {}, `YouTube is now on ${label(other)}`), h("small", {}, `Switch back to ${label(mine)}`)));
    else {
      kids.push(h("button", { className: "pill", "aria-label": `Watching in ${label(mine)}. Switch channel`, title: "Alt+W", style: `--c:${color(mine)}`, onclick: () => panel(videoOf(location.href) ? here() : null) }, h("i", { className: "dot" }), h("span", {}, `Watching as ${label(mine)}`), h("small", {}, channels.length < 2 ? "Start a feed from here" : PLACES[location.pathname] ? "Switch, or start a feed" : "Switch")));
      if (home && back.key !== mine.key) kids.push(h("button", { className: "pill", onclick: () => { note(BACK, null); go(back.key, back.url, label(home)); } }, h("span", {}, `← Back to ${label(home)}`)));
    }
    bar.replaceChildren(...kids); bar.hidden = false;
  }

  // ---------- what somebody stays with, for the feeds they said may learn from it ----------
  // Nothing is noted unless a feed on Tuned was told, by name, to learn from the channel that is on. It stays on this computer until the Tuned page takes it.
  const learns = () => !!mine && !moved && !holding && feedsOf(mine.key).some((i) => i.learn);
  let at = { id: "", last: 0, when: 0, secs: new Set(), done: false }, film = "";
  // YouTube changes the address before the picture. While the film is still the one that ran under the last address, it counts for nothing.
  const filmOf = (v) => `${v.currentSrc}|${v.duration}`;
  document.addEventListener("timeupdate", (e) => {
    const v = e.target; if (!e.isTrusted || !(v instanceof HTMLVideoElement) || v.closest(PREVIEW) || v.closest(".ad-showing") || !learns()) return;
    const id = videoOf(location.href); if (!id || !Number.isFinite(v.duration) || v.duration <= 0) return;
    if (at.id !== id) at = { id, old: at.id ? film : "", last: v.currentTime, when: Date.now(), secs: new Set(), done: false };
    if (at.old && at.old === filmOf(v)) { at.last = v.currentTime; at.when = Date.now(); return; }
    if (at.old) { at.old = ""; at.last = v.currentTime; at.when = Date.now(); } film = filmOf(v);
    // No faster than a clock: dragging along the bar is not watching.
    const d = v.currentTime - at.last, real = (Date.now() - at.when) / 1000; at.when = Date.now(); if (!v.seeking && d > 0 && d < 3 && d < real * v.playbackRate * 1.2 + 0.3) for (let t = Math.floor(at.last); t < v.currentTime; t++) at.secs.add(t); at.last = v.currentTime;
    if (at.done || at.secs.size < Math.min(Math.max(v.duration / 2, Math.min(5, v.duration * 0.8)), 600)) return; at.done = true; stayed(id, v.duration);
  }, true);
  async function stayed(id, seconds) {
    const key = mine.key;
    // YouTube's public description of the video, asked without saying who asks. The page's own title can still be the previous video's.
    let o; try { const r = await fetch(`/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, { credentials: "omit" }); if (!r.ok) return; o = await r.json(); } catch { return; }
    if (!o.title || !learns() || mine.key !== key) return;
    const had = (await keep.get("stayed")).stayed || [];
    await keep.set({ stayed: [...had.filter((s) => s.id !== id || s.key !== key), { id, key, title: String(o.title).slice(0, 400), by: String(o.author_name || "").slice(0, 200), seconds: Math.round(seconds), at: Date.now() }].slice(-200) });
    flash(feedsOf(key).filter((i) => i.learn).map((i) => i.name).join(", "), id, key);
  }
  /** Said where it happens, and taken back there. */
  let fading;
  function flash(names, id, key) {
    const p = h("div", { className: "pill", role: "status" }, h("span", {}, `${names} learned from this`), h("button", { onclick: async () => { const l = (await keep.get(["connected", "stayed", "unstayed"])); if (!l.connected) return told.replaceChildren(); await keep.set({ stayed: (l.stayed || []).filter((s) => s.id !== id || s.key !== key), unstayed: [...(l.unstayed || []), { id, key, at: Date.now() }].slice(-200) }); p.replaceChildren(h("span", {}, "Forgotten")); } }, "Forget it"));
    told.replaceChildren(p); clearTimeout(fading); fading = setTimeout(() => told.replaceChildren(), 12000);
  }

  // "Watch in…" appears on whichever thumbnail the pointer is on.
  let over1 = null;
  document.addEventListener("pointerover", (e) => {
    if (e.target === host) return;
    const a = e.target instanceof Element && e.target.closest('a[href*="/watch?"],a[href*="/shorts/"]'), r = a && a.getBoundingClientRect();
    if (!a || channels.length < 2 || !videoOf(a.href) || r.width < 110 || r.height < 60) { grab.hidden = true; return; }
    over1 = a.href; grab.hidden = false; hint(a); grab.style.left = `${r.left + 8}px`; grab.style.top = `${Math.max(8, r.top + 8)}px`;
  }, true);
  /** The thumbnail of something for another interest says so before it is opened here, and one press opens it there. */
  let meant = null;
  const CARD = "ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer,yt-lockup-view-model,ytd-playlist-video-renderer";
  function hint(a) {
    const card = a.closest(CARD) || a, key = mine && !moved ? belongs(`${card.textContent.slice(0, 600)} ${a.getAttribute("aria-label") || ""} ${a.title || ""}`, interests, mine.key) : null;
    meant = channels.find((c) => c.key === key) || null; grab.textContent = meant ? `Switch to ${label(meant)}?` : "Watch in…"; grab.title = meant ? `Changes YouTube to ${label(meant)} in every tab, and opens this there` : ""; grab.classList.toggle("meant", !!meant); grab.style.setProperty("--c", meant ? color(meant) : "");
  }
  addEventListener("scroll", () => { grab.hidden = true; }, { passive: true, capture: true });
  grab.addEventListener("pointerenter", () => document.querySelectorAll(PREVIEW).forEach((p) => p.querySelectorAll("video").forEach((v) => v.pause())));
  grab.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); grab.hidden = true; if (meant) go(meant.key, place(over1), label(meant)); else panel(over1); });
  document.addEventListener("keydown", (e) => { if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyW" && (channels.length > 1 || channels.length && PLACES[location.pathname])) { e.preventDefault(); const a = document.activeElement?.closest?.("a[href]"); panel(a && videoOf(a.href) ? a.href : videoOf(location.href) ? here() : null); } }, true);
  addEventListener("pageshow", (e) => { if (e.persisted && over.firstChild) location.reload(); });

  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== "local") return;
    if (c.interests) interests = c.interests.newValue || [];
    if (c.connected && !c.connected.newValue) { channels = []; mine = moved = null; lost = false; note(BACK, null); if (outside) { outside = false; note(ASKED, null); cover(null); } told.replaceChildren(); grab.hidden = true; release(false); return paint(); }
    if (c.asks) asks = c.asks.newValue !== false;
    if (c.active?.newValue && mine && outside) { channels = channels.map((x) => ({ ...x, active: x.key === c.active.newValue })); if (over.querySelector(".panel")) where(); }
    if (c.active?.newValue && mine && !outside) { const now = c.active.newValue; moved = now === mine.key ? null : channels.find((x) => x.key === now) || null; holding = !!moved; if (!moved) cover(null); }
    if (c.interests || c.active) paint();
  });

  // ---------- arriving ----------
  async function start() {
    const s = await keep.get(["interests", "connected", "channels", "asks"]); interests = s.interests || []; asks = s.asks !== false;
    if (outside && (!s.connected || !asks || (s.channels || []).length < 2)) { outside = false; note(ASKED, null); release(); }
    if (outside) note(ASKED, here()), cover("One moment…", ["Finding out which channel is on."]);
    if (!s.connected) return release(), host.remove();
    const n = location.pathname === "/robots.txt" && location.hash.match(/^#tuned=([\w-]+)$/)?.[1];
    if (location.pathname === "/robots.txt" && !n && !arriving) return host.remove();
    if (n) {
      const e = await chrome.runtime.sendMessage({ do: "take", n }); if (!e) return cover("This link was already used.", ["Go back to Tuned and press it again."]);
      if (e.what === "go") return go(e.key, e.next, e.name);
      cover("Reading your channels…");
      try { await read(); return chrome.runtime.sendMessage({ do: "close" }); } catch {
        await keep.set({ signedOut: true });
        return cover("YouTube did not show any channels", ["Sign in to YouTube in this browser, then press Show my channels on Tuned again."], [act("Open YouTube", () => location.assign("/"), "big")]);
      }
    }
    if (arriving) cover(`Switching to ${arriving.name}…`);
    try { mine = activeOf(await read()); lost = !mine; } catch { lost = true; if (!(await keep.get("connected")).connected) { outside = lost = false; note(ASKED, null); cover(null); release(); return host.remove(); } }
    if (!arriving) { if (outside && mine && channels.length > 1) { stop(); paint(); return where(); } if (outside) { outside = false; note(ASKED, null); cover(null); } release(); return paint(); }
    if (lost) return stuck("YouTube did not say which channel is on.", arriving.next);
    if (mine.key !== arriving.key) return stuck(`YouTube is still on ${label(mine)}.`, arriving.next);
    if (here() !== arriving.next) return location.replace(arriving.next);
    cover(null); release(); paint();
  }
  start();
})();
