import { env as raw } from "cloudflare:test";
import { beforeEach, expect, test } from "vitest";
import { SHARE, price, withinShare } from "../src/allowance";
import { MODEL } from "../src/interest-channels";

const env = raw as unknown as { DB: D1Database };
const DAY = new Date("2027-01-05T03:00:00Z"), ask = { messages: [{ role: "user", content: "x".repeat(2000) }], max_tokens: 400 };
const spent = async () => (await env.DB.prepare("SELECT n FROM ai_neurons WHERE day = '2027-01-05'").first<{ n: number }>())?.n ?? 0;
beforeEach(async () => { await env.DB.prepare("DROP TABLE IF EXISTS ai_neurons").run(); });
const world = (usage?: object, now = DAY) => { const w = { calls: 0 }; return { w, e: withinShare({ DB: env.DB, AI_FROM: "2027-01-03", AI: { run: async (_model: string, _input: object) => { w.calls++; return { response: "ok", usage }; } } }, () => now) }; };

test("calls stop at the day's share, also when they all come at once", async () => {
  const { w, e } = world(), all = await Promise.allSettled(Array.from({ length: 200 }, () => e.AI.run(MODEL, ask)));
  expect(w.calls).toBeGreaterThan(20); expect(all.filter((r) => r.status === "rejected").length).toBe(200 - w.calls); expect(await spent()).toBeLessThanOrEqual(SHARE);
});
test("what a call did not use goes back", async () => {
  const { e } = world({ prompt_tokens: 500, completion_tokens: 50 }); await e.AI.run(MODEL, ask); expect(await spent()).toBe(price(MODEL, 500, 50));
});
test("a new day starts again, and nothing runs before the share began", async () => {
  await env.DB.prepare("CREATE TABLE ai_neurons (day TEXT PRIMARY KEY, n INTEGER NOT NULL)").run(); await env.DB.prepare("INSERT INTO ai_neurons VALUES ('2027-01-05', ?)").bind(SHARE).run();
  await expect(world().e.AI.run(MODEL, ask)).rejects.toThrow("used up"); await world(undefined, new Date("2027-01-06T00:00:00Z")).e.AI.run(MODEL, ask);
  const before = world(undefined, new Date("2027-01-02T13:00:00Z")); await expect(before.e.AI.run(MODEL, ask)).rejects.toThrow(); expect(before.w.calls).toBe(0);
});
test("a model without a price here counts as an expensive one", () => { expect(price("@cf/new/thing", 1000, 1000)).toBeGreaterThan(price(MODEL, 1000, 1000)); });
