# Platform, privacy, durability, abuse, cost: approval review 2

Simulated = real server modules, fake upstreams.

**1. Round 1 defects**

1. BLOCKER, second device erases lessons: **FIXED**. Seen: both kept the lesson, credibility 100 and "moon"; teaching apart kept both lessons.
2. Deletion undone: **FIXED**. Seen: link stays dead after More on the laptop.
3. Damaged storage: **PARTLY**. Seen: feeds return on reload. Left: D.
4. Outage as "caught up": **FIXED**, except a one-channel feed answering 404.
5. Owner blind: **PARTLY**. Failures are counted by name; I found nothing that reads them or alerts.
6. One script stops new interests: **PARTLY**. Honest wording now; see A, B.
7. Database filling: **PARTLY**. New copies stop at 200 MB a day; see C.
8. Phrases in logs: **FIXED** by disclosure.
9. Large copies refused silently: **NOT FIXED**. Limit now 400 KB; after a refusal the wall still says "Kept" (seen).
10. Cut link: **FIXED**. 11. Privacy page: **FIXED**; terms still omit /feeds. 12. Fake prompt lines: **FIXED** in code.

**2. Remaining and new, ranked**

- **A. MAJOR: 300 new phrases a day, for everybody.** Simulated: once they are used, the next stranger gets "busy". One address at the allowed 20 a minute needs 15 minutes. So do honest visitors: 3% of 10,000. Fix: about 15 a day per address, and a higher total.
- **B. MAJOR: some failures are stored as "nobody" for a day.** Simulated: video list answers 429 or 500; channel page answers 403 or a consent wall; either model answers prose. Seen in production: "falconry" found nobody, "birds of prey training" found one (cause unknown). Fix: only 404 means "no such channel"; unreadable model output is a failure.
- **C. MAJOR: updates skip the storage ceiling.** Simulated: 1,500 tiny copies grew to 600 MB. The daily 5,000 allow 2 GB, in the members' database. One address used the new-copy allowance in 26 minutes. Fix: a total ceiling checked on updates; a separate database.
- **D. MINOR:** damage, copy out of reach, second reload: the online copy ended with only the new feed (seen). Fix: store the damaged flag.
- **E. MINOR:** four channels without Shorts count as a Shorts outage (simulated).

**3.** VERDICT: APPROVE WITH LIMITS
SCORE: 7/10
CONFIDENCE: 62% that feeds survive, deletion holds and sources stay up under an ad.

Limits: small first spend; `interest_*` and `source_failed:*` counters read daily; A and B fixed before spend grows, C before links are promoted. Not higher: A needs no attacker, only success, and whether machine reading of YouTube pages is allowed is a risk I cannot clear. Only visitors can show new-phrase volume, YouTube's tolerance and in-app storage loss.

**4. Smallest change for a point:** A and B together.
