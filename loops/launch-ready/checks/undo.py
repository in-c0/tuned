"""One slip of the thumb costs nothing."""
from common import *

NAME = "Space"


def check(browser):
    page = new_page(context(browser))
    start(page, [NAME])
    vids = [c for c in open_feed(page, NAME) if c["video"]]
    need(len(vids) >= 4, f"{NAME} has only {len(vids)} videos on screen")
    # Something real is learned first, so "back to before" is not the same as "empty".
    press(page, vids[0]["id"], "data-up")
    page.wait_for_timeout(400)
    for attr, label, c in (("data-down", "Not here", vids[1]), ("data-known", "Known", vids[2])):
        f = feed(page, NAME)
        before = json.dumps([prof(f), prof(f, "by")], sort_keys=True)
        need(prof(f), "More taught the feed nothing, so undo cannot be judged")
        press(page, c["id"], attr)
        need(gone(page, c["id"]), f"{label} left the card on screen")
        f = feed(page, NAME)
        if attr == "data-down":
            need(json.dumps([prof(f), prof(f, "by")], sort_keys=True) != before, "Not here taught the feed nothing, so undo has nothing to take back")
        undo = page.locator("[data-undo]:visible")
        need(wait_until(lambda: undo.count(), 2, page=page), f"after {label} there is no Undo to press")
        undo.first.click()
        need(wait_until(lambda: any(x["id"] == c["id"] for x in cards(page)), 6, page=page), f"after {label} and Undo the card “{c['title']}” did not come back")
        page.wait_for_timeout(500)
        f = feed(page, NAME)
        need(json.dumps([prof(f), prof(f, "by")], sort_keys=True) == before, f"after {label} and Undo the feed still remembers the slip")
        need(c["id"] not in prof(f, "done"), f"after {label} and Undo the card is still marked as handled")
    page.reload()
    open_feed(page, NAME)
    ids = {x["id"] for x in show_all(page)}
    need({vids[1]["id"], vids[2]["id"]} <= ids, "after a reload an undone card is missing again")
    return "Not here and Known can both be undone: the card returns and the learned words are exactly as before"


run(check)
