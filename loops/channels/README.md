# YouTube channels somebody already has

2027-01-01. Owner direction, verbatim: "i think it should be able to manage multiple channels and accounts too".

## What was intended, and what we can show for it

- The advertisement text and the Reddit commenter are in the owner's brief. **The Reddit thread itself was not found**: not in this
  repository, its issues and pull requests, Project-harness or combinatory-venture-farming, nor by web search. Nothing here quotes it.
- "2 channels per year per phone number": YouTube Help says "a phone number can only be associated with 2 channels per year"
  ([verify your account](https://support.google.com/youtube/answer/171664?hl=en)). That limits *verification by phone*. The same Help also says
  "You can manage up to 100 channels from one Google Account" ([switch channels](https://support.google.com/youtube/answer/3046356?hl=en)).
  So the advertisement may say "one phone number can verify two channels a year". It may not say that YouTube allows two channels a year,
  and "50 years for 100 channels" is a joke, not a fact.

## Audit of /feeds before this change (master at 9237633)

| | |
|---|---|
| Implemented, covered by tests | separate feeds, Send to another feed with undo, sliders and words, per-item relevance (#167), duplicate, share, export, encrypted sync, publish, follow, copy |
| Implemented, not verified | whether anybody returns, publishes or follows; real phones |
| Partly | switching at scale (a strip of every feed, no search); import (whole file only); reorder and archive (none) |
| Missing | any link to an existing YouTube account or channel; learning from watching, which is off on purpose ("watching teaches nothing") |
| Restricted by YouTube | watch history, personal home page |
| At odds with the brief | none in code. `feeds.ts` promises "Watching never changes a feed", so learning by consent needs its own switch and new words, not a silent change |

The gap: everything above asks a person to leave the recommendations they trained. Nothing served somebody who likes YouTube's and keeps several.

## What YouTube allows

| Need | Official API | This browser's own session | Tried here |
|---|---|---|---|
| List all channels of all accounts | One channel is chosen per consent screen | yes, the list behind YouTube's account menu | address answers; signed out it asks for sign-in |
| Switch channel | no | yes, same address as YouTube's menu; one active channel per browser profile ("you can only use one channel at a time") | stand-in only |
| Pick a channel, then land on a given video | no | `youtube.com/channel_switcher?next=…` | signed out: `next` survives the sign-in redirect |
| Personal home page | no. Since 2016 `home` gives an empty list ([history](https://developers.google.com/youtube/v3/revision_history), read as a summary) | yes, by opening YouTube itself | n/a |
| Watch history, Watch later | "not accessible using the API" (28 Jan 2021) | not read by us | n/a |
| Report a view | no | happens when YouTube plays it | n/a |
| Play without teaching YouTube | n/a | privacy-enhanced player "prevents the use of views … from influencing the viewer's browsing experience on YouTube" ([Help](https://support.google.com/youtube/answer/171780?hl=en)) | plays at 390 px |
| Separate recommendations per channel | not documented on the Help pages we read | reported by users | not proven |

## Choice

| | Verdict |
|---|---|
| Website only | Remembers which channel is for what. YouTube's picker still asks every time. Kept as the way without installing |
| **Website and extension** | Chosen. Uses the sessions that exist, keeps YouTube's own recommendations, one permission (storage) |
| Local companion with browser profiles | True parallel sessions. Too much to install for a first version |
| YouTube OAuth | Rejected: cannot switch, and cannot see home or history |
| Our own recommendations instead | Already there, and stays beside it |

Closest rival: [YouTube Moods](https://chromewebstore.google.com/detail/youtube-moods/llbcfknijelppkppofejkcpipjpceagk) (Nov 2026, 3 users) switches accounts from thumbnails.
Its listing does not mention the rest of what ours does: naming channels by interest, checking the switch before the video opens, private watching, saving into feeds.

Risk we accept: the account list is not a documented interface. YouTube can change it, and its terms restrict automated access. We ask once per page
load, in the person's own session. If it stops working the extension says so and offers YouTube's picker.

## How a switch goes

YouTube's list is asked for afresh, YouTube's own switch address is opened, and it ends at `robots.txt`, where nothing can play. There the list is asked
for again. Only if the chosen channel is the one that is on does the video open. Otherwise it stops and says so. When another tab switches, a page
opened before that starts nothing new until its owner says in which channel.

An independent reviewer found 13 faults in the first version, 5 of them by running it. One was a wrong-channel play in a stale tab. All were changed; the
browser test covers the reproduced ones except a failed read during playback.

Assumed about the real site, and not proven: the field names in the list (taken from youtubei.js), that exactly one channel is marked as on, and that `/signin`
accepts `robots.txt` as its end (if it ends elsewhere, the check is made there).

## 2027-01-02, after the front page moved

Since #179 the product lives at `/`, and version 0.1.0 of the extension looked only at `/feeds`: **on the front page it was not there at all.** 0.1.1 covers both,
and the browser test now begins at `/`. Anybody who installed 0.1.0 by hand has to load the new one.

What a person with several channels gets now: every channel on the first screen, one press each; the name of a feed is the switcher, and it lists feeds and channels together, with
which is which on every row; "I already keep several YouTube channels" beside the first button a stranger sees.

## Where it has to happen (blind review, 2027-01-02)

A reviewer who knew nothing of how this was made played somebody with five channels and would not have come back: what they trained stays on YouTube, and the mistake
happens there, just before play. So 0.2.0 works there. A thumbnail that is plainly for another channel says "Watch in Interior design" and one press opens it there;
words and makers are compared on the computer, and when it is not clear it says nothing. And a feed may learn from what is watched on YouTube itself, in its channel
only, by a switch of its own that is off: videos watched half of, or ten minutes, are noted on the computer and handed over when Tuned is next opened.

Rivals the review found: YT Profiles (about 33 users) maps profiles to channels; YouTube's own custom feeds (3 free, 8 with Premium, US and English only) are made from a sentence.
Not built; the reviewer found nobody offering it: a daily "these went to the wrong channel" that puts them right.

## Data

One field on a feed, `yt: { key, name, handle } | null`. `key` is a one-way name for the channel, the same on every computer. A channel may serve several
feeds. It syncs inside the encrypted copy and is never part of a shared or published feed. Account numbers and switching addresses stay inside the extension's page on youtube.com.

## Acceptance tests

| | State |
|---|---|
| JT-001 accounts, 002 channels, 004 routing | work against a stand-in; **not yet tried with real accounts** |
| JT-003 switch in two presses | passes |
| JT-005 create without an account, 012 persistence, 013 ownership, 014 following per feed | worked before this change |
| Reorder, archive, reset | built: archived feeds keep what they learned; "Forget what it learned from watching" and "Forget all it learned" |
| JT-006 a hundred | passes: 102 feeds, any in two presses |
| JT-007 isolation, 008 private, 009 routing between feeds | pass in the browser test |
| JT-010 learning from watching | built: asked once, after half of a video (or ten minutes), and only the feed it was watched in learns. Tested with a stand-in player; the real one was seen to report its time, but nobody has yet watched a real video to its half. A feed may begin with no subject ("Late night") and looks for where things lead after every third |
| JT-011 relevance per item | #167; measured there, not again here |
| JT-015 privacy | the page is told no address, account number or whole email (tested) |
| JT-017 provenance | YouTube's recommendations are only ever shown on YouTube |
| JT-018 less friction for real people | nobody observed yet |

## Trying it with real channels (one session of ten minutes, a computer with Chrome, an account with two channels or more)

Everything below has only met a stand-in for YouTube. Each line says what to look at; a "no" anywhere is a result, not a failure of the person.

Before: justtuned.com, "I already keep several YouTube channels", install as the page says, "Show my channels". Link two channels to two interests. Turn on "Learn from YouTube itself" for one (Algorithm).

| | Do | Look at |
|---|---|---|
| 1 | Look at the list | every channel there, under the right account? |
| 2 | Press each channel on the front page | the YouTube home they know? |
| 3 | On YouTube, hover a video plainly for the other interest | does it offer to switch? Press it: does it play there? |
| 4 | Hover five ordinary videos | does it keep quiet? |
| 5 | Look at YouTube's history in both channels | is each video only where it was watched? |
| 6 | In the learning channel, watch half of a short video, then let the next one play by itself | does it say it learned, once for each? |
| 7 | The same with a Short, and from a playlist | the same? |
| 8 | Keep a second YouTube tab open during a switch | the yellow notice? |
| 9 | On the history page: Alt+W, "Start a feed from your history" | are the titles and makers right, nothing from the side menu, nothing missing? |
| 10 | Play one video on justtuned.com to its half, on the phone too | does it play, does the line under it change? |

If 1, 3 or 5 is a no, the extension is not published. 6, 7 and 9 depend on how YouTube builds its pages today and can be mended from what was seen.

Then five people who already do this, recruited with consent: time and presses for their usual switch against ours, wrong-channel plays, and whether the
extension is still in use after 7 and 30 days. Under three of five still using it after 7 days means the switch was not the problem.
