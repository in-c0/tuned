# Sixteen sentences nobody tuned for (2027-01-01, production a674a79)

Written by a session that saw nothing of Tuned. First ten of each system, shuffled and unnamed, judged by two sessions that built nothing, from title, maker, year,
length, views and description. Nobody watched a video.

| mean of both judges | new | before (2914b33) | YouTube's search, same sentence |
|---|---|---|---|
| truly suits the wish, of ten | **6.9** | 2.4 | 0.9 |
| would annoy the person | **2.1** | 5.0 | 2.9 |
| how glad they would be, 0 to 10 | **7.6** | 2.8 | 1.3 |
| new one better / same / worse (32 verdicts) | | 30 / 0 / 2 | 30 / 0 / 2 |

Both judges agree within one point on every new list. Where YouTube's search did give ten (6 of 16): new 7.3, before 3.6, search 2.9.

Read with care: YouTube's search is not made for sentences and gave 0 to 5 results for ten of them, so that column flatters us. The fair opponent is the few words
a person would type instead (`compare=short`), next. YouTube's own recommendations are not in here at all.

Lost: "funny but true stories about failed expeditions and bad maps, for falling asleep" (3 against 5.5): only two makers found, mostly off. Weak: wet-climate allotment
for somebody with 20 years of it (5), industrial design for a professional (6, student sketching got in). Both judges: machine-made summaries and self-promotion slip through.

## Tried after it and dropped (2027-01-02)

The weak cases (a professional, a grower of twenty years, falling asleep, humour) looked like one fault: nothing in the reading of a sentence holds who it is for.
On ten new sentences of that kind a "who" field was added to the reading and the searches were told to fit it. The field was filled correctly, and the searches came out
nearly the same as without it in nine of ten: the model was already using it. So the fault is later, in what is judged or in what exists, and the field was not added.

## Correction (2027-01-02): the YouTube arm was handicapped by our own code

The comparison list asked YouTube's API for 20 results and then dropped everything under three minutes, the rule Tuned uses for its own feeds. Some searches came back
empty that fill a page on YouTube itself (checked on the signed-out results page for "railway signal box lever frame interlocking": six ordinary videos on the first screen,
ours had none). So the 1.3 for "YouTube, same sentence" is too low and must not be quoted. The comparison with the previous Tuned (7.6 against 2.8) is not affected.
The list is now 50 results with one minute as the limit; bench-2 uses it.

