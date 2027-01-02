// Reading YouTube's own list of the channels this browser is signed in to. No network and no page here,
// so test/extension.test.ts can run it. The list comes from the address YouTube's own account menu asks.
(() => {
  const YT = "https://www.youtube.com";
  const text = (t) => (typeof t === "string" ? t : t?.simpleText ?? (t?.runs || []).map((r) => r.text).join("") ?? "");

  /** Every channel in the answer, in YouTube's order. `id` and `go` name accounts and never leave this origin. */
  function parse(body) {
    const data = JSON.parse(body.replace(/^\)\]\}'\s*/, "")), out = []; let accounts = 0;
    (function walk(x, account) {
      if (!x || typeof x !== "object") return;
      const section = x.accountSectionListRenderer, item = x.accountItem || x.accountItemRenderer;
      if (section) { const h = section.header?.googleAccountHeaderRenderer; return walk(Object.values(section), { email: text(h?.email), n: ++accounts }); }
      if (item) {
        const tokens = item.serviceEndpoint?.selectActiveIdentityEndpoint?.supportedTokens || [], token = (k) => tokens.find((t) => t[k])?.[k];
        const go = token("accountSigninToken")?.signinUrl || "", page = token("pageIdToken")?.pageId, sync = token("datasyncIdToken")?.datasyncIdToken;
        const name = text(item.accountName);
        // A Brand Account's number, else the account's own. The order of sign-in (authuser) changes, so it is never used.
        const id = page ? `page:${page}` : sync ? `sync:${sync}` : account?.email ? `mail:${account.email}:${name}` : "";
        if (name && go && id && !item.isDisabled) out.push({ id, go, name, handle: text(item.channelHandle), photo: item.accountPhoto?.thumbnails?.at(-1)?.url || "", email: account?.email || "", group: account?.n || 1, active: !!item.isSelected });
        return;
      }
      for (const v of Object.values(x)) walk(v, account);
    })(data, null);
    return out;
  }
  /** What the rest of the extension and the Tuned page may know: a name for the channel that cannot be turned back. */
  async function named(list) {
    return Promise.all(list.map(async (c) => {
      const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`tuned channel ${c.id}`)));
      return { ...c, key: [...d.subarray(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("") };
    }));
  }
  const mask = (email) => email.replace(/^([^@]{1,2})[^@]*?([^@]?)(?=@)/, "$1…$2");
  const shared = ({ key, name, handle, photo, email, group, active }) => ({ key, name, handle, photo: /^https:\/\/[\w.-]+\.(ggpht|googleusercontent)\.com\//.test(photo) ? photo : "", account: mask(email), group, active });

  /** A place on YouTube to go after switching, or null. Never another site and never YouTube's own doors. */
  function place(next) {
    let u; try { u = new URL(next, YT); } catch { return null; }
    if (u.origin !== YT || /^\/(signin|logout|redirect|channel_switcher|robots\.txt|oops)/.test(u.pathname)) return null;
    return u.pathname + u.search;
  }
  /** YouTube's own address for becoming this channel. It ends at robots.txt, where nothing can play, so the
   *  channel is checked before the video is opened. */
  function door(go) {
    const u = new URL(go, YT);
    if (u.origin !== YT || u.pathname !== "/signin") return null;
    u.searchParams.set("next", "/robots.txt"); return u.href;
  }
  /** The channel YouTube says is on. When it marks none, or several, that is not known. */
  const activeOf = (list) => { const on = list.filter((c) => c.active); return on.length === 1 ? on[0] : null; };
  const videoOf = (href) => { let u; try { u = new URL(href, YT); } catch { return null; } const v = u.pathname === "/watch" ? u.searchParams.get("v") : u.pathname.match(/^\/(?:shorts|live)\/([^/]+)/)?.[1]; return u.origin === YT && /^[\w-]{11}$/.test(v || "") ? v : null; };
  /** The interest a video plainly belongs to when it is not the one that is on, or null. Said only when one other channel's words or makers are in it and
   *  the channel that is on has none: a wrong hint costs more than none. Words it only learned ("small", "hand") are never enough without one of the subject itself. */
  function belongs(about, interests, key) {
    const t = ` ${String(about).toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ")} `, said = t.split(" ").filter(Boolean);
    const has = (l) => new Set((l || []).filter((w) => said.some((s) => s === w || w.length > 3 && s.startsWith(w) && s.length - w.length < 4)));
    const points = (i) => (i.makers || []).some((m) => m.length > 3 && t.includes(` ${m.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `)) ? 3 : ((own, more) => (own >= 2 || own && more >= 2 ? own + more : own ? 1 : more ? 0.5 : 0))(has(i.subject).size, has((i.words || []).filter((w) => !(i.subject || []).includes(w))).size);
    const by = new Map(); for (const i of interests) by.set(i.key, Math.max(by.get(i.key) || 0, points(i)));
    if (!key || (by.get(key) || 0) >= 1) return null;
    const [a, b] = [...by].filter(([k]) => k !== key).sort((x, y) => y[1] - x[1]);
    return a && a[1] >= 2 && a[1] > (b?.[1] || 0) ? a[0] : null;
  }
  /** What a page of YouTube's shows, as its reader sees it: videos with their makers, and channels. `links` are the page's own links with their text, in order. */
  function shown(links) {
    const videos = new Map(), makers = new Map();
    for (const { href, text, card } of links) {
      let u; try { u = new URL(href, YT); } catch { continue; } if (u.origin !== YT) continue;
      const v = videoOf(u.href), t = String(text || "").replace(/\s+/g, " ").trim();
      if (v) { const had = videos.get(v) || { id: v, title: "", by: "", card }; if (!had.title && t && !/^[\d:.\s]+$/.test(t)) had.title = t.slice(0, 300); videos.set(v, had); continue; }
      let path; try { path = decodeURIComponent(u.pathname); } catch { continue; }
      const at = path.match(/^\/(@[^/]+|channel\/UC[\w-]{22})\/?$/)?.[1]; if (!at || !t || t.length > 90) continue;
      const ref = at.replace("channel/", ""); if (!makers.has(ref)) makers.set(ref, { ref, name: t, n: 0 });
      for (const x of videos.values()) if (card && x.card === card && !x.by) { x.by = makers.get(ref).name; makers.get(ref).n++; }
    }
    return { videos: [...videos.values()].filter((x) => x.title).map(({ id, title, by }) => ({ id, title, by })).slice(0, 200), makers: [...makers.values()].sort((a, b) => b.n - a.n).slice(0, 300) };
  }
  const picker = (next) => `${YT}/channel_switcher?next=${encodeURIComponent(place(next) || "/")}`;
  globalThis.TunedCore = { parse, named, shared, place, door, activeOf, videoOf, belongs, shown, picker };
})();
