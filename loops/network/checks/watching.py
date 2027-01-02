"""Watching teaches a feed only after a yes, only what was really watched, only that feed, and it can be taken back. A feed can begin with no subject at all and grow one.
The player is a stand-in that reports time the way YouTube's does; qa/player.mjs asks the real one."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

PLAYER = """<script>let on=0;addEventListener('message',e=>{let d;try{d=JSON.parse(e.data)}catch{return}if(d.event==='listening')on=1;if(d.step!==undefined&&on)parent.postMessage(JSON.stringify({event:'infoDelivery',info:{currentTime:d.step,duration:100,playerState:1}}),'*')})</script>"""


def live(r):
    q = urllib.request.Request(r.request.url.replace(BASE, "https://justtuned.com"), data=r.request.post_data_buffer, headers={"user-agent": "tuned-ops-verifier/1.0", "content-type": "application/json", "origin": "https://justtuned.com"}, method=r.request.method)
    try:
        with urllib.request.urlopen(q, timeout=90) as a: r.fulfill(body=a.read(), content_type="application/json")
    except urllib.error.HTTPError as e: r.fulfill(status=e.code, body=e.read())


CLOCK = "(()=>{const now=Date.now.bind(Date);window.__ahead=0;Date.now=()=>now()+window.__ahead})()"


def tick(p, fr, t, step=2):
    """The page trusts no video that runs faster than a clock, so its clock runs along."""
    p.evaluate("async([s,t,d])=>{window.__ahead+=d*1000;document.querySelector(s).contentWindow.postMessage(JSON.stringify({step:t}),'*');await new Promise(r=>setTimeout(r,25))}", [fr, t, step])


def play(p, n=0, upto=60, step=2):
    c = p.locator(".item[data-id^='yt:']:has([data-play])").nth(n); cid = c.get_attribute("data-id"); c.locator("[data-play]").click()
    fr = f'.item[data-id="{cid}"] iframe'; p.wait_for_selector(fr); p.wait_for_timeout(1700)
    for t in range(0, upto + 1, step): tick(p, fr, t, step)
    p.wait_for_timeout(500); return cid


lessons = lambda p, name: [l for l in feed(p, name)["lessons"] if l.get("a") and not l.get("x")]


def check(b):
    p = new_page(context(b)); p.add_init_script(CLOCK); asked = []
    p.route("**youtube-nocookie.com/**", lambda r: r.fulfill(body=PLAYER, content_type="text/html"))
    nexts = []
    def nxt(r):
        nexts.append(json.loads(r.request.post_data)); r.fulfill(json={"next": [{"label": "Small boat repairs", "wish": "Repairing small wooden boats by hand, slowly"}, {"label": "Knots at sea", "wish": "Old sailors' knots shown one at a time"}, {"label": "x", "wish": "y"}]})
    if "localhost" in BASE: p.route("**/api/discover?**", live); p.route("**/api/discover/channels?**", live)
    p.route("**/api/discover/next", nxt)
    start(p, ["Pottery", "Space"]); home(p); open_feed(p, "Pottery"); other = json.dumps(feed(p, "Space"), sort_keys=True)
    # a few seconds, or a jump to the end, is not watching
    play(p, 0, 20); need(not p.locator(".learn").count(), "asked after twenty of a hundred seconds")
    cid = play(p, 1, 0); p.evaluate("s=>document.querySelector(s).contentWindow.postMessage(JSON.stringify({step:95}),'*')", f'.item[data-id="{cid}"] iframe'); p.wait_for_timeout(400)
    need(not p.locator(".learn").count(), "jumping to the end counted as watching")
    need(not lessons(p, "Pottery"), "it learned before anybody agreed")
    c9 = p.locator(".item[data-id^='yt:']:has([data-play])").nth(3); i9 = c9.get_attribute("data-id"); c9.locator("[data-play]").click(); f9 = f'.item[data-id="{i9}"] iframe'; p.wait_for_selector(f9); p.wait_for_timeout(1700)
    for t in range(0, 61, 2): p.evaluate("([s,t])=>document.querySelector(s).contentWindow.postMessage(JSON.stringify({step:t}),'*')", [f9, t])
    p.wait_for_timeout(300); need(not p.locator(".learn").count(), "a minute in an instant, which is dragging, counted as watching")
    play(p, 2, 60); need(p.locator(".learn").count() == 1, "nothing asked after most of a video"); need(not lessons(p, "Pottery"), "it learned before the answer")
    p.click("[data-w=here]"); need(len(lessons(p, "Pottery")) == 1, "a yes did not count the video it was asked about")
    need(json.dumps(feed(p, "Space"), sort_keys=True) == other, "another feed changed"); need(feed(p, "Space")["auto"] == 0, "only here turned it on elsewhere")
    p.click("[data-w=forget]"); need(not lessons(p, "Pottery") and not prof(feed(p, "Pottery"), "by"), "Forget it left something behind")
    c = p.locator(".item:has([data-play])").nth(4); c.locator("[data-play]").click(); p.click("[data-w=off]"); p.wait_for_timeout(200); need(p.locator("[data-w=off]").count() == 0, "Not from this one does nothing")
    play(p, 5, 60); need(len(lessons(p, "Pottery")) == 1, "a second video was not learned from")
    # one answer for all
    d = algo_open(p); d.locator("[data-auto]").click(); algo_close(p); play(p, 6, 60); need(len(lessons(p, "Pottery")) == 1, "it learned while it was off"); need(not nexts, "titles were sent from a feed that has a subject")
    # begins empty
    home(p); p.click("[data-new]"); p.click("[data-empty]"); p.locator("dialog[open] .big").click(); p.wait_for_function("location.hash.startsWith('#f=')"); settle(p, "the empty feed", 60)
    f = feed(p, "Late night"); need(f and not f["query"] and len(f["paths"]) >= 3, "the empty feed has a subject"); began = [x["q"] for x in f["paths"]]
    makers = {c["maker"] for c in cards(p)}; need(len(makers) >= 4, f"an empty feed began with only {len(makers)} makers")
    for n in range(3): play(p, n * 2, 60)
    need(wait_until(lambda: any(x.get("grew") for x in feed(p, "Late night")["paths"]), 10, page=p), "three videos watched and it did not grow")
    f = feed(p, "Late night"); need(len(nexts) == 1 and len(nexts[0]["kept"]) == 3 and not nexts[0]["q"], f"sent {nexts}"); need([x["label"] for x in f["paths"]][:2] == ["Small boat repairs", "Knots at sea"], "it did not grow where it was told")
    need("Small boat repairs" in p.locator(".status").inner_text(), "it does not say what it became")
    p.click("[data-algo]"); p.click("[data-a=reset]"); p.wait_for_timeout(500); f = feed(p, "Late night"); need(not lessons(p, "Late night") and not any(x.get("grew") for x in f["paths"]), "Forget all left what it grew into")
    need(p.evaluate("document.documentElement.scrollWidth<=innerWidth"), "the page is wider than the phone"); need(not p.errors, f"page error: {p.errors}")
    return f"asked once after most of a video, learned only after a yes and only there, forgot on request; a feed begun with {', '.join(began[:3])}… grew after three videos"


run(check)
