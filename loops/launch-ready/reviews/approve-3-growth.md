# Growth, round 3 (production, a0a049e)

Fresh profiles: phone with Instagram and Safari agents, plus desktop. 12 interests typed. Days 1 and 7 simulated by shifting saved timestamps. My step events were blocked; my page views counted. Evidence: `/tmp/approve3-growth/`.

## 1. Round 2 defects
1. **MAJOR, failed lookup sticks: FIXED.** After a forced 500, both "Look again" and reopening recovered the feed.
2. **MINOR, suggestions count as typed: FIXED.**
3. **MINOR, promised new items not on the first page: FIXED.** In all 6 returns whose tile said "new", a new card was in the first three.

**Limit set then:** 40 of 50 interests with 8 relevant videos within 10 s: **NOT MET.** Holdout: 32 of 46 unlisted (70%) had eight; only listed ones came within 10 s.

Also working: the "may forget them" warning, private link, Send to, and return events. No script errors.

## 2. New defects
1. **MAJOR for a paid campaign, not for a small group: ad visitors cannot be told apart.** `/feeds` ignores `?src=`; `feeds_view` counts every load, returns and our own tests included, so activation has no clean denominator (`src/index.ts:267`).
   Fix: count a first visit once per browser, and split the steps by one allowlisted ad tag.
2. **MINOR: some narrow feeds open off topic.** Tide pool ecology opens on a drag performer's aquarium video, and none of its first 8 titles names tide pools.
   Fix: when no title matches, say "close to", as near lists already do.
3. **MINOR: waiting can exceed the record.** "Mechanical watches", apparently a new phrase, took 17.4 s from Start to cards. One sample, busy machine; the record may cover the lookup only.
   Fix: show the first channel's videos as soon as it is confirmed.

## 3. Verdict
VERDICT: APPROVE WITH LIMITS
SCORE: 8/10
CONFIDENCE: 40%

**Small first group (about 100 people): YES.** Send them on days without our own testing. Read `feeds_started`, `feeds_typed_played` / `feeds_typed`, and `feeds_back_day1` / `feeds_started`. That shows direction, not proof.

**Paid campaign: NO, not yet.** Start only when:
- defect 1 is fixed;
- typed feeds get played by at least 40% of those who type;
- day 1 return is at least 4.3%;
- the 600 new lookups a day are checked against planned clicks.

Why not higher: about 3 in 10 unlisted interests fall short, a first visit may wait 10 s or more, and only memory or a saved link brings anyone back.

**Only real visitors can show:** whether they wait, play and return, and whether in-app browsers keep storage. Playback is unverified: YouTube refused it in this test browser.

## 4. Smallest change worth a point
The first-visit count with an ad tag. It makes the first 100 readable.
