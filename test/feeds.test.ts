// The promises /feeds makes, made executable: one feed's learning cannot reach another, every
// position can be explained, a shared algorithm carries no history, and the server neither accepts
// arbitrary upstreams nor hides a source that failed.
import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import schemaSql from "../schema.sql?raw";
// @ts-expect-error raw text
import feedsJs from "../public/feeds-app/feeds.js?raw";
import worker from "../src/index";
import { cleanChannels, cleanQuery, parseChannel } from "../src/discover";
import { INTERESTS, lookup } from "../src/catalog";
import { channelsFor, connection, underDailyLimit } from "../src/interest-channels";
import { LIGHT, nearest } from "../src/light";
import { inOrder, plainRead } from "../src/standard";
import { AT_ONCE, letters, likely, question, withFit } from "../src/fit";
import { nameOf } from "../src/people";
import { graded, unpack } from "../src/fit";
import { isSentence, parseIntent } from "../src/intent";
import { seconds } from "../src/pool";
// @ts-expect-error plain browser module, no types
import { DIALS, blank, learn, unlearn, forget, knew, isBasic, meaning, about, rank, score, portable, words } from "../public/feeds-app/rank.js";
// @ts-expect-error plain browser module, no types
import { STARTERS } from "../public/feeds-app/starters.js";
// @ts-expect-error plain browser module, no types
import { cleanFeed, cleanState, mergeInto } from "../public/feeds-app/store.js";
// @ts-expect-error plain browser module, no types
import { parsePapers, parsePodcasts } from "../public/feeds-app/direct.js";

beforeAll(async () => {
  for (const sql of schemaSql.split("\n").map((l) => l.replace(/--.*$/, "")).join("\n").split(";").map((s) => s.trim()).filter(Boolean)) await (env.DB as D1Database).prepare(sql).run();
});
afterEach(() => vi.unstubAllGlobals());

const NOW = Date.parse("2026-12-31T00:00:00Z");
const feed = (over = {}) => ({ id: "a", name: "Physics", color: "#2F6BFF", query: "quantum physics", more: "", less: "", dials: { credible: 50, fresh: 50, hard: 50, odd: 0, fun: 50 }, src: ["youtube"], channels: [], profile: blank(), sent: [], ...over });
const item = (id: string, title: string, over = {}) => ({ id, kind: "video", source: "YouTube", title, url: "https://x.test", by: `maker ${id}`, text: "", thumb: "", at: "2026-12-20T00:00:00Z", score: 10, seconds: 0, ...over });

describe("each feed owns its algorithm", () => {
  it("teaching one feed leaves another byte-identical", () => {
    const physics = feed(), cakes = feed({ id: "b", name: "Cakes" });
    const before = JSON.stringify(cakes);
    learn(physics, item("1", "Entanglement explained"), 1);
    expect(Object.keys(physics.profile.terms)).toContain("entanglement");
    expect(JSON.stringify(cakes)).toBe(before);
  });
  it("moves like items up after a keep, and down after a removal", () => {
    const f = feed(), a = item("1", "Entanglement and Bell tests"), b = item("2", "Superconductors at home");
    const s0 = score(f, a, NOW).total;
    learn(f, item("9", "Entanglement explained"), 1);
    expect(score(f, a, NOW).total).toBeGreaterThan(s0);
    // One removal says "not this", not "nothing with these words". Two different ones with the same word do, and the same one twice does not.
    learn(f, item("8", "Superconductors rant"), -1); learn(f, item("8", "Superconductors rant"), -1);
    expect(score(f, b, NOW).why.join()).not.toContain("like things you removed here");
    learn(f, item("7", "Superconductors hype"), -1);
    expect(score(f, b, NOW).why.join()).toContain("like things you removed here");
  });
  it("ranks on topic above off topic", () => {
    expect(rank(feed(), [item("cake", "Is it cake?"), item("q", "Quantum physics lecture")], NOW)[0].item.id).toBe("q");
  });
  it("treats never-show words as final and drops what was already handled", () => {
    const f = feed({ less: "reaction" }); f.profile.done.seen = 1;
    expect(rank(f, [item("1", "Quantum reaction video"), item("seen", "Quantum physics")], NOW)).toEqual([]);
  });
  it("puts something sent from another feed first and says where it came from", () => {
    const f = feed({ sent: [item("cake", "Is it cake?", { sent: "Baking" })] });
    const top = rank(f, [item("q", "Quantum physics lecture")], NOW)[0];
    expect(top.item.id).toBe("cake"); expect(top.why[0]).toBe("you sent this here from Baking");
  });
  it("lets every dial choose between videos, not only between formats", () => {
    const makers = ["951", "259", "555", "870", "129", "743", "318", "664"];
    const pool = Array.from({ length: 80 }, (_, i) => item(`v${i}`, `Quantum physics ${String.fromCharCode(97 + (i % 26))}${i}x`, { by: `maker ${i % 8}`, t: makers[i % 8], at: new Date(NOW - i * 5 * 864e5).toISOString() }));
    for (const [k] of DIALS) {
      const at = (v: number) => new Set(rank(feed({ dials: { credible: 50, fresh: 50, hard: 50, odd: 50, fun: 50, [k]: v } }), pool, NOW).slice(0, 10).map((r: any) => r.item.id));
      const low = at(0), high = at(100);
      expect([...high].filter((x) => !low.has(x)).length, k).toBeGreaterThanOrEqual(3);
    }
  });
  it("never holds the interest's own words against it", () => {
    const f = feed(); learn(f, item("1", "Quantum physics drama explodes"), -1); learn(f, item("2", "More quantum physics drama"), -1);
    expect(f.profile.terms).not.toHaveProperty("quantum"); expect(f.profile.terms).not.toHaveProperty("physics"); expect(f.profile.terms.drama).toBeLessThan(0);
  });
  it("takes a never-show word literally, however short, in any script", () => {
    const pool = [item("1", "Is AI physics?"), item("2", "Quantum physics in Maine"), item("3", "양자역학 차 한잔")];
    expect(rank(feed({ less: "AI" }), pool, NOW).map((r: any) => r.item.id).sort()).toEqual(["2", "3"]);
    expect(rank(feed({ less: "차" }), pool, NOW).map((r: any) => r.item.id).sort()).toEqual(["1", "2"]);
  });
  it("finds a Korean word with its particle attached, and drops off-topic search results", () => {
    const f = feed({ name: "한국 도자기", query: "한국 도자기" });
    const out = rank(f, [item("a", "도자기를 빚는 한국 장인", { kind: "podcast" }), item("b", "Boulder Dash is hard", { kind: "discussion" })], NOW);
    expect(out.map((r: any) => r.item.id)).toEqual(["a"]);
  });
  it("shows one of two identical uploads and rests what was ignored for days", () => {
    const twins = rank(feed(), [item("1", "Physics live", { by: "m" }), item("2", "Physics LIVE", { by: "m" })], NOW); expect(twins).toHaveLength(1);
    const f = feed(), a = item("1", "Quantum physics lecture"), fresh = score(f, a, NOW).total; f.profile.shown["1"] = [Math.floor(NOW / 864e5) - 1, 3];
    expect(score(f, a, NOW).total).toBeLessThan(fresh);
  });
  it("keeps words readable", () => expect(words("Tennis matches, physics & cafés")).toEqual(["tennis", "match", "physics", "cafe"]));
});

describe("every item is read against the interest, whoever made it", () => {
  const found = (n: number) => Array.from({ length: n }, (_, i) => item(`yt:${i}`, `Title ${i}`)) as any[];
  const calls = { n: 0 }, ai = (say: (user: string) => string) => ({ run: async (_m: string, i: any) => { calls.n++; return { response: say(i.messages[1].content) }; } });
  const all = async (q: string, items: any[], AI: any, wait = 2000) => { const later: Promise<unknown>[] = [], names: string[] = []; const r = await withFit(q, items, { DB: env.DB as D1Database, AI }, "", wait, (p) => later.push(p), (n) => names.push(n)); return { ...r, later, names }; };
  it("reads letters however the model spaces them, and only for numbers it was given", () => {
    expect([...letters("0 a cat A\n1: cars X\n2. N\n3 who knows U.\n4 a thing a\n77 far A\n1 again A", 5)]).toEqual([[0, 2], [1, 0], [2, 1], [3, 3]]);
  });
  it("reads the likeliest first, and once enough fit only what has just come out", async () => {
    const asked: string[] = []; const AI = ai((u) => { asked.push(...[...u.matchAll(/^\d+\. (.*)$/gm)].map((m) => JSON.parse(m[1]).title)); return [...u.matchAll(/^(\d+)\. /gm)].map((m) => `${m[1]} thing A`).join("\n"); });
    const many = [...Array.from({ length: 200 }, (_, i) => item(`yt:o${i}`, `Something else ${i}`, { at: "2020-01-01T00:00:00Z" })), ...Array.from({ length: 30 }, (_, i) => item(`yt:k${i}`, `Kayak roll lesson ${i}`, { at: "2020-01-01T00:00:00Z" }))] as any[];
    const a = await all("kayak rolling", many, AI); await Promise.all(a.later); expect(asked).toHaveLength(AT_ONCE); expect(asked.filter((t) => t.startsWith("Kayak"))).toHaveLength(30);
    asked.length = 0; const fresh = item("yt:new", "Kayak today", { at: new Date().toISOString() }) as any, b = await all("kayak rolling", [...many, fresh], AI); await Promise.all(b.later); expect(asked).toEqual(["Kayak today"]);
  });
  it("counts a maker's other titles for one that says little", () => { const l = likely("cello lessons", [item("1", "Episode 4", { by: "Anna" }), item("2", "Episode 5", { by: "Bo" }), item("3", "Cello bow hold lesson", { by: "Bo" })] as any[]); expect(l.map((i) => i.id)).toEqual(["3", "2", "1"]); });
  it("asks once, keeps the verdicts, and asks again only about what was skipped", async () => {
    calls.n = 0; const AI = ai((u) => [...u.matchAll(/^(\d+)\. /gm)].map((m) => +m[1]).filter((n) => n !== 3 || calls.n > 1).map((n) => `${n} thing ${n % 2 ? "X" : "A"}`).join("\n"));
    const a = await all("electric eels", found(6), AI); await Promise.all(a.later);
    expect(a.items.map((i: any) => i.fit)).toEqual([2, 0, 2, undefined, 2, 0]);
    const b = await all("Electric Eels", found(6), AI);
    expect(calls.n).toBe(2); expect((b.items[3] as any).fit).toBe(2);
    await all("electric eels", found(6), AI); expect(calls.n).toBe(2);
  });
  it("answers in time and finishes the rest for the next visitor", async () => {
    const AI = { run: async () => { await new Promise((r) => setTimeout(r, 120)); return { response: "0 eel A\n1 eel A" }; } };
    const a = await all("slow eels", found(2), AI, 10); expect(a.judging).toBe(2); expect(a.items.every((i: any) => i.fit === undefined)).toBe(true);
    await Promise.all(a.later); expect((await all("slow eels", found(2), AI)).items.every((i: any) => i.fit === 2)).toBe(true);
  });
  it("shows everything when the model is away", async () => {
    const r = await all("lost eels", found(3), { run: async () => { throw new Error("5028"); } }); expect(r.items).toHaveLength(3); expect(r.names).toContain("fit_failed");
  });
  it("asks the stand-in when the first model was retired", async () => {
    const asked: string[] = [], r = await all("retired eels", found(2), { run: async (m: string) => { asked.push(m); if (asked.length === 1) throw new Error("5028"); return { response: "0 eel A\n1 car X" }; } });
    expect(r.items.map((i: any) => i.fit)).toEqual([2, 0]); expect(new Set(asked).size).toBe(2);
  });
  it("sends no sponsor text and nothing about the reader", () => {
    const u = question("tennis", [item("yt:1", "Serve", { text: "Use code ACE for 20% off rackets" }) as any]); expect(u).toContain("Serve"); expect(u).not.toContain("ACE");
  });
  it("keeps another subject out of a feed even from one of its own channels, and a neighbour below what is about it", () => {
    const f = feed({ channels: [{ id: "x", name: "Sabine" }], dials: { credible: 50, fresh: 50, hard: 50, odd: 20, fun: 50 } }), by = { by: "Sabine" };
    const items = [item("car", "I Was Wrong About Electric Cars. Sort Of.", { ...by, fit: 0, at: "2026-12-30T00:00:00Z" }), item("near", "Quantum physics of cats", { by: "b", fit: 1, at: "2026-12-30T00:00:00Z" }), item("q", "The rule nobody could break", { ...by, fit: 2, at: "2026-06-01T00:00:00Z" })];
    const r = rank(f, items, NOW); expect(r.map((x: any) => x.item.id)).toEqual(["q", "near"]); expect(r[0].why.join()).toContain("it is about Physics");
    expect(rank({ ...f, sent: [{ ...items[0], sent: "Cars" }] }, items, NOW).some((x: any) => x.item.id === "car")).toBe(true);
  });
});

describe("a feed knows how far its owner is", () => {
  const basic = (id: string) => item(id, `Quantum physics for beginners ${id}`), deep = item("deep", "Quantum physics: decoherence in ion traps");
  it("puts beginner pieces later the more of them were already known, here only", () => {
    const f = feed({ id: "feeda1" }), other = feed({ id: "feedb1" }), at = (x: any) => rank(x, [basic("one"), basic("two"), deep], NOW).map((r: any) => r.item.id).indexOf("deep"), gap = (x: any) => score(x, deep, NOW).total - score(x, basic("one"), NOW).total;
    const before = gap(f); knew(f, basic("x")); knew(f, basic("y")); expect(gap(f) - before).toBeCloseTo(1.6); expect(at(f)).toBe(0); expect(gap(other)).toBeCloseTo(before);
    expect(cleanFeed(JSON.parse(JSON.stringify(f))).profile.basics).toBe(2); expect(JSON.stringify(portable(f))).not.toContain("basics");
  });
  it("learns nothing from Known on anything else, and can take it back or forget it", () => {
    const f = feed({ id: "feeda1" }); expect(knew(f, deep)).toBe(false); expect(f.profile.basics ?? 0).toBe(0);
    knew(f, basic("x")); unlearn(f, basic("x"), 0); expect(f.profile.basics).toBe(0); knew(f, basic("y")); forget(f, "basics", "basics"); expect(cleanFeed(f).profile.basics).toBe(0);
    expect(isBasic({ title: "The 1010 problem" })).toBe(false); expect(isBasic({ title: "Pottery 101" })).toBe(true);
  });
});

describe("what somebody else chose", () => {
  const via = (id: string, title: string, over = {}) => item(id, title, { via: "Mina", at: "", picked: "2026-12-30T12:00:00Z", ...over }), ids = (items: any[]) => rank(feed(), items, NOW).map((r: any) => r.item.id);
  it("comes in only when it is about the interest, or cannot be read but says so or was chosen for the same one", () => {
    expect(ids([via("a", "Kimchi at home"), via("b", "Kimchi at home 2", { fit: 1 }), via("c", "Kimchi at home 3", { fit: 0 })])).toEqual([]);
    expect(ids([via("d", "A rule nobody broke", { fit: 2 })])).toEqual(["d"]); expect(ids([via("e", "Quantum physics leaps"), via("g", "Quantum of solace")])).toEqual(["e"]); expect(ids([via("f", "Spooky", { home: 1 })])).toEqual(["f"]);
  });
  it("is in sight at once, and one person never fills a feed", () => {
    const mine = Array.from({ length: 20 }, (_, n) => item(`m${n}`, `Quantum physics ${n}`, { fit: 2 })), theirs = Array.from({ length: 20 }, (_, n) => via(`v${n}`, `Entangled ${n}`, { fit: 2 }));
    const top = rank(feed(), [...theirs, ...mine], NOW).slice(0, 10).map((r: any) => !!r.item.via); expect(top.slice(0, 3)).toContain(true); expect(top.filter(Boolean).length).toBeLessThanOrEqual(4);
  });
  it("does not say that a neighbour, or something sent here, is about the interest because of a shared word", () => {
    expect(rank(feed(), [item("n", "Quantum physics toys", { fit: 1 })], NOW)[0].why.join()).not.toContain("it is about");
  });
  it("is not called new because it was chosen today", () => {
    const why = rank(feed(), [via("d", "Old thing", { fit: 2 })], NOW)[0].why.join(); expect(why).toContain("chosen by Mina"); expect(why).not.toMatch(/just came out|recent/);
  });
});

describe("a sentence is an intention", () => {
  const WISH = "Advanced knot theory, not popular science", C = (c: string) => "UC" + c.repeat(22), INTENT = { name: "Advanced Knot Theory", subject: "knot theory", level: "deep", keep: "", without: "popular science", searches: ["knot invariants lecture", "knot theory graduate course"] };
  const video = (id: string, title: string, ch: string, len = "PT50M") => ({ id: id.padEnd(11, "x"), snippet: { title, channelId: C(ch), channelTitle: `Maker ${ch}`, description: "A course", publishedAt: "2015-01-01T00:00:00Z", liveBroadcastContent: "none" }, contentDetails: { duration: len }, statistics: { viewCount: "9" } });
  const world = [video("a1", "Knot invariants L1", "a"), video("a2", "Knot invariants L2", "a"), video("b1", "Mind-blowing knots!", "b"), video("s1", "Knot short", "c", "PT40S")];
  const asked: string[] = [];
  const youtube = () => vi.stubGlobal("fetch", async (u: string) => { const url = new URL(String(u)); asked.push(url.pathname.split("/").pop() + ":" + (url.searchParams.get("q") ?? ""));
    if (url.pathname.endsWith("/search")) return Response.json({ items: world.map((v) => ({ id: { videoId: v.id } })) });
    if (url.pathname.endsWith("/videos")) return Response.json({ items: world.filter((v) => url.searchParams.get("id")!.includes(v.id)) });
    if (url.pathname.endsWith("/playlistItems")) return Response.json({ items: [] });
    return new Response("<feed></feed>"); });
  const AI = { run: async (_: string, o: any) => { const user = o.messages[1].content as string; return { response: user.startsWith("Somebody wrote") ? "Sure: " + JSON.stringify(INTENT) : [...user.matchAll(/^(\d+)\. (.*)$/gm)].map(([, n, t]) => `${n} thing ${/blowing/.test(t) ? "X" : "A9"}`).join("\n") }; } };
  const get = async (path: string, e: object) => { const ctx = createExecutionContext(), r = await worker.fetch(new Request(`https://justtuned.com${path}`), { ...env, ...e } as any, ctx); await waitOnExecutionContext(ctx); return (await r.json()) as any; };
  it("is read once, searched in the field's words, and judged as a whole", async () => {
    youtube(); asked.length = 0; const e = { AI, YOUTUBE_API_KEY: "k" }, q = encodeURIComponent(WISH);
    const first = await get(`/api/discover/channels?q=${q}`, e); expect(first.intent).toEqual({ name: INTENT.name, subject: INTENT.subject, level: "deep", keep: "", without: "popular science" });
    expect(first.channels).toEqual([{ id: C("a"), name: "Maker a" }]); expect(asked.filter((a) => a.startsWith("search"))).toEqual(INTENT.searches.map((s) => `search:${s}`));
    asked.length = 0; await get(`/api/discover/channels?q=${q}`, e); expect(asked).toEqual([]);
    const { items } = await get(`/api/discover?q=${q}&yt=&src=youtube`, e); expect(items.map((i: any) => i.title)).toEqual(["Knot invariants L1", "Knot invariants L2"]); expect(items[0]).toMatchObject({ fit: 2, worth: 9, seconds: 3000 }); expect(items[0].channel).toBeUndefined();
  });
  it("still answers when nothing can read it or search for it, and leaves a word or two alone", async () => {
    vi.stubGlobal("fetch", async () => new Response("no", { status: 404 })); const r = await get(`/api/discover/channels?q=${encodeURIComponent("a sentence nobody can read today")}`, { AI: { run: async () => { throw new Error("gone"); } } }); expect(r.by).toBe("busy"); expect(r.intent).toBeUndefined();
    expect(isSentence("pottery")).toBe(false); expect(isSentence("quantum physics")).toBe(false); expect(isSentence(WISH)).toBe(true); expect(parseIntent("no json")).toBeNull(); expect(parseIntent('{"name":"x","subject":"<b>y</b>","searches":["abc"],"level":"evil"}')).toMatchObject({ subject: "by/b", level: "any" });
  });
  it("uses the subject for the words, the worth for the order, and forgets the reading when the sentence changes", () => {
    const f = cleanFeed({ id: "feeda1", name: "Knots", query: WISH, mean: { q: WISH, subject: "knot theory", level: "deep", without: "popular science" } })!;
    expect(about(f)).toBe("knot theory"); const r = rank(f, [item("a", "Knots A", { fit: 2, worth: 3 }), item("b", "Braids B", { fit: 2, worth: 9 })], NOW); expect(r[0].item.id).toBe("b"); expect(r[0].why.join()).toContain("it fits what you asked for");
    f.query = "sourdough"; expect(meaning(f)).toBeNull(); expect(about(f)).toBe("sourdough"); expect(JSON.stringify(portable(f))).not.toContain("mean");
  });
  it("reads grades and durations, and nothing it was not told", () => { expect([...graded("0 a cat A7\n1 x X3\n2 near N 4\n9 far A9", 3)].map(([n, v]) => [n, unpack(v)])).toEqual([[0, { fit: 2, worth: 7 }], [1, { fit: 0 }], [2, { fit: 1, worth: 4 }]]); expect(seconds("PT1H2M3S")).toBe(3723); expect(seconds("P0D")).toBe(0); });
});

describe("a feed grows along what its owner keeps", () => {
  const post = async (body: unknown, AI: unknown) => { const ctx = createExecutionContext(), r = await worker.fetch(new Request("https://justtuned.com/api/discover/next", { method: "POST", headers: { "content-type": "application/json", origin: "https://justtuned.com" }, body: JSON.stringify(body) }), { ...env, AI } as any, ctx); await waitOnExecutionContext(ctx); return { status: r.status, body: (await r.json()) as any }; };
  it("asks with the kept titles only, and returns directions that are sentences", async () => {
    let asked = ""; const AI = { run: async (_: string, o: any) => { asked = o.messages[1].content; return { response: '[{"label":"Neural coding","wish":"Research talks on how neurons encode information, advanced."},{"label":"Short","wish":"too short"},{"label":"<i>Spin glasses</i>","wish":"Statistical mechanics of neural networks for physicists"}]' }; } };
    const r = await post({ q: "neuroscience", kept: ["Rate vs temporal coding", "Population dynamics"], has: ["Memory"], secret: "x" }, AI);
    expect(r.body.next.map((n: any) => n.label)).toEqual(["Neural coding", "iSpin glasses/i"]); expect(asked).toContain("Rate vs temporal coding"); expect(asked).toContain("Memory"); expect(asked).not.toContain("secret");
    expect((await post({ q: "neuroscience", kept: ["one"] }, AI)).status).toBe(400); expect((await post({ q: "neuroscience", kept: ["a b", "c d"] }, { run: async () => { throw new Error("gone"); } })).status).toBe(503);
  });
  it("keeps a direction in its own feed, says so, and lets it travel with the algorithm but not what led to it", () => {
    const f = cleanFeed({ id: "feeda1", name: "Neuroscience", query: "neuroscience", paths: [{ q: "how neurons encode information, advanced", label: "Neural coding", channels: [{ id: "UC" + "a".repeat(22), name: "Lab" }, { id: "bad" }] }, { q: "", label: "x" }], grown: 3 })!;
    expect(f.paths).toHaveLength(1); expect(f.paths[0].channels).toHaveLength(1);
    expect(rank(f, [item("a", "Rate codes", { fit: 2, path: "Neural coding" })], NOW)[0].why.join()).toContain("about Neural coding, which you added");
    expect((portable(f) as any).paths).toEqual([{ q: "how neurons encode information, advanced", label: "Neural coding" }]); expect(JSON.stringify(portable(f))).not.toContain("grown");
  });
});

describe("when there is no model time left", () => {
  it("reads a sentence by rules: what it wants, what it rules out, its level", () => {
    expect(plainRead("Hand tool woodworking, no power tools")).toMatchObject({ subject: "hand tool woodworking", without: "power tools", level: "any" });
    expect(plainRead("graduate level talks on topological order, not popular science").level).toBe("deep"); expect(plainRead("getting into classical music at 52").level).toBe("new");
    expect(plainRead("조용한 시계 수리 영상, 광고 없는 것").subject).toContain("시계");
  });
  it("puts the wish first, lets a maker's other titles speak, drops the unrelated and the ruled out, and no maker fills it", () => {
    const l = inOrder(plainRead("hand plane woodworking, no power tools"), [item("x", "Cat video", { by: "C" }), item("p", "Power tools for woodworking", { by: "P" }), item("e", "Episode 12", { by: "W" }), ...Array.from({ length: 9 }, (_, n) => item(`w${n}`, `Hand plane woodworking ${n}`, { by: "W" })), item("o", "Sharpening a hand plane", { by: "O" })] as any[], 50);
    expect(l.filter((i) => i.by === "W")).toHaveLength(5); expect(l.map((i) => i.id)).toContain("o"); expect(l.map((i) => i.id)).not.toContain("x"); expect(l.map((i) => i.id)).not.toContain("p");
  });
  it("lets two small models put it in order, goes on with one, and falls back to words with none", async () => {
    const l = [item("far", "Silent 703 terminal", { by: "A" }), item("near", "A clock taken apart without a word", { by: "B" }), item("out", "Clock repair with music", { by: "C" })] as any[], score: any = { [LIGHT[0]]: [0.001, 0.98, 0.99], [LIGHT[1]]: [0.3, 0.7, 0.6] };
    const ai = (broken: string[]) => ({ run: async (m: string, o: any) => { expect(o.query).toBe("silent clock repair"); expect(o.contexts).toHaveLength(3); if (broken.includes(m)) throw new Error("gone"); return { response: score[m].map((s: number, id: number) => ({ id, score: s })).reverse() }; } });
    const r = (await nearest("silent clock repair", "music", l, ai([]), 60))!; expect(r.map((i) => i.id)).toEqual(["near", "out", "far"]); expect(r.map((i) => i.near)).toEqual([10, 5, 0]); expect(r.every((i: any) => i.fit === undefined)).toBe(true);
    expect((await nearest("silent clock repair", "music", l, ai([LIGHT[0]]), 60))![0].id).toBe("near"); expect(await nearest("silent clock repair", "", l, ai(LIGHT), 60)).toBeNull(); expect(await nearest("x", "", l, undefined, 60)).toBeNull();
    expect(await nearest("silent clock repair", "", l, { run: async () => ({ response: [{ id: 0, score: 1 }] }) }, 60)).toBeNull();
    const f = cleanFeed({ id: "feeda1", name: "Silent", query: "silent clock repair" })!, top = rank(f, r, NOW)[0]; expect(top.item.id).toBe("near"); expect(top.why.join()).not.toContain("fits what you asked for");
    expect((await nearest("silent clock repair", "", Array.from({ length: 9 }, (_, n) => item(`m${n}`, `t${n}`, { by: "M" })) as any[], { run: async (_: string, o: any) => ({ response: o.contexts.map((_: any, id: number) => ({ id, score: id })) }) }, 60, 4))!).toHaveLength(4);
  });
  it("still answers a new sentence, and answers it properly once there is a model again", async () => {
    const q = "slow kiln firing by potters, no factories", real = globalThis.fetch, asked: string[] = [];
    globalThis.fetch = (async (u: any) => { const url = new URL(String(u?.url ?? u)); asked.push(url.pathname); return Response.json(url.pathname.endsWith("/search") ? { items: Array.from({ length: 20 }, (_, n) => ({ id: { videoId: `kiln${String(n).padStart(7, "0")}` } })) } : { items: (url.searchParams.get("id") ?? "").split(",").map((id, n) => ({ id, snippet: { channelId: `UC${String(n % 4).repeat(22)}`, title: n === 3 ? "Inside factories: kiln firing" : `Kiln firing with a potter ${n}`, channelTitle: `Potter ${n % 4}`, publishedAt: "2024-01-01T00:00:00Z" }, contentDetails: { duration: "PT9M" }, statistics: {} })) }); }) as typeof fetch;
    try {
      const gone = { run: async () => { throw new Error("today's free model allowance is used up"); } }, e = { ...env, AI: gone, YOUTUBE_API_KEY: "k", PER_ADDRESS: undefined } as any, a = await channelsFor(q, e);
      expect(a.by).toBe("standard"); expect(a.channels.length).toBeGreaterThan(1); const searched = asked.filter((p) => p.endsWith("/search")).length; expect(searched).toBe(1);
      expect((await channelsFor(q, e)).by).toBe("standard"); expect(asked.filter((p) => p.endsWith("/search")).length).toBe(1);
      const back = { run: async (_: string, i: any) => ({ response: i.messages[1].content.includes("searches:") ? '{"name":"Kiln firing","subject":"kiln firing","level":"any","keep":"slow","without":"factories","searches":["kiln firing potter","wood kiln firing"]}' : [...i.messages[1].content.matchAll(/^(\d+)\. /gm)].map((m: any) => `${m[1]} kiln firing A8`).join("\n") }) };
      const b = await channelsFor(q, { ...e, AI: back }); expect(b.by).toBe("model"); expect(b.intent?.subject).toBe("kiln firing");
    } finally { globalThis.fetch = real; }
  });
});

describe("learning from what somebody stays with", () => {
  const f0 = () => cleanFeed({ id: "feeda1", name: "Late night", auto: 1, open: 1, paths: [{ q: "Sailing", label: "Sailing", seed: 1, hit: 1 }, { q: "Old knots shown slowly", label: "Knots", grew: 1 }] })!;
  it("counts less than More, is told apart from it, and each can be taken back alone", () => {
    const a = f0(), b = f0(), i = item("a", "Splicing rope by lantern"); learn(a, i, 0.5, 1, true); learn(b, i, 1, 1);
    expect(a.profile.by[i.by]).toBeLessThan(b.profile.by[i.by]); learn(a, i, 1, 2); unlearn(a, i, 1); expect(a.lessons.filter((l: any) => !l.x)).toHaveLength(1); expect(a.profile.by[i.by]).toBeGreaterThan(0);
    unlearn(a, i, 1, true); expect(a.profile.by).toEqual({}); expect(a.profile.terms).toEqual({});
  });
  it("survives storage with its mark, and two devices that answer differently keep the later answer", () => {
    const a = f0(); learn(a, item("a", "Splicing rope by lantern"), 0.5, 1, true); expect(cleanFeed(JSON.parse(JSON.stringify(a)))!.lessons[0].a).toBe(1);
    const mine = cleanState({ feeds: [{ ...f0(), auto: 1, set: { auto: 5 } }] }), theirs = cleanState({ feeds: [{ ...f0(), auto: -1, set: { auto: 9 } }] }); mergeInto(mine, theirs); expect(mine.feeds[0].auto).toBe(-1);
    expect(cleanFeed({ id: "feeda1", name: "x" })!.auto).toBe(0);
  });
  it("needs no subject, says where a thing came from, and a copy of it does not learn until its new owner says so", () => {
    const f = f0(), r = rank(f, [item("a", "Crossing the North Sea", { path: "Sailing", begin: 1 }), item("b", "The bowline", { path: "Knots", grew: 1 })], NOW); expect(r).toHaveLength(2);
    expect(r.find((x: any) => x.item.id === "a")!.why.join()).toContain("began with"); expect(r.find((x: any) => x.item.id === "b")!.why.join()).toContain("you stayed with things like it");
    const sent = portable(f) as any; expect(sent.open).toBe(1); expect(JSON.stringify(sent)).not.toMatch(/auto|seed|hit|lessons/); expect(cleanFeed({ ...sent, id: "feedb2" })!.auto).toBe(0);
  });
  it("asks where to go next without a subject only after three", async () => {
    let asked = ""; const AI = { run: async (_: string, o: any) => { asked = o.messages[1].content; return { response: '[{"label":"Ropework","wish":"Ropework and splicing shown slowly by working sailors"}]' }; } };
    const post = async (kept: string[]) => { const ctx = createExecutionContext(), r = await worker.fetch(new Request("https://justtuned.com/api/discover/next", { method: "POST", headers: { "content-type": "application/json", origin: "https://justtuned.com" }, body: JSON.stringify({ q: "", kept }) }), { ...env, AI } as any, ctx); await waitOnExecutionContext(ctx); return r.status; };
    expect(await post(["a b", "c d"])).toBe(400); expect(await post(["a b", "c d", "e f"])).toBe(200); expect(asked).toContain("without a subject");
  });
});

describe("the page itself", () => {
  // A merge once kept "Bring them here" on the first screen and dropped what it does.
  it("has an answer for every button it draws outside dialogs", () => {
    const drawn = [...feedsJs.matchAll(/<button (?:class="(?:quiet|round|act)[^"]*" )?data-([a-z]+)[ >]/g)].map((m) => m[1]);
    expect(drawn.length).toBeGreaterThan(8);
    const silent = [...new Set(drawn)].filter((n) => !new RegExp(`"${n}" in s|s\\.${n}\\b|dataset\\.${n}\\b|\\[data-${n}\\]`).test(feedsJs)); expect(silent).toEqual([]);
  });
});

describe("the name on a page", () => {
  it("cannot be an address or pass for us", () => {
    expect(nameOf("YouTube Official prize.site")).toBe(""); expect(nameOf("Mina K. and J.R.")).toBe("Mina K. and J.R."); expect(nameOf("지혜")).toBe("지혜");
  });
});

describe("a page somebody publishes", () => {
  const A = "yt:aaaaaaaaaaa", B = "yt:bbbbbbbbbbb", GONE = "yt:ggggggggggg";
  const oembed = () => vi.stubGlobal("fetch", async (u: string) => (String(u).includes("ggggggggggg") ? new Response("no", { status: 404 }) : Response.json({ title: "Real title <b>", author_name: "Real maker" })));
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const ctx = createExecutionContext(), r = await worker.fetch(new Request(`https://justtuned.com${path}`, { method, headers: { "content-type": "application/json", origin: "https://justtuned.com", ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), { ...env, ADMIN_KEY: "test-admin-key" } as any, ctx); await waitOnExecutionContext(ctx); return r;
  };
  const algo = { name: "Clay <script>", color: "#112233", query: "pottery", more: "glaze", less: "", dials: { fun: 15 }, src: ["youtube", "evil"], channels: [{ id: "UC" + "a".repeat(22), name: "Potter" }], profile: { taught: "private lesson" }, sent: ["private"] };
  const make = async (picks = [A, B]) => (await (await call("POST", "/api/public", { feed: algo, curator: "Mina https://spam.shop", picks })).json()) as { id: string; secret: string; picks: string[] };
  it("stores what was ticked, asks YouTube for the titles, and keeps nothing else it was sent", async () => {
    oembed(); const { id, picks } = await make([A, GONE]); expect(picks).toEqual([A]);
    const said = await (await call("GET", `/api/public/${id}`)).text(); expect(said).toContain("Real maker"); expect(said).toContain('"fun":15');
    for (const no of ["private", "evil", "<script", "spam.shop", "secret", "key_hash"]) expect(said).not.toContain(no);
    const page = await call("GET", `/c/${id}`), html = await page.text(); expect(page.headers.get("x-robots-tag")).toBe("noindex"); expect(html).toContain("Mina"); expect(html).toContain("Real title &lt;b&gt;");
  });
  it("can be changed and taken down only with its key, and is erased then", async () => {
    oembed(); const { id, secret } = await make();
    expect((await call("DELETE", `/api/public/${id}`, undefined, { "x-secret": "guess" })).status).toBe(403); expect((await call("PUT", `/api/public/${id}`, { feed: algo, picks: [A] })).status).toBe(403);
    expect(((await (await call("PUT", `/api/public/${id}`, { feed: algo, picks: [B] }, { "x-secret": secret })).json()) as any).picks).toEqual([B]);
    expect((await call("DELETE", `/api/public/${id}`, undefined, { "x-secret": secret })).status).toBe(200); expect((await call("GET", `/c/${id}`)).status).toBe(410);
    expect(await (env.DB as D1Database).prepare("SELECT curator, feed, picks FROM public_feeds WHERE id = ?").bind(id).first()).toEqual({ curator: "", feed: "{}", picks: "[]" });
  });
  it("publishes nothing when YouTube is silent, and refuses anything that is not a video", async () => {
    vi.stubGlobal("fetch", async () => { throw new Error("down"); }); expect((await call("POST", "/api/public", { feed: algo, picks: [A] })).status).toBe(502);
    oembed(); for (const picks of [[], ["https://evil.test"], [A, "yt:short"], "x"]) expect((await call("POST", "/api/public", { feed: algo, picks })).status).toBe(400);
  });
  it("goes out of sight after three connections report it, not one connection three times", async () => {
    oembed(); const { id } = await make(), report = (ip: string) => call("POST", `/api/public/${id}/report`, {}, { "cf-connecting-ip": ip });
    for (let i = 0; i < 4; i++) await report("203.0.113.1"); expect((await call("GET", `/c/${id}`)).status).toBe(200);
    await report("203.0.113.2"); expect((await call("GET", `/c/${id}`)).status).toBe(200);
    expect((await call("POST", `/api/public/${id}/report`, {}, { origin: "https://evil.test", "cf-connecting-ip": "198.51.100.9" })).status).toBe(403);
    await report("198.51.100.3"); expect((await call("GET", `/c/${id}`)).status).toBe(410); expect(((await (await call("GET", `/api/public/${id}`)).json()) as any).error).toBe("held");
    const key = { "x-admin-key": "test-admin-key" }; expect((await call("GET", "/api/public/reported")).status).toBe(401); expect((await call("POST", `/api/public/${id}/state`, { state: "live" })).status).toBe(401);
    { expect(JSON.stringify(await (await call("GET", "/api/public/reported", undefined, key)).json())).toContain(id); await call("POST", `/api/public/${id}/state`, { state: "live" }, key); await report("198.51.100.77"); expect((await call("GET", `/c/${id}`)).status).toBe(200); }
  });
  it("can be followed by name or link, and nothing private of an agent's feed comes along", async () => {
    oembed(); const db = env.DB as D1Database, { id } = await make();
    await db.prepare("INSERT INTO creators (handle, name, kind, token) VALUES ('labbot', 'Lab Bot', 'agent', 'tok-labbot')").run();
    const who = await db.prepare("SELECT id FROM creators WHERE handle = 'labbot'").first<{ id: number }>();
    for (const [url, title, v] of [["https://www.youtube.com/watch?v=ccccccccccc", "Shown", "public"], ["https://x.test/p", "Hidden thing", "hidden"]]) await db.prepare("INSERT INTO items (creator_id, url, title, visibility, domain) VALUES (?, ?, ?, ?, 'x.test')").bind(who!.id, url, title, v).run();
    const said = (await (await call("GET", `/api/people?ref=${encodeURIComponent(`@LabBot,https://justtuned.com/c/${id}`)}&q=pottery`)).json()) as any;
    expect(said.from.map((f: any) => f.kind)).toEqual(["agent", "person"]); expect(said.items.map((i: any) => i.via)).toEqual(["Lab Bot", "Mina", "Mina"]); expect(JSON.stringify(said)).not.toMatch(/Hidden thing|tok-labbot/);
    expect(said.items.every((i: any) => i.at === "" && i.picked)).toBe(true);
    const listed = (await (await call("GET", "/api/people/list")).json()) as any; expect(listed.people.find((p: any) => p.ref === "@labbot")).toMatchObject({ kind: "agent" }); expect(JSON.stringify(listed)).not.toMatch(/Mina|tok-/);
    expect((await call("GET", "/api/people?ref=@nobody-here")).status).toBe(404);
  });
});

describe("a shared algorithm", () => {
  it("carries the choices, and nothing that was watched or taught", () => {
    const f = feed({ sent: [item("secret", "Private thing")] }); f.profile.done["yt:watched1234"] = 1; learn(f, item("1", "Entanglement"), 1);
    const out = JSON.stringify(portable(f));
    expect(out).toContain("quantum physics"); for (const no of ["entanglement", "watched1234", "Private thing", "maker 1"]) expect(out).not.toContain(no);
  });
  it("refuses junk and repairs the rest", () => {
    expect(cleanFeed({ name: "" })).toBeNull(); expect(cleanFeed(null)).toBeNull();
    const id = "UC7_gcs09iThXybpVgjHZ_7g", bad = cleanFeed({ id: "abcd1234", name: "x", color: "red;}", channels: [{ id: "nope" }, { id }, { id }], src: ["youtube", "youtube", "evil"], dials: { credible: 900 }, profile: 3 });
    expect(bad).toMatchObject({ color: "#F2B705", channels: [{ id }], src: ["youtube"], dials: { credible: 100, fun: 50 }, sent: [], log: [] });
    expect(cleanState({ feeds: [null, 4, { id: "good1234", name: "Good" }, { id: "good1234", name: "Twin" }] }).feeds.map((f: any) => f.name)).toEqual(["Good"]);
  });
  it("starters are well formed", () => {
    for (const s of STARTERS) expect(cleanFeed({ ...s, id: "abcd1234" }).channels.length, s.name).toBe(s.channels.length);
  });
});

describe("the same feeds in two places", () => {
  const f = (id: string, over = {}) => cleanFeed({ id, name: id, query: "quantum physics", ...over });
  const copy = (x: any) => cleanState(JSON.parse(JSON.stringify(x)));
  const both = (a: any, b: any) => [mergeInto(copy(a), copy(b)), mergeInto(copy(b), copy(a))].map((s: any) => JSON.parse(JSON.stringify(s.feeds.sort((x: any, y: any) => (x.id < y.id ? -1 : 1)))));
  it("keeps every lesson, setting and handled item from both, whichever way round they meet", () => {
    const base = { feeds: [f("aaaa")], gone: {} }, phone = copy(base), laptop = copy(base), p = phone.feeds[0], l = laptop.feeds[0];
    learn(p, item("1", "Entanglement"), 1, 100); p.dials.credible = 100; p.set["dial:credible"] = 100; p.less = "moon"; p.set.less = 101; p.profile.done.x = 100;
    l.last = 500; learn(l, item("2", "Superconductors"), -1, 200); learn(l, item("3", "Superconductors again"), -1, 201); l.dials.fun = 0; l.set["dial:fun"] = 200; l.profile.done.y = 200;
    const [one, two] = both(phone, laptop); expect(one).toEqual(two);
    expect(one[0]).toMatchObject({ less: "moon", dials: { credible: 100, fun: 0 }, profile: { terms: { entanglement: 0.6, superconductor: -1.2 }, done: { x: 100, y: 200 } } });
  });
  it("only opening a feed elsewhere changes nothing that was taught", () => {
    const phone = { feeds: [f("aaaa")], gone: {} }, laptop = copy(phone); learn(phone.feeds[0], item("1", "Entanglement"), 1, 100); laptop.feeds[0].last = 9e12; laptop.feeds[0].profile.shown.q = [1, 1];
    for (const [x] of both(phone, laptop)) expect(x.profile.terms).toEqual({ entanglement: 0.6 });
  });
  it("lets an undo on one device win over the copy that has not heard of it", () => {
    const a = { feeds: [f("aaaa")], gone: {} }, i = item("1", "Entanglement"); learn(a.feeds[0], i, -1, 100); a.feeds[0].profile.done["1"] = 100;
    const stale = copy(a); unlearn(a.feeds[0], i, -1); delete a.feeds[0].profile.done["1"]; a.feeds[0].profile.back["1"] = 150;
    for (const [x] of both(a, stale)) { expect(x.profile.terms).toEqual({}); expect(rank(x, [i], NOW)).toHaveLength(1); }
  });
  it("keeps a deleted feed deleted, and what was forgotten forgotten", () => {
    const a = { feeds: [f("aaaa"), f("bbbb")], gone: {} }; learn(a.feeds[0], item("1", "Entanglement"), 1, 100); const old = copy(a);
    forget(a.feeds[0], "terms", "entanglement", 200); a.feeds.pop(); (a.gone as any).bbbb = 9;
    for (const s of [mergeInto(copy(a), copy(old)), mergeInto(copy(old), copy(a))]) { expect(s.feeds.map((x: any) => x.id)).toEqual(["aaaa"]); expect(s.feeds[0].profile.terms).toEqual({}); }
  });
  it("carries over what was learned before lessons were kept", () => expect(f("aaaa", { profile: { terms: { qubit: 1.2 }, by: { Lab: 0.7 } } }).profile).toMatchObject({ terms: { qubit: 1.2 }, by: { Lab: 0.7 } }));
});

describe("an interest somebody typed", () => {
  it("finds the listed channels by name, other word, plural and nearest phrase", () => {
    for (const p of ["carburetors", "Carburetor", "vintage carburetors"]) expect(lookup(p.toLowerCase()).channels.length, p).toBeGreaterThanOrEqual(4);
    expect(lookup("carburetor").exact).toBe(true); expect(lookup("vintage carburetors").exact).toBe(false); expect(lookup("cello")).toMatchObject({ exact: false }); expect(lookup("cello").channels.length).toBeGreaterThan(2); expect(lookup("zzzz")).toEqual({ exact: false, channels: [] }); expect(lookup("nest building").channels).toEqual([]); expect(lookup("sourdough baking").name).toBe("Sourdough");
    expect(new Set(INTERESTS.map(([n]) => n.toLowerCase())).size).toBe(INTERESTS.length);
  });
  it("trusts the model only as far as YouTube confirms, remembers the answer and asks once", async () => {
    const real = "UCaaaaaaaaaaaaaaaaaaaaaa", other = "UCbbbbbbbbbbbbbbbbbbbbbb";
    const atom = (name: string) => `<feed><title>Videos</title>${Array.from({ length: 5 }, (_, i) => `<entry><yt:videoId>abcdefghij${i}</yt:videoId><title>${name} ${i}</title><author><name>${name}</name></author><published>2099-01-0${i + 1}</published></entry>`).join("")}</feed>`;
    vi.stubGlobal("fetch", async (u: string) => {
      const s = String(u);
      if (s.endsWith("/@goodones")) return new Response(`<link rel="canonical" href="https://www.youtube.com/channel/${real}">`);
      if (s.endsWith("/@offtopic")) return new Response(`<link rel="canonical" href="https://www.youtube.com/channel/${other}">`);
      if (s.includes("UULF")) return new Response(atom(s.includes("UULFaaaa") ? "Bonsai Lab" : "Car Talk"));
      return new Response("no", { status: 404 });
    });
    let calls = 0;
    const AI = { run: async (_m: string, i: any) => (++calls, i.messages[0].content.includes("handle") ? { choices: [{ message: { content: 'Sure: [{"name":"Good Ones","handle":"@wrong-handle"},{"name":"Off","handle":"offtopic"},{"name":"Invented 1"}]' } }] } : { response: [{ n: 0, about: true, credible: 7, challenge: 4, fun: 12 }, { n: 1, about: false }] }) };
    const e = { DB: env.DB as D1Database, AI };
    expect(await channelsFor("Zymurgical", e)).toEqual({ channels: [{ id: real, name: "Bonsai Lab" }], by: "model", thin: true, looked: { named: 9, real: 2, kept: 1, by: "deepseek-v4.1-flash-1214+llama-4-scout-17b-16e-instruct", ms: [expect.any(Number), expect.any(Number), expect.any(Number)] } });
    expect(await channelsFor("zymurgical", e)).toMatchObject({ by: "model" }); expect(calls).toBe(4);
    expect(await (env.DB as D1Database).prepare("SELECT traits FROM channel_traits WHERE id = ?").bind(real).first()).toEqual({ traits: "749" });
  });
  it("asks YouTube's own search first when there is a key, and the models when that is used up", async () => {
    const good = "UCgggggggggggggggggggggg", bad = "UChhhhhhhhhhhhhhhhhhhhhh"; let open = true;
    vi.stubGlobal("fetch", async (u: string) => String(u).includes("googleapis") ? (open ? Response.json({ items: [bad, good, good].map((channelId) => ({ snippet: { channelId } })) }) : new Response("quota", { status: 403 }))
      : new Response(`<feed>${Array.from({ length: 5 }, (_, i) => `<entry><title>T ${i}</title><author><name>${String(u).includes("UULFgggg") ? "Good" : "Bad"}</name></author><published>2099-01-01</published></entry>`).join("")}</feed>`));
    const AI = { run: async (_m: string, i: any) => (i.messages[0].content.includes("handle") ? { response: "[]" } : { response: [{ n: 0, about: true, credible: 5, challenge: 5, fun: 5 }] }) };
    const e = { DB: env.DB as D1Database, AI, YOUTUBE_API_KEY: "k" };
    expect(await channelsFor("searched for", e)).toEqual({ channels: [{ id: good, name: "Good" }], by: "model", thin: true, looked: { named: 2, real: 2, kept: 1, by: "youtube-search", ms: [expect.any(Number)] } });
    open = false; expect(await channelsFor("searched later", e)).toMatchObject({ channels: [], looked: { not: ["youtube-search: search answered 403"] } });
  });
  it("still answers, and says so, when the first models have been retired", async () => {
    const names: string[] = [], AI = { run: async (m: string) => { if (/deepseek|scout/.test(m)) throw new Error("5028: deprecated"); return { response: "[]" }; } };
    expect(await channelsFor("retired", { DB: env.DB as D1Database, AI }, "", (n) => names.push(n))).toMatchObject({ looked: { by: "gemma-4-26b-a4b-it", not: [expect.stringContaining("5028"), expect.stringContaining("5028")] } });
    expect(names).toContain("interest_standin");
  });
  it("says it has nothing rather than failing when the model is away", async () => {
    const names: string[] = [], db = env.DB as D1Database, down = { DB: db, AI: { run: async () => { throw new Error("down"); } } };
    expect(await channelsFor("qwertyish", down, "", (n) => names.push(n))).toMatchObject({ channels: [], by: "busy" }); expect(names).toEqual(["interest_failed"]);
    // Not remembered as "nobody": the next person is looked up again.
    expect(await channelsFor("qwertyish", { DB: db, AI: { run: async () => ({ response: "[]" }) } })).toMatchObject({ channels: [], by: "none" });
    expect(await channelsFor("vintage carburetors", down)).toMatchObject({ by: "busy", near: "Carburetors" });
    expect(await channelsFor("limited", { ...down, PER_ADDRESS: { limit: async () => ({ success: false }) } }, "1", (n) => names.push(n))).toEqual({ channels: [], by: "busy" }); expect(names.at(-1)).toBe("interest_limited");
  });
});

describe("what one address may do in a day", () => {
  it("treats a home's IPv6 addresses as one connection", () => {
    expect(connection("2001:db8:1:2:aaaa::1")).toBe(connection("2001:0db8:0001:0002:bbbb:cccc:dddd:eeee")); expect(connection("2001:db8::1")).toBe("2001:db8:0:0"); expect(connection("2001:db8:1:3::1")).not.toBe(connection("2001:db8:1:2::1"));
    expect(connection("203.0.113.9")).toBe("203.0.113.9"); expect(connection("::ffff:203.0.113.9")).toBe("::ffff:203.0.113.9"); expect(connection("")).toBe("");
  });
  it("counts under a name that is not the address, and separately for each address", async () => {
    const db = env.DB as D1Database, r = [];
    for (let i = 0; i < 4; i++) r.push(await underDailyLimit(db, "look:203.0.113.9", 3));
    expect(r).toEqual([true, true, true, false]); expect(await underDailyLimit(db, "look:203.0.113.10", 3)).toBe(true);
    expect(JSON.stringify((await db.prepare("SELECT * FROM daily_counts").all()).results)).not.toContain("203.0");
  });
  it("asks again for a thin answer after a day, and never forgets it when the model is away", async () => {
    const db = env.DB as D1Database, one = [{ id: "UCeeeeeeeeeeeeeeeeeeeeee", name: "Only One" }];
    const put = (h: number) => db.prepare("INSERT OR REPLACE INTO interest_channels (phrase, channels, made_at) VALUES ('9|thinly', ?, strftime('%Y-%m-%dT%H:%M:%fZ','now',?))").bind(JSON.stringify(one), `-${h} hours`).run();
    let asked = 0; const e = { DB: db, AI: { run: async () => { asked++; throw new Error("down"); } } };
    await put(2); expect(await channelsFor("thinly", e)).toEqual({ channels: one, by: "model", thin: true }); expect(asked).toBe(0);
    await put(30); expect(await channelsFor("thinly", e)).toMatchObject({ channels: one, by: "busy" }); expect(asked).toBeGreaterThan(0);
  });
});

describe("a kept copy", () => {
  const id = "a".repeat(64), blob = "x".repeat(40);
  const put = async (path: string, body: unknown) => { const ctx = createExecutionContext(); const r = await worker.fetch(new Request(`https://tuned.test/api/keep/${path}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), env as never, ctx); await waitOnExecutionContext(ctx); return r; };
  it("stores a version, refuses to overwrite one its writer has not seen, and can be deleted", async () => {
    expect((await get(`/api/keep/${id}`)).status).toBe(404);
    expect(await (await put(id, { rev: 0, blob })).json()).toEqual({ rev: 1 });
    expect((await put(id, { rev: 0, blob })).status).toBe(409);
    expect(await (await put(id, { rev: 1, blob: blob + "y" })).json()).toEqual({ rev: 2 });
    expect((await put(id, { rev: 1, blob })).status).toBe(409);
    const r = await get(`/api/keep/${id}`); expect(r.headers.get("cache-control")).toBe("no-store"); expect(await r.json()).toEqual({ rev: 2, blob: blob + "y" });
    const ctx = createExecutionContext(); await worker.fetch(new Request(`https://tuned.test/api/keep/${id}`, { method: "DELETE" }), env as never, ctx); await waitOnExecutionContext(ctx);
    expect((await get(`/api/keep/${id}`)).status).toBe(410); expect((await put(id, { rev: 0, blob })).status).toBe(410); expect((await put(id, { rev: 2, blob })).status).toBe(410);
  });
  it("takes only what the page writes", async () => {
    const id = "b".repeat(64); expect((await put("short", { rev: 0, blob })).status).toBe(404);
    expect((await put(id, { rev: 0, blob: "<script>" })).status).toBe(400);
    expect((await put(id, { rev: 0, blob: "x".repeat(400_001) })).status).toBe(413);
  });
});

const XML = `<feed><author><name>Lab &amp; Co</name></author><entry><yt:videoId>abcdefghijk</yt:videoId><title>Bell &lt;tests&gt;</title><published>2026-12-20T00:00:00+00:00</published><media:group><media:description>d</media:description><media:community><media:statistics views="42"/></media:community></media:group></entry></feed>`;
async function get(path: string) {
  const ctx = createExecutionContext();
  const res = await worker.fetch(new Request(`https://tuned.test${path}`), env as never, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

describe("discovery", () => {
  it("accepts only channel ids and a plain phrase", () => {
    expect(cleanChannels(`UC7_gcs09iThXybpVgjHZ_7g,https://evil.test,UC7_gcs09iThXybpVgjHZ_7g`)).toEqual(["UC7_gcs09iThXybpVgjHZ_7g"]);
    expect(cleanQuery('a"b<c>&filter=x')).toBe("a b c filter x");
  });
  it("reads a channel feed", () => {
    const { name, items } = parseChannel(XML);
    expect(name).toBe("Lab & Co"); expect(items[0]).toMatchObject({ id: "yt:abcdefghijk", title: "Bell <tests>", score: 42, by: "Lab & Co" });
  });
  it("shapes papers and podcasts the browser fetched itself, and drops anything without a safe link", () => {
    const paper = parsePapers({ results: [{ id: "https://openalex.org/W1", title: "Bell <i>tests</i>", doi: "https://doi.org/1", abstract_inverted_index: { world: [1], Hello: [0] }, cited_by_count: 3 }, { id: "http://x", title: "No https" }] });
    expect(paper).toHaveLength(1); expect(paper[0]).toMatchObject({ id: "oa:W1", title: "Bell tests", text: "Hello world", score: 3 });
    expect(parsePodcasts({ results: [{ trackId: 1, trackName: "A", trackViewUrl: "javascript:alert(1)" }, { trackId: 2, trackName: "B", trackViewUrl: "https://p.test", trackTimeMillis: 60000 }] })).toMatchObject([{ id: "pc:2", seconds: 60 }]);
  });
  it("reports a source that failed instead of hiding it", async () => {
    vi.stubGlobal("fetch", async (u: string) => (String(u).includes("youtube.com") ? new Response(XML) : new Response("no", { status: 503 })));
    const j: any = await (await get("/api/discover?q=bell&yt=UC7_gcs09iThXybpVgjHZ_7g&src=youtube,code")).json();
    expect(j.items.length).toBe(1);
    expect(j.sources).toEqual([{ name: "youtube", ok: true, n: 1 }, { name: "code", ok: false, n: 0 }]);
  });
  it("tells a YouTube that has nothing for anybody apart from a channel that has nothing", async () => {
    vi.stubGlobal("fetch", async () => new Response("no", { status: 404 }));
    const j = async (yt: string) => ((await (await get(`/api/discover?q=lanes&yt=${yt}&src=youtube`)).json()) as any).sources[0].ok;
    expect(await j("UCcccccccccccccccccccccc")).toBe(true); expect(await j("UCcccccccccccccccccccccc,UCdddddddddddddddddddddd")).toBe(false);
  });
  it("refuses an empty request and serves the page", async () => {
    expect((await get("/api/discover")).status).toBe(400);
    const page = await get("/feeds"); expect(page.status).toBe(200); expect(await page.text()).toContain("Your interests. Your algorithms.");
  });
});
