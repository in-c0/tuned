# Blind comparison (fresh session; you built neither; do not look for which is newer)

Two running versions of the same web app are given to you as X and Y. Judge as a person who has many interests and opens this
on a phone after seeing a short ad: "Every interest gets its own feed and its own algorithm."
Do the SAME things in both, on 390x844 with touch, then briefly 1280x800: first visit; pick one offered interest and type two of
your own that you did not see offered (choose them yourself, one hobby, one in another language or very narrow); open each feed;
play something; tell a feed what you like and do not like; move something to another feed; change how a feed chooses; reload; come
back to all interests; try to find what you watched.
Use Python Playwright: `p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], proxy={"server":
os.environ["https_proxy"], "bypass": "localhost,127.0.0.1"})`, ignore_https_errors=True. Take screenshots into your own folder under
/tmp and LOOK at them with Read. Judge only what the screen does. Do not read source code, git or other files in the repository, and do
not stop the servers. Known limits of this machine, equal for both and not findings: Apple Podcasts answers 403, and AI-assisted
lookups are switched off, so a very obscure interest may ask for a channel.
Answer in under 450 words: verdict line `VERDICT: X better | Y better | tie` for the whole experience; then the three moments that
decided it; then, for the better one, every defect you met, most serious first, with what you did and what happened; then a 0-10
launch score for each. "Tie" is a fair answer.

For this comparison also do these ordinary things in both: play a video, then move a dial and look at something else; on the wall open
"Keep my feeds", open that link in a second separate browser context, teach the feed in one and merely open it in the other, reload both;
delete the online copy in one and go on using the other; type "sourdough baking", "chess openings" and "saxophone".
