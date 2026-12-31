# Brief for one expert (fresh session, consulted, you do not edit the product)

Product: Tuned, "Your interests. Your algorithms." A web app where every interest has its own feed and its own algorithm,
kept in the visitor's browser, above YouTube, papers, podcasts, GitHub and Hacker News. For people with hundreds of
interests whose one YouTube account blends everything, so one tempting video ruins the recommendations.
Owner's goal: launch-ready end to end, before a 50-second ad sends strangers to /feeds on their phones.
Her words for the product: "independent feed per interest, own algorithm/history, inspectable, editable, exportable/shareable
preferences, sliders"; "a universal, user-owned recommendation engine that sits above existing content platforms".
Live build, running locally with real sources: http://localhost:8801/feeds  (do not stop this server)
Code (read only): /home/claude/tuned-base  : public/feeds-app/{feeds.js,rank.js,direct.js,starters.js,feeds.css}, src/discover.ts, src/feeds.ts
Known: the server has no YouTube Data API key. Workers AI (open models such as Llama and Qwen), D1 and cron are available on
the same Cloudflare account. OpenAI and Anthropic APIs are forbidden by the owner. No purchases. No accounts exist for /feeds.

Drive it as a person would with Playwright (python `playwright` is installed; launch with
`p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], proxy={"server": os.environ["https_proxy"], "bypass": "localhost,127.0.0.1"})`,
ignore_https_errors=True). Use 390x844 with touch first, then 1280x800. Take screenshots into /tmp/toe-<your field>/ and LOOK at
them with the Read tool. Apple Podcasts answers 403 from this machine only; do not report that as a finding.
Do not write anywhere except /tmp/toe-<field>/ and the one report file you are given. Do not use git. Do not spawn agents.

Answer, in at most 900 words, plain English:
1. METHOD. "If I was the best of best in this field, what are the processes and tools I would use to achieve the goal behind
   the goal, and how would I figure out whether my results are good?" Look at how the best people really do it (web search,
   at most 6 calls, with links). Keep only what changes a decision here.
2. MISSING FIELD. One field nobody on this team covers that could sink the launch, or "none".
3. FINDINGS. What you did as a person, then a ranked list. Each: severity (BLOCKER = do not send strangers here; MAJOR; MINOR),
   what you did, what happened, evidence (screenshot path or file:line), the smallest fix. Real defects only, no wish list.
4. TARGET METRICS. The 2-3 numbers from your field that decide whether launch worked, with a threshold and its source, and how
   to measure each without tracking what a person watches.
5. CUT. What you would remove or not build.
6. VERDICT: NOT READY / READY WITH LIMITS / READY, a score 0-10, and the single change that would raise it most.
