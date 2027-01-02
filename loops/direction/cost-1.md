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
