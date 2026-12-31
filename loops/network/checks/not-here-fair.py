"""Three refusals must not turn a feed against its own subject."""
from common import *

NAME = "Quantum physics"


def check(browser):
    page = new_page(context(browser))
    start(page, [NAME])
    three = open_feed(page, NAME)[:3]
    before = json.dumps(feed(page, NAME).get("profile"), sort_keys=True)
    for c in three:
        press(page, c["id"], "data-down")
        need(gone(page, c["id"]), f"Not here left “{c['title']}” on screen")
    page.wait_for_timeout(500)
    f = feed(page, NAME)
    need(json.dumps(f.get("profile"), sort_keys=True) != before, "Not here was not remembered at all")
    turned = [f"{t} ({w})" for t, w in prof(f).items() if w < 0 and re.match(r"(quantum|physics?)$", t, re.I)]
    say("learned:", prof(f))
    need(not turned, f"after three Not here the feed {NAME} now avoids its own subject: {', '.join(turned)}")
    page.reload()
    after = open_feed(page, NAME)
    back = [c["title"] for c in after if c["id"] in {x["id"] for x in three}]
    need(not back, f"a refused card came back after a reload: {back[:1]}")
    own = {str(c.get("name", "")).strip().lower() for c in f.get("channels") or []}
    good = [c for c in after[:10] if c["video"] and c["maker"].lower() in own]
    need(len(good) >= 6, f"after three Not here only {len(good)} of the next {len(after[:10])} cards are videos from the feed's own channels")
    return f"three refusals left the subject words alone and {len(good)} of the next 10 cards are the feed's own videos"


run(check)
