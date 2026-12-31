"""Pick, type, start, play, send, More, reload: everything is where the person left it."""
from common import *

A, B = "Space", "bouldering"


def check(browser):
    page = new_page(context(browser))
    start(page, [A], [B])
    now = open_feed(page, A)
    vids = [c for c in now if c["video"]]
    need(len(vids) >= 3, f"{A} has only {len(vids)} videos on screen")
    played, sent, liked = vids[0], vids[1], vids[2]

    press(page, played["id"], "data-play")
    vid = played["id"][3:]
    frame = page.locator(f'iframe[src*="{vid}"]')
    try:
        frame.first.wait_for(timeout=8000)
    except PWTimeout:
        raise Fail(f"pressing play on “{played['title']}” showed no player for that video")
    box = frame.first.bounding_box()
    need(box and box["width"] > 150 and box["height"] > 80, "the player that opened is too small to watch")

    press(page, sent["id"], "data-send")
    target = feed(page, B)["id"]
    page.locator(f'dialog[open] [data-to="{target}"]').click()
    need(gone(page, sent["id"]), f"“{sent['title']}” is still in {A} after it was sent to {B}")

    before = json.dumps(prof(feed(page, A)), sort_keys=True)
    press(page, liked["id"], "data-up")
    page.wait_for_timeout(500)
    need(json.dumps(prof(feed(page, A)), sort_keys=True) != before, "pressing More taught the feed nothing")

    top = open_feed(page, B)[0]
    need(top["id"] == sent["id"], f"the card sent to {B} is not first there; first is “{top['title']}”")

    saved = {n: feed(page, n) for n in (A, B)}
    page.reload()
    page.wait_for_timeout(800)
    for n in (A, B):
        f = feed(page, n)
        need(f, f"after a reload the feed {n} is gone")
        for k in ("terms", "by"):
            need(prof(f, k) == prof(saved[n], k), f"after a reload {n} no longer knows what it learned")
        need(f.get("dials") == saved[n].get("dials"), f"after a reload the dials of {n} moved")
    need(open_feed(page, B)[0]["id"] == sent["id"], f"after a reload the sent card is no longer first in {B}")
    left = open_feed(page, A)
    need(all(c["id"] != sent["id"] for c in left), f"after a reload the sent card is back in {A}")

    home(page)
    for n in (A, B):
        tile = page.locator(f'.tile[data-open="{feed(page, n)["id"]}"] .n')
        ok = wait_until(lambda: re.search(r"[1-9]\d*", tile.inner_text()) and not re.search(r"nothing", tile.inner_text(), re.I), 25, page=page)
        need(ok, f"{A} still has {len(left)} unseen cards, yet the {n} tile says “{tile.inner_text()}” instead of how many are waiting")

    open_feed(page, A)
    seen = page.locator("[data-kind=seen]")
    need(seen.count(), "there is no Seen list, so a person cannot find the video they just played")
    seen.first.click()
    need(wait_until(lambda: any(c["id"] == played["id"] for c in cards(page)), 8, page=page), f"“{played['title']}” was played but is not under Seen")
    need(all(c["id"] not in {x["id"] for x in left[3:9]} for c in cards(page)), "Seen also lists cards the person never touched")
    return "picked, typed, played, sent and liked; all of it survived a reload and the tiles count what is waiting"


run(check)
