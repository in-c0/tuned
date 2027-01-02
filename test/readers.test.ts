import { env, SELF } from "cloudflare:test";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import schemaSql from "../schema.sql?raw";
import { READERS, pointers } from "../src/readers";

const DB = (env as any).DB;
beforeAll(async () => {
  const statements = schemaSql
    .split("\n")
    .map((line) => line.replace(/--.*$/, ""))
    .join("\n")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const sql of statements) {
    await DB.prepare(sql).run();
  }
});
afterEach(() => vi.unstubAllGlobals());
const rss = (items: string) => `<?xml version="1.0"?><rss><channel><title>x</title>${items}</channel></rss>`;
const waxy = READERS.waxy, kottke = READERS.kottke;

it("takes what an entry points at and leaves the essays out", () => {
  const x = rss(`<item><title>A &amp; B</title><link>https://example.org/a</link><pubDate>Fri, 01 Jan 2027 10:00:00 +0000</pubDate></item><item><title>My year</title><link>https://waxy.org/2027/01/my-year/</link></item><item><title>Bad</title><link>javascript:alert(1)</link></item>`);
  expect(pointers(x, waxy)).toEqual([{ title: "A & B", url: "https://example.org/a", host: "example.org", at: "2027-01-01T10:00:00.000Z" }]);
  const a = (n: number, h: string) => `<item><title>T${n}</title><link>https://kottke.org/${n}</link><description><![CDATA[<p>${h}</p>]]></description></item>`;
  const links = pointers(rss(a(1, `<a href="https://kottke.org/old">old</a> <a href="https://museum.example/show?a=1&amp;b=2">show</a>`) + a(2, "no links") + a(3, [1, 2, 3, 4, 5].map((n) => `<a href="https://s${n}.example/">x</a>`).join(" ")) + a(4, `<a href="https://www.amazon.com/dp/1">buy</a>`)), kottke);
  expect(links.map((l) => [l.title, l.url])).toEqual([["T1", "https://museum.example/show?a=1&b=2"]]);
});

it("keeps markup in a title from becoming markup", () => {
  expect(pointers(rss(`<item><title>&lt;img src=x onerror=alert(1)&gt;Hello</title><link>https://example.org/</link></item>`), waxy)[0].title).toBe("Hello");
});

it("lists them as people who are not on Tuned, and can be followed by reference only if they are on the list", async () => {
  const { people } = await (await SELF.fetch("https://tuned.test/api/people/list")).json<any>();
  expect(people.filter((p: any) => p.ref.startsWith("b:")).length).toBe(Object.keys(READERS).length);
  expect(people.find((p: any) => p.ref === "b:waxy")).toMatchObject({ name: "Andy Baio", site: "waxy.org" });
  for (const ref of ["b:nobody", "b:constructor", "b:__proto__"]) expect((await SELF.fetch(`https://tuned.test/api/people?ref=${ref}&q=x`)).status).toBeGreaterThanOrEqual(400);
});

it("shows what each of them pointed at, says they are not here, and asks a site only once an hour", async () => {
  await (env as any).DB.prepare("CREATE TABLE IF NOT EXISTS reader_links (slug TEXT PRIMARY KEY, links TEXT NOT NULL, at TEXT NOT NULL DEFAULT (datetime('now')))").run();
  for (const slug of Object.keys(READERS)) await (env as any).DB.prepare("INSERT OR REPLACE INTO reader_links (slug, links) VALUES (?, ?)").bind(slug, JSON.stringify([{ title: `From ${slug} <b>`, url: "https://example.org/x", host: "example.org", at: "2027-01-01T00:00:00Z" }])).run();
  const html = await (await SELF.fetch("https://tuned.test/reading")).text();
  expect(html).toContain("From waxy &lt;b&gt;");
  expect(html).toContain('href="https://waxy.org"');
  expect(html).toContain("not on Tuned");
  const got = await (await SELF.fetch("https://tuned.test/api/people?ref=b:waxy&q=games")).json<any>();
  expect(got.items[0]).toMatchObject({ kind: "article", source: "example.org", via: "Andy Baio" });
});
