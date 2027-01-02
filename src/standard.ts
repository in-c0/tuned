// A feed for a sentence with no model at all.
//
// The day's free model time ends, and a new sentence then ended with "name one channel you like". So here the sentence is read by rules, searched for
// once, and what comes back is put in order by its words. Measured on five sentences whose videos a model had already read: of the first 18, 49 in 90
// fitted and 9 were about something else, and words the model had chosen did no better than these rules (loops/direction/cost-1.md). It is weaker, and the page says so.
import type { Found } from "./discover";
import type { Intent } from "./intent";

const NOT = /\b(?:no|not|without|except|never|nothing)\b(?!-)\s*([^,.;]*)/gi;
const DULL = new Set("the and for with from that this who what how why are you your his her its their they them me my i a an of to in on at by is it or as be than where when which would like want show somebody someone something about actual actually really videos video things".split(" "));
const bare = (s: string) => (s.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 1 && !DULL.has(w));
const stem = (w: string) => w.replace(/(?<=\p{L}{4})(ings?|ies|es|s|ed)$/u, "");
const wordsOf = (s: string) => new Set(bare(s).map(stem));

/** What the sentence asks for and what it rules out, without guessing anything. */
export function plainRead(q: string): Intent {
  const without = [...q.matchAll(NOT)].map((m) => m[1].trim()).filter(Boolean).join(", ").slice(0, 80), yes = q.replace(NOT, " ").replace(/\s+/g, " ").trim() || q, said = bare(yes);
  const level = /\b(graduate|advanced|research|technical|professional|seminars?|lectures?)\b/i.test(yes) ? "deep" : /\b(beginners?|getting into|getting started|new to|first time|basics)\b/i.test(yes) ? "new" : "any";
  return { name: said.slice(0, 4).join(" ").replace(/^\p{Ll}/u, (c) => c.toUpperCase()), subject: said.slice(0, 8).join(" "), level, keep: "", without, searches: [said.slice(0, 9).join(" ")] };
}

/** Best first: rare words of the wish count more, a maker's other titles speak for one that says little, what is ruled out goes down, and no maker has more than `each`. */
export function inOrder<T extends Pick<Found, "title" | "text" | "by">>(read: Intent, items: T[], most: number, each = 5): T[] {
  const want = wordsOf([read.subject, read.keep, ...read.searches].join(" ")), not = wordsOf(read.without), titles = new Map(items.map((i) => [i, wordsOf(i.title)])), df = new Map<string, number>();
  for (const t of titles.values()) for (const w of t) df.set(w, (df.get(w) ?? 0) + 1);
  const own = new Map(items.map((i, n) => {
    const t = titles.get(i)!, x = wordsOf(i.text); let s = -n / 1000; // ties stay as YouTube ordered them
    for (const w of want) s += (t.has(w) ? 1 : x.has(w) ? 0.4 : 0) * Math.log(1 + items.length / (1 + (df.get(w) ?? 0)));
    for (const w of not) if (!want.has(w) && t.has(w)) s -= 4;
    return [i, s];
  }));
  const by = new Map<string, number[]>(); for (const i of items) by.set(i.by, [...(by.get(i.by) ?? []), own.get(i)!]);
  const score = (i: T) => own.get(i)! + by.get(i.by)!.reduce((a, b) => a + b, 0) / by.get(i.by)!.length, had = new Map<string, number>();
  return [...items].filter((i) => own.get(i)! > 0).sort((a, b) => score(b) - score(a)).filter((i) => { const k = (had.get(i.by) ?? 0) + 1; had.set(i.by, k); return k <= each; }).slice(0, most);
}
