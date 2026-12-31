"""Two open tabs never erase each other's work, and deleted means deleted."""
from common import *

Z, D = "Space", "Pottery"
X, Y = "sourdough", "bouldering"


def delete(page, name):
    fid = feed(page, name)["id"]
    d = algo_open(page)
    b = d.locator("[data-a=del]")
    if not b.count():
        b = d.get_by_role("button", name=re.compile("delete|remove this feed", re.I))
    need(b.count(), "the algorithm dialog has no way to delete the feed")
    b.first.click()
    page.wait_for_timeout(400)
    if feed(page, name):  # many designs ask once more
        page.locator("dialog[open]").get_by_role("button", name=re.compile("delete", re.I)).first.click()
    need(wait_until(lambda: all(f.get("id") != fid for f in state(page)["feeds"]), 4, page=page), f"deleting {name} did not remove it")
    return fid


def check(browser):
    ctx = context(browser)
    one = new_page(ctx)
    start(one, [Z, D])
    two = new_page(ctx)
    two.goto(FEEDS)
    home(two)
    # Tab 2 already has a dialog open while tab 1 makes a feed: the moment a stale copy is most likely.
    two.locator("[data-new]").first.click()
    two.locator("dialog[open] form input[name=n]").fill(Y)
    add_from_wall(one, X)
    one.wait_for_timeout(600)
    box = two.locator("dialog[open] form input[name=n]")
    need(box.count(), "work in another tab closed the dialog this person was typing in")
    box.press("Enter")
    need(wait_until(lambda: feed(two, Y), 6, page=two), f"tab 2 could not make {Y}")
    now = open_feed(two, Z)
    press(two, now[0]["id"], "data-up")
    two.wait_for_timeout(500)
    learned = prof(feed(two, Z))
    need(learned, "More taught the feed nothing")

    # A dial moved in tab 2 while tab 1 saves something else.
    dlg = algo_open(two)
    dlg.locator("[data-dial=odd]").fill("85")
    others = open_feed(one, D)
    press(one, others[0]["id"], "data-up")
    one.wait_for_timeout(600)
    pot = prof(feed(one, D))
    need(pot, "More taught the feed nothing")
    if two.locator("dialog[open]").count():
        algo_close(two)

    for t in (one, two):
        t.reload()
        t.wait_for_timeout(700)
        names = [f.get("name") for f in state(t)["feeds"]]
        for n in (X, Y, Z, D):
            need(feed(t, n), f"after both tabs were used, {n} is gone; left are {names}")
        need(prof(feed(t, Z)) == learned, f"{Z} forgot what tab 2 taught it")
        need(prof(feed(t, D)) == pot, f"{D} forgot what tab 1 taught it")
        need(feed(t, Z)["dials"].get("odd") == 85, f"the dial moved in tab 2 is back at {feed(t, Z)['dials'].get('odd')}")

    # Tab 2 is looking at the very feed that tab 1 deletes.
    there = open_feed(two, D)
    open_feed(one, D)
    fid = delete(one, D)
    two.wait_for_timeout(600)
    c = card(two, there[1]["id"])
    if c.count() and c.is_visible():
        try:
            press(two, there[1]["id"], "data-up")
        except PWTimeout:
            pass
    two.wait_for_timeout(500)
    act = open_feed(two, Z)
    press(two, act[1]["id"], "data-down")
    two.wait_for_timeout(500)
    for t in (one, two):
        t.reload()
        t.wait_for_timeout(700)
        need(all(f.get("id") != fid and f.get("name") != D for f in state(t)["feeds"]), f"{D} was deleted in one tab and came back because the other was still open")
        need(all(feed(t, n) for n in (X, Y, Z)), "deleting one feed took another with it")
    errs = one.errors + two.errors
    need(not errs, f"the page broke while two tabs were open: {errs[:1]}")
    return "feeds, learning and dials from both tabs survived and a deleted feed stayed deleted"


run(check)
