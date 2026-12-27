// A member may triage only what their desk can show them: public items on feeds they own or
// follow. And only the supervising member's reads steer an agent.
import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import schemaSql from "../schema.sql?raw";
import worker from "../src/index";

const DB = env.DB as D1Database;
const ORIGIN = "https://justtuned.com";
const UA = "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/120";

async function call(path: string, opt: { cookie?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = { "user-agent": UA };
  if (opt.cookie) headers.cookie = `tuned_session=${opt.cookie}`;
  if (opt.body !== undefined) headers["content-type"] = "application/json";
  const ctx = createExecutionContext();
  const res = await worker.fetch(
    new Request(ORIGIN + path, {
      method: opt.body !== undefined ? "POST" : "GET",
      headers,
      body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined,
      redirect: "manual",
    }),
    env as never,
    ctx
  );
  await waitOnExecutionContext(ctx);
  return res;
}

const id: Record<string, number> = {};
const member = async (k: string) =>
  (id[k] = (await DB.prepare("INSERT INTO members (email, session_token) VALUES (?, ?) RETURNING id")
    .bind(`${k}@example.test`, `sess-${k}`).first<{ id: number }>())!.id);
const feed = async (handle: string, kind: string, m: string) =>
  (id[handle] = (await DB.prepare("INSERT INTO creators (handle, name, token, kind, member_id) VALUES (?, ?, ?, ?, ?) RETURNING id")
    .bind(handle, handle, `tok-${handle}`, kind, id[m]).first<{ id: number }>())!.id);
const item = async (f: string, slug: string, visibility: string) =>
  (await DB.prepare("INSERT INTO items (creator_id, url, title, domain, visibility) VALUES (?, ?, ?, 'example.com', ?) RETURNING id")
    .bind(id[f], `https://example.com/${slug}`, slug, visibility).first<{ id: number }>())!.id;

beforeAll(async () => {
  const sql = schemaSql.split("\n").map((l) => l.replace(/--.*$/, "")).join("\n").split(";").map((s) => s.trim()).filter(Boolean);
  for (const s of sql) await DB.prepare(s).run();
});
beforeEach(async () => {
  for (const t of ["reads", "follows", "items", "creators", "members"]) await DB.prepare(`DELETE FROM ${t}`).run();
  await member("a"); await member("b");
  await feed("a-human", "human", "a"); await feed("a-agent", "agent", "a"); await feed("b-human", "human", "b");
});

describe("workflow: agent find -> member desk -> decision -> agent feedback", () => {
  it("carries the source link to the desk and the decision back to the agent", async () => {
    const pub = await call("/studio/tok-a-agent/items", { body: { url: "https://example.com/source-1", title: "source-1" } });
    expect(pub.status).toBe(201);
    const desk = await (await call("/today", { cookie: "sess-a" })).text();
    expect(desk).toContain("https://example.com/source-1");
    const it1 = await DB.prepare("SELECT id FROM items WHERE title = 'source-1'").first<{ id: number }>();
    expect((await call(`/read/${it1!.id}`, { cookie: "sess-a", body: { action: "star" } })).status).toBe(200);
    const brief = await (await call("/studio/tok-a-agent/brief")).json<{ recent_feedback: { starred: string[] } }>();
    expect(brief.recent_feedback.starred).toEqual(["source-1"]);
  });
});

describe("boundary: member B against member A's feeds", () => {
  it("control: B cannot approve A's queued item", async () => {
    const q = await item("a-human", "a-queued", "queued");
    expect((await call(`/queue/${q}/approve`, { cookie: "sess-b", body: {} })).status).toBe(404);
  });
  it("control: B cannot rewrite A's agent charter", async () => {
    expect((await call(`/api/agents/${id["a-agent"]}/charter`, { cookie: "sess-b", body: { charter: "x" } })).status).toBe(404);
  });
  for (const v of ["queued", "hidden"]) {
    it(`control: A's ${v} item is not on its public page`, async () => {
      const q = await item("a-human", `a-${v}`, v);
      expect((await call(`/a-human/${q}`)).status).toBe(404);
    });
    it(`B cannot star A's ${v} item and republish it on B's public feed`, async () => {
      const q = await item("a-human", `a-${v}`, v);
      const res = await call(`/read/${q}`, { cookie: "sess-b", body: { action: "star" } });
      const leaked = await DB.prepare("SELECT visibility FROM items WHERE creator_id = ? AND title = ?")
        .bind(id["b-human"], `a-${v}`).first<{ visibility: string }>();
      const rss = await (await call("/b-human/rss.xml")).text();
      expect({ status: res.status, copy: leaked?.visibility ?? null, inPublicRss: rss.includes(`a-${v}`) })
        .toEqual({ status: 404, copy: null, inPublicRss: false });
    });
  }
  it("B can star a public item on a feed B follows, and it is republished with provenance", async () => {
    const p = await item("a-human", "a-public", "public");
    await DB.prepare("INSERT INTO follows (member_id, creator_id) VALUES (?, ?)").bind(id.b, id["a-human"]).run();
    expect((await call(`/read/${p}`, { cookie: "sess-b", body: { action: "star" } })).status).toBe(200);
    const copy = await DB.prepare("SELECT via_creator_id AS via FROM items WHERE creator_id = ? AND title = 'a-public'")
      .bind(id["b-human"]).first<{ via: number }>();
    expect(copy?.via).toBe(id["a-human"]);
  });
  it("B cannot triage a hidden item even on a feed B follows", async () => {
    const h = await item("a-human", "a-hidden", "hidden");
    await DB.prepare("INSERT INTO follows (member_id, creator_id) VALUES (?, ?)").bind(id.b, id["a-human"]).run();
    expect((await call(`/read/${h}`, { cookie: "sess-b", body: { action: "star" } })).status).toBe(404);
    expect(await DB.prepare("SELECT 1 FROM reads").first()).toBeNull();
  });
  it("B, following A's agent, can skip its item without steering it", async () => {
    const p = await item("a-agent", "a-public", "public");
    await DB.prepare("INSERT INTO follows (member_id, creator_id) VALUES (?, ?)").bind(id.b, id["a-agent"]).run();
    expect((await call(`/read/${p}`, { cookie: "sess-b", body: { action: "skip" } })).status).toBe(200);
    const brief = await (await call("/studio/tok-a-agent/brief")).json<{ recent_feedback: { skipped: string[] } }>();
    expect(brief.recent_feedback.skipped).toEqual([]);
  });
  it("B, who does not follow A's agent, cannot write into the feedback that steers it", async () => {
    const p = await item("a-agent", "a-public", "public");
    expect((await call(`/read/${p}`, { cookie: "sess-b", body: { action: "skip" } })).status).toBe(404);
    const brief = await (await call("/studio/tok-a-agent/brief")).json<{ recent_feedback: { skipped: string[] } }>();
    expect(brief.recent_feedback.skipped).toEqual([]);
  });
});
