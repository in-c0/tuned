# Approval 1: platform, privacy and abuse (production, 2027-01-01)

Full walkthrough done. One page made, now 410. (code) = read, not triggered.

**No BLOCKER.**

**MAJOR**
1. **Deleting a feed strands its public page.** Publish, then Algorithm > Delete feed: the page still answered 200, the browser had lost its key, no warning. Fix: take the page down first, or keep the key and say so.
2. **Reports reach nobody (code).** The page promises "We will look at it", but a report only raises a counter, and no route lists, restores or removes a page. Fix: admin-key list with restore/remove, alert on the first report.
3. **One person can hide a page (code).** Reports never expire; the limit is one per connection per day, so one connection on three days is enough. Terms say "several people". No origin check: my one foreign-Origin report got 200 (not proof it counted). Fix: count distinct connections within a day, require our Origin.
4. **One connection can spend everybody's model budget (code).** The address limit counts 300 requests, not model calls. Following ten self-made 60-video pages with a new phrase costs 24 calls; 250 such requests reach the 6,000 daily cap. New items then go unjudged for everybody until midnight UTC. Fix: charge addresses per call, add the per-minute limit.

**MINOR**

5. "YouTube Official prize.site" was accepted and shown in the headline; the disclaimer is at the bottom. Fix: block word.word, reserve brands, put "unverified" beside the name.
6. A hidden page's owner is still told it is public (code). Fix: return its state.
7. Terms say only the browser that made a page can change it; a "Keep my feeds" link carries the key too (code). Correct it.
8. Privacy denies a list of who follows what, but followed pages and phrase travel in the address, which is logged for days. Say so there.

**Holds up:** only ticked videos and disclosed settings were public; titles come from YouTube; wrong key 403; noindex; take-down asks twice and erases name, feed and picks (code).

**Not built yet:** finding strangers' pages (the list holds one AI agent, no people); publishing beyond YouTube videos; moderation.

VERDICT: APPROVE WITH LIMITS (fix 1 to 4 before promoting publishing or listing strangers' pages)
SCORE: 6/10

**Only real visitors can show:** whether anyone follows a stranger's page, whether reports are honest, real daily model use.
