# What a new sentence costs, and the first cut (2027-01-03)

Every model call has to come out of the day's free allowance (#188; the owner: "dont make it cost me money"). Tuned's share is 8,000 neurons a day.

**Before.** All of some 200 to 400 videos found for a sentence were read by a model, 25 at a time. From the price list in `src/allowance.ts` and the length of the question
I estimate 95 neurons for 25, so 800 to 1,500 for a sentence: six to ten new sentences a day for everybody together. Estimated, not read from a bill.

**The question.** Can the ones worth reading be chosen without a model? Checked on five sentences whose items had all or mostly been read already, so this cost nothing.
Score: how many words of the wish are in the title, 0.4 for the first words, plus the mean of the same maker's others. "Good" is a verdict of fits with 7 or more.

| sentence | read | good | good among the first 50 | by chance |
|---|---|---|---|---|
| small apartments by architects | 202 | 41 | 26 | 10 |
| topological order, graduate level | 415 | 70 | 42 | 8 |
| classical music at 52 | 366 | 62 | 17 | 8 |
| silent restoration | 253 | 192 | 41 | 38 |
| why abyssal creatures grow large | 189 | 18 | 6 | 5 |

So 50 are read first. When 25 fit, only what came out this week is read after that, 25 at most. Otherwise the next 50 are read at the next look.
What was not read is left out for a sentence once 12 fit.

**What it gives up.** Variety: in the small-apartments list two makers instead of three, in the classical one 9 of 15. The last sentence gets little. The five were not chosen at random and the
rule was made on them.

**Not yet known.** What a sentence really costs now, and whether fresh judges find the feeds as good as before. Both need model time and wait for the next day's allowance.

## With no model at all (2027-01-03)

Asked by the steering conversation: how much of this needs a model? `src/standard.ts` reads the sentence by rules, searches once in its own words and orders by words. The first 18 for the five
sentences above: 49 of 90 fitted and 9 were about something else, in an early version; the finished one put 28 fitting into 50 first places. Words chosen by a model did no better in ordering.

Then one fresh judge, not told how the lists were made, saw the first ten of each in random order. Value of ten: without a model **3.6**, with one **7.4**. The list read by a model was preferred all
five times, four of them clearly. What went wrong without it: a word is matched and its meaning is not ("silent" found a terminal called Silent 703, "submersible" the Titan wreck), and
conditions are missed: no commentary, apartments and not houses, somebody who explains first.

So a model is needed for what makes a wish particular, and not for plain subjects or for reading the sentence. Without it the page is usable and not good, and says so. It is what somebody gets
when the day's allowance is gone; before, a new sentence ended with "name one channel you like".

Limits: five sentences, the rule was made on them, one judge of the same model family, and the videos themselves had been found with searches a model wrote, so a real day without one is probably weaker.

## Small models (2027-01-03)

The comparison above was of two of our own methods and does not show that a large model is needed. Two small open models that Cloudflare also offers, run here on the same five sentences, with the sentence as it was written:

| order by | fitting in the first tens (of 50) | fitting in the first fifties (of 250) | estimated neurons for a sentence |
|---|---|---|---|
| words of a model's reading | 30 | 169 | 0 |
| bge-reranker-base | 39 | 167 | 9 to 23 |
| bge-m3 | 39 | 171 | 13 to 33 |

So a small model orders the top clearly better, for about a fiftieth of what is spent now, and is no better at choosing which fifty to read.

Both together, as built in `src/light.ts`, against what was live:

| | fitting in the first tens (of 50) | good | about something else |
|---|---|---|---|
| order alone, by words | 28 | 21 | 6 |
| order alone, two small models | 42 | 32 | 1 |
| as the page shows it, by words | 32 | 29 | 5 |
| as the page shows it, two small models | 40 | 31 | 2 |

The gain is in what is plainly off; the best ones are hardly more. They do not see a condition such as "no commentary", so the page goes on saying that it was found without reading. Used when the large model has no time left: 400 of the 8,000 are kept for it.

Limits: the same five sentences, the weight on the page was chosen on them, the verdicts are the large model's, whole-number versions of the models were run here and not Cloudflare's, and no judge has read the lists.
