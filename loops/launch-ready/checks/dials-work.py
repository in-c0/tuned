"""Each dial, alone, visibly changes which videos a person gets."""
from common import *

NAME = "Space"
DIALS = ["credible", "fresh", "hard", "odd", "fun"]


def look(page, dials):
    set_algo(page, dials)
    settle(page, NAME)
    have = feed(page, NAME).get("dials") or {}
    wrong = [k for k, v in dials.items() if have.get(k) != v]
    need(not wrong, f"the {wrong[0] if wrong else ''} dial was moved and closed, but the change was not kept")
    v = first_videos(page)
    need(len(v) == 10, f"{NAME} offers only {len(v)} videos, too few to compare")
    return {c["id"] for c in v}


def check(browser):
    page = new_page(context(browser))
    start(page, [NAME])
    need(len(feed(page, NAME).get("channels") or []) >= 5, f"{NAME} has fewer than 5 channels, so this check needs another feed")
    open_feed(page, NAME)
    mid = {k: 50 for k in DIALS}
    base, moved = look(page, mid), {}
    for k in DIALS:
        low, high = look(page, {**mid, k: 0}), look(page, {**mid, k: 100})
        moved[k] = len(high - low)
    # The same settings must give the same videos, otherwise a random shuffle would look like five working dials.
    again = look(page, mid)
    say("videos that changed from 0 to 100:", moved)
    need(len(again - base) <= 1, f"with every dial back at 50 the first 10 videos are not the ones from before ({len(again - base)} differ), so the list shuffles by itself")
    dead = [f"{k} ({n} of 10)" for k, n in moved.items() if n < 3]
    need(not dead, "moving these dials from 0 to 100 barely changes the first 10 videos: " + ", ".join(dead))
    return f"every dial alone changes at least 3 of the first 10 videos: {moved}"


run(check)
