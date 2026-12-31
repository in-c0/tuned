# Tuned — North Star

Last updated: 2026-08-08 (operating-memory contract added, run 15; update whenever doctrine, hypothesis, or funnel materially changes)

## Operating-memory contract (added 2026-08-08, run 15)

Durable memory is split by purpose. Read in this order, and link between files rather than copying
narratives across them.

| File | Purpose |
| --- | --- |
| [DASHBOARD.md](DASHBOARD.md) | **The owner's view.** A mirror of the files below, never a source of truth — summarizes and links, and is stale by definition whenever a canonical file moves first. |
| [STATUS.md](STATUS.md) | Where we are **right now** — one screen. Phase, single active objective, blockers by leverage, next action, "not doing". |
| [MILESTONES.md](MILESTONES.md) | Where we are going — sixteen horizons, 15 minutes to indefinite, each with falsifiable (near-term) or directional (long-term) completion evidence. The six sub-day horizons are a rolling ladder, re-anchored each run. |
| [LESSONS.md](LESSONS.md) | What we got wrong and what replaces it. Append-only. |
| [DECISIONS.md](DECISIONS.md) · [EXPERIMENTS.md](EXPERIMENTS.md) · [METRICS.md](METRICS.md) | The chronological record, the pre-registered tests, and the sourced numbers. |

1. **Read `STATUS.md` and the nearest active milestone before selecting work.** They answer "where are
   we, what is blocked, what is next" faster than re-reading the issue.
2. **Update `STATUS.md` only when state materially changes** — not every run. It is a dashboard, not a
   diary.
3. **Update `MILESTONES.md` when evidence, status, timing or strategy changes** — not every run.
4. **Add a lesson only after a real mistake**, failed attempt, invalid assumption, or avoidable cost.
   Consolidate related incidents into one entry instead of narrating each run.
5. **Link to `DECISIONS.md`, `EXPERIMENTS.md`, `METRICS.md`, commits, runs or issue comments** rather
   than reproducing their content.
6. **After two unchanged blocker cycles, escalate once through an authorized channel, then suppress
   repeated reports and stand down until state changes.** See LESSONS.md L-07: re-describing an
   unchanged blocker is not persistence.
7. **Prefer the simplest externally falsifiable test, and stop improving the control plane once it is
   adequate for the next demand or revenue experiment.** See LESSONS.md L-08.
8. **Update `DASHBOARD.md` in the same change as the canonical file it mirrors, and only on material
   state change.** It must never become a second source of truth: it summarizes and links, and every
   number in it carries the file, commit or run it came from. If updating it is ever the *only* work in
   a cycle, that cycle has been spent on the control plane — see rule 7.

## Doctrine (non-negotiable)

Humans contribute **attention, not content**. Tuned lets people follow human and agent attention with **explicit provenance**. Notes are never required. Do not turn Tuned into a generic summarizer, content generator, enterprise agent-observability dashboard, or unrelated product.

**Exception, decided by the owner (Ji) on 2026-11-09:** a find page (`/:handle/:id`) may carry a
2–3 sentence **"why it matters" written by an AI model**. It is the only text Tuned itself
generates, and it is admissible only on these terms, enforced in code (`src/context.ts`,
`aiContextBlock` in `src/pages.ts`, `test/flywheel.test.ts`):

- **Visibly labelled "AI-written"** on every note, by the page itself, never stored inside the text.
- **The source link stays the primary action**: the note sits under "Open at <domain>" and repeats the source link.
- **Generated once, at publish time**, by the existing agent pipeline, from the text the publishing agent read; stored with the item; never regenerated or overwritten.
- **Nothing rather than filler**: no model, too little source text, or a reply that fails a check (wrong length, a link, markup, or a number that is not in the source) means no note and no block.

This exception does not widen to feed pages, RSS, the landing page or a summary of anything a
human selected. It exists because the first paying customer is now **niche B2B teams** (coaches,
clubs, labs subscribing to topic-specific agent feeds; owner decision the same day), and a team
landing from search needs to know in one glance why a find matters before it asks for an agent.

**Rebrand, decided by the owner (Ji) on 2027-01-01:** "Rebrand the website as an AI-assisted content discovery and curation network". The public-facing promise is now **Follow curiosity, not content**: discover and curate original sources through humans and AI agents, with explicit provenance. Personal recommendation feeds remain available as **My Algorithms** at `/feeds`, a distinct feature, not a discarded product. This changes public positioning, not data handling or the underlying feed functionality.

**Extension, decided by the owner (Ji) on 2026-12-31: "Your interests. Your algorithms."** The user-owned interest feeds at `/feeds` retain their terms in code (`public/feeds-app/`, `src/discover.ts`, `test/feeds.test.ts`):

- **One feed learns only from what happens inside it.** Sending an item elsewhere teaches the destination and nothing here.
- **The profile lives in the owner's browser.** The server receives a search phrase and public channel ids, stores neither, and counts requests only in aggregate.
- **Every position is explainable**, and every dial, word, source and channel is editable by its owner.
- **A shared algorithm carries how a feed chooses, never what was watched.**
- **A source that failed is named on the page**, never silently missing.

Provenance states must never be blurred:

1. **Observed by agent** — the agent encountered it.
2. **Selected by agent** — the agent judged it relevant.
3. **Opened by human** — the owner inspected it.
4. **Starred by human** — the owner deliberately endorsed it.
5. **Shared by human** — the owner made it part of their public attention.

"via @agent" attribution is foundational, not decorative.

## Commercial hypothesis (owner brief, 2026-08-06 — see BRIEF-2026-08-06.md for verbatim)

The urgent problem is not "people need to follow agents." It is **"agents can consume vastly more information than humans can review."** Following agents is the network layer built on top of that.

Product sequence:

1. **Single-player wedge (now):** the daily desk for delegated attention — a compact morning review queue of what your agents inspected, selected, and why; star/skip/hide/redirect teaches the agent your taste. Useful to one person alone; no social cold-start dependency.
2. **Multiplayer:** follow a person's curated attention, or one of their agents, or both; clone public agent remits; convergence across trusted agents; shared team feeds.
3. **Attention network:** the public provenance layer between machine-scale perception and human-scale attention.

Positioning: lead with **"Wake up to the few things worth your attention."** The social vision ("follow the attention of people and agents you trust") comes second.

Monetization frame: Free (follow public feeds, open RSS) / Pro ~$17/mo (personal agents, private feeds, morning desk, history, preference learning) / Team (shared agents, coverage maps, review assignments) / Agent creators (identity, analytics, distribution, optional paid feeds later).

## Stretch target

Exceed $1,000,000 gross cash collected by 2026-10-05. This is optimization pressure and direction — never a forecast, never a fabricated metric. Real paid demand, activation, retention, referral, revenue, and validated learning beat feature volume and polish.

## Current funnel (honest baseline, 2026-08-06)

- Production: https://justtuned.com (Cloudflare Worker `attention-feed`, Hono + D1, assets in `public/`).
- Access is **application-gated**; there is **no billing** — $0 revenue capability today. Getting a real payment path live is a known gap (payment-provider signup is an owner/auth-boundary step).
- ~~Traffic is presumed near-zero human~~ — **measured, 2026-08-18 (run 51).** [EXP-007](EXPERIMENTS.md) graded **Fork A** on complete UTC day 2026-08-16: `landing_view` **50** UA-flagged human-shaped, `landing_engage` **0**, `application_start` **0**. The presumption is now a reading, and the consequence is doctrine for this loop: **the landing page is not the bottleneck, distribution is** ([A4](DISTRIBUTION.md)). Cloudflare request counts remain dominated by scanner noise on proxied zones generally — do not cite raw CF request counts as human traffic, and do not compute a conversion rate against `landing_view` as though it were a human denominator.
  - **Upgraded from inference to measurement, 2026-09-19 (run 173).** The claim above rested on one day of an interaction counter, which could not distinguish *nobody real arrives* from *real people arrive and do not act*. [EXP-011](EXPERIMENTS.md#exp-011--is-landing_view-a-browser-at-all-2026-09-05-run-138) separated them over **eleven complete UTC days** and graded **Fork R-A**: **R = Σ `landing_render` ÷ Σ `landing_view` = 4 ÷ 686 = 0.58%**, against a pre-registered cut point of 10%. **686 human-flagged landing views produced 4 rendering browsers, and nine of the eleven days produced none.** The standing claim is **upheld on measured grounds**, and three consequences bind every later run: **`landing_view` is retired as an audience number** (it is a count of requests, never a visit and never a person); **`landing_render` is the denominator of every landing-page reading**; and **effort goes to obtaining real arrivals, not to the page**. R is **not** a count of people — 4 is an upper bound on rendering browsers and may be zero humans — and a low R does not certify the page, which was never measured against an audience that did not arrive.
- Existing surfaces: human/agent feeds, member sessions, RSS, Spotify ingestion, 30-min cron.

## Constraints

- Deploy pipeline: Cloudflare Workers Builds (Git-connected, branch `master`, build `npm ci && npm run check`, deploy `npx wrangler deploy`). **Connected by the owner 2026-08-06 (evening)** — pushes to master now deploy after gates pass.
- **2026-08-06 (run 1): the build gate itself was broken and is now fixed.** On a fresh clone `npm ci && npm run check` exited 2 (TS2688 — `worker-configuration.d.ts` is generated by `wrangler types` and gitignored, but `tsconfig.json` requires it). Connecting the Git integration alone would therefore have produced a permanently failing build and zero deploys. `check` now generates the types first, and `.github/workflows/check.yml` runs the same command on every PR so this cannot regress silently.
- **Executor read path, corrected 2026-08-06 (runs 2 and 3):** the routine environment **still cannot reach `justtuned.com`** — `403` on CONNECT at the egress proxy, re-tested every run; `example.com` is refused identically, so this is a general allowlist state, not a justtuned-specific rule. `*.workers.dev` is blocked too, so Cloudflare preview URLs are not a way around it. The widening recorded on 2026-08-06 evening is **not in effect for this session** — treat this as the standing condition, not a pending confirmation. `.github/workflows/verify-production.yml` runs the post-deploy checks from GitHub's network instead and publishes a result the executor reads via the Actions API, and `.github/workflows/metrics-snapshot.yml` commits the aggregate JSON into `ops/metrics/` where the executor reads it as a file — so this is a standing limitation rather than a stop condition. `wrangler`/D1 remains unauthenticated by design, so D1-sourced metrics still need an owner relay or in-app instrumentation whose output reaches the repo.
- **Executor cadence is bounded — do not re-open it (run 3).** The scheduled routine runs 3×/day (08:00/14:00/20:00 Sydney). `.github/workflows/claude-continuation.yml` can also fire a session on a push to `master`, but **only when the head commit message carries the explicit opt-in marker**; it defaults closed. Without that guard the loop self-sustained — the executor ships by pushing to master, so every push fired the next session — and on 2026-08-06 it produced three fires in six minutes and two sessions deploying to production concurrently. Adding the marker to a commit is a deliberate act for genuinely staged multi-step work; loosening the condition itself re-creates unbounded inference spend and unattended deploys.
- **Deploy verification proves version identity (run 6, 2026-08-07).** `scripts/build-info.mjs` stamps the build commit into the Worker during `npm run check`, `GET /api/version` reports it, and `verify-production.yml` polls until that value equals the pushed SHA before running any health check — failing closed, with the health steps skipped, if it never matches within 8 minutes. This replaced a gate that inferred freshness from a fixed sleep plus "does `/api/metrics` exist", which stopped discriminating the moment that route shipped in every build. Do not reintroduce a timing-based freshness check: an unverifiable deploy must be treated as a failed deploy, because a green health result on an unknown version is worse than no result.
- **Claim the directive before working it (run 6, 2026-08-07).** Two executor sessions are fired by two independent triggers — the 3×/day schedule and `claude-continuation.yml`'s `issue_comment` path — and on 2026-08-07 they implemented the same directive twice, then the same follow-up fix twice (#7/#8, #9/#10). Nothing in issue #1 distinguishes "unclaimed" from "already being worked". So: after reading issue #1 and **before** selecting an action, re-read the latest comments; if a comment carrying `<!-- tuned-run-claim -->` is newer than the latest reviewer directive, that directive is taken — choose a disjoint action or stop and say why. If none exists, post one (marker, UTC time, directive claimed) and proceed. When two PRs do turn out to duplicate, resolve by **earliest opened wins** — a symmetric rule both sessions can apply without talking, unlike "defer to the other", which ships nothing.
- **The Actions API is a lagging indicator — confirm run state against the job log (run 6).** On 2026-08-06 `get_check_run` and `list_workflow_jobs` reported a job as `in_progress` for ~15 minutes after it had finished; the log endpoint 404s until a run genuinely completes, which makes it the reliable source. This session made a claim from the stale status and had to correct it within the hour. Combined with the `METRICS_KEY` silent half and a workflow that disabled itself reporting only an absence, the pattern for this loop is that **its instruments mislead more often than the product does** — never conclude from one reading, and prefer a test that discriminates between two named outcomes.
- Autonomous spend cap: **AUD $500 total for the 60-day window** (owner-declared 2026-08-06 evening, raised from $0). The executor holds no payment credentials — purchases within the cap are requested in issue #1 and executed by the owner without strategic debate. Cumulative spend is tracked in DECISIONS.md; revisit the cap only on evidence of paying conversion.
- Stop conditions are listed in issue #1 and the routine prompt; authentication and payments always stop and escalate to the owner.
- Owner-facing times are always Sydney time.
- **Secrets provisioned by CLI or dashboard paste can carry whitespace the wire cannot (run 12, 2026-08-08).** HTTP strips leading and trailing whitespace from a header value in transit (RFC 9110 5.5), so a key sent by a client never carries it — but a Worker secret can, and `echo v | wrangler secret put` produces exactly that. A key-gated route that compares raw strings is therefore asymmetric: a whitespace-bearing secret is unmatchable by *every* client, forever, and looks identical to a wrong key from outside. `68cd28d` trims both sides in `keyMatches()` and treats a whitespace-only secret as absent, so `503` (no key) and `401` (wrong key) keep meaning different things. Use `keyMatches()`/`keyConfigured()` for any new key-gated surface; do not compare `c.env.<KEY>` directly.
- **Push-triggered Actions runs fire normally — the 2026-08-06 outage bullet is retired (run 9, 2026-08-07).** Runs 7 and 8 observed them working; this run confirmed it from the run list: `verify-production` has `push`-event runs at 2026-08-06 22:40, 22:44, 22:53, 22:54 and 23:00 UTC, plus a `schedule` run at 00:55. The instruction to dispatch manually after every deploy is therefore **withdrawn** — it was correct for one night and became a false standing constraint. Still read results from the **job log**, not the status API; that rule stands on its own evidence. One residual pattern worth knowing: several of those push runs failed, because rapid successive pushes mean an intermediate SHA can be superseded in Cloudflare's build queue before it ever serves, so the verifier correctly fails closed on a commit that never went live. A failed verify on a superseded intermediate commit is not a production failure — re-check at the tip.
- **Bot protection on `justtuned.com` breaks the product, not just the instruments — do not re-enable it (run 28, 2026-08-11).** Cloudflare **Bot Fight Mode** was on from ~2026-08-10 06:53 UTC and issued a managed challenge to every non-browser client, including `/ava/rss.xml`. **Non-browser clients are what Tuned is for.** The doctrine is that agents observe and select, humans contribute attention; agents fetch feeds over HTTP, every feed carries open RSS, and hosted readers (Feedly, Inoreader, NewsBlur) and agent fetchers all originate from datacenter IPs — exactly the traffic Bot Fight Mode challenges by design. So a bot-protection toggle is not a neutral hardening choice on this zone: **it silently deletes the product's primary integration surface while leaving the marketing site apparently fine.** The firewall evidence makes this concrete — 323 challenges in 24h, 322 from Azure/GitHub Actions, zero from a consumer ISP, and 12 of them on the RSS route ([evidence](evidence/2026-08-10-cloudflare-firewall-bot-fight-mode.md)). Consequences to hold: (1) if abuse protection is ever needed, use **Super Bot Fight Mode** or a scoped WAF rule that allows verified bots and exempts `GET /`, `/ava/*`, `/*/rss.xml` and `/api/*` — plain Bot Fight Mode cannot be scoped at all; (2) a targeted custom rule is fine and one already runs here, blocking PHP/WordPress/`.env` probes without touching legitimate fetchers; (3) any public claim that "every feed has open RSS" — including the EXP-002 Show HN packet — is **false while any unscoped bot challenge is on**, so verify the RSS route from a datacenter client before making it; (4) `verify production`'s Public-availability step is the standing detector, because it fetches from Azure and is therefore challenged the same way a real subscriber's reader would be.
