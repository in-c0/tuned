// The shelf: what the makers we know of have made, kept so that the next person's interest starts from it.
//
// Until 2027-01-02 every new sentence was looked up from nothing, at 300 of YouTube's 10,000 units a day, so thirty people used
// up the day and the thirty-first got a poor feed. A channel's last 300 titles cost six units once, serve everybody for weeks and
// say what it really teaches, old lectures included. One row a channel, and a word index over those rows. A maker found for one
// person is on the shelf for the next. Only public titles are kept, for at most 29 days (YouTube's terms allow 30), and never
// which interest led to them.
import { CATALOG_IDS } from "./catalog";

/** Units of today's allowance that may be used up to: with several searches, with one, by the night's stocking, and by anything. */
export const PLENTY = 5400, SOME = 7600, STOCK = 2600, LEFT = 8600, ALL = 9400;
const PAGES = 6;
export type Line = [id: string, title: string, channel?: string];

let ready: Promise<unknown> | null = null;
const ensure = (db: D1Database) => (ready ??= db.batch([
  db.prepare("CREATE TABLE IF NOT EXISTS youtube_units (day TEXT PRIMARY KEY, n INTEGER NOT NULL)"),
  db.prepare("CREATE TABLE IF NOT EXISTS shelf (n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, items TEXT NOT NULL, made_on TEXT NOT NULL DEFAULT (date('now')))"),
  db.prepare("CREATE VIRTUAL TABLE IF NOT EXISTS shelf_words USING fts5(titles, tokenize = 'unicode61 remove_diacritics 2')"),
]).catch((e) => { ready = null; throw e; }));

/** Take units from today's allowance, or none if that would go past `upTo`. YouTube's day turns at midnight in California. */
export async function spend(db: D1Database, units: number, upTo: number): Promise<boolean> {
  await ensure(db);
  return !!(await db.prepare("INSERT INTO youtube_units (day, n) SELECT date('now', '-8 hours'), ?1 WHERE ?1 <= ?2 ON CONFLICT(day) DO UPDATE SET n = n + ?1 WHERE n + ?1 <= ?2 RETURNING n").bind(units, upTo).first());
}

export async function api(path: string, params: Record<string, string>, key: string): Promise<any> {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...params, key })}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${path} answered ${r.status}`);
  return r.json();
}
export const clean = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\bhttps?:\/\/\S+/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");

/** The last titles of a channel, from the shelf or else put there. */
export async function listOf(id: string, db: D1Database, key: string, upTo = ALL, pages = PAGES): Promise<Line[]> {
  await ensure(db);
  const row = await db.prepare("SELECT items FROM shelf WHERE id = ? AND made_on > date('now', '-21 days')").bind(id).first<{ items: string }>();
  if (row) return JSON.parse(row.items) as Line[];
  const out: Line[] = []; let page = "", kind = "UULF"; // long videos only; not every channel has that list
  for (let n = 0; n < pages && (await spend(db, 1, upTo)); n++) {
    const ask = () => api("playlistItems", { part: "snippet", playlistId: `${kind}${id.slice(2)}`, maxResults: "50", fields: "nextPageToken,items/snippet(title,resourceId/videoId)", ...(page ? { pageToken: page } : {}) }, key);
    const d = await ask().catch((e) => { if (n || String(e).includes("403")) throw e; kind = "UU"; return ask(); });
    for (const i of d.items ?? []) { const v = String(i.snippet?.resourceId?.videoId ?? ""); if (/^[\w-]{11}$/.test(v)) out.push([v, clean(i.snippet?.title, 110)]); }
    if (!(page = String(d.nextPageToken ?? ""))) break;
  }
  if (out.length) {
    const at = await db.prepare("INSERT INTO shelf (id, items) VALUES (?1, ?2) ON CONFLICT(id) DO UPDATE SET items = ?2, made_on = date('now') RETURNING n").bind(id, JSON.stringify(out)).first<{ n: number }>();
    if (at) await db.batch([db.prepare("DELETE FROM shelf_words WHERE rowid = ?").bind(at.n), db.prepare("INSERT INTO shelf_words (rowid, titles) VALUES (?, ?)").bind(at.n, out.map(([, t]) => t).join("\n"))]);
  }
  return out;
}

const parts = (x: string) => x.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]{2,}/gu) ?? [];
const COMMON = new Set("the and for with from how what why this that lecture lectures seminar course talk talks video videos tutorial explained introduction beginner beginners advanced part full new best to of in on at by is it an or not no".split(" "));
/** The start of each telling word, so that "kilns" and "kiln's" are the same and a Korean particle does not hide a noun. */
export const stems = (x: string) => [...new Set(parts(x).filter((w) => !COMMON.has(w)).map((w) => (w.length > 5 ? w.slice(0, Math.max(5, w.length - 3)) : w)))];

/** The titles that sound most like what was asked for, no more than `each` from one channel. Words rare among these titles say more,
 *  so on a quantum channel "error correction" counts and "quantum" does not. */
export function closest(lines: Line[], wanted: string, n: number, each = n): string[] {
  const starts = stems(wanted).map((w) => ` ${w}`), flat = lines.map(([, t]) => ` ${parts(t).join(" ")} `);
  const weight = starts.map((w) => Math.log(1 + lines.length / (1 + flat.filter((t) => t.includes(w)).length))), had = new Map<string, number>();
  return lines.map(([id, , c], i) => ({ id, c: c ?? "", i, s: starts.reduce((a, w, k) => a + (flat[i].includes(w) ? weight[k] : 0), 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i)
    .filter((x) => { const k = (had.get(x.c) ?? 0) + 1; had.set(x.c, k); return k <= each; }).slice(0, n).map((x) => x.id);
}

/** What is already on the shelf for this, without asking YouTube. `strong` counts the titles that carry at least two of the subject's own words. */
export async function fromShelf(subject: string, wanted: string, db: D1Database, n: number): Promise<{ ids: string[]; strong: number }> {
  const own = stems(subject), words = stems(`${subject} ${wanted}`).slice(0, 24); if (!words.length) return { ids: [], strong: 0 };
  await ensure(db);
  const { results } = await db.prepare("SELECT shelf.id AS id, shelf.items AS items FROM shelf_words JOIN shelf ON shelf.n = shelf_words.rowid WHERE shelf_words MATCH ? ORDER BY bm25(shelf_words) LIMIT 24").bind(words.map((w) => `"${w}"*`).join(" OR ")).all<{ id: string; items: string }>();
  const lines = results.flatMap((r) => (JSON.parse(r.items) as Line[]).map(([v, t]): Line => [v, t, r.id])), ids = closest(lines, `${subject} ${wanted}`, n, 14), at = new Map(lines.map(([v, t]) => [v, ` ${parts(t).join(" ")} `]));
  return { ids, strong: ids.filter((v) => own.filter((w) => at.get(v)!.includes(` ${w}`)).length >= Math.min(2, own.length)).length };
}

/** Each half hour, a few more of the channels chosen by hand, while the day's allowance is young enough. All of them within days, then each again before it is a month old. */
export async function stock(db: D1Database, key: string, most = 40, now = new Date()): Promise<number> {
  await ensure(db);
  // What nobody has used by six in the evening in California is gone at midnight, so the evening may use it.
  const upTo = (now.getUTCHours() + 16) % 24 >= 18 ? LEFT : STOCK;
  const { results } = await db.prepare("SELECT id FROM shelf WHERE made_on > date('now', '-20 days')").all<{ id: string }>(), have = new Set(results.map((r) => r.id));
  let put = 0;
  for (const id of CATALOG_IDS) {
    if (put >= most) break; if (have.has(id)) continue;
    try { const got = await listOf(id, db, key, upTo, 4); if (got.length) put++; else if (!(await spend(db, 1, upTo))) break; else await db.prepare("INSERT OR REPLACE INTO shelf (id, items) VALUES (?, '[]')").bind(id).run(); } catch (e) { if (String(e).includes("403")) break; await db.prepare("INSERT OR REPLACE INTO shelf (id, items) VALUES (?, '[]')").bind(id).run(); }
  }
  return put;
}
export async function sweepShelf(db: D1Database) {
  await ensure(db);
  await db.batch([db.prepare("DELETE FROM shelf_words WHERE rowid IN (SELECT n FROM shelf WHERE made_on < date('now', '-28 days'))"), db.prepare("DELETE FROM shelf WHERE made_on < date('now', '-28 days')"), db.prepare("DELETE FROM youtube_units WHERE day < date('now', '-40 days')"), db.prepare("DROP TABLE IF EXISTS channel_list")]);
}
/** How much of YouTube's day is gone and how full the shelf is, for whoever looks after this. */
export async function shelfState(db: D1Database) {
  await ensure(db);
  const [day, n] = await db.batch<{ n: number }>([db.prepare("SELECT n FROM youtube_units WHERE day = date('now', '-8 hours')"), db.prepare("SELECT COUNT(*) AS n FROM shelf WHERE items != '[]'")]);
  return { units_today: day.results[0]?.n ?? 0, of: ALL, makers: n.results[0]?.n ?? 0 };
}
