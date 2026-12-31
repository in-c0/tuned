# Growth

Walked at 390x844 and 1280x800, with Instagram, TikTok, Google app and Safari user agents. Days 2 and 8 were made by shifting saved timestamps; sources did not age. Agents only imitate in-app browsers. 15 interests typed. Screenshots: `/tmp/approve-growth/`.

## 1. Earlier findings
1. **BLOCKER, typed interest has no video: PARTLY.** 12 of 15 opened with 15-18 videos in the first 18 cards, in 0.9-2.0 s. Bonsai, K-drama and sneakers had none and asked for a channel. That is the unlisted path, whose AI step is off here, so unproven.
2. **BLOCKER, "Nothing new yet": FIXED.** Tiles read "202 waiting" after a visit and "4 new" on day 8.
3. **MAJOR, typing discards picks: FIXED.** Tennis, Pottery and a typed interest were all saved.
4. **MAJOR, typing hidden: FIXED.** The field sits above the tiles.
5. **MAJOR, played video vanishes: FIXED.** It is under Seen, with Put back.
6. **MAJOR, teaching shows nothing: FIXED.** "More like it. 2 moved up below."

Day 2 repeats 2-5 of the first 10 (was 6-7); the false Entertainment reason is gone.

## 2. New defects
1. **MAJOR: a one-interest visitor is never told the feed may be lost.** Instagram agent, type one interest, Start: the feed opens directly. Before and after More and Play, nothing mentions keeping it. The good warning ("Instagram's built-in browser, which may forget them") exists only on the wall, after "← All". (`ig-1.png`, `ig-2wall.png`; `feeds.js` `wall()`.)
   Fix: show that same line once in the feed, after the first play or More.
2. **MAJOR: the main activation metric cannot be read.** `feeds_played` does not say whether the feed was typed or a starter, so "typed at least 80% of starters" is unanswerable.
   Fix: send `feeds_typed_played` as well, once per browser.
3. **MINOR: near matches drift.** "Sourdough baking" opens on a Sorted Food marathon; 1 of its first 5 titles is about sourdough. Fly fishing shows bass swimbaits third.
   Fix: for near matches, put titles containing the typed word first.
4. **MINOR: a failed lookup is reported as fact.** With the channel lookup forced to 500, the page says "We found nobody who makes videos about it". (`fail-ch.png`.)
   Fix: "We could not look just now", with Try again.
5. **MINOR: "new" is not always findable.** On day 8 the Houseplants tile said "2 new"; neither was in the first 18 cards.
   Fix: mark new cards and lift one near the top.
6. **MINOR: returns are undercounted.** Day 1 and day 7 are checked only at page load; a tab left open and resumed sent nothing.
   Fix: check on `visibilitychange` too.

The private link worked: made under the Instagram agent, it restored the feed and its history in a separate Safari-agent browser.

## 3. Verdict
VERDICT: APPROVE WITH LIMITS
SCORE: 7/10
CONFIDENCE: 35%

Limits: fix defects 1 and 2 first; confirm the AI step in production on at least 20 unlisted interests; then a small capped test, not a full launch. Stop the ad if day 1 return is under 4.3%.

Why not higher: the first visit is now good, but return is unproven and nothing brings anyone back except memory or a saved link.

**Only real visitors can show:** what share type rather than tap; whether typed feeds get played as often; day 1 and day 7 return; whether in-app browsers keep storage and allow copying; whether YouTube plays there. Playback was not verified: the player stayed black here.

## 4. Smallest change worth a point
Put the existing "Get your own link" line inside the feed after the first play or More, naming the in-app browser.
