# Launch approval 1: recommender systems and user control (recsys)

31 Dec 2026, :8802. I ranked 6 starters and 25 typed interests in Node on live items, and used Bouldering by hand at both sizes (no page errors). I alone judged relevance. Evidence: `/tmp/approve-recsys/`.

## 1. Earlier findings

| Finding | Now | Seen |
|---|---|---|
| B1 Not here kills the subject | **FIXED**, one leftover (D3) | Items with a search word after 3 rejections: Tennis 10→10, Quantum 10→10, Bouldering 4→3 |
| B2 Typed interest has no video | **FIXED if listed** | 11 of 11 exact matches got 115 to 216 videos; unlisted ones need the AI step, off here |
| M3 Short words not blocked | **FIXED** | "AI" cuts AI engineering from 213 to 108 items |
| M4 Off-topic results | **FIXED for searched sources** | Chosen channels still drift (D2) |
| M5 Dials do nothing to videos | **PARTLY** | All five act; two ends miss their label (D1, D2) |
| M6 Korean finds nothing | **PARTLY** | 한국 도자기: 121 items, but all four channels are English |

**On topic in the top 10**
- Starters: Quantum 7, Longevity 10, AI engineering 8, Interior 8, Tennis 10, Filmmaking 8. Mean 8.5 (was 8.7).
- Typed, listed: carburetors 6, bouldering 8, sourdough 10, jazz piano 8, F1 10, chess openings 3 (all 10 are chess), fountain pens 10, film photography 10, Korean cooking 8, AI 10, dog training 8. Mean 8.3.

**Dials, videos only, 0 to 100.** Items replaced of 10, mean (lowest): credibility 6.8 (3), new 9.9 (9), challenge 8.2 (4), unexpected 6.8 (4), entertainment 8.6 (4).

**Do the ends fit their labels?** Read for five feeds. New: yes. Entertainment and challenge: mostly. Credibility 100: Quantum yes, Tennis no. Unexpected 0: no.

**One tap** (starters), beyond the item itself: More changes 0.5 to 1.4 of 10, Not here 0.4 to 1.0. Safe.

## 2. New defects

**D1. MAJOR: the reason line says untrue things.** At credibility 100, Bouldering shows "RAINBOLT Challenged me to reach Impossible Coordinates" because "it leans on evidence". Tennis leads with "TOP 100 SHOTS" for the same reason. Of 216 such labels, 117 sit on items the app itself rates below 0.75, and 51 below 0.6. Cause: `says()` in `rank.js` uses rank within the feed.
**Fix:** also require the item's own trait to be at least 0.75 (at most 0.4 for low ends).

**D2. MAJOR: "Stay on topic" does not.** The dial only adds randomness. Chess openings has 4 titles with both words by default and 2 at "Stay on topic", led by championship news.
**Fix:** in `score()`, change `hit * 1.4` to `hit * (1.4 + 1.6 * (1 - d.odd / 100))`. Simulated at default dials: chess openings 4→7, carburetors 6→8, jazz piano 6→9, AI engineering 4→8, no feed worse.

**D3. MINOR: word variants escape protection.** Rejecting three beekeeping titles in "bee keeping" teaches "− beekeeping"; such titles fall 3→0.
**Fix:** in `learn()`, skip words sharing a stem with the interest, joined words included.

## 3. Verdict

VERDICT: APPROVE WITH LIMITS
SCORE: 7/10
CONFIDENCE: 65%

**Limits:** ship D1 and D2 before the ad, and confirm in production that unlisted interests get fitting channels. With AI off, "drawing manga" falls back to anime commentary and "longboarding" to street skating.

**My metrics:** dial movement passes; on-topic passes on average but misses its floor of 6 (chess openings).

**Why not higher:** one judge read titles only, and unlisted interests are unmeasured. Only real visitors can show whether More outnumbers Not here, whether anyone opens Algorithm, and whether they return to a corrected feed.

## 4. Smallest change worth a point

D2's one-line change, with D1's threshold in the same commit.
