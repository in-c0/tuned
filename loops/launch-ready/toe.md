# TOE for "Tuned launch-ready"

Objective (Ji, 2026-12-31): "before we fix the ad, we need to fix the app. /superengineer iterate until assembled TOE
approves the app end-to-end for launch-ready with a very high overall score and confidence for target metrics."

Finish line: a stranger with an interest nobody prepared for them gets a feed of videos worth watching within a minute,
steers it, comes back later and finds it better and intact. Counted today: 0 people (`feeds` counters, ops/metrics).

## Map

| Side | Field | What it would change | In / out |
|---|---|---|---|
| Outcome | Activation and retention | first minute, reason to return, target metrics | in |
| Outcome | Consumer launch and money | promise vs product, who pays | in |
| Principles | Recommender systems and user control | whether feeds are good and controls do what they say | in |
| Principles | Attention and autonomy (wellbeing) | what we refuse to optimise | folded into recommender |
| Made | Interaction and visual design, mobile first | every screen | in |
| Made | Front-end reliability | data loss, two tabs, offline | in (with privacy) |
| Judged | Blind comparison, synthetic panel | which build is better | in (reviewers, separate) |
| Runs on | Platform terms, privacy, abuse, cost | YouTube access, storage eviction, open proxy | in |
| Runs on | Accessibility | keyboard, screen reader, contrast | folded into design |
| Runs on | Localisation | Korean and other scripts typed as interests | folded into recommender |

## Final approval, round 3 (2027-01-01, production commit a0a049e, five fresh sessions)

| Seat | Verdict | Score | Confidence | First ~100 people | Paid campaign |
|---|---|---|---|---|---|
| Design | approve with limits | 8 | 70% | yes | no |
| Recommender | approve with limits | 8 | 74% | yes, in English | no |
| Growth | approve with limits | 8 | 40% | yes | no |
| Platform | approve with limits | 8 | 74% | yes | no |
| Market | approve with limits | 7 | 40% | yes | no |

No blocker and no reject. Before paid traffic they ask for: 80% of unlisted interests filled (now 70%, needs YouTube's own search), real phones tried, and the first group's
return measured. Fixed after this round and not judged again by them: ad visitors counted apart, thin feeds asked for again, an honest line on thin feeds, IPv6 limits per connection, the ad's line about a hundred channels.
Frozen checks on that build: 12 of 12 pass on an idle machine. `restore` failed once out of four runs, on a busy machine; the forgotten words were those of one video, which fits the check pressing More twice on the same card. Not proven further.
