# Approval 1: interaction, visual design, accessibility

Tested 2026-12-31 in emulated Chrome at 390 (touch) and 1280, with 60 seeded feeds, keyboard only, reduced motion and failed sources. No real phone, Safari or screen reader. YouTube refused playback here, so player results mean "the same player stayed, without reloading", not "sound continued". Shots: `/tmp/approve-design/`. Code: `public/feeds-app/feeds.js`.

## 1. Earlier findings

1. BLOCKER, typed interest has no video: **PARTLY, unproven here.** Astrophotography opened with 17-18 videos in the first 18 items. "Cheese" got none, because the AI step is off on this machine (`390-04-feed3.png`).
2. BLOCKER, typing deletes picks: **FIXED.**
3. MAJOR, browsing stops the video: **PARTLY.** The player survived More, Not here, Send to, Undo, Show more and All/Watch/Read/Listen. It still dies as in defects 1 and 3.
4. MAJOR, no undo: **FIXED** for touch and mouse. See defect 2 for keyboard.
5. MAJOR, long words break layout: **FIXED.** No sideways overflow at 320, 390 or 1280. Names still split badly without a hyphen here ("Astrophotograph / y").
6. MAJOR, keyboard and screen reader: **PARTLY.** Dialogs and buttons are named; feed title and player get focus. After Not here or Known, focus still fell to the page body in 7 of 10 tries. Chrome's Tab then resumed at the next card.
7. MAJOR, 60 feeds: **PARTLY.** Scroll position returns exactly (1500 to 1500); Send to has search and recent-first order. The wall is still in creation order, 6,675px tall, with New interest 6,362px down.

## 2. New or remaining defects

1. **MAJOR. Moving a dial removes the playing video.** Play, open Algorithm, move one dial, close: no player, and the video has left the feed (`390-52-afterdial.png`). `apply()` calls `feedView()`. *Fix:* when only dials, words, name or forgotten items changed, update the title and call `draw()`; reload only for query, channels or sources.
2. **MAJOR for keyboard users. Undo is out of reach.** It took 62 Tabs; the message is timed to close after 7 seconds. Seen > Put back restores the item but, by the code, not the lesson. *Fix:* a U or Ctrl+Z shortcut named in the message; let Put back reverse the lesson.
3. **MINOR. Seen and the arrow keys also stop it.** *Fix:* ignore arrows while something plays; hide the list under Seen instead of emptying it.
4. **MINOR. Focus loss** (item 6). `takeAway()` counts cards without the departing one, then indexes a list that includes it. *Fix:* focus from the filtered list.
5. **MINOR. Header button contrast.** White on tinted blue 3.49, brown 3.78; dark on pink 3.95; 4.5 is needed. *Fix:* lower the tint from 16% to about 5% and add a border.
6. **MINOR. New interest is last on a long wall.** *Fix:* put it first; sort by last opened.
7. **MINOR. Raw code in Hacker News text:** "https:&#x2F;&#x2F;JazzKeys.fyi" (`390-31-feed60.png`). *Fix:* decode entities.

Good: reduced motion removes all animation; no page errors.

## 3. Verdict

VERDICT: APPROVE WITH LIMITS
SCORE: 7/10
CONFIDENCE: 60% that half of new visitors play or open something and that five of five strangers finish the task unaided. My judgement, not measured.

Limits before paid traffic: fix defect 1; confirm typed interests open on video in production; play, type and return once on a real iPhone and Android inside the ad app's browser.

Not higher: playback, the on-screen keyboard over the Start button, and in-app storage are untested. Only real visitors can show whether they understand "Not here" versus "Known", type their own interest, and come back.

## 4. One more point

Keep the video playing when a dial changes (defect 1), then prove it on one real phone.
