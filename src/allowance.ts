// Workers AI gives the whole account 10,000 neurons a day for nothing and bills the rest. On 1 January 2027 Tuned's models used
// about 147,000. Ji, 2 January: "dont make it cost me money". So every model call passes here first, takes its worst possible price
// from the day's share before it runs, and gets back what it did not use. Once the share is gone, the call fails like any other
// model that does not answer, until 00:00 UTC (11:00 in Sydney in summer).
import type { AiRunner } from "./context";

/** Tuned's share. The other products on the account live on what is left. */
export const SHARE = 8000;
/** The end of it is kept for the small models that put videos in order when the large ones have used the rest. */
export const KEPT = 400;
const small = (model: string) => model.includes("/bge-");
/** Neurons per million tokens, in and out, from Cloudflare's price page on 2 January 2027. The newest DeepSeek is not listed yet and has the price of the one before it. */
const PRICE: [string, number, number][] = [["deepseek-v4.1-flash", 27273, 109091], ["llama-3.3-70b", 26668, 204805], ["llama-4-scout", 24545, 77273], ["gemma-4-26b", 9091, 27273], ["bge-reranker-base", 283, 0], ["bge-m3", 1075, 0]];
/** A model nobody has priced here counts as an expensive one. */
const priceOf = (model: string) => PRICE.find(([name]) => model.includes(name)) ?? ["", 130000, 450000] as const;
export const price = (model: string, input: number, output: number) => { const [, i, o] = priceOf(model); return Math.ceil((input * i + output * o) / 1e6); };

const TABLE = "CREATE TABLE IF NOT EXISTS ai_neurons (day TEXT PRIMARY KEY, n INTEGER NOT NULL)";
export async function take(db: D1Database, n: number, now = new Date(), from = "", most = SHARE): Promise<string | null> {
  const day = now.toISOString().slice(0, 10);
  if (day < from || n > most) return null;
  await db.prepare(TABLE).run();
  const row = await db.prepare("INSERT INTO ai_neurons (day, n) VALUES (?1, ?2) ON CONFLICT(day) DO UPDATE SET n = n + ?2 WHERE n + ?2 <= ?3 RETURNING n").bind(day, n, most).first();
  return row ? day : null;
}

/** The same model runner, which refuses what would be billed. If the count cannot be read, it refuses too. */
export function withinShare<E extends { DB: D1Database; AI?: unknown; AI_FROM?: string }>(env: E, now: () => Date = () => new Date()): E {
  const ai = env.AI as AiRunner | undefined;
  if (!ai || typeof ai.run !== "function") return env;
  const run: AiRunner["run"] = async (model, input) => {
    // Two characters a token is more than any language here needs, so this is never too little.
    // A reranker reads the question again with every text.
    const again = Array.isArray(input.contexts) ? String(input.query ?? "").length * input.contexts.length : 0;
    const most = price(model, (JSON.stringify(input.messages ?? input).length + again) / 2, Number(input.max_tokens) || 2048);
    const day = await take(env.DB, most, now(), env.AI_FROM, small(model) ? SHARE : SHARE - KEPT);
    if (!day) throw new Error("today's free model allowance is used up");
    const out = await ai.run(model, input), used = (out as { usage?: { prompt_tokens?: number; completion_tokens?: number } } | null)?.usage;
    if (used?.prompt_tokens && used.completion_tokens != null) await env.DB.prepare("UPDATE ai_neurons SET n = n - ?1 WHERE day = ?2").bind(Math.max(0, most - price(model, used.prompt_tokens, used.completion_tokens)), day).run().catch(() => {});
    return out;
  };
  return { ...env, AI: { run } };
}
