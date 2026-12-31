# Market approval, round 1

Tested 2026-12-31: 14 typed interests at 390x844, restored at 1280x800. Evidence: `/tmp/approve-market/`.

## 1. Earlier findings

| Finding | Now |
|---|---|
| BLOCKER: typed interest gets no videos | **PARTLY.** All 14 showed 12 to 18 videos on the first page. Of 40 further phrases, 11 got no channels (bonsai, saxophone, Minecraft, ADHD). The AI step is off here, so production is unjudged |
| BLOCKER for the ad: channel claim | **OPEN in the ad.** "Capped" needs "two channels a year per phone number" |
| MAJOR: share link reveals viewing | **FIXED.** Holds settings only, nothing learned |
| MAJOR: cannot restore | **FIXED.** The private link restored all 14 feeds and the learned words in a second browser. File buttons untested |
| MAJOR: fixed channel lists | **NOT FIXED.** 4 to 8 makers per feed. Across 15 phrases, the median was 3 new videos in 7 days (holiday week); sourdough and urban sketching had 0 |

**The ad's promise**

| Line | Kept? |
|---|---|
| Hundreds of passions | Yes: a wall of 120 (copied) feeds loaded in 0.4 s |
| One video ruins the algorithm | Yes: five plays in Sim racing taught it nothing (its remaining cards reshuffled slightly) and left the other 13 feeds unchanged |
| Own feed, own algorithm | Yes: More and Not here in Fly fishing changed only Fly fishing; dials reordered Mechanical keyboards |
| Never switch accounts again | **No.** No subscriptions import, no video discovery beyond each feed's channels |

**Rivals still do better** (not rechecked): Custom Feeds searches all of YouTube, inside YouTube itself. PocketTube starts from existing subscriptions. Tuned wins on isolation, feed count, podcasts and papers.

## 2. New defects

1. **MAJOR. Near matches pass as the real thing.** "Sourdough baking" opens on spinach dip, then orange cake, though "sourdough" has its own list. "PC building" returns architecture channels; "disc golf" returns golf. The visitor is not told. In production this appears when the AI fails, finds under four, or passes its daily cap. Fix: in `lookup()` (`src/catalog.ts:1208`), prefer the more specific interest; label near matches "closest we have", with the channel box.
2. **MAJOR. The launch metrics cannot be read.** Returns count only at 0.75 to 2 days and 6 to 9 days, so a day 3 return is lost. Nothing counts typed interests that got no videos. Fix: add nameless `feeds_back_week`, `feeds_filled` and `feeds_empty`.
3. **MINOR. "Channel name or link" accepts only handles.** "Herons Bonsai" and "Kitboga" fail; "Ryan Neil", the bonsai artist, adds "The Ryan Chronicles". Fix: ask for a link or @handle.
4. **MINOR.** "It changes only when you say so" is inexact: untouched top items sink on later days (`rank.js`, `ignored`; read in code). Fix: say so.

## 3. Verdict

VERDICT: APPROVE WITH LIMITS
SCORE: 6/10
CONFIDENCE: 35% that my field's metrics are met: 80% of typed interests filled, 20% return within 7 days, 3% wanting paid sync.

Limits, all before paid traffic:
- In production, 50 unseen interests scored by someone who did not build it; at least 40 show 8+ relevant videos within 10 seconds.
- Defects 1 and 2 fixed.
- The ad drops "never switch accounts again" for "stop making accounts just to keep interests apart", and words the channel limit per phone number.

Why not higher: three new videos a week give little reason to return, and US viewers have a free rival.

Only real visitors can show whether they return or pay. Nobody has been asked to pay yet.

## 4. Smallest change worth a point

Fix near matches and label them.
