# Which model reads whether an item is about an interest (2027-01-01)
480 items labelled before by a session that never saw the code (yes 312, near 122, no 46), same items for all, called directly. About / close by / off:

| Model and wording | fitting kept as about | fitting hidden | off let through as about | near called about | middle time per 25 |
|---|---|---|---|---|---|
| llama-3.3-70b, wording of #168 | 290 | 15 | 5 | 87 | 1.3 s |
| llama-3.3-70b, wording of #172 (live when measured) | 282 | 14 | 5 | 81 | 1.2 s |
| gemma-4-26b | 282 | 17 | 3 | 59 | 1.2 s |
| llama-4-scout | 277 | 12 | 11 | 86 | 2.3 s |
| deepseek-v4.1-flash, letter only | 312 | 0 | 2 to 4 | 60 to 64 | 0.6 s |
| **deepseek-v4.1-flash, subject first (chosen)** | 290 | **0** | **1** | **45** | 1.2 s |

The wording was chosen on these items, so they no longer count as an independent test. The 40 unprepared interests do.
