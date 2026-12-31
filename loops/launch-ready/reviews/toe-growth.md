# Growth: activation and retention

## 1. Method
The goal behind the goal: a stranger gets one feed they would rather open tomorrow than YouTube.

- **Test the promise with the visitor's own interest.** The ad says "hundreds of things you're passionate about", so starters only prove the demo. I would give 10 strangers a phone, have each type 3 interests, and time how long until they start something by choice.
- **Ask who would miss it.** Superhuman surveyed people who had used the product at least twice in two weeks, using Ellis's 40% "very disappointed" line; about 40 answers gives a direction ([First Round](https://review.firstround.com/how-superhuman-built-an-engine-to-find-product-market-fit)).

Results are good when typed interests perform about as well as starters.

## 2. Missing field
**In-app browser and storage durability.** Strangers will often open the ad's link inside TikTok, Instagram or YouTube. Feeds saved there may not exist in their normal browser. Safari can also erase script-written storage after seven days of Safari use without interaction on the site ([Didomi](https://docs.didomi.io/releases-and-announcements/announcements/apple-implements-7-day-cap-on-script-writable-storage.md)). Not tested here; it needs real phones.

## 3. Findings
**What I did.** At 390x844 I typed 8 interests: sourdough baking, fountain pens, trail running, mechanical watches, K-drama, jazz piano, chess endgames, bonsai. I then added Pottery, taught it, and moved the saved timestamps back 26 hours. I repeated typing and teaching at 1280x800. Screenshots are in `/tmp/toe-growth/`.

Typed feeds filled in 0.9-1.4 s (local server).

1. **BLOCKER: a typed interest contains no video.** All 8 feeds had 0 videos in the first 18 items. Sourdough opens on "ochratoxin A levels in sourdough flat bread"; K-drama on "Reconceptualising the Genres of K-Drama"; Bonsai mixes in a language model and a voxel engine. With stand-in podcast results, three feeds became half podcasts, still no video. Watch says "Nothing left here", although nothing was ever there. (`05-0-Sourdough_baking.png`, `32-watch-empty.png`; `feeds.js:177` sets `channels: []`; without an API key the server reads only listed channels, `discover.ts` `youtube()`.)
   Fix: on creation, have Workers AI propose channels, keep only those that resolve and whose recent titles match the phrase, and cache them by phrase. Turn papers off by default for typed interests. If no channel survives, ask for one on the feed itself.

2. **BLOCKER: the wall says "Nothing new yet" after one glance.** I looked at Quantum physics for seconds; its tile went from "155 waiting" to "Nothing new yet". After typing 8 interests, all 8 tiles said it. On day 2, 4 of the 8 still did. "New" means published since the last open, so everything unseen is ignored. (`06-wall.png`, `20-day2-wall.png`; `feeds.js:73-75`, `117`.)
   Fix: count unhandled items: "3 new, 152 waiting".

3. **MAJOR: typing your own interest discards your picks.** I tapped two starters, then "Something else", and typed Sourdough. Only Sourdough was saved. Desktop too. (`feeds.js:97`, `173`.)
   Fix: save the picks when the typed feed is created.

4. **MAJOR: the way to type an interest is hidden.** On the first screen "Something else" sits about 1,500 px down, past every starter. (`01-welcome.png`.)
   Fix: put the text field above the tiles.

5. **MAJOR: a played video vanishes, with no history.** I played one, reloaded, and could not find it anywhere. The owner's words include "own history". (`42-play-390.png`; `feeds.js:235`.)
   Fix: keep played items in a "Watched" list per feed, stored locally.

6. **MAJOR: teaching shows no result.** "More" changes the button to "Got it"; the order did not move until I reloaded. After a reload it worked: more from that maker rose. The one moment that proves "your algorithm" is invisible. (`08-more.png`; `feeds.js:239`.)
   Fix: re-rank the cards below the one tapped, and say what changed.

7. **MINOR: day 2 opens much like day 1.** With the clock 26 hours ahead, 6-7 of the top 10 were unchanged in the three feeds I checked. Sources were unchanged, so real life will be fresher.
   Fix: lower items already shown twice and ignored.

8. **MINOR: a false reason.** Untouched Pottery cards say "you turned Entertainment up". I had not. (`rank.js:63-66`.)
   Fix: "Entertainment is set high".

## 4. Target metrics
Benchmarks: Amplitude's [published figures](https://amplitude.com/benchmarks/media.md), which cover all industries, not media alone.

| Metric | Threshold | Source |
|---|---|---|
| Typed-interest activation: new browsers that type an interest and play or open an item in that visit | 40%, and at least 80% of the starter rate | My judgement; no benchmark found |
| Day 1 return | 11% good; under 4.3% stop the ad | Amplitude 75th percentile and median |
| Day 7 return | 5.6% good; under 2% stop | Same |

**Measuring privately.** The browser already knows when its first feed was made. It can send a bare event name once each (`first_visit`, `typed_feed`, `typed_open`, `starter_open`, `day1`, `day7`) to the existing daily counters: no ID, interest or title. Divide each by the matching day's first visits. Today only `feeds_view` and discovery requests are counted, so none of these can be answered. Lost storage will make return look lower than it is.

## 5. Cut
- "Surprise me" and "Follow people's feeds" on a first visit: both lead away from the promise.
- Do not build streaks, badges or push notifications. The honest reason to return is a good new item.

## 6. Verdict
**NOT READY. 4/10.** Starters would score about 7; the ad promises the other path.

Biggest single gain: real, relevant videos in the first screen of any interest a stranger types.
