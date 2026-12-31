# Growth, round 2

Phone and desktop, in-app browsers imitated, days 2 and 8 simulated. Production: 15 lookups; its `feeds.js` is older than this build. Evidence: `/tmp/approve-growth-2/`.

## 1. Round 1 defects
1. **MAJOR, never told the feed may be lost: FIXED.** After the first More or Play, the card says Instagram's browser "may forget them", with a working link button (`ig-1.png`).
2. **MAJOR, metric unreadable: PARTLY.** Now sent, but suggestions pollute it (defect 2).
3. **MINOR, near matches drift: FIXED for sourdough** (4 of the first 5 on topic, was 1).
4. **MINOR, failed lookup stated as fact: PARTLY.** Wording is honest; no Try again (defect 1).
5. **MINOR, new not findable: PARTLY.** Cards now say "it is new since you were last here". They reached the first page in 8 of 9 interests; Houseplants said "2 new", at positions 30 and 43.
6. **MINOR, returns undercounted: FIXED.** A resumed tab sent day 1 and week 1.

**Earlier BLOCKER, typed interest has no video:** locally 15 of 15 opened with 16-18 videos in the first 18 (was 12). In production, 10 phrases were outside the list: 8 got 4-9 channels, letterpress printing got none, 뜨개질 got only English knitting channels. The slowest took 12 s.

## 2. New defects
1. **MAJOR at ad volume: one failed lookup sticks.** Force the first channel lookup to 500, then let it work. "← All" and reopening asks nothing again; only a page reload recovers. The 300-a-day model cap leads to the same screen; a good ad day could trigger it.
   Fix: do not cache a feed marked `unsure`; add Try again to that message.
2. **MINOR: suggestions count as typed.** Start Tennis, New interest, tap a suggested chip, Play: `feeds_typed_played` is sent without `feeds_typed`.
   Fix: set `typed` only from the text boxes.
3. **MINOR: the tile can promise new items the first page lacks** (Houseplants). Fix: lift one into the first three.

## 3. Verdict
VERDICT: APPROVE WITH LIMITS
SCORE: 8/10
CONFIDENCE: 40%

Limits:
- Deploy this build and fix defect 1 first; fix 2 before reading the typed metric.
- Finish the planned 50-interest production test: at least 40 with 8 relevant videos within 10 s.
- Then a small capped test. Stop the ad if day 1 return is under 4.3%.

Why not higher: only memory or a saved link brings people back, and no stranger has used it.

**Only real visitors can show:** what they type; whether typed feeds get played; day 1 and day 7 return; whether in-app browsers keep storage. Playback was not verified: the player stayed black here.

## 4. Smallest change worth a point
Retry a failed lookup on reopening, with a Try again button.
