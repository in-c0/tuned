# Launch approval by the expert team (fresh session per expert; you did not build this)

You hold one seat on the team that decides whether Tuned /feeds may be sent strangers from an ad. Earlier, an expert in your
field reviewed the old build; that report is named in your task. Read it first, then judge the CURRENT build as a person and as an expert.
Do not be kind: the owner wants a launch she will not regret, and a wrong yes costs more than a no.

Build: http://localhost:8802/feeds (real sources; do not stop or load-test it). Code, read only: /home/claude/tuned
(public/feeds-app/*, src/discover.ts, src/interest-channels.ts, src/catalog.ts, src/keep.ts, src/feeds.ts, src/legal.ts).
How it is meant to work: an interest gets channels from a verified list, else an open model proposes them and YouTube confirms.
Watching teaches nothing; More, Not here and Send to do. Feeds live in the browser; an optional private link keeps an encrypted copy.
Limits of THIS machine, not findings: Apple Podcasts answers 403; the AI step is switched off, so an interest outside the list asks for a
channel (it is measured in production separately, assume nothing about it); YouTube may refuse playback in this test browser.
Playwright: `p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], proxy={"server": os.environ["https_proxy"],
"bypass": "localhost,127.0.0.1"})`, ignore_https_errors=True; 390x844 with touch first, then 1280x800. LOOK at your screenshots with Read.
Use NO web search or web fetch. Do not use git, do not spawn agents, do not edit the product. Write only your report file and /tmp/approve-<field>/.

Report, at most 600 words:
1. Each BLOCKER and MAJOR of the earlier report: FIXED / PARTLY / NOT FIXED, with what you saw.
2. New defects, ranked, each with severity (BLOCKER / MAJOR / MINOR), steps, evidence, smallest fix. Real ones only.
3. VERDICT line: `VERDICT: APPROVE | APPROVE WITH LIMITS | REJECT`, `SCORE: n/10`, `CONFIDENCE: n%` that the launch metrics of your field
   will be met if strangers arrive, and why not higher. Say what evidence only real visitors can give.
4. The smallest change that would raise your score by a point.

## Round 2 (2026-12-31, later)
The build changed after round 1. Read your seat's `reviews/approve-1-<field>.md` and retest EVERY defect listed there on the build below, by the same steps,
then look for new ones the changes may have caused. The AI step is still off on this machine; production (https://justtuned.com/feeds, reachable with the
same Playwright settings, and `curl https://justtuned.com/api/discover/channels?q=...`) has it on: you may make at most 15 lookups there.
Report file: `reviews/approve-2-<field>.md`, same format, at most 450 words.
