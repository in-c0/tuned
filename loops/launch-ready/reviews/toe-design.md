# TOE: interaction and visual design

Tested 2026-12-31 on the live local build at 390x844 (touch) and 1280x800, as a new visitor, in emulated Chrome. No real phone, Safari or screen reader was used. The 12- and 60-feed walls were seeded into storage. Screenshots: `/tmp/toe-design/`. Code: `/home/claude/tuned-base/public/feeds-app/`.

## 1. Method

- Watch strangers, not reviewers. Five people per round, fix, repeat: [Nielsen](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/) estimates five find about 85% of problems and advises three rounds of five. Do one round on real phones before the ad.
- Give one task, no help: "Make a feed for something you love that is not on this screen, and play something."
- Do not hide the controls. In a [US survey of 300](https://arxiv.org/abs/2307.14551), 44% did not know YouTube's "Not interested" existed. Keep the feedback buttons visible.

## 2. Missing field

Real-device QA: iPhone Safari and the in-app browsers of TikTok, Instagram and YouTube, where the ad will open. Untested here: playback, clipboard, storage, the on-screen keyboard.

## 3. Findings

**What I did:** picked starters, played, sent an item, opened Algorithm, shared a link and opened it as a stranger, typed new interests, tried long names and blocked sources.

1. **BLOCKER. A typed interest has no video.** "Cheese" opens on dairy-science papers; Watch says "Nothing left here". The ad promises exactly this moment. `b-cheese.png`, `b-cheesewatch.png`, `390-13-custom.png`; `feeds.js:168-178` creates it with no channels. *Fix:* find channels or videos at creation, and open on video.

2. **BLOCKER. Typing your own interest deletes your picks.** I tapped Quantum physics and Tennis, then Something else, "Cheese", Create. Only Cheese was saved. `feeds.js:97, 173`. *Fix:* save the picks when Create is pressed.

3. **MAJOR. Browsing stops the video.** While one played, Show more or a format tab rebuilt the list: the player vanished and the video left the feed. No history exists to find it. `draw()` at `feeds.js:121`; `rank.js:84`. *Fix:* append on Show more, keep the playing card on redraw, and add a "Watched" list in the feed.

4. **MAJOR. No undo.** Not here, Known and Send to remove a card at once; the message has no button. More cannot be reversed by tapping again. `b-nothere.png`; `feeds.js:147, 240`. *Fix:* Undo in the message, restoring card and learning.

5. **MAJOR. Ordinary long words break the phone layout.** "Astrophotography" and "Electroencephalography" are cut on tiles. Send to runs off the right edge (459px of content in 395px). `b-words.png`, `b-wordsend.png`, `1280-20-longalgo.png`; `feeds.css:21, 31, 64, 68`. *Fix:* `overflow-wrap:anywhere` and `hyphens:auto` on names; `minmax(0,1fr)` columns; `min-width:0` on dialog titles.

6. **MAJOR. Keyboard and screen-reader users get lost.** Opening a feed, playing a video or removing a card drops focus to the page body. Dialogs have no name. Every card repeats "More", "Not here", "Known" with no title attached. *Fix:* focus the feed title, player or next card; `aria-labelledby` on dialogs; item title in button names.

7. **MAJOR. 60 feeds are hard to live with.** The phone wall is about eight screens, in creation order. Returning from a feed scrolled 3000px down lands at the top. Send to is 2564px tall with no search. `390-18-wall60.png`, `390-22-send60.png`; `feeds.js:251-257, 157`. *Fix:* restore scroll, sort by last opened, reuse Find in Send to.

8. **MINOR. Copying a link looks like nothing happened.** "Link copied" is drawn behind the open sheet. `c-copy.png`; `feeds.js:203`. *Fix:* change the button text to "Copied".

9. **MINOR. Weak contrast on small tile and switcher text.** White on orange 3.38, green 3.24, pink 3.55, teal 3.05, brown 4.30; the AA minimum for this size is 4.5. `feeds.js:19`. *Fix:* choose the text colour by contrast ratio. Darken brown slightly.

10. **MINOR. A feed cannot be renamed.** Algorithm says "Change any of it" but has no name field. `feeds.js:180-190`. *Fix:* add Name.

11. **MINOR. New interest opens with focus on ×,** and its placeholder is cut at 390 ("go dee"). `390-12-new.png`. *Fix:* focus the field; shorten to "Carburetors".

**Against the best media apps** (general knowledge, not a side-by-side test): they keep playback alive while you browse, offer a history and put recent things first. Tuned does none of these. Its "Here because" line is clearer than theirs.

**Working well:** the coloured wall is distinctive and free of decoration. Starter feeds open on real videos. The error screen reassures and offers a retry. No control changed by itself. Apart from long names, 1280 holds up.

## 4. Target metrics

The first two thresholds are my judgement.

| Metric | Threshold | Measure |
|---|---|---|
| New visitors who play or open something in their first visit | 50% | Two anonymous daily totals: visits, first plays. No title, feed name or ID |
| New typed interests showing at least 6 videos | 90% | Count feeds as "6 or more" or "fewer". Never send the phrase |
| Strangers finishing the task in section 1 unaided | 5 of 5; stop at 3 or fewer | Moderated phone test. The [average completion rate is 78%](https://measuringu.com/?p=62) across 1,189 tasks |

## 5. Cut

- "Known": its difference from "Not here" is unexplained. Fold it into Undo and Watched.
- "Follow people's feeds" on the first visit: it sends ad visitors to another product.
- "135 waiting": it reads as a backlog. Show a count only for new items.

## 6. Verdict

**NOT READY. 5/10.** The visual base is strong. The one change that raises the score most: a typed interest opens on videos worth watching, with earlier picks kept.
