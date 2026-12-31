"""A forbidden word stays out, however short it is, and comes back when allowed again."""
from common import *

NAME = "AI engineering"


def has_ai(c):
    return re.search(r"(?<![^\W_])AI(?![^\W_])", c["title"], re.I)


def check(browser):
    page = new_page(context(browser))
    start(page, [NAME])
    open_feed(page, NAME)
    before = show_all(page)
    need(all(c["title"] for c in before), "some cards have no readable title")
    ai, other = [c for c in before if has_ai(c)], [c for c in before if not has_ai(c)]
    say(f"before: {len(ai)} cards with AI in the title, {len(other)} without")
    need(ai, f"no card of {NAME} has AI in its title, so there is nothing to forbid")

    set_algo(page, fields={"less": "AI"})
    if other:
        settle(page, NAME)
    now = show_all(page)
    still = [c for c in now if has_ai(c)]
    need(not still, f"“AI” is on the never-show list, yet {len(still)} cards still have it, for example “{still[0]['title'] if still else ''}”")
    if other:
        kept = {c["id"] for c in now} & {c["id"] for c in other}
        need(len(kept) >= len(other) / 2, f"forbidding AI also removed cards without that word: {len(kept)} of {len(other)} are left")

    page.reload()
    page.wait_for_timeout(500)
    if other:
        open_feed(page, NAME)
        need(not [c for c in show_all(page) if has_ai(c)], "after a reload the forbidden word is back")
    else:
        open_feed(page, NAME, cards_needed=False)

    set_algo(page, fields={"less": ""})
    settle(page, NAME)
    back = {c["id"] for c in show_all(page)} & {c["id"] for c in ai}
    need(back, "after clearing the never-show list, the cards with AI did not come back")
    return f"forbidding AI hid all {len(ai)} such cards and nothing much else; clearing it brought {len(back)} back"


run(check)
