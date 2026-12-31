// The promises /feeds makes, made executable: one feed's learning cannot reach another, every
// position can be explained, a shared algorithm carries no history, and the server neither accepts
// arbitrary upstreams nor hides a source that failed.
import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import schemaSql from "../schema.sql?raw";
import worker from "../src/index";
import { cleanChannels, cleanQuery, parseChannel } from "../src/discover";
// @ts-expect-error plain browser module, no types
import { blank, learn, rank, score, portable, fromPortable } from "../public/feeds-app/rank.js";
// @ts-expect-error plain browser module, no types
import { STARTERS } from "../public/feeds-app/starters.js";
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
    learn(physics.profile, item("1", "Entanglement explained"), 1);
    expect(Object.keys(physics.profile.terms)).toContain("entanglement");
    expect(JSON.stringify(cakes)).toBe(before);
  });
  it("moves like items up after a keep, and down after a removal", () => {
    const f = feed(), a = item("1", "Entanglement and Bell tests"), b = item("2", "Superconductors at home");
    const s0 = score(f, a, NOW).total;
    learn(f.profile, item("9", "Entanglement explained"), 1);
    expect(score(f, a, NOW).total).toBeGreaterThan(s0);
    learn(f.profile, item("8", "Superconductors rant"), -1);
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
  it("lets a dial change the order", () => {
    const paper = item("p", "Quantum physics", { kind: "paper", score: 500 }), clip = item("v", "Quantum physics");
    expect(rank(feed({ dials: { credible: 100, fresh: 0, hard: 100, odd: 0, fun: 0 } }), [clip, paper], NOW)[0].item.id).toBe("p");
    expect(rank(feed({ dials: { credible: 0, fresh: 0, hard: 0, odd: 0, fun: 100 } }), [paper, clip], NOW)[0].item.id).toBe("v");
  });
});

describe("a shared algorithm", () => {
  it("carries how the feed chooses and nothing that was watched", () => {
    const f = feed({ sent: [item("secret", "Private thing")] }); f.profile.done["yt:watched1234"] = 1; learn(f.profile, item("1", "Entanglement"), 1);
    const out = JSON.stringify(portable(f));
    expect(out).toContain("entanglement"); expect(out).not.toContain("watched1234"); expect(out).not.toContain("Private thing"); expect(out).not.toContain("maker 1");
  });
  it("survives a round trip and refuses junk", () => {
    const f = fromPortable(JSON.parse(JSON.stringify(portable(feed()))), "new");
    expect(f.id).toBe("new"); expect(f.query).toBe("quantum physics");
    expect(fromPortable({ v: 1, name: "" }, "x")).toBeNull(); expect(fromPortable(null, "x")).toBeNull();
    const bad = fromPortable({ v: 1, name: "x", color: "red;}", terms: { "<img>": 9, okay: 99 }, channels: [{ id: "nope" }], dials: { credible: 900 } }, "x");
    expect(bad.color).toBe("#F2B705"); expect(bad.terms).toBeUndefined(); expect(bad.profile.terms).toEqual({ okay: 3 }); expect(bad.channels).toEqual([]); expect(bad.dials.credible).toBe(100);
  });
  it("starters are well formed", () => {
    for (const s of STARTERS) expect(fromPortable({ v: 1, ...s }, "x").channels.length, s.name).toBe(s.channels.length);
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
  it("refuses an empty request and serves the page", async () => {
    expect((await get("/api/discover")).status).toBe(400);
    const page = await get("/feeds"); expect(page.status).toBe(200); expect(await page.text()).toContain("Your interests. Your algorithms.");
  });
});
