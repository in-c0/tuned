# Launch approval 3, final: recommender systems and user control (recsys)

1 Jan 2027, production, fresh profiles, both sizes, no page errors. I also ranked 36 feeds in Node on live items. I alone judged relevance. Evidence: `/tmp/approve3-recsys/`.

## 1. Round 2 defects

| Defect | Now | Seen |
|---|---|---|
| N1 Thin answers kept for good | **PARTLY** | Rome, UX and fly tying now get 5-7 channels. The server asks again after a day; the visitor's feed does not (F1) |
| N2 Korean gets English channels | **PARTLY** | "Busy" answers are asked again (simulated). 낚시: 9 of 10 Korean. 한국 도자기: 4 of 5 channels English, saved (F1) |
| N3 No reason given | **FIXED** | 0 of 3,600 |
| N4 Tennis TV at "Evidence first" | **FIXED** | 1 of 10 |
| D3 "Bee keeping" | **FIXED** | Six rejections later: 9 of 10 on bees |
| M5 Dial ends | **FIXED** | 0 to 100 replaces 5.4 to 9.5 of 10 on average |

Taps, dials and returning worked.

**On topic, top 10:** starters and listed interests about 9.3, lowest 7.

## 2. New defects

**F1. MAJOR for Korean visitors, MINOR otherwise: a feed that starts thin stays thin.** I opened 한국 도자기 and letterpress printing, moved the stored clock two days and reopened: no new lookup. 한국 도자기 has one Korean video in its top 10.
**Fix:** `channelsFor` returns `thin: true` when it found under four itself; `equip()` treats that as a loan but still sets `asked`.

**F2. MAJOR for paid traffic: some two-idea interests get the neighbourhood, not the topic.** "Roman concrete" has 1 video about it among 176; the top 10 mixes patio slabs and Roman poets. "Tide pool ecology" has none in its top 10. The page does not say so.
**Fix:** when under three videos match the whole phrase, say "Few videos about exactly this; these are close". The real cure is the owner's YouTube search key.

**F3. MINOR:** learned words include "specy", "like" and "during".
**Fix:** show the original word; extend `NOISE`.

## 3. Verdict

VERDICT: APPROVE WITH LIMITS
SCORE: 8/10
CONFIDENCE: 74%

**Small first group (about 100)? YES,** in English, leading with listed interests.

**Paid campaign? NO, not yet.** In the hold-out 70% of unlisted interests got eight relevant videos (target 80%), and new phrases take 10-11 s. Start once F1 and F2 ship and 80% of the first group's typed interests reach four channels.

**Why not higher:** unlisted interests range from 10 of 10 (fly tying) to none. Only visitors can show what they type, whether More outnumbers Not here, and whether they return.

## 4. Smallest change worth a point

F1's `thin` flag and F2's sentence.
