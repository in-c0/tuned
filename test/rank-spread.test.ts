import { expect, it } from "vitest";
// @ts-expect-error plain browser module
import { blank, rank } from "../public/feeds-app/rank.js";

const feed = { id: "t", name: "Synapses", query: "synapses", more: "", less: "", dials: { credible: 50, fresh: 0, hard: 50, odd: 0, fun: 50 }, channels: [], src: ["youtube"], profile: blank(), lessons: [] };
const item = (n: number, title: string) => ({ id: `yt:${n}`, kind: "video", source: "YouTube", title, by: `Maker ${n}`, text: "", url: "", thumb: "", at: "2024-01-01T00:00:00Z", score: 1000, seconds: 1800, fit: 2, worth: 8 });

it("does not open with the same lecture six times when there is something else to show", () => {
  const same = Array.from({ length: 8 }, (_, n) => item(n, `Long term potentiation and depression ${n}`)), other = ["Vesicle release under a microscope", "Receptors that open twice", "Gap junctions in the retina", "Calcium waves", "How a spine grows", "Kandel and the sea slug"].flatMap((t, n) => Array.from({ length: 5 }, (_, k) => item(20 + n * 5 + k, `${t} ${"abcde"[k]}${n}x`)));
  const top = rank(feed, [...same, ...other], Date.parse("2027-01-02")).map((r: any) => r.item.title);
  expect(top.slice(0, 6).filter((t: string) => t.startsWith("Long term")).length).toBeLessThanOrEqual(3);
  expect(top).toHaveLength(38); // later, never hidden
});
