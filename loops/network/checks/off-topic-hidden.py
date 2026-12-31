"""What was judged to be about something else is not in the feed, whoever made it; what nobody judged is still shown."""
from datetime import datetime, timedelta, timezone
from common import *

NAME = "Quantum physics"
MAKERS = ["PBS Space Time", "minutephysics", "Quanta Magazine", "Looking Glass Universe", "Sabine Hossenfelder", "Dr Ben Miles"]
ABOUT = ["Why Electrons Refuse to Sit Still", "The Double Slit, Filmed One Photon at a Time", "Entanglement Without the Mystery", "What a Wave Function Is Made Of",
         "Tunnelling Through Walls You Cannot Climb", "Bell Tests From a Rooftop", "Spin Is Not Rotation", "Superposition in a Jar", "Schrodinger Against His Own Cat",
         "How a Qubit Forgets", "Measuring Without Looking", "The Exclusion Principle Holds Up Stars"]
# Some carry the interest's own words: only the verdict can tell.
OTHER = ["I Was Wrong About Electric Cars", "Quantum Physics Fans: Our New Hoodies Are Here", "Why Rents Keep Rising", "My Morning Routine as a Physics Channel",
         "The Trouble With Bioplastics", "Moving My Studio to Lisbon"]
NEAR = ["A New Map of Dark Energy", "Fusion Reached a Record", "How Clocks Got So Good"]
UNJUDGED = ["Notes From the Lab, Part Nine", "A Question From the Audience", "The Chalkboard Session"]
PIXEL = b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;"


def made(titles, tag, days, fit=None):
    out = []
    for n, t in enumerate(titles):
        vid = f"{tag}{n:02d}" + "x" * (9 - len(tag))
        at = (datetime.now(timezone.utc) - timedelta(days=days + n)).isoformat().replace("+00:00", "Z")
        out.append({"id": f"yt:{vid}", "kind": "video", "source": "YouTube", "title": t, "url": f"https://www.youtube.com/watch?v={vid}", "by": MAKERS[n % 6], "text": "",
                    "thumb": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg", "at": at, "score": 1000, "seconds": 0, "t": "885", **({} if fit is None else {"fit": fit})})
    return out


def check(browser):
    # Off topic and near are the newest, so a feed that ignores the verdict puts them on top.
    off, near, about, plain = made(OTHER, "off", 0, 0), made(NEAR, "near", 0, 1), made(ABOUT, "about", 40, 2), made(UNJUDGED, "none", 20)
    items, asked = [*off, *near, *about, *plain], []
    ctx = context(browser)
    page = new_page(ctx)
    ctx.route(re.compile(r"^https://i\.ytimg\.com/"), lambda r: r.fulfill(status=200, content_type="image/gif", body=PIXEL))
    ctx.route(re.compile(r"^https://(api\.openalex\.org|itunes\.apple\.com)/"), lambda r: r.fulfill(status=200, headers={"access-control-allow-origin": "*"}, content_type="application/json", body='{"results":[]}'))

    def answer(r):
        asked.append(r.request.url)
        r.fulfill(status=200, content_type="application/json", body=json.dumps({"items": items, "sources": [{"name": "youtube", "ok": True, "n": len(items)}]}))
    ctx.route(re.compile(r"/api/discover\?"), answer)

    start(page, [NAME])
    first = open_feed(page, NAME)
    need(asked, "the feed never asked for anything, so nothing can be said about what it leaves out")
    eight = [c["id"] for c in first[:8]]
    fits = {i["id"]: i.get("fit") for i in items}
    title = {i["id"]: i["title"] for i in items}
    say("first 8:", [f"{fits.get(i)} {title.get(i, i)}" for i in eight])

    def off_topic(where):
        html = page.content()
        shown = [i["title"] for i in off if i["id"] in html or i["id"][3:] in html or i["title"] in html]
        need(not shown, f"{where}, {len(shown)} of 6 videos about something else are in {NAME}, first “{shown[0] if shown else ''}”")

    off_topic("on opening the feed")
    everything = {c["id"] for c in show_all(page)}
    off_topic("after Show more")
    lost = [i["title"] for i in about if i["id"] not in everything]
    need(not lost, f"{len(lost)} of 12 videos that are about {NAME} cannot be reached, first “{lost[0] if lost else ''}”")
    lost = [i["title"] for i in plain if i["id"] not in everything]
    need(not lost, f"{len(lost)} of 3 videos nobody judged were silently dropped, first “{lost[0] if lost else ''}”")
    ahead = None
    for i in eight:
        if fits.get(i) == 1:
            ahead = ahead or i
        need(not (ahead and fits.get(i) == 2), f"“{title.get(ahead)}”, which is only near {NAME}, stands above “{title.get(i)}”, which is about it")
    page.locator("[data-kind=watch]").first.click()
    page.wait_for_timeout(500)
    show_all(page)
    off_topic("under Watch")
    page.reload()
    settle(page, NAME)
    show_all(page)
    off_topic("after a reload")
    say("near ones shown:", sum(i["id"] in everything for i in near), "of 3")
    return "6 off-topic videos from the feed's own channels never appear, the 12 fitting and 3 unjudged ones can be reached, and no near one leads a fitting one"


run(check)
