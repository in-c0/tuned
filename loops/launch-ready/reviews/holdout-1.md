# A stranger's interest, in production (2027-01-01)
One outside session invented 100 interests real adults would type, and 50 narrow hobbies, without seeing the product. The builder did not read them.
The first 45 and the first 22 unlisted narrow ones were typed into production (commit 34843ca). A second outside session scored the first 12 videos in the order the app shows them.

| | 8 or more relevant | 4-7 | 1-3 | 0 |
|---|---|---|---|---|
| people (45) | 38 (84%) | 3 | 3 | 1 |
| narrow (22) | 15 (68%) | 2 | 0 | 5 |

Of the first three videos shown, 2.6 (people) and 2.1 (narrow) were relevant on average. Five entries were not in English; two of them got mostly English videos.
Waiting time for an interest that is not on the list: median 16-19 s, 90th percentile 22 s, before the waiting was bounded; 9-20 s after that (5 lookups), most of it the judging step, which now runs in parallel. Listed interests answer at once.
Scored from titles and channel names by one judge; an earlier scoring in raw, unranked order gave 31 and 9.
The target written down beforehand (40 of 50 unlisted interests with 8 relevant videos within 10 s) was NOT met: of the 46 unlisted interests 32 (70%) had 8 relevant videos, and only the listed ones came within 10 s.

After the judging step was split (commit a0a049e, live): 10.2, 10.2 and 10.8 s for three unlisted phrases.
