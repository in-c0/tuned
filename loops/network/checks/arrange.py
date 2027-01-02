"""Feeds keep the order their owner gives them, and an archived one is out of the way and comes back with all it knew."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *


def check(b):
    p = new_page(context(b)); start(p, ["Pottery", "Space", "Tennis"]); home(p)
    names = lambda: p.eval_on_selector_all(".tile[data-open] b", "a=>a.map(x=>x.textContent)"); was = names(); last = was[-1]
    p.click("[data-arrange]"); p.locator("dialog li", has_text=last).locator("[data-m=top]").click(); p.keyboard.press("Escape"); p.wait_for_timeout(300)
    need(names()[0] == last, f"{last} was moved to the top and the page shows {names()}"); p.reload(); p.wait_for_selector(".tile"); need(names()[0] == last, "the order did not survive a reload")
    open_feed(p, last); c = cards(p)[0]; press(p, c["id"], "data-up"); p.wait_for_timeout(300); knew = prof(feed(p, last), "by"); need(knew, "More taught nothing")
    home(p); p.click("[data-arrange]"); p.locator("dialog li", has_text=last).locator("[data-m=away]").click(); p.keyboard.press("Escape"); p.wait_for_timeout(300)
    need(last not in names(), "an archived feed is still on the home page"); other = was[0]
    open_feed(p, other); need(last not in p.locator(".zap").inner_text(), "an archived feed is still in the switcher strip")
    home(p); p.click("[data-arrange]"); p.locator("dialog [data-m=back]").click(); p.keyboard.press("Escape"); p.wait_for_timeout(300)
    need(last in names() and prof(feed(p, last), "by") == knew, "it did not come back as it was"); need(not p.errors, f"page error: {p.errors}")
    return f"{last} went to the top, was archived and came back with what it had learned"


run(check)
