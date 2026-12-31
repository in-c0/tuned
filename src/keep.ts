// A second home for somebody's feeds, without an account.
//
// Feeds live in one browser's storage, and browsers throw storage away: Safari after seven days
// without a visit, an in-app browser whenever it likes. A person who asks to keep their feeds gets a
// link with a random key in its fragment, which browsers never send. The page encrypts everything with
// that key (AES-GCM) and leaves the result here under an id derived from the key. So this table holds
// blobs nobody at Tuned can read, under names nobody can guess, for whoever holds the link.
import { Hono } from "hono";
import { connection, underDailyLimit } from "./interest-channels";
import { count } from "./metrics";

type Env = { Bindings: { DB: D1Database; PER_ADDRESS?: { limit(o: { key: string }): Promise<{ success: boolean }> } } };
/** Base64url characters. A hundred well-used feeds are about 150 KB after compression. */
export const MAX_BLOB = 400_000;
export const MAX_NEW_PER_DAY = 5000;
/** All copies together. The database they share with the rest of Tuned can hold several times this. */
export const MAX_ALL_CHARS = 2_000_000_000;
export const MAX_NEW_PER_ADDRESS = 10;
/** What one UTC day of new copies may add to the database, in characters. */
export const MAX_NEW_CHARS_PER_DAY = 200_000_000;
export const KEEP_DAYS = 400;

/** A deleted copy leaves its id behind, empty, so that a device that still holds the key cannot bring it back. */
const DELETED = -1;
let ready: Promise<unknown> | null = null;
export function ensureKeep(db: D1Database) {
  ready ??= db.prepare("CREATE TABLE IF NOT EXISTS kept_total (one INTEGER PRIMARY KEY CHECK (one = 1), chars INTEGER NOT NULL)").run().then(() => db.prepare("CREATE TABLE IF NOT EXISTS kept_feeds (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, blob TEXT NOT NULL, made_on TEXT NOT NULL DEFAULT (date('now')), used_on TEXT NOT NULL DEFAULT (date('now')))").run())
    .then(() => db.prepare("INSERT OR IGNORE INTO kept_total (one, chars) SELECT 1, COALESCE(SUM(LENGTH(blob)), 0) FROM kept_feeds").run())
    .catch((e) => { ready = null; throw e; });
  return ready;
}

const keep = new Hono<Env>();
keep.use("*", async (c, next) => { await next(); c.res.headers.set("cache-control", "no-store"); });
const idOf = (raw: string) => (/^[0-9a-f]{64}$/.test(raw) ? raw : null);

keep.get("/:id", async (c) => {
  const id = idOf(c.req.param("id"));
  if (!id) return c.json({ error: "not found" }, 404);
  await ensureKeep(c.env.DB);
  const row = await c.env.DB.prepare("UPDATE kept_feeds SET used_on = date('now') WHERE id = ? RETURNING rev, blob").bind(id).first<{ rev: number; blob: string }>();
  if (row?.rev === DELETED) return c.json({ error: "deleted" }, 410);
  return row ? c.json(row) : c.json({ error: "not found" }, 404);
});

/** Compare-and-set: a device that has not seen the latest version is told so, and merges first. */
keep.put("/:id", async (c) => {
  const id = idOf(c.req.param("id"));
  if (!id) return c.json({ error: "not found" }, 404);
  if (Number(c.req.header("content-length") ?? 0) > MAX_BLOB + 200) return c.json({ error: "too large" }, 413);
  const b = await c.req.json<{ rev?: unknown; blob?: unknown }>().catch(() => null);
  if (!b || typeof b.blob !== "string" || !/^[\w-]{20,}$/.test(b.blob) || !Number.isInteger(b.rev) || (b.rev as number) < 0) return c.json({ error: "bad request" }, 400);
  if (b.blob.length > MAX_BLOB) return c.json({ error: "too large" }, 413);
  const db = c.env.DB, rev = b.rev as number;
  await ensureKeep(db);
  const there = await db.prepare("SELECT rev, LENGTH(blob) AS size FROM kept_feeds WHERE id = ?").bind(id).first<{ rev: number; size: number }>();
  if (there?.rev === DELETED) return c.json({ error: "deleted" }, 410);
  const more = b.blob.length - (there?.size ?? 0);
  if (more > 0 && ((await db.prepare("SELECT chars FROM kept_total").first<{ chars: number }>())?.chars ?? 0) + more > MAX_ALL_CHARS) return c.json({ error: "full" }, 507);
  const weigh = () => db.prepare("UPDATE kept_total SET chars = chars + ?").bind(more).run();
  if (rev === 0 && !there) {
    // Counted in memory by Cloudflare and never written down by us.
    if (c.env.PER_ADDRESS && !(await c.env.PER_ADDRESS.limit({ key: `keep:${connection(c.req.header("cf-connecting-ip") ?? "")}` })).success) return c.json({ error: "busy" }, 429);
    const address = connection(c.req.header("cf-connecting-ip") ?? "");
    if (address && !(await underDailyLimit(db, `keep:${address}`, MAX_NEW_PER_ADDRESS))) return c.json({ error: "busy" }, 429);
    const today = await db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(blob)), 0) AS size FROM kept_feeds WHERE made_on = date('now')").first<{ n: number; size: number }>();
    if ((today?.n ?? 0) >= MAX_NEW_PER_DAY || (today?.size ?? 0) >= MAX_NEW_CHARS_PER_DAY) return c.json({ error: "busy" }, 503);
    const made = await db.prepare("INSERT OR IGNORE INTO kept_feeds (id, rev, blob) VALUES (?, 1, ?)").bind(id, b.blob).run();
    if (made.meta.changes) { await weigh(); await count(db, "feeds_kept").catch(() => {}); return c.json({ rev: 1 }); }
  } else if (rev > 0) {
    const row = await db.prepare("UPDATE kept_feeds SET rev = rev + 1, blob = ?, used_on = date('now') WHERE id = ? AND rev = ? RETURNING rev").bind(b.blob, id, rev).first<{ rev: number }>();
    if (row) { await weigh(); return c.json(row); }
  }
  return c.json({ error: "newer version exists" }, 409);
});

/** Forget it everywhere but the devices that already have it. */
keep.delete("/:id", async (c) => {
  const id = idOf(c.req.param("id"));
  if (!id) return c.json({ error: "not found" }, 404);
  await ensureKeep(c.env.DB);
  await c.env.DB.prepare("UPDATE kept_feeds SET rev = ?, blob = '', used_on = date('now') WHERE id = ?").bind(DELETED, id).run();
  return c.json({ ok: true });
});

/** Called by the cron: what nobody opened for over a year is deleted, as the privacy page says. */
export async function sweepKept(db: D1Database) {
  await ensureKeep(db);
  await db.prepare(`UPDATE kept_total SET chars = (SELECT COALESCE(SUM(LENGTH(blob)), 0) FROM kept_feeds WHERE used_on >= date('now', '-${KEEP_DAYS} days'))`).run();
  await db.prepare(`DELETE FROM kept_feeds WHERE used_on < date('now', '-${KEEP_DAYS} days')`).run();
}
export default keep;
