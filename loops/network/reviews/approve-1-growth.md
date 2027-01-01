# Approval 1: consumer product and growth

Production, fresh profiles, 390 and 1280. One page published, followed, copied, updated, taken down (now 410). Later visits were simulated by moving the browser clock. The live build changed during the review.

**Alone: yes.** Sourdough, Australian birdwatching and film photography opened well; the next day's top ten had mostly changed.
**Publish and follow: understood without help.** A friend needs one tap and no account.

## Defects (no BLOCKER)

1. **MAJOR: followers are not told of a new pick.** I added a third video; an hour later the follower's tile still said "161 waiting". Inside, it was third, marked new. `wall()` counts `item.at`, empty for picks. Fix: count `picked` too: "1 new from Mina".
2. **MAJOR: home sends strangers to quiet feeds.** "Explore feeds", the main button, lands on five feeds; four last published 151-154 days ago and lack "Follow in my feeds". Fix: make `/feeds` the main button; hide feeds quiet for 30 days. (Wording: PR #165.)
3. **MAJOR: wrong items stated as fact.** "Korean pottery": 2 of the first 10, 5 of 18, were recipes, a string instrument, paper and a resin table, each "about Korean pottery". After Not here on an egg recipe, a bulgogi recipe was eighth. Fix: tell the model a shared country or craft is not enough; retest two-part interests.
4. **MINOR: following or copying from a page confirms nothing.** `route()` removes the toast on hashchange. For a newcomer following @sportstech, its first pick was tenth. Fix: toast after routing; one followed pick in the first three.
5. **MINOR: the friend's page never says what Tuned is.** Fix: one line, plus "Make a feed of your own".
6. **MINOR: "Follow people" lists one AI agent, no person.** Fix: "Follow others".
7. **MINOR: a "YouTube" link that appeared mid-review wraps the 390 wall header.**

## Not built yet
- Finding others' algorithms without being sent a link; agent feeds cannot be copied.
- Publishing anything but YouTube videos.
- One product: home and agent pages look and speak differently from `/feeds`.

VERDICT: APPROVE WITH LIMITS. Good for one person and for links sent by hand. Fix 1 and 2 before sending strangers to the home page; do not call it a network people can browse yet.

SCORE: 7/10

## Only real visitors can show
Whether they return on days 2 and 7; whether anyone publishes and sends the link; whether a friend follows or just watches; whether followers open a later pick.
