// The funnel pulse, made executable.
//
// `landing_view` has read 56–113 a day for nine days and `application_submit` has read 0
// for all nine. Three unrelated causes produce that same pair of numbers, and the loop
// could not tell them apart, so no change to the landing page was measurable. EXP-007
// adds the counters that separate them.
//
// These tests exist because a telemetry route that silently records nothing looks exactly
// like a page nobody touched — the same failure mode metrics.test.ts was written for. They
// run the real Worker against a real D1 in workerd and assert the counter actually lands,
// that the allowlist and the same-origin guard hold, and that the route stays a counter
// rather than growing into an open write endpoint.

import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import schemaSql from "../schema.sql?raw";
import indexSource from "../src/index.ts?raw";
import pulseSpecSource from "../qa/pulse-instrument.spec.mjs?raw";
import worker from "../src/index";
import { utcDay } from "../src/metrics";

const DB = env.DB as D1Database;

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

beforeEach(async () => {
  await DB.batch([DB.prepare("DELETE FROM metric_days"), DB.prepare("DELETE FROM waitlist")]);
});

const HUMAN_UA = "Mozilla/5.0 (X11; Linux x86_64) Chrome/128.0.0.0";
const ORIGIN = "https://justtuned.com";

async function counterFor(name: string): Promise<number | null> {
  const row = await DB.prepare("SELECT count FROM metric_days WHERE day = ? AND name = ?")
    .bind(utcDay(), name)
    .first<{ count: number }>();
  return row?.count ?? null;
}

async function pulse(name: string, headers: Record<string, string>): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await worker.fetch(new Request(`${ORIGIN}/api/pulse/${name}`, { method: "POST", headers }), env as never, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

describe("the pulse route records what it claims to", () => {
  it("counts landing_engage from a same-origin browser POST", async () => {
    const res = await pulse("landing_engage", { origin: ORIGIN, "user-agent": HUMAN_UA });

    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(await counterFor("landing_engage")).toBe(1);
    expect(await counterFor("landing_engage_bot")).toBeNull();
  });

  it("counts application_start into its own bucket", async () => {
    await pulse("application_start", { origin: ORIGIN, "user-agent": HUMAN_UA });

    expect(await counterFor("application_start")).toBe(1);
    expect(await counterFor("landing_engage")).toBeNull();
  });

  it("separates bot-shaped callers instead of discarding them", async () => {
    // The same rule the landing view already follows: never filter silently, always split.
    // A crawler that executes the page's JS is a real fact about the traffic and belongs in
    // the record — just not in the number the loop reads as "a person was here".
    await pulse("landing_engage", { origin: ORIGIN, "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" });

    expect(await counterFor("landing_engage_bot")).toBe(1);
    expect(await counterFor("landing_engage")).toBeNull();
  });

  it("counts landing_render, the one pulse that asks nothing of the visitor", async () => {
    const res = await pulse("landing_render", { origin: ORIGIN, "user-agent": HUMAN_UA });

    expect(res.status).toBe(204);
    expect(await counterFor("landing_render")).toBe(1);
  });

  it("splits a self-declaring crawler out of landing_render too", async () => {
    // Googlebot renders JavaScript. If it landed in the unsuffixed name, the ratio this
    // counter exists to produce would read as browsers on the first crawl after deploy.
    await pulse("landing_render", { origin: ORIGIN, "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" });

    expect(await counterFor("landing_render_bot")).toBe(1);
    expect(await counterFor("landing_render")).toBeNull();
  });

  it("accumulates repeat pulses rather than overwriting them", async () => {
    await pulse("landing_engage", { origin: ORIGIN, "user-agent": HUMAN_UA });
    await pulse("landing_engage", { origin: ORIGIN, "user-agent": HUMAN_UA });

    expect(await counterFor("landing_engage")).toBe(2);
  });
});

describe("the pulse route stays bounded", () => {
  it("refuses a counter name that is not on the allowlist", async () => {
    // The whole risk of a public write endpoint is that it becomes a way to write anything.
    const res = await pulse("gross_cash", { origin: ORIGIN, "user-agent": HUMAN_UA });

    expect(res.status).toBe(404);
    expect(await counterFor("gross_cash")).toBeNull();
  });

  it("refuses a caller that sends no Origin at all", async () => {
    const res = await pulse("landing_engage", { "user-agent": HUMAN_UA });

    expect(res.status).toBe(403);
    expect(await counterFor("landing_engage")).toBeNull();
  });

  it("refuses a caller claiming a different origin", async () => {
    const res = await pulse("landing_engage", { origin: "https://elsewhere.example", "user-agent": HUMAN_UA });

    expect(res.status).toBe(403);
    expect(await counterFor("landing_engage")).toBeNull();
  });

  it("writes nothing on the paths it refuses", async () => {
    await pulse("landing_engage", { "user-agent": HUMAN_UA });
    await pulse("member_login", { origin: ORIGIN, "user-agent": HUMAN_UA });

    const { results } = await DB.prepare("SELECT name FROM metric_days").all<{ name: string }>();
    expect(results).toEqual([]);
  });
});

async function apply(
  body: Record<string, unknown>,
  headers: Record<string, string> = { origin: ORIGIN, "user-agent": HUMAN_UA }
): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await worker.fetch(
    new Request(`${ORIGIN}/waitlist`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
    env as never,
    ctx
  );
  await waitOnExecutionContext(ctx);
  return res;
}

// A browser navigating from a click sends `Sec-Fetch-User: ?1`. Nothing else does.
const CLICK = { "user-agent": HUMAN_UA, "sec-fetch-user": "?1", "sec-fetch-mode": "navigate" };

async function navigate(path: string, headers: Record<string, string> = CLICK, cookie?: string): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await worker.fetch(
    new Request(`${ORIGIN}${path}`, { headers: cookie ? { ...headers, cookie } : headers, redirect: "manual" }),
    env as never,
    ctx
  );
  await waitOnExecutionContext(ctx);
  return res;
}

async function seedMember(token: string): Promise<void> {
  await DB.prepare("INSERT INTO members (email, name, session_token) VALUES (?, '', ?)")
    .bind(`${token}@example.com`, token)
    .run();
}

describe("the activation chain says whether a person was there", () => {
  beforeEach(async () => {
    await DB.batch([DB.prepare("DELETE FROM member_days"), DB.prepare("DELETE FROM members")]);
  });

  it("keeps a clicked sign-in in the unsuffixed name and marks no axis", async () => {
    await seedMember("tok-click");
    const res = await navigate("/enter/tok-click");

    expect(res.status).toBe(302);
    expect(await counterFor("member_login")).toBe(1);
    expect(await counterFor("member_login_bot")).toBeNull();
    expect(await counterFor("member_login_unattended")).toBeNull();
  });

  it("marks a sign-in link opened with no click, whatever user-agent it claims", async () => {
    // The realistic case, and the whole reason the axis exists rather than the _bot split
    // alone: a mail security gateway or chat unfurler fetching the admit email's link sends a
    // browser user-agent, is invisible to `isBot`, and lands unsuffixed. The missing
    // `Sec-Fetch-User` is what gives it away.
    await seedMember("tok-prefetch");
    await navigate("/enter/tok-prefetch", { "user-agent": HUMAN_UA });

    expect(await counterFor("member_login")).toBe(1);
    expect(await counterFor("member_login_unattended")).toBe(1);
  });

  it("splits a self-declaring fetcher into _bot as well", async () => {
    await seedMember("tok-curl");
    await navigate("/enter/tok-curl", { "user-agent": "curl/8.5.0" });

    expect(await counterFor("member_login_bot")).toBe(1);
    expect(await counterFor("member_login")).toBeNull();
    expect(await counterFor("member_login_unattended")).toBe(1);
  });

  it("still signs every one of them in — this route classifies, it never refuses", async () => {
    // `members_ever_active` is 0. A member turned away because their browser omitted one
    // header costs the whole bet; a mislabelled counter costs a footnote.
    await seedMember("tok-accept");
    const res = await navigate("/enter/tok-accept", { "user-agent": HUMAN_UA });

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/today");
    expect(res.headers.get("set-cookie") ?? "").toContain("tok-accept");
  });

  it("labels the desk view that moves members_ever_active", async () => {
    // This is the reading the whole change is for: a prefetch that carried the cookie through
    // the redirect writes a member_days row, and `members_ever_active` goes 0 → 1 with no
    // person involved. On the day it moves, desk_view_unattended is what says so.
    await seedMember("tok-desk");
    await navigate("/today", { "user-agent": HUMAN_UA }, "tuned_session=tok-desk");

    const active = await DB.prepare("SELECT COUNT(DISTINCT member_id) AS n FROM member_days").first<{ n: number }>();
    expect(active?.n).toBe(1);
    expect(await counterFor("desk_view")).toBe(1);
    expect(await counterFor("desk_view_unattended")).toBe(1);
  });

  it("splits a self-declaring fetcher's desk view into _bot", async () => {
    // Without this the `_bot` half of the desk split can be deleted and every other
    // assertion here still passes, because they all send a browser user-agent (L-56).
    await seedMember("tok-deskbot");
    await navigate("/today", { "user-agent": "curl/8.5.0" }, "tuned_session=tok-deskbot");

    expect(await counterFor("desk_view_bot")).toBe(1);
    expect(await counterFor("desk_view")).toBeNull();
  });

  it("leaves a clicked desk view unmarked", async () => {
    await seedMember("tok-desk2");
    await navigate("/today", CLICK, "tuned_session=tok-desk2");

    expect(await counterFor("desk_view")).toBe(1);
    expect(await counterFor("desk_view_unattended")).toBeNull();
    expect(await counterFor("desk_view_bot")).toBeNull();
  });

  it("never sums the axis into the bucket — the totals are what they always were", async () => {
    await seedMember("tok-a");
    await seedMember("tok-b");
    await navigate("/enter/tok-a", { "user-agent": HUMAN_UA }); // unattended
    await navigate("/enter/tok-b"); // clicked

    const bucketed = ((await counterFor("member_login")) ?? 0) + ((await counterFor("member_login_bot")) ?? 0);
    expect(bucketed).toBe(2);
    expect(await counterFor("member_login_unattended")).toBe(1);
  });
});

describe("a rejected application is no longer invisible", () => {
  it("counts application_invalid when the email fails validation", async () => {
    const res = await apply({ email: "not-an-email", role: "fan", note: "" });

    expect(res.status).toBe(400);
    expect(await counterFor("application_invalid")).toBe(1);
    // The two must never be confused: only submissions that became applications count as one.
    expect(await counterFor("application_submit")).toBeNull();
  });

  it("does not count a valid application as invalid", async () => {
    await apply({ email: "someone@example.com", role: "fan", note: "" });

    expect(await counterFor("application_submit")).toBe(1);
    expect(await counterFor("application_invalid")).toBeNull();
  });
});

// The one reading this whole bet is waiting for, and until run 141 it was the only counter
// on the site that could not say who wrote it. See the comment above `POST /waitlist`.
describe("the application counter says who submitted it", () => {
  it("keeps a browser submit in the unsuffixed name and marks no axis", async () => {
    await apply({ email: "someone@example.com", role: "fan", note: "" });

    expect(await counterFor("application_submit")).toBe(1);
    expect(await counterFor("application_submit_bot")).toBeNull();
    expect(await counterFor("application_submit_offpage")).toBeNull();
  });

  it("splits a self-declaring automated submit into _bot", async () => {
    await apply(
      { email: "someone@example.com", role: "fan", note: "" },
      { origin: ORIGIN, "user-agent": "curl/8.5.0" }
    );

    expect(await counterFor("application_submit_bot")).toBe(1);
    expect(await counterFor("application_submit")).toBeNull();
  });

  it("marks a submit that did not come from this page, whatever user-agent it claims", async () => {
    // The realistic case, and the reason the axis exists rather than the _bot split alone:
    // a script that sends a Chrome user-agent is invisible to `isBot` and lands unsuffixed.
    // No Origin is what gives it away.
    await apply({ email: "someone@example.com", role: "fan", note: "" }, { "user-agent": HUMAN_UA });

    expect(await counterFor("application_submit")).toBe(1);
    expect(await counterFor("application_submit_offpage")).toBe(1);
  });

  it("treats a foreign Origin as offpage too", async () => {
    await apply(
      { email: "someone@example.com", role: "fan", note: "" },
      { origin: "https://elsewhere.example", "user-agent": HUMAN_UA }
    );

    expect(await counterFor("application_submit_offpage")).toBe(1);
  });

  it("still accepts and stores every one of them — this route classifies, it never refuses", async () => {
    // `applications` is 0. A false reject costs the whole bet; a mislabelled counter costs
    // a footnote. The route must never trade the first for the second.
    const res = await apply({ email: "offpage@example.com", role: "fan", note: "" }, { "user-agent": "curl/8.5.0" });

    expect(res.status).toBe(200);
    const row = await DB.prepare("SELECT email FROM waitlist WHERE email = ?")
      .bind("offpage@example.com")
      .first<{ email: string }>();
    expect(row?.email).toBe("offpage@example.com");
  });

  it("carries the same two discriminators on a rejected submit", async () => {
    await apply({ email: "not-an-email" }, { "user-agent": "curl/8.5.0" });

    expect(await counterFor("application_invalid_bot")).toBe(1);
    expect(await counterFor("application_invalid_offpage")).toBe(1);
    expect(await counterFor("application_invalid")).toBeNull();
  });

  it("never sums the axis into the bucket — the total is what it always was", async () => {
    await apply({ email: "a@example.com", role: "fan", note: "" }, { "user-agent": HUMAN_UA });
    await apply({ email: "b@example.com", role: "fan", note: "" });

    // Two submits: one offpage, one from the page. The two buckets still total two.
    const bucketed =
      ((await counterFor("application_submit")) ?? 0) + ((await counterFor("application_submit_bot")) ?? 0);
    expect(bucketed).toBe(2);
    expect(await counterFor("application_submit_offpage")).toBe(1);
  });
});

describe("the landing page actually fires the pulses", () => {
  // Everything above proves the route works. This proves the page calls it — the failure
  // mode where the endpoint is perfect and no visitor ever reaches it.
  it("ships the one-shot pulse wiring to the browser", async () => {
    const ctx = createExecutionContext();
    const res = await worker.fetch(new Request(`${ORIGIN}/explore`, { headers: { "user-agent": HUMAN_UA } }), env as never, ctx);
    await waitOnExecutionContext(ctx);
    const html = await res.text();

    expect(html).toContain('/api/pulse/');
    expect(html).toContain('pulse("landing_render")');
    expect(html).toContain('pulse("landing_engage")');
    expect(html).toContain('pulse("application_start")');
    // One shot each: the guards are what make these page-loads rather than event counts.
    expect(html).toContain("if (engaged) return;");
    expect(html).toContain("if (started) return;");
    // landing_render is the exception and must stay one: it is a top-level statement, gated
    // by nothing and attached to no listener, because the event it reports is "this script
    // ran". Bind it to an interaction and it becomes a second landing_engage — which is the
    // exact defect it was built to fix.
    expect(html).not.toMatch(/addEventListener\([^)]*landing_render/);
    expect(html.match(/pulse\("landing_render"\)/g)).toHaveLength(1);
    // No cookie, no identifier, nothing persisted client-side. The privacy policy says the
    // site stores only small UI preferences in the browser; this must not change that.
    expect(html).not.toContain("localStorage.setItem(\"pulse");
  });
});

describe("the browser check that validates these counters is not allowed to go stale", () => {
  // Run 140. Everything above proves the route counts and the page ships the call. Neither can
  // prove the half that only a browser engine decides: that the beacon is actually emitted and
  // accepted from the deployed page. `qa/pulse-instrument.spec.mjs` is the only check that does,
  // and it is invisible to CI by design — qa/ is a separate Playwright package with its own
  // manifest, dispatched by hand, deliberately never run on push.
  //
  // The cost of that design showed up immediately. Run 138 added `landing_render` to
  // PULSE_COUNTERS and to the page, and did not touch the spec — whose own mirror of the
  // allowlist still listed two names, and which asserted that *no* pulse fires on page load.
  // Both assertions are contradicted by the new counter, so the one check able to observe
  // EXP-011's numerator firing would have failed on the arrival of the thing it needed to see.
  // Nothing failed, because nothing ran it.
  //
  // These tests are the link that was missing. They are cheap, they run on every push, and they
  // turn that class of divergence from a silent gap into a red build.
  //
  // The third one was added at run 146, and it exists because the first two did not cover the
  // second half of the mirror. `ALLOWED` and `PULSE_COUNTERS` were pinned to each other, but
  // `NEVER_HERE` — the list the spec uses to assert that a pulse belonging to another page never
  // fires on `/` — was not pinned to anything. Adding a feed-page name to `ALLOWED` and forgetting
  // `NEVER_HERE` passed every check here while silently retiring the one assertion protecting
  // EXP-011's denominator. It was found by mutating this instrument rather than by reading it.
  const quoted = (source: string, pattern: RegExp, what: string) => {
    const block = source.match(pattern);
    expect(block, `could not find ${what} — this test's parser needs updating, not deleting`).not
      .toBeNull();
    return [...(block as RegExpMatchArray)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
  };

  it("mirrors the server-side PULSE_COUNTERS allowlist exactly", () => {
    const server = quoted(
      indexSource,
      /const PULSE_COUNTERS = new Set\(\[([\s\S]*?)\]\)/,
      "PULSE_COUNTERS in src/index.ts",
    );
    const mirrored = quoted(
      pulseSpecSource,
      /const ALLOWED = \[([\s\S]*?)\]/,
      "ALLOWED in qa/pulse-instrument.spec.mjs",
    );

    expect(server.length, "PULSE_COUNTERS is empty — the parser matched the wrong thing").toBeGreaterThan(0);
    expect(
      mirrored,
      "qa/pulse-instrument.spec.mjs no longer mirrors PULSE_COUNTERS: the browser check would " +
        "reject a pulse the server allows, or fail to notice one it does not",
    ).toEqual(server);
  });

  it("asserts the ungated beacon is emitted on load, not merely present in the document", () => {
    // Deliberately about the spec's *content*, because the failure this guards against is a
    // spec that still passes while checking nothing. `landing_render` is the one pulse whose
    // whole meaning is that it fires without being asked, so the browser check has to wait for
    // it on a bare page load; a spec that only looked for the string in the HTML would be run
    // 138's production gate again, one file further along.
    expect(
      pulseSpecSource,
      "the browser spec no longer waits for landing_render on page load",
    ).toMatch(/waitForResponse[\s\S]{0,200}\$\{UNGATED\}/);
    expect(pulseSpecSource, "UNGATED is not landing_render").toMatch(
      /const UNGATED = "landing_render"/,
    );
  });

  it("names every allowlisted pulse the landing page does not emit as one that must never fire there", async () => {
    // Derived from the served document rather than from a second hand-written list, so the
    // division is a fact about the page instead of a claim about it. Every allowlisted name the
    // landing page does not ship belongs to some other surface, and the browser spec's job is to
    // fail if one of them ever fires on `/` — whose views are EXP-011's denominator.
    const allowed = quoted(pulseSpecSource, /const ALLOWED = \[([\s\S]*?)\]/, "ALLOWED");
    const neverHere = quoted(pulseSpecSource, /const NEVER_HERE = \[([\s\S]*?)\]/, "NEVER_HERE");

    const ctx = createExecutionContext();
    const res = await worker.fetch(new Request(`${ORIGIN}/explore`, { headers: { "user-agent": HUMAN_UA } }), env as never, ctx);
    await waitOnExecutionContext(ctx);
    const html = await res.text();

    const foreign = allowed.filter((name) => !html.includes(name)).sort();
    const own = allowed.filter((name) => html.includes(name)).sort();

    expect(foreign.length, "the landing page emits every allowlisted pulse — the parser matched the wrong thing").toBeGreaterThan(0);
    expect(own, "the landing page emits none of the allowlisted pulses").not.toEqual([]);
    expect(
      neverHere.sort(),
      "a pulse belonging to another page is allowlisted but not in NEVER_HERE: the browser check would no longer notice it firing on the landing page",
    ).toEqual(foreign);
  });
});
