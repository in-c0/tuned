# Approval 1: recommender systems (production, 2027-01-01)

Walked publish, follow, copy and take-down with two own interests. One page published, since removed.

**Works**
- First ten, my reading of titles: Birdwatching 10 about it, Espresso machine repair 8.
- Two More, one Not here and one Known in Birdwatching left Espresso's lessons and order identical.
- Bird picks followed into Tax law: both judged 0, none shown.
- After take-down the picks left the follower, and the feed said why.

**Defects**

1. **MAJOR: wrong verdicts on the path Tuned itself suggests.** Follow people > Sports-tech Frontiers > New feed "Sports science". Five of the first 30 are game coverage, e.g. "Post-Game Sound | Jordan Eberle", "Golic Jr.'s early season NFL overreactions". All were judged "about" and say "it is about Sports science". ESPN is a source channel. Fix: tell the model that the maker alone never earns A, raise `V`; add this feed to the relevance check.
2. **MAJOR: "Here because" can be false.**
   - Send "Birds of Canada" from Birdwatching to Espresso: "it is about Espresso machine repair". The old feed's verdict travels with it. Fix: drop `fit` in `sendDialog`.
   - "Best of 2026: Super-Automatic Espresso Machines" was judged next door, yet says "about". Fix: in `score`, the word-match reason needs `fit` 2 or no verdict.
3. **MAJOR: one followed person can take over a feed.** With 20 fitting picks from 7 makers (people answer replaced in my browser, real videos), 7 of the first 10 and 13 of 18 were theirs. Every pick gets +1.6 and only makers are spread. Fix: spread by `via` too, about 3 in 10.
4. **MINOR: new picks are not announced.** The tile's "N new" counts publish dates, not `picked` (code only). Fix: use `picked || at`, as `rank` does.

**Not built yet**
- Finding other people's algorithms: the list holds one AI agent and no person. Strangers' pages travel only by link.
- Publishing anything but YouTube.
- A lasting model of what somebody knows, beyond "basics" per feed.
- The 9.0 relevance target: the holdout scored 8.63.

**VERDICT: APPROVE WITH LIMITS.** Useful alone, and isolation held. Fix 1 to 3 before inviting strangers to follow; do not claim that every item is about its interest.

**SCORE: 7/10**

**Only real visitors can show:** whether anyone follows a stranger's page, opens a followed pick within a week, or notices a wrong reason.
