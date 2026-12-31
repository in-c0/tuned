# Approval 2: interaction, visual design, accessibility

Tested 2026-12-31, emulated Chrome at 390 (touch), 844x390 and 1280; no real phone, Safari or screen reader. YouTube played. Six interests were typed into production, which serves an older build (2a24a21). Shots: `/tmp/approve-design-2/`.

## 1. Round 1 defects

1. Dial removes the playing video: **FIXED.** Same player, no reload.
2. Undo out of keyboard reach: **FIXED.** U restores card, place and lesson; Put back withdraws the lesson.
3. Seen and arrows stop the video: **FIXED.** But see new defect 1.
4. Focus loss: **FIXED** in the feed (16 of 16). Remains on Put back.
5. Header contrast: **PARTLY.** Only blue fails: white at 4.16, needs 4.5.
6. New interest last on a long wall: **FIXED**.
7. Raw code in Hacker News text: **FIXED.**

Typed interests, production: carburetors, fountain pens, kimchi and medieval siege engines opened with 14-18 videos in 18 items. "Restoring old sewing machines" got none: **PARTLY.**

## 2. New defects

1. **MAJOR. Sound with no player on screen.** Play a video, open Seen, play one there, tap All. It keeps running, unmuted (8.9 to 11.4 s), with 0 of 1 players visible. `draw()` pauses only on the way into Seen. *Fix:* on leaving Seen, pause a player inside `#seen`.
2. **MINOR. Adding a source or channel still removes the playing video** (`f-src.png`). *Fix:* fetch, then `draw()` around the player.
3. **MINOR. More forgets it was pressed.** After reload the card shows More unpressed; pressing again teaches twice (0.7 to 1.4). *Fix:* set the pressed state from live lessons.
4. **MINOR. Put back drops focus to the page body.** *Fix:* focus the next Put back, or the Seen button.
5. **MINOR. Long wait with grey boxes only.** Siege engines took 17.7 s, kimchi 8.6 s (older build). The first result was a combat robot, "Here because: it is recent". *Fix:* after 5 s say it can take 20 s; put on-topic items first.
6. **MINOR. Long names split** on phones: "Astrophotogra / phy" (phones may hyphenate). *Fix:* smaller type for words over 12 letters.

## 3. Verdict

VERDICT: APPROVE WITH LIMITS
SCORE: 8/10
CONFIDENCE: 68% that half of new visitors play or open something and five of five strangers finish unaided. My judgement.

Limits before paid traffic: fix defect 1; deploy this build and recheck it; play, type and return once on a real iPhone and Android inside the ad app's browser.

Not higher: one in five sensible typed interests found no video, and in-app playback, storage and the real keyboard are untested. Only real visitors can show whether they wait, understand "Not here" versus "Known", and come back.

## 4. One more point

Fix defect 1, then pass the phone check.
