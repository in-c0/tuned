import { env } from "cloudflare:test";
import { afterEach, expect, it, vi } from "vitest";
import { closest, deepen, spend } from "../src/pool";

const DB = (env as any).DB, UC = `UC${"a".repeat(22)}`;
afterEach(() => vi.unstubAllGlobals());
const intent = { name: "Kiln control", subject: "kiln temperature control", level: "deep" as const, keep: "", without: "", searches: ["PID kiln controller", "cone 6 cooling schedule", "thermocouple placement kiln"] };

it("never takes more than is left, and takes nothing when it would", async () => {
  expect(await spend(DB, 60, 100)).toBe(true);
  expect(await spend(DB, 50, 100)).toBe(false);
  expect(await spend(DB, 40, 100)).toBe(true);
  expect(await spend(DB, 1, 100)).toBe(false);
});

it("finds the old lecture among the new uploads, by the words that are rare on that channel", () => {
  const lines: [string, string][] = [...Array.from({ length: 40 }, (_, n): [string, string] => [`new${n}`, `Kiln opening number ${n}`]), ["old", "Thermocouples and temperature control in an electric kiln"]];
  expect(closest(lines, "kiln temperature control thermocouple placement", 3)[0]).toBe("old");
  expect(closest([["a", "Weaving"]], "kiln temperature", 3)).toEqual([]);
});

it("still brings deep things when no search is left, without searching", async () => {
  await spend(DB, 6000, 9400);
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (u: string) => {
    const url = new URL(String(u)), what = url.pathname.split("/").pop()!; asked.push(what);
    if (what === "playlistItems") return Response.json({ items: [{ snippet: { title: "Kiln temperature control, lecture 4", resourceId: { videoId: "aaaaaaaaaaa" } } }, { snippet: { title: "Studio tour", resourceId: { videoId: "bbbbbbbbbbb" } } }] });
    if (what === "videos") return Response.json({ items: url.searchParams.get("id")!.split(",").map((id) => ({ id, snippet: { title: "Kiln temperature control, lecture 4", channelId: UC, channelTitle: "A lab", publishedAt: "2016-01-01T00:00:00Z" }, contentDetails: { duration: "PT50M" }, statistics: { viewCount: "900" } })) });
    throw new Error(what);
  });
  const got = await deepen("how kiln temperature control really works, for engineers", intent, { DB, YOUTUBE_API_KEY: "k", AI: { run: async () => { throw new Error("away"); } } as any }, "", () => {}, () => {}, async () => [{ id: UC, name: "A lab" }]);
  expect(got?.items.map((i) => i.id)).toEqual(["yt:aaaaaaaaaaa"]);
  // Nobody has read them yet, so no maker is vouched for.
  expect(got?.channels).toEqual([]);
  expect(asked).not.toContain("search");
});
