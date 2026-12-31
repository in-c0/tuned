# Launch approval 2: recommender systems and user control (recsys)

31 Dec 2026, :8802. I ranked 36 interests in Node on live items, used Bouldering by hand at both sizes (no page errors), and made 14 production lookups. I alone judged relevance. Evidence: `/tmp/approve-recsys-2/`.

## 1. Round 1 defects

| Defect | Now | Seen |
|---|---|---|
| D1 Untrue reasons | **FIXED** | "Leans on evidence" on items rated under 0.7: 0 of 77. About 12 still read oddly because of the ratings |
| D2 Stay on topic | **FIXED** | Chess openings, default: 7 of 10 (was 3) |
| D3 Word variants | **PARTLY** | "Bee keeping" still learns "− beekeeper" |
| M5 Dial ends | **PARTLY** | See N4 |
| M6 Korean | **PARTLY** | See N2 |

- **On topic, top 10:** starters 8.7 (was 8.5), 11 listed interests 9.1 (was 8.3), lowest 7.
- **Dials, videos only, 0 to 100:** 5.8 to 9.6 of 10 replaced on average.

## 2. New defects

**N1. MAJOR: some common interests get almost no channels, for good.** In production, "history of Rome" and "UX" got one channel each, "fly tying" two. Rome's channel also posts Warhammer videos. Rebuilt here, its top 10 is five videos, three not about Rome, and five academic papers. `channelsFor` stores any non-empty answer without expiry.
**Fix:** let answers under four channels expire after a day, as empty ones do.

**N2. MAJOR for Korean visitors: Korean interests get English channels.** In production, 한국 도자기 came back `busy` twice, with four English pottery channels. `equip()` saves them, so that feed never asks again.
**Fix:** when `by` is `busy`, use the channels for this visit without saving them.

**N3. MINOR: 10 of 360 cards give no reason,** including Bouldering's sixth.
**Fix:** in `score()`, name the channel when `why` is empty.

**N4. MINOR: Tennis at "Evidence first" shows more Tennis TV clips (5 of 10) than at the middle (3).** Tennis TV is rated 6 for credibility, the coaches 5.
**Fix:** rate it 3. Simulated: 2.

## 3. Verdict

VERDICT: APPROVE WITH LIMITS
SCORE: 8/10
CONFIDENCE: 72%

**Limits:** until N1 and N2 ship, the ad should show listed interests and not target Korean speakers.

**My metrics:** both pass for starters and listed interests: every dial moves the feed, and none falls below 6 on topic. Unlisted ones vary: longboarding and fly tying were good, Rome weak.

**Why not higher:** 12 production phrases are few; 3 got under four channels and one failed. Only visitors can show what they type, whether More outnumbers Not here, and whether they return.

## 4. Smallest change worth a point

N1's expiry, with N2's "do not save when busy".
