# Recommender systems and user control: review

31 Dec 2026, http://localhost:8801/feeds. Evidence: `/tmp/toe-recsys/`. I alone judged relevance, from titles and sources.

## 1. Method

**Goal behind the goal:** a corrected feed gets better without losing its subject.

- **Judge a fixed set.** Freeze real items, mark each top 10 by hand, rerun on every ranking change.
- **Test controls by direction, not just movement.** [SteerEval](https://arxiv.org/html/2601.21105v1) ranks the same items before and after an edit and asks whether matching items moved the right way.
- **Compare with the incumbent.** [Mozilla](https://www.mozillafoundation.org/en/blog/mozilla-investigation-youtubes-dislike-button-other-user-controls-largely-fail-to-stop-unwanted-recommendations/) found YouTube's "Not interested" stopped 11% of unwanted recommendations and "Don't recommend channel" 43%.

Good means the top 10 stays on subject after corrections too.

## 2. Missing field

Multilingual search and text processing. Korean and Japanese go through rules written for English.

## 3. Findings

On a phone-size screen I added two starters, moved dials, blocked a word, rejected three items and typed new interests. I then measured the ranking in Node.

**On-topic items in the top 10**

| Starter | | Typed | |
|---|---|---|---|
| Quantum physics | 6 | carburetors | 7 |
| Human longevity | 10 | bouldering | 8 |
| AI engineering | 7 | sourdough | 10 |
| Interior design | 9 | jazz piano | 10 |
| Tennis | 10 | 한국 도자기 | 2 of 3 found |
| Filmmaking | 10 | | |

Starters average 8.7. The first four typed feeds average 8.8 on topic, but only about 5 in 10 would suit a hobbyist.

**Top 10 items replaced when a dial goes 0 to 100**

| Dial | Six starters | Typed (four English) | Videos only |
|---|---|---|---|
| Scientific credibility | 0 to 3 | 1 to 4 | **0** |
| Learning something new | 4 to 8 | 3 to 4 | 3 to 8 |
| Intellectual challenge | 1 to 3 | 1 to 4 | **0** |
| Unexpected discoveries | 4 to 8 | 4 to 6 | 5 to 8 |
| Entertainment | 1 to 5 | 1 to 3 | **0** |

**One tap** replaces 1.0 to 2.0 of 10 items for More and 1.1 to 2.9 for Not here (six starters). That size is right; several taps are the problem.

### BLOCKER 1. "Not here" teaches a feed to dislike its own subject
Rejecting the top three items cut items mentioning the search words from 8 to 1 (bouldering), 9 to 3 (quantum physics), 8 to 3 (music production) and 10 to 5 (space). In the app, three rejections in Tennis put "tenni" on the crossed-out list (`9.png`). Cause: `learn()` (`rank.js:30`) penalises every title word, including the interest's own.
**Fix:** skip the feed's search words in `learn()`. Simulated, the same feeds keep 4, 8, 8 and 9. Bouldering also needs MAJOR 4.

### BLOCKER 2. A typed interest has no videos
All five typed interests returned 0 videos; bouldering opens on a journal paper (`n10.png`). Cause: no YouTube key and `channels: []` (`feeds.js:177`).
**Fix:** add a YouTube key. Without one, have Workers AI propose channels, keep only those that resolve through `/api/discover/channel` and whose recent titles match, and let the person accept them.

### MAJOR 3. "Never show these words" silently ignores short words
"AI" in the AI engineering feed hid 0 of 150 items, though 62 titles contain it; the list did not change (`4.png`, `5.png`). `words()` (`rank.js:21`) drops anything under three characters: AI, 3D, F1, UX, 차, 陶芸. "AI engineering" is scored as "engineering".
**Fix:** keep two-character words, and single characters in Korean, Chinese and Japanese. For blocked words, match the typed text directly.

### MAJOR 4. Off-topic results are not filtered
Bouldering showed "Boulder Dash is Turing-complete" and a paper on impact craters.
**Fix:** for typed feeds, drop items from unchosen sources that contain none of the search words. This removed both in my test.

### MAJOR 5. Three dials do nothing to videos, and one is misnamed
Credibility, challenge and entertainment are fixed scores per format (`rank.js:11`), so every video gets the same value. In the app, Tennis kept the identical order at credibility 0 and 100. "Learning something new" is only recency: in quantum physics it moved median age from 583 to 12 days.
**Fix:** rename them to what they do: "More research", "Newer", "More in-depth formats", "More video". Hide any that cannot affect the feed.

### MAJOR 6. Korean finds almost nothing
"한국 도자기" found three items in total. Matching needs identical tokens, so 도자기를 does not match 도자기.
**Fix:** match by substring for these scripts, and warn when a feed finds fewer than ten items.

### MINOR 7. Learned data is untidy
- Chips read "tenni" and "matche". Store the original word for display.
- Hacker News items store "135 points, 70 comments" as the maker. Leave it blank.
- Tennis showed two livestreams with the same title in its top 10. Merge equal titles from one maker.

## 4. Target metrics

Thresholds are my judgement; I found no outside source for them.

1. **On-topic top 10:** at least 8 on average and no interest below 6, before and after three rejections. Measure offline on 20 fixed interests, including four non-English.
2. **Controls that work:** every visible dial replaces at least 3 of 10 items in the named direction, and every blocked word hides all matching titles. Automated test.
3. **More-to-Not-here ratio:** above 1 in week one. Count taps in total only, with no interest, item or visitor id.

## 5. Cut

- The three format dials, on video-only feeds.
- Embeddings or model reranking before launch.

## 6. Verdict

**NOT READY, 5/10.** Separate feeds, visible reasons and starter quality are sound. Correcting a feed can wreck it, and a typed interest has no video.

**Single change that raises it most:** stop `learn()` from penalising the interest's own words. Video for typed interests is the larger job and must also land before the ad.
