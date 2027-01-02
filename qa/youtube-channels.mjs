// The shipped extension, unchanged, in a real Chromium against a stand-in for YouTube that has one active
// channel per browser, as YouTube does. It shows that our side works. It does not show that YouTube answers
// as the stand-in does: that needs somebody's real channels (loops/channels/README.md).
//   npx wrangler dev --local --port 8787 &   node qa/youtube-channels.mjs [folder for screenshots]   (SCALE=1 gives the 1280 x 800 the Chrome Web Store asks for)
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");

const LOCAL = process.env.TUNED_URL || "http://localhost:8787", SHOTS = process.argv[2];
const EXT = fileURLToPath(new URL("../extension", import.meta.url));
const V1 = "aaaaaaaaaaa", V2 = "bbbbbbbbbbb", V3 = "ccccccccccc", V4 = "ddddddddddd", V5 = "eeeeeeeeeee", V6 = "fffffffffff", V7 = "ggggggggggg";
// Six seconds of a real file, for what depends on a real length.
const FILM = (() => { const f = join(mkdtempSync(join(tmpdir(), "film-")), "f.webm"); execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=160x90:r=10:d=9", "-c:v", "libvpx", "-b:v", "60k", "-g", "10", f]); return `data:video/webm;base64,${readFileSync(f).toString("base64")}`; })();
const yt = { active: "111", deaf: false, lands: "", reads: 0, switches: 0 };
const ACCOUNTS = [["sam@example.com", [["111", "Sam Lee", "@samlee"], ["222", "qubits at night", "@qubitsatnight"], ["333", "rooms i like", "@roomsilike"]]], ["sam.work@example.com", [["444", "Sam Lee", "@saml-work"]]]];
const list = () => `)]}'\n${JSON.stringify({ data: { actions: [{ getMultiPageMenuAction: { menu: { multiPageMenuRenderer: { sections: ACCOUNTS.map(([email, cs], u) => ({ accountSectionListRenderer: { header: { googleAccountHeaderRenderer: { name: { simpleText: "Sam" }, email: { simpleText: email } } }, contents: [{ accountItemSectionRenderer: { contents: cs.map(([id, name, handle]) => ({ accountItem: { accountName: { simpleText: name }, channelHandle: { simpleText: handle }, isSelected: yt.active === id, accountPhoto: { thumbnails: [] }, serviceEndpoint: { selectActiveIdentityEndpoint: { supportedTokens: [...(id === "222" || id === "333" ? [{ pageIdToken: { pageId: id } }] : []), { datasyncIdToken: { datasyncIdToken: `${id}||` } }, { accountSigninToken: { signinUrl: `/signin?authuser=${u}&pageid=${id}&next=%2F` } }] } } } })) } }] } })) } } } }] } })}`;
const page = (path) => `<!doctype html><title>YouTube stand-in</title><body style="font:16px sans-serif;margin:0;background:#fff"><h1 style="padding:16px">Stand-in, signed in as ${yt.active}</h1><div style="display:flex;gap:16px;padding:16px">${[V1, V2].map((v) => `<a id="t-${v}" href="/watch?v=${v}" style="display:block;width:320px;height:180px;background:#cdd"><img alt="" width="320" height="180" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a>`).join("")}</div>
${path.startsWith("/watch") ? `<canvas hidden></canvas><video muted width="320"></video><script>const c=document.querySelector("canvas"),x=c.getContext("2d");setInterval(()=>x.fillRect(Math.random()*99,0,9,9),40);const v=document.querySelector("video");v.srcObject=c.captureStream(25);v.play().catch(()=>{})</script>` : ""}`;

const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "tuned-")), { channel: "chromium", viewport: { width: 1280, height: 800 }, deviceScaleFactor: SHOTS ? Number(process.env.SCALE || 2) : 1, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
ctx.setDefaultTimeout(8000);
const errors = []; ctx.on("page", (p) => p.on("pageerror", (e) => errors.push(String(e))));
await ctx.route(/^https:\/\/www\.youtube\.com\//, (r) => {
  const u = new URL(r.request().url()), html = (body) => r.fulfill({ status: 200, contentType: "text/html", headers: { "content-security-policy": "require-trusted-types-for 'script'" }, body });
  if (u.pathname === "/robots.txt") return r.fulfill({ contentType: "text/plain", body: "User-agent: *" });
  if (u.pathname === "/getAccountSwitcherEndpoint") { yt.reads++; return r.fulfill({ contentType: "application/json", body: list() }); }
  if (u.pathname === "/oembed") return r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ title: "A quiet room with one good lamp", author_name: "Someone" }) });
  if (u.pathname === "/signin") { yt.switches++; if (!yt.deaf) yt.active = u.searchParams.get("pageid"); return html(`<meta http-equiv="refresh" content="0;url=${(yt.lands || u.searchParams.get("next")).replace(/"/g, "")}">`); }
  if (u.pathname === "/feed/history") return html(`<!doctype html><title>YouTube stand-in</title><main><h1>Stand-in, signed in as ${yt.active}</h1>${[["hhhhhhhhhh1", "Lattice surgery, slowly", "@quantumlab", "Quantum Lab"], ["hhhhhhhhhh2", "My cousin's wedding", "@cousin", "Cousin"], ["hhhhhhhhhh3", "Surface codes on a blackboard", "@quantumlab", "Quantum Lab"]].map(([v, t, h, n]) => `<ytd-video-renderer style="display:block;padding:8px"><a href="/watch?v=${v}" title="${t}">${t}</a> <a href="/${h}">${n}</a></ytd-video-renderer>`).join("")}</main>`);
  if (u.pathname === "/hints") return html(`<!doctype html><title>YouTube stand-in</title><h1>Stand-in, signed in as ${yt.active}</h1><div style="display:flex;gap:16px;padding:16px">${[[V4, "Interior design for three small rooms"], [V3, "Qubits at night, a lecture on interior design"]].map(([v, t]) => `<a id="h-${v}" href="/watch?v=${v}" aria-label="${t}" style="display:block;width:320px;height:180px;background:#cdd"></a>`).join("")}</div>`);
  if ([V3, V4, V5, V6, V7].includes(u.searchParams.get("v"))) return html(`<!doctype html><title>YouTube stand-in</title><h1>Stand-in, signed in as ${yt.active}</h1><video muted autoplay width="320" src="${FILM}"></video>`);
  return html(page(u.pathname));
});
await ctx.route(/^https:\/\/justtuned\.com\//, async (r) => { const u = new URL(r.request().url()); const a = await fetch(LOCAL + u.pathname + u.search, { method: r.request().method(), body: r.request().postData() || undefined, headers: { "content-type": r.request().headers()["content-type"] || "text/plain" } }); await r.fulfill({ status: a.status, headers: Object.fromEntries([...a.headers].filter(([k]) => !/encoding|length/.test(k))), body: Buffer.from(await a.arrayBuffer()) }); });
await ctx.route(/youtube-nocookie|ytimg|openalex|itunes/, (r) => r.fulfill({ body: "" }));

const shot = (p, n) => SHOTS && p.screenshot({ path: join(SHOTS, `${n}.png`), animations: "disabled" });
const step = async (name, fn) => { await fn(); console.log("ok  ", name); };
const ui = (p) => p.evaluate(() => document.querySelector("tuned-for-youtube") && 1);
// The extension's own screen is in a closed shadow root, so it is reached the way a person reaches it: keyboard and pointer.
const title = (p, re) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector("h1")?.textContent || ""), re.source);
const playing = (p) => p.evaluate(() => { const v = document.querySelector("video"); return !!v && !v.paused; });
const until = async (fn, what) => { for (let i = 0; i < 120; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what); };

// As when somebody presses a video on YouTube. Without this an address counts as a link from elsewhere.
const FROM = { referer: "https://www.youtube.com/" };
const t = await ctx.newPage();
/** A channel gets a feed: what it is for is asked, because its name alone may say nothing. */
const feedFor = async (n, what) => { await t.locator(".chan").nth(n).locator("select").selectOption("new"); await t.locator("[name=about]").fill(what); await t.getByRole("button", { name: "Make the feed" }).click(); await t.locator(".chan").nth(3).waitFor(); };
await step("before anybody presses anything, the extension does nothing on YouTube", async () => {
  await t.goto("https://www.youtube.com/"); await t.waitForTimeout(400); assert.equal(yt.reads, 0);
});
await step("somebody with channels starts from the first screen and sees all four, by account", async () => {
  await t.goto("https://justtuned.com/"); await shot(t, "1-first");
  await t.getByRole("button", { name: /already keep several/ }).click(); await shot(t, "2-connect");
  assert.equal(await t.locator(".chan").count(), 0, "channel names were shown before anybody asked");
  await t.getByRole("button", { name: "Show my channels" }).click();
  await t.locator(".chan").nth(3).waitFor();
  await until(() => ctx.pages().length <= 2, "the YouTube tab did not close by itself");
  assert.match(await t.locator("dialog").innerText(), /sa…m@example\.com[^]*sa…k@example\.com/); assert.doesNotMatch(await t.locator("dialog").innerHTML(), /sam@|signin|222/);
});
await step("two channels of one name get a feed each", async () => {
  await feedFor(0, "gardening"); await feedFor(3, "pottery");
  assert.equal(await t.locator(".chan .chip").count(), 2); assert.equal(new Set(await t.locator(".chan .chip").allInnerTexts()).size, 2);
  await t.evaluate(() => { const s = JSON.parse(localStorage.getItem("tuned.feeds.v1")); for (const f of s.feeds) s.gone[f.id] = Date.now(); s.feeds = []; localStorage.setItem("tuned.feeds.v1", JSON.stringify(s)); });
  await t.reload(); await t.getByRole("button", { name: /already keep several/ }).click(); await t.locator(".chan").nth(3).waitFor();
});
await step("each channel gets an interest", async () => {
  await feedFor(1, "qubits at night"); await feedFor(2, "interior design rooms");
  assert.equal(await t.locator(".chan .chip").count(), 2); await shot(t, "3-channels");
  const s = await t.evaluate(() => JSON.parse(localStorage.getItem("tuned.feeds.v1"))); assert.equal(s.feeds.length, 2); assert.match(s.feeds[0].yt.key, /^[0-9a-f]{24}$/);
});
await step("Open goes to that channel's own YouTube home", async () => {
  const [p] = await Promise.all([ctx.waitForEvent("page"), t.locator(".chan").nth(1).getByRole("button", { name: /Open/ }).click()]);
  await title(p, /as 222/); assert.equal(new URL(p.url()).pathname, "/"); assert.equal(yt.active, "222"); await p.waitForTimeout(400); await shot(p, "4-native"); await p.close();
});
await step("from the front page a channel is one press, and from inside any feed two", async () => {
  await t.goto("https://justtuned.com/"); await t.locator("[data-face]").nth(3).waitFor(); assert.equal(await t.locator("[data-face]").count(), 4); await shot(t, "4b-home");
  let [p] = await Promise.all([ctx.waitForEvent("page"), t.locator("[data-face]").nth(2).click()]); await title(p, /as 333/); await p.close();
  await t.locator(".tile[data-open]").first().click(); await t.locator(".sw").click(); await t.locator(".ids li").nth(3).waitFor(); await shot(t, "4c-switch");
  assert.match(await t.locator(".ids").innerText(), /Tuned feed, with a YouTube channel[^]*@saml-work/);
  [p] = await Promise.all([ctx.waitForEvent("page"), t.locator(".ids [data-loose]").last().click()]); await title(p, /as 444/); await p.close();
  await t.locator(".sw").click(); [p] = await Promise.all([ctx.waitForEvent("page"), t.locator(".ids [data-yt]").first().click()]); await title(p, /as (222|333)/); await p.close(); yt.active = "222";
});
const y = await ctx.newPage();
await step("Watch in…: a video for another interest opens there, in two presses, and plays only there", async () => {
  await y.goto("https://www.youtube.com/"); await ui(y); await y.waitForTimeout(500);
  const b = await y.locator(`#t-${V2}`).boundingBox(); await y.mouse.move(b.x + 150, b.y + 90); await y.waitForTimeout(150); await shot(y, "5-hover");
  await y.mouse.click(b.x + 40, b.y + 26); await y.waitForTimeout(150); await shot(y, "6-watch-in");
  await y.keyboard.press("ArrowDown"); await y.keyboard.press("Enter");
  await title(y, /as 333/); assert.equal(y.url(), `https://www.youtube.com/watch?v=${V2}`); await until(() => playing(y), "the video never started"); await shot(y, "7-arrived");
});
await step("a video plainly for another interest says so before it is opened, and one press opens it there", async () => {
  yt.active = "222"; await y.goto("https://www.youtube.com/hints"); await y.waitForTimeout(500); let b = await y.locator(`#h-${V4}`).boundingBox(); await y.mouse.move(b.x + 200, b.y + 120); await y.waitForTimeout(150); await shot(y, "6b-hint");
  await y.mouse.click(b.x + 60, b.y + 26); await title(y, /as 333/); assert.equal(y.url(), `https://www.youtube.com/watch?v=${V4}`);
  // The one that is also about the channel that is on is left alone: the button opens the list instead of switching.
  yt.active = "222"; await y.goto("https://www.youtube.com/hints"); await y.waitForTimeout(500); b = await y.locator(`#h-${V3}`).boundingBox(); await y.mouse.move(b.x + 200, b.y + 120); await y.waitForTimeout(150); const n = yt.switches; await y.mouse.click(b.x + 40, b.y + 26); await y.waitForTimeout(400); assert.equal(yt.switches, n, "it switched on a guess"); await y.keyboard.press("Escape");
  yt.active = "222"; await y.goto("https://www.youtube.com/"); await y.waitForTimeout(400); b = await y.locator(`#t-${V2}`).boundingBox(); await y.mouse.move(b.x + 150, b.y + 90); await y.waitForTimeout(150); await y.mouse.click(b.x + 40, b.y + 26); await y.waitForTimeout(150); await y.keyboard.press("ArrowDown"); await y.keyboard.press("Enter"); await title(y, /as 333/);
});
await step("one press goes back to where they were", async () => {
  await y.waitForTimeout(200); await y.mouse.click(430, 800 - 38); await title(y, /as 222/); assert.equal(new URL(y.url()).pathname, "/");
});
await step("a switch YouTube did not make is noticed, and nothing plays", async () => {
  yt.deaf = true; await y.waitForTimeout(300);
  const b = await y.locator(`#t-${V1}`).boundingBox(); await y.mouse.move(b.x + 150, b.y + 90); await y.waitForTimeout(150); await y.mouse.click(b.x + 40, b.y + 26);
  await y.waitForTimeout(150); await y.keyboard.press("ArrowDown"); await y.keyboard.press("Enter");
  await y.waitForTimeout(1200); assert.equal(new URL(y.url()).pathname, "/robots.txt", "the video was opened in the wrong channel"); await shot(y, "8-not-switched"); yt.deaf = false;
});
await step("when YouTube ends the switch somewhere else, the chosen video still opens", async () => {
  yt.lands = "/"; await y.goto("https://www.youtube.com/"); await y.waitForTimeout(400); const b = await y.locator(`#t-${V1}`).boundingBox(); await y.mouse.move(b.x + 150, b.y + 90); await y.waitForTimeout(150); await y.mouse.click(b.x + 40, b.y + 26);
  await y.waitForTimeout(150); await y.keyboard.press("ArrowDown"); await y.keyboard.press("Enter"); await y.waitForURL(`**/watch?v=${V1}`); await title(y, /as 333/); yt.lands = ""; yt.active = "222";
});
await step("another website cannot make YouTube switch", async () => {
  const n = yt.switches; await y.goto("https://www.youtube.com/robots.txt#tuned=11111111-1111-1111-1111-111111111111"); await y.waitForTimeout(500); assert.equal(yt.switches, n);
});
await step("a tab opened in another channel says so, and starts nothing by itself", async () => {
  await y.goto(`https://www.youtube.com/watch?v=${V1}`, FROM); await y.waitForTimeout(400); await until(() => playing(y), "the video never started");
  const z = await ctx.newPage(); yt.active = "333"; await z.goto("https://www.youtube.com/"); await z.waitForTimeout(500); await z.close(); await y.bringToFront(); await y.waitForTimeout(200); await shot(y, "9-moved");
  await y.evaluate(() => { const v = document.querySelector("video"); v.pause(); v.play().catch(() => {}); }); await y.waitForTimeout(300); assert.equal(await playing(y), false, "a new video started in the other channel"); await shot(y, "9b-asked");
  await y.keyboard.press("Enter"); await until(async () => yt.active === "222" && await playing(y).catch(() => false), "it did not switch back and go on"); await title(y, /as 222/);
});
await step("choosing the channel YouTube is already on reloads a page that was opened in another", async () => {
  const z = await ctx.newPage(); yt.active = "333"; await z.goto("https://www.youtube.com/"); await z.waitForTimeout(400); await z.close(); await y.bringToFront();
  await y.keyboard.press("Alt+w"); await y.waitForTimeout(150); await y.keyboard.press("ArrowDown"); await y.keyboard.press("Enter"); await title(y, /as 333/);
});
await step("a link from elsewhere is stopped until it is said where it belongs", async () => {
  yt.active = "222"; const k = await ctx.newPage(); await k.goto(`https://www.youtube.com/watch?v=${V1}`); await k.waitForTimeout(900); assert.equal(await playing(k), false, "it played before anybody chose"); await shot(k, "15-from-elsewhere");
  await k.reload(); await k.waitForTimeout(900); assert.equal(await playing(k), false, "loading it again was taken for an answer"); await k.goto("https://www.youtube.com/"); await k.goto(`https://www.youtube.com/watch?v=${V1}`, FROM); await until(() => playing(k), "it asked again on a way through YouTube"); await k.reload(); await until(() => playing(k), "a reload after that asked again");
  await k.goto("about:blank"); await k.goto(`https://www.youtube.com/watch?v=${V1}`); await k.waitForTimeout(900); assert.equal(await playing(k), false); await k.mouse.click(1100, 300); await k.keyboard.press("k"); await k.keyboard.press("f"); assert.equal(await k.evaluate(() => !!document.fullscreenElement), false);
  await k.keyboard.press("Enter"); await until(() => playing(k), "the channel that is on did not play it"); await title(k, /as 222/);
  await k.reload(); await k.waitForTimeout(700); await until(() => playing(k), "a reload asked again");
  const last = async (n) => { await k.keyboard.press("ArrowUp"); for (let i = 1; i < n; i++) await k.keyboard.press("ArrowUp"); await k.keyboard.press("Enter"); };
  await k.goto("about:blank"); await k.goto(`https://www.youtube.com/watch?v=${V2}`); await k.waitForTimeout(900); await last(2); await k.waitForURL(`https://justtuned.com/feeds#w=${V2}`); await k.getByText("A quiet room").waitFor(); assert.equal(yt.active, "222");
  await k.goto(`https://www.youtube.com/watch?v=${V2}`, { referer: "https://mail.example/" }); await k.waitForTimeout(900); await k.keyboard.press("Escape"); await k.waitForTimeout(300); assert.equal(await playing(k), false, "Escape let it play");
  await k.keyboard.press("ArrowDown"); await k.keyboard.press("Enter"); await until(async () => yt.active === "333", "it did not change channel"); await k.waitForURL(`**/watch?v=${V2}`); await title(k, /as 333/); await until(() => playing(k), "it did not play in the chosen channel");
  { const b = await k.evaluate(() => JSON.parse(sessionStorage.getItem("tuned.back"))); assert.equal(b.url, "/", "going back would play the link in the channel it was kept out of"); }
  await k.goto("about:blank"); await k.goto(`https://www.youtube.com/watch?v=${V1}`); await k.waitForTimeout(900); await last(1); await until(() => playing(k), "declining did not play it");
  await k.goto("about:blank"); await k.goto(`https://www.youtube.com/watch?v=${V1}`); await until(() => playing(k), "it asked after being told not to"); await k.keyboard.press("Alt+w"); await k.waitForTimeout(200); await shot(k, "17-mistake");
  { const o = await ctx.newPage(); yt.active = "222"; await o.goto("https://www.youtube.com/"); await o.waitForTimeout(400); await o.close(); yt.active = "444"; } // moved twice, the second time unseen
  await k.bringToFront(); await k.keyboard.press("Escape"); await k.keyboard.press("Alt+w"); await k.waitForTimeout(200); await last(3); await k.waitForURL("**/feed/history"); await title(k, /as 333/); await k.close(); yt.active = "222";
});
await step("watching privately changes no feed; saving changes only the one chosen", async () => {
  const before = await t.evaluate(() => localStorage.getItem("tuned.feeds.v1")), w = await ctx.newPage();
  await w.goto(`https://justtuned.com/feeds#w=${V2}`); await w.getByText("A quiet room").waitFor(); await shot(w, "10-private");
  assert.equal(await w.evaluate(() => localStorage.getItem("tuned.feeds.v1")), before);
  await w.locator("[data-save]", { hasText: /rooms/i }).click();
  const a = JSON.parse(before).feeds, z = await w.evaluate(() => JSON.parse(localStorage.getItem("tuned.feeds.v1")).feeds);
  assert.deepEqual(z.find((f) => /qubits/i.test(f.name)), a.find((f) => /qubits/i.test(f.name))); const r = z.find((f) => /rooms/i.test(f.name)); assert.equal(r.sent[0].id, `yt:${V2}`); assert.ok(r.lessons.length); await w.close();
});
const learned = () => t.evaluate(() => JSON.parse(localStorage.getItem("tuned.feeds.v1")).feeds.map((f) => [f.yt?.name, f.lessons.filter((l) => l.a && !l.x).map((l) => l.k.split("|")[0])]));
const count = async (name) => (await learned()).find(([n]) => n === name)[1].length, total = async () => (await learned()).reduce((n, [, l]) => n + l.length, 0);
await step("watching on YouTube teaches nothing until a feed is told it may, and then only the feed of that channel", async () => {
  yt.active = "222"; await t.goto("https://justtuned.com/"); await y.goto(`https://www.youtube.com/watch?v=${V3}`, FROM); await y.waitForTimeout(7000); assert.equal(await total(), 0, "it learned without being told");
  const id = await t.evaluate(() => JSON.parse(localStorage.getItem("tuned.feeds.v1")).feeds.find((f) => f.yt?.name === "qubits at night").id);
  await t.goto(`https://justtuned.com/feeds#f=${id}`); await t.reload(); await t.locator(".tools [data-algo]").click(); await t.locator("[data-ytl]").click(); await shot(t, "12-may-learn"); await t.keyboard.press("Escape"); await t.waitForTimeout(400);
  yt.active = "333"; await y.goto(`https://www.youtube.com/watch?v=${V3}`, FROM); await y.waitForTimeout(7000); assert.equal(await total(), 0, "watching in another channel taught a feed");
  yt.active = "222"; await y.goto(`https://www.youtube.com/watch?v=${V3}`, FROM); await y.waitForTimeout(6000); await shot(y, "13-learned"); await until(async () => await count("qubits at night") === 1, "half watched in its channel, and the feed did not learn"); assert.equal(await total(), 1);
});
await step("what was just learned is said on YouTube, and taken back there", async () => {
  await y.goto(`https://www.youtube.com/watch?v=${V4}`, FROM); await until(async () => await count("qubits at night") === 2, "the second one was not learned"); await shot(y, "14-forget");
  let hit = false; for (let x = 120; x < 620 && !hit; x += 24) { await y.mouse.click(x, 800 - 90); await y.waitForTimeout(80); hit = await count("qubits at night") === 1; } assert.ok(hit, "Forget it on YouTube did nothing");
});
const held = () => ctx.serviceWorkers()[0].evaluate(() => chrome.storage.local.get(["interests", "stayed", "unstayed"]));
const told = async (name) => (await held()).interests.find((i) => i.name === name)?.learn;
await step("the yes belongs to one channel: another channel, an archived feed or a deleted one is not learned from", async () => {
  assert.equal(await told("Qubits at night"), true); const keep = await t.evaluate(() => localStorage.getItem("tuned.feeds.v1"));
  // linked to another channel, by the dialog a person uses
  await t.goto("https://justtuned.com/"); await t.locator("[data-tube]").first().click(); await t.locator(".chan").nth(1).locator("[data-unbind]").click(); await t.locator(".chan").nth(0).locator("select").selectOption({ label: "Qubits at night" }); await t.waitForTimeout(300); assert.equal(await told("Qubits at night"), false, "the yes moved to another channel");
  await t.keyboard.press("Escape"); await t.evaluate((k) => localStorage.setItem("tuned.feeds.v1", k), keep); await t.reload(); await t.waitForTimeout(500); assert.equal(await told("Qubits at night"), true);
  await t.locator("[data-arrange]").click(); await t.locator("dialog li", { hasText: "Qubits" }).locator("[data-m=away]").click(); await t.waitForTimeout(200); assert.equal(await told("Qubits at night"), undefined, "an archived feed goes on learning");
  await t.locator("dialog [data-m=back]").click(); await t.keyboard.press("Escape"); await t.waitForTimeout(300); assert.equal(await told("Qubits at night"), true);
  const id = JSON.parse(keep).feeds.find((f) => f.yt?.name === "qubits at night").id; await t.goto(`https://justtuned.com/feeds#f=${id}`); await t.locator(".tools [data-algo]").click(); await t.locator("[data-a=del]").click(); await t.locator("[data-a=del]").click(); await t.waitForTimeout(300); assert.equal(await told("Qubits at night"), undefined, "a deleted feed goes on learning");
  await t.goto("about:blank"); await t.goto("https://justtuned.com/feeds"); await t.evaluate((k) => localStorage.setItem("tuned.feeds.v1", k), keep); await t.goto("about:blank"); await t.goto(`https://justtuned.com/feeds#f=${id}`); await t.locator(".tools [data-algo]").click(); await t.locator("[data-ytl]").click(); await t.waitForTimeout(150); assert.equal(await told("Qubits at night"), false, "off is not off before the dialog closes"); await t.locator("[data-ytl]").click(); await t.keyboard.press("Escape");
});
await step("dragging along the bar is not watching, and two Tuned tabs learn a thing once", async () => {
  const before = await total(), t2 = await ctx.newPage(); await t2.goto(t.url()); await t2.waitForTimeout(500);
  await y.goto(`https://www.youtube.com/watch?v=${V5}`, FROM); await y.evaluate(async () => { const v = document.querySelector("video"); v.pause(); for (let i = 0; i < 9; i++) { v.currentTime = i; await new Promise((r) => setTimeout(r, 120)); } v.pause(); }); await y.waitForTimeout(600); assert.equal(await total(), before, "dragging counted as watching");
  await y.goto(`https://www.youtube.com/watch?v=${V5}`, FROM); await until(async () => await total() > before, "it was not learned"); await y.waitForTimeout(600); assert.equal(await total(), before + 1, "two tabs learned it twice"); await t2.close(); assert.deepEqual((await held()).stayed, []);
  await t.evaluate((v) => { const s = JSON.parse(localStorage.getItem("tuned.feeds.v1")); window.__n = s.feeds.flatMap((f) => f.lessons).filter((l) => l.k.includes(v)).length; }, V5);
});
await step("off in one Tuned tab is off, whatever another tab said before; and a copy of a feed has no yes of its own", async () => {
  const t2 = await ctx.newPage(), press = async (p, want) => { await p.bringToFront(); await p.locator(".tools [data-algo]").click(); if ((await p.locator("[data-ytl]").getAttribute("aria-checked")) !== String(want)) await p.locator("[data-ytl]").click(); await p.keyboard.press("Escape"); await p.waitForTimeout(300); };
  await press(t, false); await t2.goto(t.url()); await t2.waitForTimeout(500); await press(t2, true); assert.equal(await told("Qubits at night"), true); await press(t, false); assert.equal(await told("Qubits at night"), false, "it was switched off and the extension was not told");
  await press(t, true); await t2.close(); await t.bringToFront(); const here = t.url(); await t.locator(".tools [data-algo]").click(); await t.locator(".adv summary").click(); await t.locator("[data-a=dup]").click(); await t.waitForTimeout(400); assert.equal(await told("Qubits at night 2"), false, "a copy learned without being told"); await t.locator(".tools [data-algo]").click(); await t.locator("[data-a=del]").click(); await t.locator("[data-a=del]").click(); await t.waitForTimeout(600); await t.goto(here); await t.waitForTimeout(300);
});
await step("the next video without a page load: the old film counts for nothing, and a slow start counts", async () => {
  const before = await total(); await y.goto("https://www.youtube.com/watch?v=" + V6, FROM); await y.waitForTimeout(1500);
  await y.evaluate((v) => history.pushState(0, "", `/watch?v=${v}`), V7); await y.waitForTimeout(6000); assert.equal(await total(), before, "the old film was counted for the new address");
  await y.evaluate(async () => { const v = document.querySelector("video"); const b = await (await fetch(v.src)).blob(); v.autoplay = false; v.pause(); v.src = URL.createObjectURL(b); v.load(); await new Promise((r) => setTimeout(r, 3000)); await v.play(); }); await until(async () => await total() === before + 1, "a video that started late never counted");
  assert.ok((await learned()).some(([, l]) => l.includes(`yt:${V7}`)) && !(await learned()).some(([, l]) => l.includes(`yt:${V6}`)));
});
await step("with Tuned closed it waits on this computer, and turned off it stops", async () => {
  const at = t.url(); await t.goto("about:blank"); await y.goto(`https://www.youtube.com/watch?v=${V4}`, FROM); await y.waitForTimeout(7000); await t.goto(at); await until(async () => await count("qubits at night") === 4, "what was watched meanwhile did not arrive");
  await t.locator(".tools [data-algo]").click(); await t.locator("[data-ytl]").click(); await t.keyboard.press("Escape"); await t.waitForTimeout(300); await t.locator(".tools [data-algo]").click(); await t.locator("[data-a=unwatch]").click(); await t.waitForTimeout(500); assert.equal(await total(), 0, "Forget left something");
  await y.goto(`https://www.youtube.com/watch?v=${V3}`, FROM); await y.waitForTimeout(7000); await t.reload(); await t.waitForTimeout(600); assert.equal(await total(), 0, "it went on learning after it was turned off");
});
await step("what somebody already has: read only when pressed, looked through, and only what was ticked goes into a feed", async () => {
  const sent = []; ctx.on("request", (r) => r.url().startsWith("https://justtuned.com/api/") && sent.push(r.url() + (r.postData() || "")));
  yt.active = "111"; await y.goto("https://www.youtube.com/feed/history"); await y.waitForTimeout(600); const brought = () => ctx.serviceWorkers()[0].evaluate(async () => [...Object.keys(await chrome.storage.session.get()), ...Object.keys(await chrome.storage.local.get())].filter((k) => k.startsWith("brought"))); assert.deepEqual(await brought(), [], "it read the history without being asked"); await shot(y, "15-history");
  await y.keyboard.press("Alt+w"); await y.waitForTimeout(200); await shot(y, "16-panel"); await y.keyboard.press("Shift+Tab"); await y.waitForTimeout(50);
  // From the first field backwards: Close, then the one above it.
  const [b] = await Promise.all([ctx.waitForEvent("page"), (async () => { await y.keyboard.press("ArrowUp"); await y.keyboard.press("Enter"); })()]); await b.locator(".bring li").first().waitFor(); await b.waitForTimeout(300); await shot(b, "17-look-through");
  assert.deepEqual(await brought(), [], "the extension kept it after handing it over"); assert.equal(await b.locator(".bring li").count(), 5); const n = (await learned()).length;
  sent.length = 0; await b.locator("[name=n]").fill("Quantum error correction, surface codes"); await b.locator("[data-all]").waitFor(); await b.waitForTimeout(300); assert.equal(await b.locator(".bring input:checked").count(), 0, "something was ticked for them"); assert.match(await b.locator(".bring li").first().innerText(), /Surface codes|Quantum Lab/); await b.locator("[data-all]").click(); await shot(b, "18-ticked"); assert.equal(await b.locator(".bring input:checked").count(), 2); assert.ok(!sent.some((x) => /cousin|wedding|lattice|blackboard/i.test(x)), "something left before the button"); await b.locator("[data-take]").click(); await b.waitForFunction(() => location.hash.startsWith("#f="));
  const f = await b.evaluate(() => JSON.parse(localStorage.getItem("tuned.feeds.v1")).feeds.find((x) => location.hash.includes(x.id))); assert.equal(f.lessons.filter((l) => !l.x).length, 1); assert.ok(!JSON.stringify(f).match(/cousin|wedding/i)); await b.waitForTimeout(1200); assert.ok(!sent.some((x) => /cousin|wedding|lattice|blackboard/i.test(decodeURIComponent(x))), `a title or a maker not ticked was sent: ${sent}`);
  await b.locator("[data-undo]").click(); await b.waitForTimeout(400); assert.equal((await learned()).length, n, "undo left the feed"); await b.close(); yt.active = "222";
});
await step("a hundred interests: any of them in two presses", async () => {
  await t.evaluate(() => { const s = JSON.parse(localStorage.getItem("tuned.feeds.v1")); for (let i = 0; i < 100; i++) s.feeds.push({ ...s.feeds[0], id: `many${String(i).padStart(4, "0")}`, name: `Interest number ${i}`, yt: null, src: ["podcasts"], query: "x", channels: [] }); localStorage.setItem("tuned.feeds.v1", JSON.stringify(s)); });
  await t.goto("https://justtuned.com/feeds#f=many0003"); await t.reload(); await t.getByRole("button", { name: "Find an interest" }).click(); await shot(t, "11-find");
  const ms = await t.evaluate(() => { const at = performance.now(); [...document.querySelectorAll("[data-to]")].find((b) => b.textContent.includes("number 97")).click(); return new Promise((r) => { const w = () => document.querySelector("h2")?.textContent.includes("97") ? r(performance.now() - at) : requestAnimationFrame(w); w(); }); });
  console.log(`     switched among 102 in ${Math.round(ms)} ms`); assert.ok(ms < 1000);
});
await step("Disconnect forgets the channels and keeps the feeds", async () => {
  await t.goto("https://justtuned.com/feeds"); await t.getByRole("button", { name: /^YouTube/ }).click(); await t.getByRole("button", { name: "Disconnect" }).click();
  await t.getByRole("button", { name: "Show my channels" }).waitFor(); assert.equal(await t.evaluate(() => JSON.parse(localStorage.getItem("tuned.feeds.v1")).feeds.length), 102);
  const n = yt.reads; await y.goto("https://www.youtube.com/"); await y.waitForTimeout(400); assert.equal(yt.reads, n, "it went on reading after Disconnect");
});
assert.deepEqual(errors, []); await ctx.close(); console.log("PASS, against a stand-in for YouTube");
