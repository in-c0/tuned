"""What happens in one feed never reaches another."""
from datetime import datetime
from common import *

A, B = "Space", "Quantum physics"


def snap(page):
    f = feed(page, B)
    return json.dumps([f.get("profile"), f.get("dials")], ensure_ascii=False)


def check(browser):
    ctx = context(browser)
    ctx.clock.set_fixed_time(datetime.now())  # freshness and daily wildcards cannot move between the two looks
    page = new_page(ctx)
    start(page, [A, B])
    first = [c["id"] for c in open_feed(page, B)]
    order = [c["id"] for c in open_feed(page, B)][:10]
    if first[:10] != order:
        say("note: B's order already differs between two untouched visits; the second visit is the baseline")
    need(len(order) == 10, f"{B} shows only {len(order)} cards")
    kept, a0 = snap(page), json.dumps(feed(page, A).get("profile"))

    vids = [c for c in open_feed(page, A) if c["video"]]
    need(len(vids) >= 5, f"{A} has only {len(vids)} videos on screen")
    press(page, vids[0]["id"], "data-play")
    page.wait_for_timeout(500)
    press(page, vids[1]["id"], "data-up")
    press(page, vids[2]["id"], "data-down")
    need(gone(page, vids[2]["id"]), "Not here left the card on screen")
    press(page, vids[3]["id"], "data-known")
    need(gone(page, vids[3]["id"]), "Known left the card on screen")
    set_algo(page, {"credible": 0, "fresh": 100, "hard": 0, "odd": 100, "fun": 100}, {"more": "quantum", "less": "physics"})
    settle(page, A)
    f = feed(page, A)
    need(json.dumps(f.get("profile")) != a0 and f["dials"].get("odd") == 100, f"nothing done in {A} was saved, so isolation cannot be judged")

    need(snap(page) == kept, f"using {A} changed what {B} has learned or how its dials stand")
    after = [c["id"] for c in open_feed(page, B)][:10]
    same = sum(x == y for x, y in zip(order, after))
    need(after == order, f"using {A} reshuffled {B}: only {same} of its first 10 cards are where they were")
    need(snap(page) == kept, f"{B} changed by just being opened after {A} was used")
    return f"play, More, Not here, Known, dials and words in {A} left {B} byte-identical and in the same order"


run(check)
