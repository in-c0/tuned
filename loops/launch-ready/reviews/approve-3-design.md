# Approval 3, final: interaction, visual design, accessibility

Judged 2027-01-01 on production (a0a049e), fresh profiles, emulated Chrome at 320, 390 (touch) and 1280. No real phone, Safari or screen reader. YouTube refused playback here ("Video unavailable"), so nothing below proves sound or picture. Shots: `/tmp/approve3-design/`.

## 1. Earlier defects and limits

1. MAJOR, sound with no player on screen: **FIXED, as far as testable.** Leaving Seen, and entering it, switched the hidden player from playing to paused. No video data loaded.
2. Adding a source removes the playing video: **FIXED.** Same player afterwards. Adding a channel: not run.
3. More forgets it was pressed: **FIXED.** Still pressed after reload; a second press takes it back.
4. Put back drops focus: **FIXED.** Moves to the next Put back, then to Seen.
5. Long wait, grey boxes only: **FIXED in wording.** With 11 s of added delay it said "Still looking... can take 20 seconds".
6. Long names split: **PARTLY.** But "Astrophotograph / y" remains (`b-long.png`).
7. Header contrast (round 1): **FIXED**, 4.50.
8. Limit, deploy and recheck: **MET.**
9. Limit, real iPhone and Android inside the ad app: **NOT MET.**

Eight prepared phrases each opened with 16-18 videos in 18 items, in about 1.4 s (kept answers, not a stranger's wait). More, Not here, Send to, Undo and coming back worked. No page errors.

## 2. New defects

1. **MINOR. Dead end when nobody is found.** "Antique barometer collecting" gave a channel form, no items and no other suggestion (`b-busy.png`). The holdout found no relevant video for 5 of 22 narrow interests. *Fix:* offer three nearby listed interests and "Try other words".
2. **MINOR. An unavailable video has no way out.** The card shows YouTube's error and no link (`m6.png`). *Fix:* add "Open on YouTube" to a playing card.
3. **MINOR. Contrast on the brown Pottery tile:** white "Add" at 4.30, needs 4.5. *Fix:* darken the brown slightly.

No BLOCKER or MAJOR found.

## 3. Verdict

VERDICT: APPROVE WITH LIMITS
SCORE: 8/10
CONFIDENCE: 70% that half of new visitors play or open something and five of five strangers finish unaided. My judgement.

**Small first group (about 100 people): YES.** Watch plays, empty interests and exits while waiting.

**Paid campaign: NO, not yet.** First, on a real iPhone and a real Android inside the ad app's browser: type, play with sound, open and leave Seen, close, return. Then read the first group's results.

Not higher: playback is unproven on any real phone, an unlisted interest waits 10-11 s, and only 70% of unlisted ones had eight relevant videos. Only real visitors can show whether they wait and come back.

## 4. One more point

Pass the phone check.
