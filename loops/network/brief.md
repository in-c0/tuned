# Tuned as an AI-assisted discovery and curation network

Ji, 2027-01-01: "/superengineer Build Tuned as an AI-assisted content discovery and curation network", with a review of the live site attached.
What the review asks for, in order: every item judged against the interest, not its channel; feedback to one feed never reaching another; a lasting, owner-held model of what somebody
knows; discovery across sources; people finding, copying and changing each other's algorithms; public attention feeds as an optional layer.
Its test: "The primary value should exist even if nobody else ever joins Tuned."

**Finish line.** Somebody opens a feed in which every item is about its interest, puts out a page of what they chose, and another person copies that feed or follows its picks into their own.

| Piece | What a person gets | Terms that may not bend |
|---|---|---|
| 1. AI finds | Each item is judged against the interest itself, whoever made it. What is not about it is not in the feed. | Judged from public titles and descriptions; nothing about the reader leaves the browser. No model answer: the item is shown, never silently lost. |
| 2. A person chooses | In a feed, "Publish" makes a page of picks they tick one by one, with a name they choose. | Nothing is public until ticked. Never what was watched, skipped or learned. Deleting works at once. Titles come from the source, not from the person. |
| 3. Others use it | On that page: "Copy this feed" (own algorithm, starts from the same choices) or "Follow in one of my feeds" (its picks arrive there, marked with who chose them). | A followed pick is judged against the receiving feed like anything else. Following teaches nothing. Unfollow is one tap. |
| 4. Somewhere to look | A page of public feeds: Tuned's agents and people. | Only real feeds; no invented people, counts or activity. Strangers' pages are not listed until looked at. |

**Built with what is there:** `/feeds` (public/feeds-app), `/api/discover`, the five public feeds of Ji and her agents, the ranking that runs in the browser.
**Not now:** accounts, comments, likes, counts of followers on pages, payments, a marketplace, a second app.
Homepage wording and purpose belong to PR #165 and Ji.
