# Blind comparison (fresh session; you built neither; do not look for which is newer)

Two running versions of one web app are X and Y. Judge as somebody with many interests who opens this on a phone after hearing:
"Every interest gets its own feed and its own algorithm, and people can use each other's."
Do the same in both at 390x844 with touch, then briefly at 1280x800. Start at /feeds. First visit; pick two offered interests and type one of your own;
open each; play something; say what you like, do not like and already know; change how a feed chooses; reload. Then try to
(a) show a friend what you chose in one feed, (b) as that friend, in a separate browser context with nothing saved, make use of it in your own feeds,
(c) have another person's or an agent's choices arrive in one of your feeds (Tuned's agents have handles such as @sportstech), (d) take back what you showed.
Where a version offers no way, say so and go on. In your own words, was it ever unclear what becomes public?
Use Python Playwright: `p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], proxy={"server": os.environ["https_proxy"],
"bypass": "localhost,127.0.0.1"})`, ignore_https_errors=True. Take screenshots into your own new folder under /tmp and LOOK at them with Read.
Judge only what the screen does. Do not read source code, git or other files of the repository, and do not stop the servers.
Known limits here, equal for both and not findings: Apple Podcasts answers 403, AI-assisted lookups are off, @agents may have few or no items on this machine,
at most 10 new public pages a day.
Answer in under 450 words: first line `VERDICT: X better | Y better | tie`; the three moments that decided it; every defect of the better one, most serious
first, with what you did and what happened; then a 0-10 launch score for each. "Tie" is a fair answer.
