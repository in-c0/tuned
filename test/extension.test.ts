// The shape of YouTube's answer follows the field names youtubei.js reads (AccountItem, pageIdToken,
// accountSigninToken). The people in it are invented. It is not a recording of a real account.
import { describe, expect, it } from "vitest";
import "../extension/core.js";
// @ts-expect-error browser module without types
import { cleanFeed } from "../public/feeds-app/store.js";
// @ts-expect-error browser module without types
import { portable } from "../public/feeds-app/rank.js";

type Channel = { id: string; key: string; go: string; name: string; handle: string; email: string; photo: string; active: boolean };
const core = (globalThis as unknown as { TunedCore: { parse(s: string): Channel[]; named(l: Channel[]): Promise<Channel[]>; shared(c: Channel): Record<string, unknown>; place(s: string): string | null; activeOf(l: Partial<Channel>[]): Partial<Channel> | null; door(go: string): string | null; videoOf(s: string): string | null; picker(s: string): string } }).TunedCore;

const item = (name: string, go: string, ids: object[], isSelected = false) => ({ accountItem: { accountName: { simpleText: name }, channelHandle: { simpleText: `@${name.toLowerCase()}` }, accountPhoto: { thumbnails: [{ url: "https://yt3.ggpht.com/x=s88" }] }, isSelected, serviceEndpoint: { selectActiveIdentityEndpoint: { supportedTokens: [...ids, { accountSigninToken: { signinUrl: go } }] } } } });
const section = (email: string, items: object[]) => ({ accountSectionListRenderer: { header: { googleAccountHeaderRenderer: { name: { simpleText: "Sam" }, email: { simpleText: email } } }, contents: [{ accountItemSectionRenderer: { contents: items } }] } });
const answer = (...sections: object[]) => `)]}'\n${JSON.stringify({ data: { actions: [{ getMultiPageMenuAction: { menu: { multiPageMenuRenderer: { sections } } } }] } })}`;
const main = (u: number, on = false) => item("Sam", `/signin?authuser=${u}&next=%2F`, [{ datasyncIdToken: { datasyncIdToken: "111||" } }], on);
const physics = (u: number, on = false) => item("Physics", `/signin?authuser=${u}&pageid=222&next=%2F`, [{ pageIdToken: { pageId: "222" } }, { datasyncIdToken: { datasyncIdToken: "222||111" } }], on);

describe("the channels this browser is signed in to", () => {
  it("lists every channel of every account, and which one is on", () => {
    const list = core.parse(answer(section("sam@example.com", [main(0, true), physics(0)]), section("work@example.com", [item("Music", "/signin?authuser=1", [{ datasyncIdToken: { datasyncIdToken: "333||" } }])])));
    expect(list.map((c) => [c.name, c.email, c.active])).toEqual([["Sam", "sam@example.com", true], ["Physics", "sam@example.com", false], ["Music", "work@example.com", false]]);
  });
  it("knows a channel again after the accounts were signed in to in another order", async () => {
    const a = await core.named(core.parse(answer(section("sam@example.com", [main(0), physics(0)])))), b = await core.named(core.parse(answer(section("sam@example.com", [physics(3), main(3)]))));
    expect(a[1].key).toBe(b[0].key); expect(a[0].key).toBe(b[1].key); expect(a[0].key).not.toBe(a[1].key);
  });
  it("tells the page no address, account number or whole email", async () => {
    const [c] = await core.named(core.parse(answer(section("sam@example.com", [physics(0)]))));
    const told = JSON.stringify(core.shared(c));
    expect(told).toContain("Physics"); for (const secret of ["222", "signin", "sam@"]) expect(told).not.toContain(secret);
  });
  it("does not guess when YouTube marks no channel, or two, as on", () => { const a = { name: "a", active: true }, b = { name: "b", active: false }; expect(core.activeOf([a, b])).toBe(a); expect(core.activeOf([a, a])).toBeNull(); expect(core.activeOf([b])).toBeNull(); });
  it("finds nothing in an answer it does not understand", () => { expect(core.parse(answer({ somethingNew: [1, null] }))).toEqual([]); });
});

describe("a video for another channel", () => {
  const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), is = [{ key: A, subject: ["quantum", "physic"], words: ["small", "hand"], makers: ["Sixty Symbols"] }, { key: B, subject: ["interior", "design"], words: ["apartment", "small", "tour"], makers: ["NEVER TOO SMALL"] }, { key: C, subject: ["design", "font"], words: [], makers: [] }];
  const b = (s: string, key = A) => (core as any).belongs(s, is, key);
  it("is named when it is plainly for one of them", () => { expect(b("Interior design for a small apartment")).toBe(B); expect(b("Tokyo loft, 30 sqm · Never Too Small")).toBe(B); });
  it("is left alone when it is for the channel that is on, for nobody, or not clear", () => {
    expect(b("Quantum apartment interior")).toBeNull(); expect(b("My cat falls asleep")).toBeNull(); expect(b("A design")).toBeNull(); expect(b("Interior design", "")).toBeNull(); expect(b("Design a font")).toBe(C); expect(b("Design")).toBeNull();
  });
  it("does not take two words it only learned for the subject", () => { expect(b("A tour of small villages")).toBeNull(); expect(b("Small apartment tour")).toBeNull(); expect(b("Interior, a small apartment")).toBe(B); });
  it("does not take a word inside another for it", () => { expect(b("Fontaine designates interiority")).toBeNull(); });
});

describe("what a page of YouTube's shows", () => {
  const s = (l: object[]) => (core as any).shown(l);
  it("reads videos with their makers, and channels, and nothing else", () => {
    const r = s([{ href: "/watch?v=aaaaaaaaaaa&t=3", text: "12:04", card: 1 }, { href: "/watch?v=aaaaaaaaaaa", text: " A quiet  room ", card: 1 }, { href: "/@neverTooSmall", text: "NEVER TOO SMALL", card: 1 }, { href: "/channel/UCaaaaaaaaaaaaaaaaaaaaaa", text: "Lab", card: 2 }, { href: "/@neverTooSmall/videos", text: "Videos" }, { href: "https://evil.example/@x", text: "x" }, { href: "/feed/history", text: "History" }, { href: "/shorts/bbbbbbbbbbb", text: "0:31", card: 3 }]);
    expect(r.videos).toEqual([{ id: "aaaaaaaaaaa", title: "A quiet room", by: "NEVER TOO SMALL" }]); expect(r.makers.map((m: any) => [m.ref, m.n])).toEqual([["@neverTooSmall", 1], ["UCaaaaaaaaaaaaaaaaaaaaaa", 0]]);
  });
});

describe("where a switch may lead", () => {
  it("stops where nothing can play, so the channel is checked first", () => {
    const u = new URL(core.door("/signin?authuser=0&pageid=222&next=%2F")!);
    expect([u.origin, u.pathname, u.searchParams.get("pageid"), u.searchParams.get("next")]).toEqual(["https://www.youtube.com", "/signin", "222", "/robots.txt"]);
  });
  it("never leaves YouTube and never goes through its other doors", () => {
    for (const bad of ["https://evil.example/", "//evil.example/x", "/redirect?q=https://evil.example", "/signin?next=/", "/logout", "javascript:alert(1)"]) expect(core.place(bad), bad).toBeNull();
    for (const bad of ["https://evil.example/signin", "/account"]) expect(core.door(bad), bad).toBeNull();
  });
  it("reads the video from a page or a short", () => {
    expect(core.videoOf("/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ"); expect(core.videoOf("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x")).toBe("dQw4w9WgXcQ"); expect(core.videoOf("/@someone")).toBeNull();
  });
});

describe("the channel a feed belongs to", () => {
  const feed = (yt: unknown) => cleanFeed({ id: "abcd1234", name: "Physics", yt });
  it("is kept with the feed and never travels when the feed is shared", () => {
    const yt = { key: "a".repeat(24), name: "Physics", handle: "@physics" };
    expect(feed(yt).yt).toEqual(yt); expect(JSON.stringify(portable(feed(yt)))).not.toContain("@physics");
  });
  it("may be named by hand, and is dropped when it has no name", () => { expect(feed({ name: "Mine", key: "../x" }).yt).toEqual({ key: "", name: "Mine", handle: "" }); expect(feed({ key: "a".repeat(24) }).yt).toBeNull(); expect(feed(undefined).yt).toBeNull(); });
});
