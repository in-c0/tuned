// The page somebody made public from one of their feeds: what they chose, and two ways to use it.
import { BUILD_COMMIT } from "./build-info";
import { SITE_ORIGIN, esc } from "./pages";
import type { PublicFeed } from "./people";

const lum = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const on = (hex: string) => (1.05 / (lum(hex) + 0.05) > (lum(hex) + 0.05) / 0.0573 ? "#FFFFFF" : "#17150F");
const CSS = `.pub .head{border-radius:0 0 28px 28px}.pub .who{font-size:18px;font-weight:600;margin:-4px 0 18px}.pub .do{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.pub .do .big{background:var(--on);color:var(--c)}.pub .head a{color:inherit}.pub .shot{display:block}.pub .end{border-top:1px solid var(--rule);padding:22px 0;color:var(--soft);display:grid;gap:14px;justify-items:start;max-width:60ch}.pub .end button{color:var(--soft);text-decoration:underline;text-underline-offset:3px;min-height:44px}`;
function shell(title: string, desc: string, image: string, body: string, path = ""): string {
  const v = encodeURIComponent(BUILD_COMMIT.slice(0, 12));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="robots" content="noindex"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE_ORIGIN}${path}">${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">` : ""}<meta name="theme-color" content="#F4F0E6"><link rel="icon" href="/icon-192.png"><link rel="stylesheet" href="/feeds-app/feeds.css?v=${v}"><style>${CSS}</style></head><body>${body}</body></html>`;
}
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export function publicFeedPage(p: PublicFeed): string {
  const f = p.feed, who = p.curator || "Somebody", n = p.picks.length;
  const take = esc(JSON.stringify({ ref: `c:${p.id}`, name: who, about: f.name }));
  return shell(`${f.name}, chosen by ${who}`, `${n} ${n === 1 ? "video" : "videos"} about ${f.name} that ${who} chose on Tuned.`, `https://i.ytimg.com/vi/${p.picks[0].id.slice(3)}/hqdefault.jpg`, `<main class="wrap pub" style="--c:${f.color};--on:${on(f.color)}"><section class="head"><div class="headrow"><a class="round" href="/feeds">tuned.</a></div>
  <h1 style="margin:22px 0 14px">${esc(f.name)}</h1><p class="who">Chosen by ${esc(who)} · ${n} ${n === 1 ? "video" : "videos"}</p>
  <div class="do"><button class="big" data-follow data-take="${take}">Follow in my feeds</button><button class="round" data-copy data-id="${esc(p.id)}">Copy this feed</button></div></section>
  <p class="status">${p.curator ? `${esc(who)} is a name somebody typed, not checked by Tuned. ` : "Whoever made this page left no name. "}Following brings what ${esc(who)} chooses next into a feed of yours, and that feed still learns only from you. A copy starts from the same channels and dials and goes its own way.</p>
  <div class="list">${p.picks.map((x) => `<article class="item" data-id="${esc(x.id)}"><a class="shot" href="https://www.youtube.com/watch?v=${esc(x.id.slice(3))}" target="_blank" rel="noopener noreferrer" aria-label="Watch on YouTube: ${esc(x.title)}"><img src="https://i.ytimg.com/vi/${esc(x.id.slice(3))}/hqdefault.jpg" alt="" loading="lazy"></a><h3 class="t">${esc(x.title)}</h3><p class="by">${esc(x.by)} on YouTube · chosen ${day(x.at)}</p></article>`).join("")}</div>
  <div class="end"><p>On Tuned, each of your interests gets its own feed, and you decide how it chooses. Free, without an account.</p><a class="line" href="/feeds">Make a feed of your own</a><p>The videos belong to their makers.</p><button data-report>Report this page</button></div></main>
  <script>addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;var t=b.dataset;if(t.take||"copy" in t){try{sessionStorage.setItem("tuned.take",t.take||JSON.stringify({copy:t.id}))}catch(x){}location.href="/feeds"}if("report" in t){b.disabled=true;fetch("/api/public/${p.id}/report",{method:"POST"}).then(function(){b.textContent="Thank you. It is reported."})}})</script>`, `/c/${p.id}`);
}
export function goneFeedPage(held: boolean): string {
  return shell("This page is gone", "Whoever made this page took it down.", "", `<main class="wrap"><header class="top"><a class="mark" href="/feeds">tuned.</a></header><h1>${held ? "This page is being checked." : "This page is gone."}</h1><p class="sub">${held ? "People reported it, so it is out of sight until somebody has looked." : "Whoever made it took it down, or the link is not complete."}</p><p><a class="line" style="display:inline-flex;align-items:center;text-decoration:none" href="/feeds">Make a feed of your own</a></p></main>`);
}
