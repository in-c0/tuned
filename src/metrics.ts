// Funnel telemetry — deliberately minimal and privacy-safe.
//
// Two tables, both additive and self-applying (see ensureTables):
//
//   metric_days   pure daily counters. No identifiers of any kind, not even a
//                 pseudonymous one. One row per (day, counter name).
//   referrer_days one row per (day, referring host, bot flag). The HOST only — never
//                 the path, never the query, never the full Referer URL. A host is a
//                 property of the linking site, not of the visitor, and it is the one
//                 part of that header that cannot carry personal data.
//   member_days   one row per member per active day. Same category of data the
//                 service already stores in `reads` and `members.last_desk_at` —
//                 this only stops retention history from being overwritten.
//
// Two things are deliberately NOT done here:
//
//   * No visitor cookie, no IP/UA hash, no per-visitor identifier. The published
//     privacy policy states the site sets no analytics cookies, and anonymous
//     visitor-level attribution is not worth amending it for. The cost is that
//     landing -> application conversion is a day-level ratio, not a per-visitor
//     funnel. That is enough to steer, and it needs no new data category.
//   * Nothing is recorded before a real request happens. No backfill, no
//     synthetic rows, no estimates.
//
// Days are UTC (matching how `reads.created_at` is already bucketed), not Sydney.

import { DEFAULT_OWNER_HANDLE, ownerMemberId } from "./handles";
import { ensureRequestTable } from "./requests";

const BOT_UA =
  /bot|crawl|spider|slurp|scrape|curl|wget|python-requests|httpx|go-http|java\/|headless|lighthouse|pingdom|uptime|monitor|preview|facebookexternalhit|embedly|probe|scan/i;

/** UA heuristic only — it undercounts nothing and overcounts nothing honestly, so
 *  bot and human views are counted into separate buckets rather than filtered away. */
export function isBot(ua: string): boolean {
  return ua === "" || BOT_UA.test(ua);
}

export function utcDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

let schemaReady: Promise<void> | null = null;

function ensureTables(db: D1Database): Promise<void> {
  if (!schemaReady) {
    schemaReady = db
      .batch([
        db.prepare(
          `CREATE TABLE IF NOT EXISTS metric_days (
             day TEXT NOT NULL,
             name TEXT NOT NULL,
             count INTEGER NOT NULL DEFAULT 0,
             PRIMARY KEY (day, name)
           )`
        ),
        db.prepare(
          `CREATE TABLE IF NOT EXISTS referrer_days (
             day TEXT NOT NULL,
             host TEXT NOT NULL,
             bot INTEGER NOT NULL DEFAULT 0,
             count INTEGER NOT NULL DEFAULT 0,
             PRIMARY KEY (day, host, bot)
           )`
        ),
        db.prepare(
          `CREATE TABLE IF NOT EXISTS member_days (
             member_id INTEGER NOT NULL,
             day TEXT NOT NULL,
             desk_views INTEGER NOT NULL DEFAULT 0,
             actions INTEGER NOT NULL DEFAULT 0,
             first_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
             PRIMARY KEY (member_id, day)
           )`
        ),
      ])
      .then(() => undefined)
      // A failed CREATE must not wedge the isolate into never retrying.
      .catch((err) => {
        schemaReady = null;
        throw err;
      });
  }
  return schemaReady;
}

/** Increment a daily counter. Never throws — telemetry must not break a page. */
export async function count(db: D1Database, name: string, day = utcDay()): Promise<void> {
  return countBy(db, name, 1, day);
}

/** Add `by` to a daily counter in one statement. A batch of ingested items is one
 *  event with a size, not N events; incrementing it N times is N round trips for
 *  the same number. `by <= 0` writes nothing — a zero is the absence of a row. */
export async function countBy(db: D1Database, name: string, by: number, day = utcDay()): Promise<void> {
  if (!Number.isFinite(by) || by <= 0) return;
  try {
    await ensureTables(db);
    await db
      .prepare(
        `INSERT INTO metric_days (day, name, count) VALUES (?, ?, ?3)
         ON CONFLICT(day, name) DO UPDATE SET count = count + ?3`
      )
      .bind(day, name, Math.trunc(by))
      .run();
  } catch (err) {
    console.log(JSON.stringify({ level: "error", message: "metric count failed", name, detail: String(err) }));
  }
}

/** Increment several daily counters in one round trip. One request that is worth counting
 *  along two dimensions is still one event; issuing a sequential INSERT per name triples
 *  the D1 calls on a public route for no extra information. Duplicate and empty names are
 *  dropped, so a caller can build the list conditionally without guarding it. Same
 *  fail-quiet contract as `count` — telemetry must not break a page. */
export async function countEach(db: D1Database, names: string[], day = utcDay()): Promise<void> {
  const unique = [...new Set(names.filter((name) => name !== ""))];
  if (unique.length === 0) return;
  try {
    await ensureTables(db);
    await db.batch(
      unique.map((name) =>
        db
          .prepare(
            `INSERT INTO metric_days (day, name, count) VALUES (?, ?, 1)
             ON CONFLICT(day, name) DO UPDATE SET count = count + 1`
          )
          .bind(day, name)
      )
    );
  } catch (err) {
    console.log(
      JSON.stringify({ level: "error", message: "metric countEach failed", names: unique.join(","), detail: String(err) })
    );
  }
}

/** Did an `INSERT OR IGNORE` actually write a row?
 *
 *  D1 reports `meta.changes`, and 0 means the row already existed. This exists as a named
 *  function rather than as an inline `?? 1` because the fallback is the load-bearing half and
 *  it is unreachable in every environment this suite can run: only a D1 that stopped reporting
 *  `changes` would exercise it, and by then the counter it feeds is already being read.
 *
 *  The default is deliberately asymmetric. `follow_duplicate` is an axis whose meaning is
 *  "this accepted follow moved no total", so defaulting an unknown result to *duplicate* would
 *  report every follow as a repeat — including the first real one — and a day with one new
 *  follower would read exactly like a day with none. Defaulting to *new* can only ever
 *  under-report repeats, which is the direction that cannot manufacture an absence of demand.
 */
export function wroteNewRow(meta?: { changes?: number } | null): boolean {
  return (meta?.changes ?? 1) !== 0;
}

/** How many distinct referring hosts a single (day, bot) may admit before the rest are
 *  collapsed into `~over`. */
export const REFERRER_HOSTS_PER_DAY = 24;

/** The two reserved buckets. A real hostname cannot contain `~`, so neither can ever
 *  collide with one, and both are legible in a snapshot without a key. */
export const REFERRER_OVERFLOW = "~over";
export const REFERRER_INVALID = "~invalid";

/** A DNS hostname: labels of alphanumerics and inner hyphens, at least two of them.
 *  `localhost` and a bracketed IPv6 literal both fail it on purpose — they are not
 *  things a public referrer is, and the bucket they land in says so. */
const HOST_SHAPE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

/** Which bucket a referring host is recorded under — the whole of the sanitising decision,
 *  exported so it is tested directly rather than through a route.
 *
 *  Empty in, empty out: "not referred" is the absence of a row and never a bucket. */
export function referrerBucket(host: string): string {
  const h = host.trim().toLowerCase();
  if (h === "") return "";
  if (h.length > 100 || !HOST_SHAPE.test(h)) return REFERRER_INVALID;
  return h;
}

/** Name the host behind an off-site arrival, which until now nothing recorded.
 *
 *  `item_view_referred` says *somebody linked to us* and `item_view_search` says *and it was
 *  one of thirteen allowlisted engines*. On 2026-09-30 they read 5 and 1 — so four off-site
 *  arrivals came from a host that is in neither set, and no row anywhere in this service said
 *  what it was. EXP-014's Fork B reading is *"this is the first evidenced arrival channel that
 *  needs nobody's permission, and it outranks every other candidate available to the loop"*,
 *  and Fork C's is *"stop treating 'no inbound link' as a standing fact"*. Neither is
 *  actionable while the channel cannot be named. This is the row that names it.
 *
 *  WHY A TABLE AND NOT A COUNTER NAME. The host comes from a header the caller sets, so
 *  interpolating it into `metric_days.name` would hand any client unbounded control over the
 *  set of counter names — unbounded rows, and a metrics snapshot whose name list an outsider
 *  writes. That is the rule `SEARCH_REFERRERS` and `ARRIVAL_TAGS` both exist to honour, and it
 *  is not weakened here: `metric_days` still only ever receives fixed strings. What makes a
 *  caller-controlled VALUE safe in this table is the pair below, which a counter name cannot have:
 *
 *    * `referrerBucket` admits only DNS-shaped hosts of at most 100 characters, so nothing
 *      else is ever stored, and
 *    * at most `REFERRER_HOSTS_PER_DAY` distinct hosts are admitted per (day, bot); every
 *      further host increments `~over` instead. So a client forging ten thousand referrers
 *      writes 25 rows, not ten thousand — and `~over` being non-zero is how a reader knows
 *      the cap bound, which is the difference between "no other hosts" and "we stopped looking".
 *
 *  THE BOT FLAG IS NOT OPTIONAL. The axes this table explains are split `_bot`/unsuffixed, and
 *  L-103 is the record of what comparing across that split does to a reading. The cap is per
 *  (day, bot) for the same reason: a crawler flood must not be able to spend the human side's
 *  budget.
 *
 *  Evidence and not proof, in the same safe direction as the axes: `Referer` is absent under
 *  `rel=noreferrer`, a privacy setting or an https-to-http downgrade, so a real arrival can
 *  leave no row, and it is forgeable by anyone willing to set one header. It can under-report
 *  a channel and it cannot invent one.
 *
 *  Fail-quiet, like every other writer here — telemetry must not break a page. */
export async function recordReferrer(
  db: D1Database,
  host: string,
  bot: boolean,
  day = utcDay()
): Promise<void> {
  const bucket = referrerBucket(host);
  if (bucket === "") return;
  const flag = bot ? 1 : 0;
  try {
    await ensureTables(db);
    // One statement for the common case. The `WHERE` admits the row when this host already has
    // one today — an existing host must keep counting after the cap binds, or a popular referrer
    // would freeze at whatever it held when the budget ran out — or when the budget is not yet
    // spent. A blocked insert reports `changes` 0, which is the only signal `~over` is written on.
    const res = await db
      .prepare(
        `INSERT INTO referrer_days (day, host, bot, count)
         SELECT ?, ?, ?, 1
          WHERE EXISTS (SELECT 1 FROM referrer_days WHERE day = ? AND host = ? AND bot = ?)
             OR (SELECT COUNT(*) FROM referrer_days WHERE day = ? AND bot = ?) < ?
         ON CONFLICT(day, host, bot) DO UPDATE SET count = count + 1`
      )
      .bind(day, bucket, flag, day, bucket, flag, day, flag, REFERRER_HOSTS_PER_DAY)
      .run();
    // `wroteNewRow`'s default is what decides the unknown case, and it decides it the safe way
    // here too: a D1 that stopped reporting `changes` reads as "the host was recorded", so this
    // can only ever under-report that the cap bound and can never claim a host was dropped when
    // one was not. `~over` itself is admitted without a cap check, so a (day, bot) holds at most
    // REFERRER_HOSTS_PER_DAY + 1 rows.
    if (!wroteNewRow(res.meta)) {
      await db
        .prepare(
          `INSERT INTO referrer_days (day, host, bot, count) VALUES (?, ?, ?, 1)
           ON CONFLICT(day, host, bot) DO UPDATE SET count = count + 1`
        )
        .bind(day, REFERRER_OVERFLOW, flag)
        .run();
    }
  } catch (err) {
    console.log(JSON.stringify({ level: "error", message: "referrer_days failed", detail: String(err) }));
  }
}

/** Record that a member was active today, and what kind of activity it was. */
export async function memberActive(
  db: D1Database,
  memberId: number,
  kind: "desk" | "action",
  day = utcDay()
): Promise<void> {
  const col = kind === "desk" ? "desk_views" : "actions";
  try {
    await ensureTables(db);
    await db
      .prepare(
        `INSERT INTO member_days (member_id, day, ${col}) VALUES (?, ?, 1)
         ON CONFLICT(member_id, day) DO UPDATE SET ${col} = ${col} + 1`
      )
      .bind(memberId, day)
      .run();
  } catch (err) {
    console.log(JSON.stringify({ level: "error", message: "member_days failed", detail: String(err) }));
  }
}

export interface MetricsSnapshot {
  generated_at: string;
  note: string;
  daily: Array<{ day: string; name: string; count: number }>;
  referrers: Array<{ day: string; host: string; bot: number; count: number }>;
  totals: Record<string, number>;
  retention: {
    members_total: number;
    members_ever_active: number;
    members_active_2plus_days: number;
    members_returned_after_first_day: number;
    active_last_7d: number;
    active_last_28d: number;
  };
}

/** Aggregate counts only. No emails, member ids, URLs or item content.
 *
 *  Counter *names* now carry two public labels — the handle in `feed_view:<handle>` and the
 *  campaign tag in `arrival:<tag>`. Both are already public by construction: a handle is the
 *  site's own URL slug and a tag is a string we put in a link ourselves. This docstring used
 *  to say "no handles", and that sentence stops being true the moment a feed is viewed, so it
 *  is corrected here rather than left to read as a guarantee. Nothing per-visitor is added. */
export async function snapshot(
  db: D1Database,
  handle: string = DEFAULT_OWNER_HANDLE
): Promise<MetricsSnapshot> {
  await ensureTables(db);
  const since = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);

  // `stars` and `skips` below are every read row ever written, and every one of them so
  // far is the owner triaging their own desk. The daily `attention_*_owner` axis makes
  // that separable from the deploy that introduced it forward; `reads` carries member_id
  // already, so the same separation is available for the whole history at the cost of one
  // more sub-select — and unlike a counter, it cannot be zero because it did not exist yet.
  //
  // `owner_resolved` is reported because its absence is not a small caveat: if the owner
  // handle resolves to no human feed, `stars_owner` is absent and the daily axis never
  // fires, so the owner's own attention looks exactly like a stranger's arriving. A reader
  // must be able to tell "no non-owner has acted" from "we do not know who acted".
  const ownerId = await ownerMemberId(db, handle).catch(() => null);

  const { results: daily } = await db
    .prepare("SELECT day, name, count FROM metric_days WHERE day >= ? ORDER BY day DESC, name")
    .bind(since)
    .all<{ day: string; name: string; count: number }>();

  // Same 60-day horizon as `daily`, and ordered so the largest referrer of the most recent day
  // reads first — a snapshot is read by eye before it is read by a script.
  const { results: referrers } = await db
    .prepare(
      "SELECT day, host, bot, count FROM referrer_days WHERE day >= ? ORDER BY day DESC, count DESC, host"
    )
    .bind(since)
    .all<{ day: string; host: string; bot: number; count: number }>();

  const totals = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM waitlist) AS applications,
         (SELECT COUNT(*) FROM members) AS members,
         (SELECT COUNT(*) FROM creators WHERE kind = 'human') AS feeds_human,
         (SELECT COUNT(*) FROM creators WHERE kind = 'agent') AS feeds_agent,
         (SELECT COUNT(*) FROM items WHERE visibility = 'public') AS items_public,
         (SELECT COUNT(*) FROM items WHERE visibility = 'queued') AS items_queued,
         (SELECT COUNT(*) FROM reads WHERE action = 'star') AS stars,
         (SELECT COUNT(*) FROM reads WHERE action = 'skip') AS skips,
         (SELECT COUNT(*) FROM followers) AS followers,
         (SELECT COUNT(*) FROM connections) AS connections`
    )
    .first<Record<string, number>>();

  // The agent-request queue as state, beside the daily `agent_request` counter that records the
  // event. Counts only — never a topic, an address or a handle. Read failure leaves the three
  // names absent rather than reporting a zero nobody measured.
  const requestTotals = await ensureRequestTable(db)
    .then(() =>
      db
        .prepare(
          `SELECT COUNT(*) AS agent_requests,
                  COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS agent_requests_pending,
                  COALESCE(SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END), 0) AS agent_requests_approved
             FROM agent_requests`
        )
        .first<Record<string, number>>()
    )
    .catch(() => null);

  const ownerTotals =
    ownerId === null
      ? { owner_resolved: 0 }
      : {
          owner_resolved: 1,
          ...((await db
            .prepare(
              `SELECT
                 (SELECT COUNT(*) FROM reads WHERE action = 'star' AND member_id = ?1) AS stars_owner,
                 (SELECT COUNT(*) FROM reads WHERE action = 'skip' AND member_id = ?1) AS skips_owner`
            )
            .bind(ownerId)
            .first<Record<string, number>>()) ?? {}),
        };

  const day7 = utcDay(new Date(Date.now() - 7 * 86400_000));
  const day28 = utcDay(new Date(Date.now() - 28 * 86400_000));

  const ret = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM members) AS members_total,
         (SELECT COUNT(DISTINCT member_id) FROM member_days) AS members_ever_active,
         (SELECT COUNT(*) FROM (SELECT member_id FROM member_days GROUP BY member_id HAVING COUNT(DISTINCT day) >= 2)) AS members_active_2plus_days,
         (SELECT COUNT(*) FROM (
            SELECT member_id FROM member_days GROUP BY member_id
            HAVING MAX(day) > MIN(day)
         )) AS members_returned_after_first_day,
         (SELECT COUNT(DISTINCT member_id) FROM member_days WHERE day >= ?1) AS active_last_7d,
         (SELECT COUNT(DISTINCT member_id) FROM member_days WHERE day >= ?2) AS active_last_28d`
    )
    .bind(day7, day28)
    .first<MetricsSnapshot["retention"]>();

  return {
    generated_at: new Date().toISOString(),
    note:
      "Aggregate counts only, sourced from live D1. Days are UTC. landing_view/landing_view_bot are split by a user-agent heuristic and are not verified human traffic. From 2027-01-02 / is the feeds app and the page that used to be there is /explore: landing_view keeps counting /, explore_view[_bot] counts /explore, and landing_render, landing_engage and application_start are reported from /explore, so from that date read those three against explore_view and never against landing_view. landing_render/landing_engage/application_start are reported by the landing page itself — script execution, first interaction and first form input, at most once per page load, same-origin only — so they are evidence that traffic behaved like a person, not proof of one, and they are forgeable by anyone willing to set one header. landing_render counts page loads whose script actually ran, which excludes the scanners, probes and preview fetchers that take the HTML and execute none of it; read against landing_view it is the share of UA-flagged human-shaped requests that were a rendering browser, and it is not a count of people — a JS-executing crawler that does not declare itself lands in the unsuffixed name alongside a visitor. application_invalid counts submits rejected by email validation; it is not part of application_submit. From 2026-09-06 both application_submit and application_invalid carry the same _bot user-agent split as every other counter here, so their unsuffixed names mean a submit that did not declare itself as automation; every value either name held before that date was written without the split, and both were 0 on every day of that period, so no earlier reading changes meaning. application_submit_offpage and application_invalid_offpage are an axis rather than a bucket: they count the subset of those submits that arrived without this site's Origin header, and they are never summed with the names above, whose total is unchanged. A browser sends Origin on every same-origin POST and a cross-origin JSON POST is refused before it arrives, so an offpage submit is evidence the request did not come from this page in a browser — it is not proof of automation and the submit is accepted and stored either way, because this route classifies and never refuses. From 2026-09-06 member_login and desk_view carry the same _bot user-agent split as every other counter here, plus member_login_unattended and desk_view_unattended as an axis rather than a bucket: they count the subset of those requests that arrived without Sec-Fetch-User: ?1, and they are never summed with the names above, whose totals are unchanged. A browser sends that header on a top-level navigation only when a person activated it — a click, a typed URL, a bookmark — and a prefetcher, mail security gateway, chat unfurler or plain HTTP client sends no user activation and often no Sec-Fetch header at all, so an unattended request is evidence no click caused it. It is not proof: a real click arriving without the header is counted unattended too, and the sign-in and the desk work identically either way, because these routes classify and never refuse. Read them against retention.members_ever_active, which is computed from member_days rows written by the desk: a sign-in link is delivered by email and fetched by machines before any person opens it, so that number can move from 0 to 1 without a person, and on the day it moves these names are what say whether it did. Every value member_login or desk_view held before that date was written without either discriminator. feed_view remains one site-wide count of every public feed view; feed_view:<handle> splits that same event by destination and does not replace it, so the two are not additive. arrival:<tag> counts feed views whose URL carried an allowlisted ?src= tag — a campaign label on the link, aggregated daily, with no cookie, no visitor identifier and no per-visitor state; an unrecognised tag is counted under no name at all, so absence of a tag means it was never allowlisted. feed_fetch/feed_fetch:<handle>/arrival_fetch:<tag> are the same three shapes for RSS fetches of /<handle>/rss.xml, and they are a different event from feed_view rather than part of it — a feed client polls on a schedule, so these count polls and not people, and no subscriber count can be derived from them without a per-visitor identifier this service does not keep. On that surface the _bot split separates a self-declaring crawler from a feed reader that does not self-declare, and neither bucket is a person; this service's own automated fetches declare themselves and so land in feed_fetch_bot, but only one feed is fetched on a schedule — /ava/rss.xml, twice daily by a first-party uptime checker — so feed_fetch_bot:ava is a liveness signal and feed_fetch_bot:<any other handle> records only first-party QA runs that were dispatched by hand; a zero day on those names means no run was dispatched, not that the counter failed. An earlier version of this note said scheduled headless QA fetched every feed; that was wrong about both the schedule and the fetcher and is withdrawn here. Unsuffixed feed_fetch was originally described here as a background rate of third-party fetchers; that description is withdrawn on its own first two days of data, in which every unsuffixed fetch carried a ?src= tag whose URL this service had itself published hours earlier — it is not established to be a background rate of anything. The set of tags that write is public source in a public repository, as is every route they apply to, so a tagged counter measures fetches of a tagged URL by anyone who assembled one and is not on its own evidence that a channel sent them; the tag qa is published in the same public places and submitted to no venue, and is kept as the control those readings are compared against. From 2026-09-07 attention_star and attention_skip carry the same _bot user-agent split as every other counter here, plus attention_star_owner and attention_skip_owner as an axis rather than a bucket: they count the subset of those events taken by the owner's own member, regardless of user-agent, and are never summed with the names above, whose totals are unchanged. Every attention event this service has ever recorded is the owner triaging their own desk, so the unsuffixed names alone cannot tell the first star by a real member — the one event that would count as activation — from the owner's ten-thousandth; attention_star moving while attention_star_owner does not is that star. Both daily names read 0 on every day before that date because they had never fired at all, so no earlier reading changes meaning. totals.stars_owner and totals.skips_owner are the same separation applied to the whole history rather than forward only: reads carries member_id already, so unlike a counter they are not zero merely because they did not exist yet, and stars minus stars_owner is every star ever taken by someone other than the owner. All four owner names depend on resolving one configured human handle to a member, so totals.owner_resolved reports whether that succeeded: when it is 0 the two totals are absent and the daily axis never fires, which makes the owner's own attention indistinguishable from a stranger's — read no non-owner activation from any of these names on a day owner_resolved is 0. From 2026-09-07 the follow action on a public feed page is counted, having previously written nothing at all: follow_submit/follow_submit_bot is an accepted follow and the two are its total, follow_submit:<handle> splits that same event by destination exactly as feed_view:<handle> splits a view and is not additive with the site-wide name, and follow_invalid/follow_invalid_bot counts a follow rejected by email validation and is not part of follow_submit. follow_submit_offpage and follow_invalid_offpage are an axis rather than a bucket, on the same definition as application_submit_offpage: the subset arriving without this site's Origin, counted across the unsuffixed and _bot names together and never summed into either, and the follow is stored either way because this route classifies and never refuses. follow_duplicate is also an axis and is the name that makes totals.followers readable: it counts accepted follows from an address that already followed that feed, so a day with follow_submit 3 and follow_duplicate 3 moved the follower total by zero, which without it is indistinguishable from a day on which nobody tried. When a write result does not report whether a row was created the follow is counted as new rather than as a repeat, so follow_duplicate can under-report repeats and can never invent one. follow_open is reported by the feed page itself when a visitor opens the follow dialog — the rung between feed_view and follow_submit, on the same reasoning landing_engage rests on, same-origin only and at most once per page load — and unlike follow_submit it is site-wide and carries no handle, so with more than one feed live it cannot be attributed to a destination and a ratio against feed_view:<handle> is only sound while one feed dominates views. Every one of these names reads 0 on every day before that date because none of them existed, and totals.followers has read 0 throughout, so no earlier reading changes meaning. Also from 2026-09-07, feed_render/feed_render_bot is landing_render's rung on a public feed page and is read the same way: it is reported by the feed page itself when its script runs, once per page load, same-origin only, and it counts loads whose script actually ran — which excludes the scanners, probes and preview fetchers that take the HTML and execute none of it. Read against feed_view it is the share of feed views that were a rendering browser at all; it is not a count of people, because a JS-executing crawler that does not declare itself lands in the unsuffixed name alongside a visitor, and it is forgeable on the same one header as every other page-reported name here. Like follow_open it is site-wide and carries no handle, so feed_render divided by feed_view is sound and feed_render divided by feed_view:&lt;handle&gt; is sound only while one feed dominates views. It is emitted only by a page carrying the follow button, which is every public feed page and no other surface — the studio page is served the same script and has no button — so it counts public feed page renders and never a studio one, and it is the denominator follow_open should be read against, both being gated on the same element. It reads 0 on every day before that date because it did not exist, which is a statement about the instrument and not about traffic. From 2026-09-11 follow_rss/follow_rss_bot is the fork under follow_open, and it exists because the two paths out of that dialog deliver different things. An accepted follow_submit writes a row into followers, a table nothing on this platform reads and that no code in src/ can deliver to — there is no mail provider, no sender and no digest job — so a follow by email is an expression of intent and not a subscription, and it is now labelled as one on the page rather than only here. The RSS URL is the only subscription on a feed page that does anything today, and follow_rss counts a click on the RSS option inside the follow dialog: page-reported, same-origin only, at most once per page load, site-wide and carrying no handle for the same reason follow_open does, and forgeable on the same one header as every other page-reported name here. Read it as exactly that click and as nothing further — it is not a subscriber, not a person, and nothing on this service observes whether a reader was ever added on the other side; feed_fetch:&lt;handle&gt; is where an actual poll would appear, and it cannot be attributed to this dialog. The separate RSS link in the feed page header is deliberately not wired to it, so follow_rss under-counts visitors who take RSS and can never over-count them. Its honest denominator is follow_open, which is gated on the same dialog, and follow_rss + follow_submit is not a total: a visitor can take both, or neither, and the dialog no longer presents them as alternatives of the same kind. It reads 0 on every day before that date because it did not exist, which is a statement about the instrument and not about traffic. From 2026-09-15 a published find has an address of its own at /<handle>/<id>, and item_view/item_view_bot counts a request for one. item_view:<handle> splits that same event by the feed the find belongs to, exactly as feed_view:<handle> splits a feed view, so the two are not additive. arrival_item[_bot]:<tag> is the ?src= family for that surface and is deliberately a separate name from arrival:<tag> rather than part of it: EXP-010 and EXP-012 are pre-registered over arrival:<tag> as feed views, and folding a different surface into that name would change what a running experiment's counter means inside its own window. item_render/item_render_bot is landing_render's rung on a find page — reported by the page itself when its script runs, once per page load, same-origin only — and is read against item_view the same way: the share of requests that were a rendering browser at all, not a count of people, and forgeable on the same one header. A find page is served a different script from a feed page, so it can emit neither feed_render nor follow_open. The clause that said it carries no follow button was true when written and is withdrawn on 2026-09-18, when one was added; what still holds, and is the part that mattered, is that the find page's dialog writes find_follow_open and find_follow_rss and never the feed-page names. All four names read 0 on every day before that date because none of them existed, which is a statement about the instrument and not about traffic. From 2026-09-16 item_view_onsite is an axis rather than a bucket on that family: it counts the subset of find-page requests whose Referer is a page on this same origin, and it is never summed with item_view or item_view_bot, whose totals are unchanged. It exists because on that date every card on a public feed page gained a permalink into the find pages, and that link would otherwise have silently changed what the names above mean. While the only ways to reach a find page were a sitemap entry, a search result or a pasted URL, every arrival was off-site, and item_view moving without item_view_bot could be read as a shared link; once a visitor can reach the same page by clicking around inside Tuned, it cannot, and the owner is the one member who clicks around inside Tuned. The off-site reading is therefore item_view minus item_view_onsite rather than item_view, on any day from 2026-09-16 onward. It is evidence and not proof in both directions, on the same terms as the offpage and unattended axes: a browser can send no Referer at all under rel=noreferrer, a privacy setting or an https-to-http downgrade, and such a click from this site's own feed lands off the axis and reads as external, so this name can under-count internal arrivals and can never invent one. All four names read 0 on every day before that date because none of them existed, which is a statement about the instrument and not about traffic. It reads 0 on every day before that date because it did not exist. From 2026-09-18 a find page carries a follow dialog of its own, and it is counted under names of its own rather than under the feed page's. find_follow_open is the dialog opening on a find page and find_follow_rss is a click on the RSS option inside it: page-reported, same-origin only, at most once per page load, site-wide and carrying no handle for the same reason follow_open and follow_rss do, and forgeable on the same one header as every other page-reported name here. They are deliberately separate names and not part of follow_open/follow_rss, whose published denominator is feed_render — a surface a find page cannot emit, since it is served a different script and renders no feed. Their honest denominator is item_render, on the same reasoning: the dialog and the beacon are on the same page load. Neither is a subscriber, and the two are not additive with the feed-page pair they mirror. follow_submit_find and follow_invalid_find are the matching axis on POST /<handle>/follow: the subset of those events whose request body carried from: 'find', counted across the unsuffixed and _bot names together and never summed into either, whose totals are unchanged. The find page's dialog sends that field and the feed page's sends nothing, so absence means the feed page and every follow recorded before this date keeps the meaning it was written with; it is a string in a request body, so it is evidence and not proof, and the follow is stored either way because this route classifies and never refuses. All four names read 0 on every day before that date because none of them existed, which is a statement about the instrument and not about traffic. From 2026-09-20 a member can put a public feed on their own desk, and desk_follow/desk_follow_bot counts that act while desk_unfollow/desk_unfollow_bot counts taking it off again; desk_follow_duplicate is an axis rather than a bucket, counting the subset of accepted follows whose row already existed, never summed into the names above, and under-reporting rather than inventing a repeat when a write result does not say whether a row was created. Read these against follow_submit and keep the two apart: follow_submit writes an email address into followers, a table nothing reads and no code in src/ can deliver to, whereas desk_follow writes the follows row that GET /today actually renders from — the first is an expression of intent and the second is the subscription. Before this date the follows table had exactly one writer in all of src/, the auto-follow in GET /today selecting the agents a member already owned, so a member admitted through the front door had an empty desk and no action on this site could change it; every desk_view and every member_days row written before this date was therefore written by a member who either owned agents or was looking at nothing, which is the caveat that belongs on retention.members_ever_active for that whole period rather than on these names. They read 0 on every day before this date because they did not exist, which is a statement about the instrument and not about traffic. Also from 2026-09-20, later the same day, desk_follow_feed and desk_follow_find are an axis rather than a bucket on desk_follow: they count the subset of accepted desk follows whose request body carried from: 'feed' or from: 'find', counted across the unsuffixed and _bot names together and never summed into either, whose total is unchanged. They exist because a member can now put a feed on their desk from three places — the desk's own suggestion list at /today, the public feed page's follow dialog and the find page's — and desk_follow alone cannot separate \"the desk's list works\" from \"people follow feeds where they read them\", which are two readings that point at different next changes. The desk's own offer sends no from field at all, so absence means the desk and every desk follow recorded before this name existed keeps the meaning it was written with; it is a string in a request body, so it is evidence and not proof, and the follow is stored either way because this route classifies and never refuses. There is deliberately no matching axis on desk_unfollow: a removal is offered on all three surfaces too, but what is being read here is which surface produces subscriptions, and a second pair of names that would read 0 on almost every day is instrument for its own sake. Both read 0 on every day before this date because they did not exist. From 2026-09-22 four axis names carry the same _bot user-agent split as the buckets they are read against: item_view_onsite, follow_duplicate, desk_follow_duplicate and attention_star_owner/attention_skip_owner, each of which now has a _bot partner and each of whose unsuffixed name from that date means the non-bot subset only. They are still axes and not buckets — none of them is summed into any total, and every total above is unchanged — and the other axes here (the _offpage, _unattended, _find and _feed names) are deliberately left merged across the split, because nothing subtracts or compares them and merging costs a reading nothing. The distinction that decides it is not whether a name is an axis but whether a published reading SUBTRACTS it from, or compares it against, one side of the _bot split: a merged axis subtracted from the non-bot bucket subtracts bot traffic from the human count, and all four names above are subtracted or compared exactly that way. The off-site find-page reading is the one this broke in the data rather than in principle. item_view minus item_view_onsite returned a NEGATIVE number on five of the seven days that name existed — −12, −4, −7, −47 and −24 on 2026-09-16 through 2026-09-20 — because a crawler following a permalink from our own feed page wrote the merged axis while landing in item_view_bot. No reading taken on those days is recoverable as a number, and none should be back-filled: what is recoverable is a bound, since the non-bot part of a merged day lies between max(0, onsite − item_view_bot) and min(item_view, onsite), which puts the off-site non-bot reading in [max(0, item_view − onsite), min(item_view, item_view − onsite + item_view_bot)]. 2026-09-22 is a mixed UTC day — merged before the deploy and split after it — so it is readable under neither contract and is excluded from both; 2026-09-23 is the first whole day on the new one. The same caveat applies to the other three names in principle and to none of them in the data: follow_duplicate, desk_follow_duplicate and the two owner axes read 0 on every day before this date, so no earlier reading of those three changes meaning. For the owner axes the direction of the old error is worth naming, because it runs against the one event this loop is waiting for: while the axis was merged, an owner star from a bot-flagged agent wrote attention_star_bot and attention_star_owner, so a stranger's star the same day left attention_star and attention_star_owner both at 1 and the published rule — attention_star moving while attention_star_owner does not — read that as no non-owner star at all. The first real activation could have been masked by the owner's own traffic. The comparison is now made within a bucket. From 2026-09-27 item_view_referred and item_view_search are two further axes on the find-page family, and they exist because the reading published over that family since 2026-09-16 could not be interpreted. item_view_onsite answers one bit — was the Referer a page on this site — and collapses every other case into one: a crawler walking sitemap.xml sends no Referer at all and therefore lands off that axis exactly as a person arriving on a search result does, so item_view minus item_view_onsite, published as the off-site arrivals, counts both without distinguishing them. On 2026-09-26 that reading returned 517 in under five hours against 0 on each of 2026-09-24 and 2026-09-25, with item_view_bot at 19, and the loop had no way to say which of the two explanations it was; no arrival claim should be made from any day of item_view minus item_view_onsite before 2026-09-27, in either direction, and none is back-filled. item_view_referred counts the subset whose Referer parsed and named a host that is not this site's, so it is disjoint from item_view_onsite by construction: onsite plus referred can never exceed the bucket, and the remainder — the bucket minus both — is the subset that arrived with no usable referrer at all, which is the shape a sitemap crawl, a pasted URL and a bookmark share. item_view_search counts the subset of item_view_referred whose host matches a fixed allowlist of search engines, and it is a strict subset of it, never summed with it. The allowlist is deliberately incomplete and costs a reading nothing, because an engine absent from it still writes item_view_referred: only the identity of the source is lost, never the arrival, and a host added to the allowlist later changes no earlier day's meaning. The host is matched and never interpolated into a counter name, on the same reasoning ARRIVAL_TAGS rests on: it comes from a header the caller sets. Both names carry the _bot split, because a published reading compares each against one side of it — the rule L-103 was written for. Both are axes and not buckets: neither is summed into item_view, item_view:<handle> or any total, all of which are unchanged. Evidence and not proof, in the safe direction: Referer is absent under rel=noreferrer, a privacy setting or an https-to-http downgrade, so a genuine search arrival can land off both axes, and neither can invent one — and being a header, it is forgeable by anyone willing to set it, exactly like every page-reported name here. The feed page and the landing page are deliberately NOT given these axes: feed_view and landing_view have no referrer axis and no published reading that subtracts one, so they are coarser rather than ambiguous, and a later run reading feed_view_referred as 0 must be able to tell nobody from not built. One first-party caller writes into the _bot side of both names on purpose: verify-production.yml sends two referred requests to a find page per run, under the tuned-ops-verifier user-agent, to establish that the edge delivers the Referer header to the Worker at all — so on any day that workflow ran, item_view_search_bot reading 0 means the instrument is not writing rather than that nobody arrived, which is the liveness signal the unsuffixed names cannot provide for themselves. Those requests are why item_view_search_bot is never a count of anything external, and they cannot touch the unsuffixed names. Both read 0 on every day before 2026-09-27 because neither existed, which is a statement about the instrument and not about traffic. From 2026-10-02 referrers is a separate array and not a counter family: one row per (day, host, bot) recording the HOST of the Referer behind an off-site find-page arrival, never the path, never the query and never the full URL. It exists because item_view_referred and item_view_search could say that an arrival came from off-site and whether that host was one of thirteen allowlisted engines, and nothing anywhere recorded which host it actually was: on 2026-09-30 those two read 5 and 1, so four off-site arrivals came from a host in neither set and the channel could not be named. It is not summed into item_view, item_view_referred, item_view_search or any total, all of which are unchanged, and it is written on exactly the requests that write item_view_referred, so the per-day sum of its rows for one bot flag equals that axis on that day except where a host was rejected or the cap bound. Two reserved buckets are not hosts: ~invalid is a Referer whose host was not DNS-shaped or exceeded 100 characters, and ~over is every arrival after the 24th distinct host of a (day, bot), which exist because the value comes from a header the caller sets — the host is never interpolated into a counter name, metric_days still receives only fixed strings, and a client forging ten thousand referrers writes at most 25 rows per bot flag rather than ten thousand. ~over non-zero is the signal that the cap bound, so a reader can tell no further hosts from we stopped recording them; a day with no ~over row admitted every host it saw. The bot flag is the same user-agent heuristic as every _bot name here and the cap is budgeted per flag, so a crawler flood cannot spend the human side's budget, and no row is ever compared across the flag. Evidence and not proof on the same terms as the axes it explains: Referer is absent under rel=noreferrer, a privacy setting or an https-to-http downgrade, so a real arrival can leave no row, and the header is forgeable by anyone willing to set it — this can under-report a channel and cannot invent one. verify-production.yml's two referred requests per run carry a www.google.com Referer under the tuned-ops-verifier user-agent, so a www.google.com row with bot 1 on a day that workflow ran is this service's own liveness check and is never an arrival. The array is empty on every day before 2026-10-02 because the table did not exist, which is a statement about the instrument and not about traffic, and nothing is back-filled — no earlier day's referring host is recoverable from anything this service stored. Counters start at zero on the deploy that introduced them; absence of a day means no requests were counted that day. Gross cash is absent because no billing exists.",
    daily,
    referrers,
    totals: { ...(totals ?? {}), ...(requestTotals ?? {}), ...ownerTotals },
    retention: ret ?? {
      members_total: 0,
      members_ever_active: 0,
      members_active_2plus_days: 0,
      members_returned_after_first_day: 0,
      active_last_7d: 0,
      active_last_28d: 0,
    },
  };
}
