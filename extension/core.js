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
  const videoOf = (href) => { let u; try { u = new URL(href, YT); } catch { return null; } const v = u.pathname === "/watch" ? u.searchParams.get("v") : u.pathname.match(/^\/shorts\/([^/]+)/)?.[1]; return u.origin === YT && /^[\w-]{11}$/.test(v || "") ? v : null; };
  const picker = (next) => `${YT}/channel_switcher?next=${encodeURIComponent(place(next) || "/")}`;
  globalThis.TunedCore = { parse, named, shared, place, door, activeOf, videoOf, picker };
})();
