# Platform, privacy, durability, abuse, cost: approval review 1

**1. Earlier report:** none for this seat.

**2. Defects.** Seen = running build. Simulated = real server modules, fake upstreams. Known = from memory, unchecked.

1. **BLOCKER: opening a feed on a second device erases what the first taught it.** Seen: two devices share a link, laptop wall left open. On the phone: More, credibility 100, never "moon". On the laptop, only open Space. Both end with no learned words, credibility 70, no never-words. Opening writes `last` through `edit()`, which bumps `u` (feeds.js:175, store.js:97), so the stale copy wins the merge whole. Fix: bump `u` only for steering and settings; always merge `last`, `shown`, `done`, `log`.
2. **MAJOR: "Delete the online copy" does not hold.** Seen: deleted on the phone, link dead; one More on the laptop and the same link worked again. After a 404 `doPush` recreates it at rev 0 (store.js:155). This breaks the privacy page's promise and the only remedy for a leaked link. Fix: server tombstone, answer 410, that device stops keeping.
3. **MAJOR: damaged storage destroys the good backup.** Seen: feeds cut short, keep key intact; reload shows the first-visit screen, and adding Tennis left the online copy holding only Tennis. `sync()` skips because the rev matches (store.js:163). Fix: after a failed parse or dropped feed, restore before any push.
4. **MAJOR: a YouTube outage can look like "all caught up".** Simulated: every lane 404 returns `ok:true, n:0`; the rule caches 404 for 24 h (discover.ts:110). Fix: all-404 is a failure; cache 404 for minutes.
5. **MAJOR: the owner sees nothing when a source breaks.** Failed sources are neither counted nor logged; cap reached, model down and nobody found all return `by:"none"`. Fix: a counter for each, checked by the existing cron.
6. **MAJOR: one script can switch off new interests for everybody.** Simulated: 650 junk phrases used the day's 600 lookups; the next phrase got nothing, and the page would say "We found nobody". A lookup during a YouTube 429 was stored as empty for a day. Fix: per-address limit, never store failures, honest wording.
7. **MAJOR: strangers can fill the main database.** Simulated: 300 copies of 700 KB from one client accepted. The daily limit allows 3.5 GB, in the members' database. Known: D1 stops at 10 GB, 500 MB on the free plan. Fix: per-address limit, total ceiling, separate database.
8. **MAJOR: phrases reach request logs.** wrangler.jsonc samples every request and phrases sit in the URL. Known: such logs carry request metadata. The privacy page says phrases are kept "without anything about who asked". Fix: invocation logs off, or disclose.
9. MINOR: copies over 700 KB are refused silently.
10. MINOR: a link missing two characters says it "no longer holds any feeds".
11. MINOR: privacy page still dated 29 July; terms omit /feeds.
12. MINOR: channel titles can add fake lines to the model prompt (simulated).

**Sound:** random 128-bit key, AES-GCM, key never sent. The server learns id, size, dates.

**Cost, 10,000 visitors:** about 7 Worker requests each (seen), so 70,000, with similar counter writes. Known: free-plan ceilings are 100,000 each; plan unconfirmed. Model spend: about US$2 a day at most (estimate). GitHub's anonymous search limit likely bites first. Machine reading of YouTube pages is a terms risk I cannot clear.

**3.** VERDICT: REJECT
SCORE: 5/10
CONFIDENCE: 35% that feeds survive, deletion holds and sources stay up under an ad. Not higher: 1 and 2 need only ordinary use. Only visitors can show novel-phrase volume, YouTube's tolerance and in-app storage loss.

**4. Smallest change for a point:** defect 1, then 2.
