# Brief: write the frozen acceptance checks for Tuned /feeds

You did not build this product and will not. You write the checks that decide whether it works for a stranger, before the
builder starts, so write them from what a person needs and try to make them impossible to pass with an inert control.

Current build: http://localhost:8801/feeds (read-only reference, it will FAIL most checks). Code: /home/claude/tuned-base.
Write only in /home/claude/tuned/loops/launch-ready/checks/ . No git. No other files in the repo. Do not spawn agents.

Form: one file per check, python 3 with `playwright.sync_api`, plus a shared helper `common.py`. Usage `python3 checks/<id>.py`.
The site under test is `os.environ.get("TUNED_URL", "http://localhost:8802")`. Exit 0 = pass. A product failure exits 1 and
the LAST line of stdout starts with `FAIL` and says what a person would have seen. Site unreachable, or browser crash: exit 2.
Browser: `p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], proxy={"server": os.environ["https_proxy"],
"bypass": "localhost,127.0.0.1"})`, context 390x844, has_touch, is_mobile, ignore_https_errors=True. Each check under 150 s.
Real network sources are used (YouTube feeds, Hacker News). Apple Podcasts answers 403 from this machine: never fail on it.

Screen contract the builder promises (use these selectors, plus visible behaviour):
- `/feeds` first visit: `input[name=n]` on the first screen; typing and pressing Enter adds an interest and keeps earlier picks;
  starter tiles `[data-i]`; `#go` starts the feeds. Wall tiles `.tile[data-open]` with status text in `.n`; `[data-new]` opens
  a dialog with `form input[name=n]`.
- A feed (`/feeds#f=<id>`): cards `.item[data-id]` (video ids start `yt:`), `[data-play]`, `[data-send]` then `[data-to]` in a
  dialog, `[data-up]` (More), `[data-down]` (Not here), `[data-known]`; `[data-algo]` opens the algorithm dialog with
  `[data-dial=credible|fresh|hard|odd|fun]` ranges, `[data-f=query|more|less]` inputs, `[data-src=...]` chips; closing it with
  `.x` applies the change. `[data-kind=seen]` lists what was played or handled in this feed, as `.item`.
- After Not here or Known a toast offers `[data-undo]`.
- `[data-keep]` on the wall opens a dialog holding the person's own restore link in `input[data-keep-link]`. Opening that link
  in a completely fresh browser context brings every feed back, with names, dials and what it learned.
- State is in localStorage under `tuned.feeds.v1` as `{feeds:[{id,name,query,dials,profile:{terms,by,done},...}]}`.

Checks (ids):
1. `typed-interest` (job): as a first-time visitor on a phone, type carburetors, bouldering, sourdough, jazz piano, 한국 도자기,
   woodworking. For each feed: within 25 s at least 6 of the first 10 cards are videos, from at least 3 makers, no video twice.
2. `first-five-minutes` (job): pick one starter AND type one interest, start, play a video (an embed for that video appears),
   Send another card to the other feed (it becomes the first card there and leaves the first), press More, reload: everything
   kept, the played one is under seen, a tile shows a number of things still waiting (not "Nothing new" while unseen items exist).
3. `isolation` (safety): actions in feed A leave feed B's saved profile and dials byte-identical and B's first 10 cards in the
   same order (compare without anything time-based changing in between).
4. `dials-work` (function): in a feed, moving each of the five dials from 0 to 100 (others at 50) changes at least 3 of the first 10
   VIDEOS (membership), each dial by itself. Use a feed with at least 5 channels, for example starter "Space".
5. `not-here-fair` (function): press Not here on the first three cards of "Quantum physics"; the interest's own words must not become
   negative learned words, and at least 6 of the next 10 cards are still videos from the feed's channels.
6. `never-words` (function): "Never show these words" = AI in the "AI engineering" feed: no visible card title has AI as a word. Then
   clearing it brings such cards back (proves the control is live).
7. `undo` (function): Not here, then undo: card returns and the learned words are exactly as before. Same for Known.
8. `restore` (safety): make 3 feeds with changed dials and some learning, copy the restore link, open it in a fresh context: all
   there. Then change something in the fresh context, reload the first: the first context still has all its own feeds (nothing lost).
   Also: the link or the request it triggers must not put readable interest names on the server (inspect request bodies and
   URLs sent to the site's own origin for the feed names in clear text).
9. `two-tabs` (safety): two tabs of one context; tab 1 makes feed X, tab 2 (loaded before) makes feed Y and learns something in a
   third; after both, reload: X, Y and the learning all exist. Also delete a feed in tab 1 while tab 2 is open, act in tab 2: the
   deleted feed must not come back.
10. `bad-state` (safety): for each of ~8 damaged localStorage values (truncated JSON, feeds:null, a feed missing dials/profile/channels,
   wrong types, 1 bad feed among 2 good) the page shows a usable screen without an uncaught error and keeps the good feeds. Also
   ~5 damaged or hostile `#a=` shared links (script tags in names, javascript: colours, huge arrays): nothing executes, page usable.
11. `privacy` (safety): opening the wall and a feed sends no request to youtube-nocookie.com or google domains other than thumbnail
   images before a video is played; a shared algorithm link (Copy algorithm link) contains no item ids or titles of what was played.
12. `fits` (function): at 320, 390, 768 and 1280 px, the first screen, a wall of 14, a feed, and the algorithm dialog have no horizontal
   overflow, and every visible button is at least 24x24 px and has an accessible name.

Run every check once against http://localhost:8801 (TUNED_URL) to prove that each reports a truthful PASS/FAIL there rather than
crashing, and say which ones pass on the old build. Make waits generous but bounded. Return: the list of files, the result of
each on the old build with its last line, and any contract line you found ambiguous. Under 300 words.
