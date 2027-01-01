"""Somebody's picks can be followed into one feed: marked with who chose them, teaching nothing, and gone again in one tap."""
from datetime import datetime, timedelta, timezone
from urllib.parse import unquote, urlsplit, parse_qs
from common import *

A, B, REF, WHO = "Pottery", "Tennis", "@sportstech", "Sportstech"
LABEL = re.compile(r"chosen by\s+sportstech", re.I)
PIXEL = b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;"


def item(tag, n, title, by, **more):
    vid = f"{tag}{n:02d}" + "x" * (9 - len(tag))
    at = (datetime.now(timezone.utc) - timedelta(days=2 + n)).isoformat().replace("+00:00", "Z")
    return {"id": f"yt:{vid}", "kind": "video", "source": "YouTube", "title": title, "url": f"https://www.youtube.com/watch?v={vid}", "by": by, "text": "",
            "thumb": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg", "at": at, "score": 1000, "seconds": 0, **more}


OWN = {A: [item("potown", n, f"Bowl number {w}", m, fit=2) for n, (w, m) in enumerate([("one", "Florian Gadsby"), ("two", "Jonthepotter"), ("three", "Ingleton Pottery"), ("four", "Florian Gadsby"), ("five", "Jonthepotter")])],
       B: [item("tenown", n, f"Rally number {w}", m, fit=2) for n, (w, m) in enumerate([("one", "Tennisnerd"), ("two", "Tennis TV"), ("three", "Intuitive Tennis"), ("four", "Tennisnerd"), ("five", "Tennis TV")])]}
GOOD = [item("via", n, t, "Kiln Letters", via=WHO, fit=2) for n, t in enumerate(["A Kiln Built Into a Hillside", "Glaze Chemistry on One Page", "Handles That Do Not Crack"])]
BAD = item("viaoff", 9, "A Smart Racket With Eleven Sensors", "Gear Desk", via=WHO, fit=0)


def learned(f):
    return json.dumps([f.get("lessons"), f.get("dials"), prof(f), prof(f, "by")], sort_keys=True, ensure_ascii=False)


def people(f):
    return [p for p in (f.get("people") or []) if isinstance(p, dict)]


def looks(page, name):
    """Every card of a feed, with the words on it."""
    open_feed(page, name)
    show_all(page)
    return {c["id"]: one_line(card(page, c["id"]).inner_text(), 600) for c in cards(page)}


def check(browser):
    ctx = context(browser)
    page = new_page(ctx)
    asked = []

    def reply(r, body):
        r.fulfill(status=200, headers={"access-control-allow-origin": "*"}, content_type="application/json", body=json.dumps(body))

    def discover(r):
        q = parse_qs(urlsplit(r.request.url).query).get("q", [""])[0].lower()
        mine = OWN[A] if "pottery" in q else OWN[B] if "tennis" in q else []
        reply(r, {"items": mine, "sources": [{"name": "youtube", "ok": True, "n": len(mine)}]})

    def from_people(r):
        # Like the real thing, it has nothing to give when nobody is named.
        hit = "sportstech" in unquote(r.request.url).lower()
        asked.append(r.request.url)
        reply(r, {"items": [*GOOD, BAD] if hit else [], "from": [{"ref": REF, "name": WHO, "kind": "agent"}] if hit else []})
    ctx.route(re.compile(r"^https://i\.ytimg\.com/"), lambda r: r.fulfill(status=200, content_type="image/gif", body=PIXEL))
    ctx.route(re.compile(r"^https://(api\.openalex\.org|itunes\.apple\.com)/"), lambda r: reply(r, {"results": []}))
    ctx.route(re.compile(r"/api/discover\?"), discover)
    ctx.route(re.compile(r"/api/people(\?|$)"), from_people)

    start(page, [A, B])
    theirs = {i["id"] for i in [*GOOD, BAD]}
    before_b = set(looks(page, B))
    before_a = set(looks(page, A))
    need(before_a >= {i["id"] for i in OWN[A]} and not before_a & theirs, f"{A} does not show its own five videos to begin with")
    press(page, OWN[A][0]["id"], "data-up")  # so that there is a lesson that could be bent
    page.wait_for_timeout(500)
    knew = {n: learned(feed(page, n)) for n in (A, B)}

    d = algo_open(page)
    box = d.locator("input[name=person]")
    need(box.count() and box.first.is_visible(), "the Algorithm dialog has no place to add somebody's Tuned feed")
    box.first.fill(REF)
    box.first.press("Enter")
    need(wait_until(lambda: d.locator("[data-unfollow]").count(), 12, page=page), f"after typing {REF} nobody is listed as followed; the dialog says: {one_line(d.inner_text(), 200)}")
    need(asked, f"{REF} was accepted without asking whether there is such a feed")
    algo_close(page)
    need(wait_until(lambda: people(feed(page, A)), 6, page=page), f"following {WHO} was not kept in {A}")
    got = people(feed(page, A))
    need(len(got) == 1 and got[0].get("ref") == REF and got[0].get("name") == WHO, f"{A} remembers the wrong person: {got}")

    def followed(when):
        now = looks(page, A)
        missing = [i["title"] for i in GOOD if i["id"] not in now]
        need(not missing, f"{when}, {len(missing)} of 3 picks from {WHO} are not in {A}, first “{missing[0] if missing else ''}”")
        bare = [i["title"] for i in GOOD if not LABEL.search(now[i["id"]])]
        need(not bare, f"{when}, the card “{bare[0] if bare else ''}” does not say it was chosen by {WHO}")
        need(BAD["id"] not in now, f"{when}, “{BAD['title']}”, judged to be about something else, still came into {A}")
        need(before_a <= set(now), f"{when}, {A} lost some of its own videos")
        said = [i["title"] for i in OWN[A] if LABEL.search(now[i["id"]])]
        need(not said, f"{when}, {A}'s own “{said[0] if said else ''}” is wrongly said to be chosen by {WHO}")

    followed("after following")
    need(not theirs & set(looks(page, B)) and not people(feed(page, B)), f"following {WHO} in {A} also reached {B}")
    page.reload()
    page.wait_for_timeout(800)
    followed("after a reload")
    other = looks(page, B)
    need(not theirs & set(other) and before_b <= set(other), f"after a reload {B} is not what it was before {A} followed {WHO}")
    for n in (A, B):
        need(learned(feed(page, n)) == knew[n], f"following {WHO} changed what {n} has learned or how its dials stand")

    open_feed(page, A)
    d = algo_open(page)
    b = d.locator("[data-unfollow]")
    need(b.count() == 1, f"the Algorithm dialog lists {b.count()} people to unfollow instead of one")
    b.first.click()
    algo_close(page)
    need(wait_until(lambda: not people(feed(page, A)), 6, page=page), f"{WHO} is still followed after one tap on unfollow")
    for when in ("after unfollowing", "after unfollowing and a reload"):
        left = theirs & set(looks(page, A))
        need(not left, f"{when}, {len(left)} picks from {WHO} are still in {A}")
        page.reload()
        page.wait_for_timeout(800)
    need(learned(feed(page, A)) == knew[A], f"unfollowing {WHO} changed what {A} has learned or how its dials stand")
    return f"{WHO}'s three fitting picks came into {A} alone, marked, taught nothing, survived a reload and left again"


run(check)
