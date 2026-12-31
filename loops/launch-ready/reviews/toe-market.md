# Market and willingness to pay (sceptic)

Checked 2026-12-31 on localhost:8801, 390x844 touch, then 1280x800. Screenshots: /tmp/toe-market/.

## 1. Method

Check every ad line against the product and the strongest free rival, then watch what strangers do. Good means they return unprompted and some pay.

**The rival changed this autumn.** YouTube now has [Custom Feeds](https://support.google.com/youtube/answer/17081258): describe a feed, get discovery across YouTube. Free accounts keep 3, Premium 8.

| | YouTube | Tuned today |
|---|---|---|
| Videos for any typed interest | Yes | **No** |
| Where | US, English, signed in, history on, no tablets | Anywhere, no account |
| Isolation | Watches may influence Home | Separate per feed |
| Number | 3 or 8 | No cap found |
| Papers, podcasts | No (YouTube only) | Yes |

**What people say they need** (thin: articles and reviews; I read no Reddit threads and found nothing usable on Unhook).
- Temporary interests crowd out lasting ones; one writer keeps [three channels](https://www.androidauthority.com/youtube-best-feature-multiple-profiles-3585975). In its 1,000-vote poll, 69% did not know this was possible.
- PocketTube reviewers dislike [paywalls](https://addons.mozilla.org/en-US/firefox/addon/youtube-subscription-groups/reviews/?page=6) and [upgrade banners](https://addons.mozilla.org/en-CA/firefox/addon/youtube-subscription-groups/reviews).

**The ad's promise**

| Line | Kept? |
|---|---|
| Hundreds of passions | Partly. 121 tiles work, but only the 12 prepared interests arrive with videos |
| "2 channels per year" | **Wrong as worded.** The [policy](https://support.google.com/youtube/answer/171664?hl=en) limits channels linked to one *phone number*. A Google account can hold [up to 100](https://air.io/en/youtube-hacks/create-multiple-youtube-channels-with-the-same-email-a-step-by-step-guide) |
| One video ruins an algorithm | Kept between feeds: playing in Pottery left two other feeds unchanged |
| Own feed, own algorithm | Prepared interests yes; typed ones have no videos |
| Never switch accounts again | **Not kept.** No subscriptions import, no discovery |

## 2. Missing field

Advertising claims. Nobody owns proving each ad line.

## 3. Findings

1. **BLOCKER. A typed interest gets no videos.** I typed carburetors, mechanical keyboards, sourdough baking and 기타 연주. Watch showed 0 videos all four times. Carburetors opened on a nickel-ferrite paper. `int-carburetors.png`, `watch.png`; `src/discover.ts:103` searches YouTube only with a key. Fix: discover channels or videos on the server from the typed phrase; until then, ask for one favourite channel at creation.
2. **BLOCKER for the ad, not the app. The channel claim.** Say "one phone number can verify only two channels a year", which matches the page Ji wants highlighted.
3. **MAJOR. The share link reveals viewing.** It says it "never includes what you watched". I played one video, "Earth Nation Ceramics is live with controversial opinions and pottery", then copied the link. It carried earth, nation, ceramic, live, controversial, opinion, pottery. `rank.js` `portable()` exports `profile.terms`. Fix: leave learned words out by default; offer them as an explicit choice.
4. **MAJOR. "Yours" cannot be restored.** Export writes one feed, but no screen accepts the file, and nothing exports everything. (`feeds.js` has no file input.) Fix: one "Back up all feeds" and one "Restore".
5. **MAJOR. The feeds are fixed channel lists.** The 12 starters hold 45 to 90 videos from 3 to 6 makers. In the last 7 days, Music production had 1 new video, Cooking 2, Computing history 3; Tennis had 48. Same fix as 1.
6. **MINOR. "This is the whole algorithm" omits makers.** Learned maker scores affect ranking but are not shown or removable. Fix: list them beside learned words.
7. **MINOR. The ad's viewer meets a menu.** "Something else" sits about 1,500 px down, below 12 tiles. Fix: put a text box first.

## Who would pay, for what

Nobody has paid or been asked, so these are hypotheses.

| Who | For what | Comparable |
|---|---|---|
| Heavy curators, 10+ interests, video plus papers and podcasts | Sync, backup, unlimited discovery | [Inoreader Pro](https://inoreader.com/pricing), $7.50 a month list |
| People who publish feeds | Hosted public feeds, audience counts | [Bluesky Feed Creator](https://buttondown.com/blueskyfeedcreator/archive/u26a0-renew-now-pay-less/), up to $4.99 a month Standard |
| Casual viewers with 3 interests | Nothing: YouTube is free | Custom Feeds |

Do not charge for isolation or number of feeds. Later, test $5 a month for sync and backup, shown only to people with 5+ feeds on their third visit day.

Best first audience: people **outside the US**, or with more than three interests.

## 4. Target metrics

Thresholds are my judgement, not published benchmarks. Count with anonymous totals: no feed names, words or video ids.

1. **Typed interest works:** at least 80% of typed interests show 8+ relevant videos within 10 seconds. Before launch, test 50 unseen interests, scored by someone who did not build it. Today: 0 of 4.
2. **Return:** at least 20% of people who make a feed open one on another day within 7 days. The browser remembers its first day and sends one "returned" ping.
3. **Demand:** at least 3% of people offered sync at $5 press "I want this". Only a payment proves willingness to pay.

## 5. Cut

- Algorithm marketplace, accounts and checkout before metric 2 passes.
- "Never switch accounts again". Say "stop making accounts just to keep interests apart".
- Papers by default for typed hobbies.

## 6. Verdict

**NOT READY. 4/10.** Isolation works. But the ad's viewer types their own interest and gets no videos, while YouTube gives US viewers that free.

Single change that would raise it most: videos for any typed interest, with no channel to find first.
