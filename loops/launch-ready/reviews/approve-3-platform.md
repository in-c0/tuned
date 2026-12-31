# Platform, privacy, durability, abuse, cost: approval review 3 (final)

Seen = production, commit a0a049e, fresh browser profiles. Simulated = the real `interest-channels.ts` with fake models, YouTube and database.

**1. Earlier defects**

- A. Daily limit: **PARTLY**. Now 600 a day, 60 per address. One IPv4 address stops at 60 (simulated). See 1 below.
- B. Failures stored as "nobody": **MOSTLY FIXED**. Refused pages, failing video lists and prose from the naming models give "busy" and store nothing (simulated). See 2.
- C. Storage ceiling: **FIXED** in code: 2 GB in total, checked on updates.
- D. Damage, copy out of reach, second reload: **FIXED**. Seen: everything came back.
- E. Channels without Shorts: **FIXED** in code.
- Refused save still says "Kept": **NOT FIXED**. Seen with a forced 413. Rare, MINOR.
- Owner blind: **PARTLY**. Counters exist; I found no alert.
- Terms still omit /feeds: MINOR.

Still sound (seen): two devices share lessons; a deleted copy stays deleted everywhere.

**2. Remaining and new, ranked**

1. **MAJOR for a campaign: one IPv6 connection can use up everybody's new interests.** The limit counts full addresses, and one home connection has billions. Simulated: 650 addresses from one /64 used all 600; the next stranger got "busy". Honest success does it too: in the outsider test 46 of 67 interests were unlisted, so about 870 different typed interests fill a day. Fix: count IPv6 by /64 (`src/keep.ts` too).
2. **MINOR: half an answer is kept as a whole one.** Simulated: one judging group fails and the other says "not about this": stored as "nobody" for an hour. A fast model naming one channel, or none, ends the wait 1.5 s later and that is stored. Fix: treat a failed group or empty first list as unfinished.
3. **MINOR: long worst case.** Simulated: 20 s if judging hangs, 36 s if all models hang; the page promises 20. Fix: judging limit of 8 s.

The optional YouTube key was only simulated; when refused, it falls back properly.

**3.** VERDICT: APPROVE WITH LIMITS
SCORE: 8/10
CONFIDENCE: 74% that feeds survive, deletion holds and sources stay up.

- **Small first group (about 100): YES.** Someone reads `interest_*` and `source_failed:*` that day.
- **Paid campaign: NOT YET.** First fix 1, add an alert on `interest_capped`, `interest_failed` and `source_failed:*`.

Not higher: I cannot clear whether YouTube permits machine reading of its pages. Only visitors can show new-phrase volume, YouTube's tolerance, and storage loss in in-app browsers.

**4. Smallest change for a point:** the /64 limit plus one alert.

Left behind: one encrypted test copy in production (its link is lost), and my visits in the step counters.
