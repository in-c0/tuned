"""What was forgotten, switched off or undone really is, also with an answer on its way, a second tab, and replays. Each case is a fault an independent review found."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import importlib.util
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "watching.py")).read().split("\ndef check(b):")[0]
exec(src.split("from common import *")[1])

NEXT = {"next": [{"label": "Small boat repairs", "wish": "Repairing small wooden boats by hand, slowly"}, {"label": "Knots at sea", "wish": "Old sailors' knots shown one at a time"}]}
F = "Late night"


def ready(p, sent, hold, status=None):
    p.route("**youtube-nocookie.com/**", lambda r: r.fulfill(body=PLAYER, content_type="text/html"))
    if "localhost" in BASE: p.route("**/api/discover?**", live); p.route("**/api/discover/channels?**", live)
    def nxt(r):
        sent.append(json.loads(r.request.post_data))
        if hold is not None and hold.get("on"): hold["route"] = r; return
        if status and status.get("busy"): return r.fulfill(status=503, json={"error": "busy"})
        r.fulfill(json=NEXT)
    p.route("**/api/discover/next", nxt)


def begin(p):
    p.goto(FEEDS); p.wait_for_selector("[data-empty]"); p.locator("[data-empty]").first.click(); p.locator("dialog[open] .big").click(); p.wait_for_function("location.hash.startsWith('#f=')"); settle(p, F, 60)


grew = lambda p: [x["label"] for x in feed(p, F)["paths"] if x.get("grew")]


def check(b):
    c = context(b); p = new_page(c); sent, hold, status = [], {}, {}; ready(p, sent, hold, status); begin(p); q0 = [x["q"] for x in feed(p, F)["paths"]]
    need(len(q0) == 5, f"it began with {len(q0)} subjects")
    # 1 forgetting one leaves nothing of it
    play(p, 0, 60); need(lessons(p, F), "nothing learned"); p.click("[data-w=forget]"); p.wait_for_timeout(300); p.reload(); settle(p, F, 60)
    need(not lessons(p, F) and not feed(p, F)["channels"] and "Becoming" not in p.locator(".status").inner_text(), "Forget it left the maker or the subject behind")
    # 8 the same minute again and again is one minute; the same video twice is one lesson
    card0 = p.locator(".item:has([data-play])").first; cid = card0.get_attribute("data-id"); card0.locator("[data-play]").click(); fr = f'.item[data-id="{cid}"] iframe'; p.wait_for_selector(fr); p.wait_for_timeout(1700)
    post = lambda t: p.evaluate("([s,t])=>document.querySelector(s).contentWindow.postMessage(JSON.stringify({step:t}),'*')", [fr, t])
    for _ in range(7):
        for t in range(0, 11, 2): post(t)
    p.wait_for_timeout(300); need(not lessons(p, F), "the first tenth seven times counted as half")
    for t in range(10, 62, 2): post(t)
    p.wait_for_timeout(400); need(len(lessons(p, F)) == 1, "half watched and not learned")
    # 3 a busy answer does not send the same titles again, and each goes once
    status["busy"] = 1; play(p, 1, 60); play(p, 2, 60); p.wait_for_timeout(400); need(len(sent) == 1 and len(sent[0]["kept"]) == 3, f"after three: {[len(x['kept']) for x in sent]}"); need(set(sent[0]) == {"q", "kept"}, f"more than titles was sent: {list(sent[0])}")
    play(p, 3, 60); play(p, 4, 60); need(len(sent) == 1, "a busy server was asked again with the same titles"); status.clear()
    # 2 an answer on its way loses to forgetting
    hold["on"] = 1; play(p, 5, 60); p.wait_for_timeout(300); need(len(sent) == 2 and not set(sent[0]["kept"]) & set(sent[1]["kept"]), "a title was sent twice")
    p.click("[data-algo]"); p.click("[data-a=reset]"); p.wait_for_timeout(300); hold["route"].fulfill(json=NEXT); p.wait_for_timeout(900); need(not grew(p) and not lessons(p, F), f"it grew {grew(p)} after it was told to forget"); hold.clear()
    # undo brings it all back, and another tab does not take it away again
    p.click("[data-undo]"); p.wait_for_timeout(400); need(len(lessons(p, F)) == 6, f"undo brought back {len(lessons(p, F))} of 6")
    two = new_page(c); ready(two, [], None); two.goto(FEEDS + "#f=" + feed(p, F)["id"]); settle(two, F, 60); press(two, cards(two)[0]["id"], "data-up"); two.wait_for_timeout(400); need(len(lessons(two, F)) == 6, "the other tab withdrew it again")
    # 5 what its owner added stays
    p.reload(); settle(p, F, 60); p.evaluate("""k=>{const s=JSON.parse(localStorage.getItem(k));s.feeds[0].channels=[{id:'UC'+'a'.repeat(22),name:'Mine'}];localStorage.setItem(k,JSON.stringify(s))}""", KEY); p.reload(); settle(p, F, 60)
    p.click("[data-algo]"); p.click("[data-a=unwatch]"); p.wait_for_timeout(400); need([x["name"] for x in feed(p, F)["channels"]] == ["Mine"], "a channel its owner chose was forgotten too"); need(not lessons(p, F), "watching was not forgotten")
    # 6 Not here and back
    vid = play(p, 0, 60); press(p, vid, "data-down"); p.wait_for_timeout(300); need(not lessons(p, F), "Not here kept the lesson"); p.click("[data-undo]"); p.wait_for_timeout(400); need(len(lessons(p, F)) == 1, "undoing Not here lost what watching had taught")
    # 9 a subject given in one tab is not taken away by the other
    two.reload(); settle(two, F, 60); set_algo(p, fields={"query": "small wooden boats"}); p.wait_for_timeout(300); play(two, 1, 60); need(feed(two, F)["query"] and not feed(two, F).get("open"), "the other tab made it a feed without a subject again")
    # a maker forgotten by name is not asked for again, and a title forgotten and watched again is not sent again
    e = context(b); g = new_page(e); out2 = []; ready(g, out2, None); begin(g); play(g, 0, 60); by = lessons(g, F)[0]["b"]
    asked2 = []; g.on("request", lambda r: asked2.append(r.url) if "/api/discover?" in r.url else None)
    ch = lessons(g, F)[0].get("c", {}).get("id", "none"); g.click("[data-algo]"); g.locator('[data-forget="by"]').first.click(); algo_close(g); asked2.clear(); g.reload(); settle(g, F, 60)
    need("Becoming" not in g.locator(".status").inner_text(), f"{by} was forgotten and the feed still says what it became from it"); need(not any("q=&yt=" in u and ch in u for u in asked2), "a maker forgotten by name is still asked for")
    for n in (1, 2): v = play(g, n, 60)
    need(wait_until(lambda: len(out2) == 1, 5, page=g), "it did not ask after three"); g.wait_for_timeout(800)
    first = set(out2[0]["kept"]); g.click(f'.item[data-id="{v}"] [data-w=forget]'); g.wait_for_timeout(300); g.reload(); settle(g, F, 60); g.click("[data-kind=seen]"); g.locator(f'.item[data-id="{v}"] [data-back]').click(); g.click("[data-kind=all]"); g.wait_for_timeout(500)
    if g.locator(f'.item[data-id="{v}"] [data-play]').count():
        i = g.evaluate("v=>[...document.querySelectorAll(\".item[data-id^='yt:']\")].filter(e=>e.querySelector('[data-play]')).findIndex(e=>e.dataset.id===v)", v); play(g, i, 60)
    for n in (2, 4, 6): play(g, n, 60)
    g.wait_for_timeout(600); need(len(out2) >= 2 and not first & set(t for x in out2[1:] for t in x["kept"]), f"a title left twice: {out2}"); need(not g.errors, f"page error: {g.errors}")
    need(not p.errors and not two.errors, f"page error: {p.errors + two.errors}")
    # 4 and 10 a copy asks before it sends; the rule for all can be stopped
    d = context(b); n = new_page(d); out = []; ready(n, out, None)
    import base64
    raw = base64.urlsafe_b64encode(json.dumps({"v": 1, "name": F, "query": "", "open": 1, "src": ["youtube"], "channels": [], "dials": {}, "paths": [{"q": "Space", "label": "Space"}, {"q": "Pottery", "label": "Pottery"}]}).encode()).decode().rstrip("=")
    n.goto(FEEDS + "#a=" + raw); n.locator("dialog[open] .big").click(); settle(n, F, 60); need(feed(n, F)["auto"] == 0, "a copy learns before anybody said so")
    play(n, 0, 60); need("go to our server" in n.locator(".learn").inner_text(), "the question does not say that titles are sent"); need(not n.locator("[data-w=all]").count(), "it offers every feed for something only this one does")
    n.click("[data-w=no]"); need(n.evaluate("localStorage.getItem('tuned.watch')") != "no", "No to one feed was taken for all"); n.click("[data-algo]"); need("go to our server" in n.locator("[data-auto-says]").inner_text(), "the switch does not say it either"); need(not n.errors, f"page error: {n.errors}")
    return "forgetting, switching off and undo hold against an answer on its way, a second tab, replays and a busy server; each title leaves once and with nothing else"


run(check)
