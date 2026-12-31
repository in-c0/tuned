"""Six interests a stranger types on a phone each become a feed of real, varied videos."""
import time
from common import *

NAMES = ["carburetors", "bouldering", "sourdough", "jazz piano", "한국 도자기", "woodworking"]


def verdict(now):
    ten = now[:10]
    vids = [c for c in ten if c["video"]]
    makers = {c["maker"] for c in vids if c["maker"]}
    ids = [c["id"] for c in now if c["video"]]
    twice = len(ids) != len(set(ids))
    return len(vids) >= 6 and len(makers) >= 3 and not twice, f"{len(vids)} videos in the first {len(ten)} cards from {len(makers)} makers{', one shown twice' if twice else ''}", {c["id"] for c in vids}


def check(browser):
    page = new_page(context(browser))
    start(page, typed=NAMES)
    bad, sets = [], {}
    for n in NAMES:
        open_feed(page, n, cards_needed=False)
        end, streak, text, ids = time.time() + 25, 0, "", set()
        while time.time() < end and streak < 2:
            ok, text, ids = verdict(cards(page))
            streak = streak + 1 if ok else 0
            page.wait_for_timeout(700)
        say(f"{n}: {text}; e.g. {[c['title'][:50] for c in cards(page)[:3]]}")
        if streak < 2:
            bad.append(f"{n} ({text})")
            if len(bad) >= 4:
                break
        else:
            sets[n] = ids
    need(not bad, "after 25 s these typed interests were not a feed of videos: " + "; ".join(bad))
    # A page that shows everyone the same popular videos would pass the counts above.
    for i, a in enumerate(NAMES):
        for b in NAMES[i + 1:]:
            need(len(sets[a] & sets[b]) <= 2, f"{a} and {b} show {len(sets[a] & sets[b])} of the same videos, so the feed is not about what was typed")
    return "six typed interests each show at least 6 videos in the first 10, from 3 or more makers, none twice"


run(check)
