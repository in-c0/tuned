"""A stranger at the bare address sees real videos without typing, one tap changes the whole set, and what they keep is theirs when they return."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../network/checks"))
from common import *

ids = lambda p: p.eval_on_selector_all(".strip .mini[data-id]", "a=>a.map(x=>x.dataset.id)")


def live(r):
    """A local build has no model to read a sentence with, so the answers come from production; the page under test is still the local one."""
    q = urllib.request.Request(r.request.url.replace(BASE, "https://justtuned.com"), headers={"user-agent": "tuned-ops-verifier/1.0"})
    with urllib.request.urlopen(q, timeout=90) as a: r.fulfill(body=a.read(), content_type="application/json")


def check(b):
    p = new_page(context(b))
    if "localhost" in BASE: p.route("**/api/discover?**", live)
    p.goto(BASE + "/")
    p.wait_for_selector(".strip .mini[data-id]", timeout=60000); one = ids(p)
    need(len(one) >= 4, f"the first example shows only {len(one)} videos")
    top = p.locator(".strip .mini img").first.bounding_box()
    need(top and top["y"] + top["height"] <= 844, "no video can be seen on a phone without scrolling")
    p.click('[data-demo="1"]'); p.wait_for_function("n=>{const a=[...document.querySelectorAll('.strip .mini[data-id]')].map(x=>x.dataset.id);return a.length&&!a.some(x=>n.includes(x))}", arg=one, timeout=60000)
    need(not p.evaluate(f"(JSON.parse(localStorage['{KEY}']||'{{}}').feeds||[]).length"), "looking at an example added a feed nobody asked for")
    want = ids(p)[1]; p.locator(".strip .mini").nth(1).click(); p.wait_for_selector("[data-algo]")
    p.wait_for_selector(f'[data-id="{want}"]'); need(p.locator("#app [data-id]").first.get_attribute("data-id") == want, "the tapped video is not the one on top")
    p.click("[data-algo]"); p.wait_for_function("location.hash.startsWith('#f=')")
    p.goto(BASE + "/"); p.wait_for_selector("[data-open]"); need(not p.locator("#demo").count(), "somebody with feeds of their own is shown the examples again")
    need(p.evaluate("document.documentElement.scrollWidth<=innerWidth"), "the page is wider than the phone"); need(not p.errors, f"page error: {p.errors}")
    return f"{len(one)} real videos before any typing, another set one tap later, and the kept feed is the home page next time"


run(check)
