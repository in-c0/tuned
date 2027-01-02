// Putting videos in order with two small models, for when there is no time left for a large one.
//
// They see what a title is about where words alone match "silent" with a company of that name, and cost about 10 neurons for a sentence where reading it
// properly costs hundreds. On five sentences whose videos had been read already, 42 of the first 50 fitted, against 28 by words (loops/direction/cost-1.md).
// They do not see a condition such as "no commentary", so what comes out is still said to be found without reading.
import type { AiRunner } from "./context";
import type { Found } from "./discover";

export const LIGHT = ["@cf/baai/bge-reranker-base", "@cf/baai/bge-m3"];
const level = (a: number[]) => { const m = a.reduce((x, y) => x + y, 0) / a.length, s = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length) || 1; return a.map((v) => (v - m) / s); };
/** A score between 0 and 1 has nearly everything at one end. This spreads it again. */
const open = (v: number) => (v > 0 && v < 1 ? Math.log(Math.max(v, 1e-6) / Math.max(1 - v, 1e-6)) : v);
const NOT = /[\p{L}\p{N}]{3,}/gu;

/** The same items, nearest first, each with `near`, 10 to 0, from its place, and no maker more than `each` times. Null when neither model answers. */
export async function nearest<T extends Pick<Found, "title" | "text" | "by">>(q: string, without: string, items: T[], ai: AiRunner | undefined, most: number, each = 5): Promise<(T & { near: number })[] | null> {
  if (!ai || items.length < 2) return null;
  const input = { query: q, contexts: items.map((i) => ({ text: `${i.title} | ${i.by} | ${i.text.slice(0, 160)}` })) };
  const ask = async (model: string) => {
    const r = (await Promise.race([ai.run(model, input), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 6000))])) as { response?: { id?: number; score?: number }[] };
    const at = new Map((r.response ?? []).map((x) => [x.id, x.score])); if (!items.every((_, n) => Number.isFinite(at.get(n)))) throw new Error(`${model} left some out`);
    return level(items.map((_, n) => (model === LIGHT[0] ? open(at.get(n)!) : at.get(n)!)));
  };
  const got = (await Promise.allSettled(LIGHT.map(ask))).flatMap((r) => (r.status === "fulfilled" ? [r.value] : (console.error("light", String(r.reason)), [])));
  if (!got.length) return null;
  const no = new Set(without.toLowerCase().match(NOT) ?? []), ruled = (i: T) => (i.title.toLowerCase().match(NOT) ?? []).some((w) => no.has(w));
  const total = items.map((i, n) => got.reduce((s, g) => s + g[n], 0) / got.length - (ruled(i) ? 1.5 : 0)), had = new Map<string, number>();
  const order = items.map((_, n) => n).sort((a, b) => total[b] - total[a]).filter((n) => { const k = (had.get(items[n].by) ?? 0) + 1; had.set(items[n].by, k); return k <= each; }).slice(0, most);
  return order.map((n, at) => ({ ...items[n], near: Math.round((10 - (10 * at) / Math.max(1, order.length - 1)) * 10) / 10 }));
}
