"""One person puts out a page of ticked picks, another copies the feed, and nothing unticked, skipped or learned goes with it."""
import html as H
from urllib.parse import urlsplit
from common import *

NAME, OTHER, CURATOR = "Pottery", "quokka zorbing", "Quill Harrow"
YT = re.compile(r"(?:watch\?v=|youtu\.be/|/embed/|/shorts/|/vi/|yt:)([\w-]{11})")


def trouble(why):
    raise PWError(why)  # exit 2: nothing can be said about the product


def plain(s):
    return " ".join(re.findall(r"\w+", H.unescape(str(s)).lower()))


def tick(d, cid):
    box = d.locator(f'input[data-pick][value={json.dumps(cid)}]')
    need(box.count(), "a video the person pressed More on is not offered for publishing")
    try:
        box.first.check(timeout=2500)
    except PWTimeout:  # drawn as a chip: the label is what a person presses
        d.locator("label").filter(has=box).first.click()
    need(box.first.is_checked(), "pressing the tick box of a pick does not tick it")


def open_publish(page):
    b = page.locator("[data-publish]:visible")
    need(b.count(), "the feed has nothing to press that would publish it")
    b.first.click()
    d = page.locator("dialog[open]")
    d.wait_for()
    return d


def check(browser):
    # ---------- A chooses ----------
    a = context(browser)
    page = new_page(a)
    sent, answers = [], []
    a.on("request", lambda r: sent.append(r) if r.method != "GET" and "/api/public" in r.url else None)
    a.on("response", lambda r: answers.append(r) if r.request.method == "POST" and "/api/public" in r.url else None)
    start(page, [NAME], [OTHER])
    open_feed(page, NAME, cards_needed=False)
    try:
        settle(page, NAME, 30)
    except Fail:
        if re.search(r"did not answer|could not reach|nothing came back", page.locator("body").inner_text(), re.I):
            trouble("the sources did not answer, so there is nothing to publish")
        raise
    # Choices that differ from the starter's, so that a copy cannot be the starter once more.
    d = algo_open(page)
    d.locator("[data-dial=fun]").fill("15")
    d.locator("[data-dial=hard]").fill("90")
    d.locator("[data-ch]").last.click()
    algo_close(page)
    settle(page, NAME)
    vids = first_videos(page, 9)
    need(len(vids) >= 6, f"{NAME} has only {len(vids)} videos on screen")
    used = []

    def another():
        """Every press may re-order the feed, so the next card is always picked from what is on screen now."""
        settle(page, NAME)
        c = next((c for c in cards(page) if c["video"] and c["id"] not in used), None)
        need(c, f"{NAME} ran out of videos after {len(used)} were handled")
        used.append(c["id"])
        return c

    def liked():
        c = another()
        press(page, c["id"], "data-up")
        return c

    one, two, held = liked(), liked(), liked()  # two to publish, one to hold back
    skipped = another()
    press(page, skipped["id"], "data-down")
    need(gone(page, skipped["id"]), "Not here left the card on screen")
    known = another()
    press(page, known["id"], "data-known")
    need(gone(page, known["id"]), "Known left the card on screen")
    played = another()
    press(page, played["id"], "data-play")
    page.wait_for_timeout(500)
    mine = feed(page, NAME)
    need(mine["dials"].get("fun") == 15 and mine["dials"].get("hard") == 90 and mine.get("lessons") and mine.get("log"), "what the person did in the feed was not saved, so nothing can be said about what leaks")

    d = open_publish(page)
    boxes = d.locator("input[data-pick]")
    boxes.first.wait_for(state="attached")
    need(d.locator("input[data-pick]:checked").count() == 0, f"{d.locator('input[data-pick]:checked').count()} picks were ticked before the person ticked any")
    for c in (one, two):
        tick(d, c["id"])
    need(d.locator(f'input[data-pick][value={json.dumps(held["id"])}]').count(), "the third video the person pressed More on is not offered for publishing")
    d.locator("input[name=curator]").fill(CURATOR)
    page.wait_for_timeout(600)
    need(not sent, "something was sent to the public side before the person pressed publish")
    d.locator("[data-publish-go]").click()
    link = d.locator("input[data-public-link]")
    url = wait_until(lambda: link.count() and re.search(r"/c/[\w-]+", link.first.input_value()) and link.first.input_value(), 40, page=page)
    if not url:
        said = one_line(d.inner_text(), 220) if d.count() else ""
        body = ""
        for r in answers:
            try:
                body += f" {r.status} {r.text()[:300]}"
            except PWError:
                body += f" {r.status}"
        if re.search(r"youtube[^.]*(not|n't|n’t) (answer|respond|reach)|(not|n't|n’t) (reach|ask) youtube", said + body, re.I):
            trouble(f"publishing was refused because YouTube did not answer:{one_line(body, 200)}")
        if any(r.status == 429 for r in answers):
            trouble(f"this address has used up its new pages, so publishing cannot be tried now:{one_line(body, 160)}")
        raise Fail(f"after pressing publish no public link appeared; the dialog says: {said}{one_line(body, 160)}")
    path = urlsplit(url).path
    need(re.fullmatch(r"/c/[\w-]+", path), f"the public link leads to {path}")
    posted = " ".join(r.post_data or "" for r in sent if r.method == "POST")
    need(one["id"] in posted and two["id"] in posted, "the two ticked videos were not what was sent for publishing")
    secrets = {"the unticked video": held["id"][3:], "a refused video": skipped["id"][3:], "a video put aside as known": known["id"][3:], "a played video": played["id"][3:], "the name of another interest": OTHER}
    out = [k for k, v in secrets.items() if v.lower() in posted.lower()]
    need(not out, f"publishing told the server about {', '.join(out)}")

    # ---------- B reads and copies ----------
    b = context(browser)
    heard = []

    def tap(route):
        try:
            r = route.fetch(max_redirects=0)
            if re.search(r"html|json", r.headers.get("content-type", "")):
                heard.append((r.status, route.request.url, r.text()))
            route.fulfill(response=r)
        except PWError:
            try:
                route.abort()
            except PWError:
                pass
    # B's own discovery stays silent: whatever B has of A's videos can then only have come from the page.
    b.route(re.compile(re.escape(BASE) + r"/"), tap)
    b.route(re.compile(r"^https://(api\.openalex\.org|itunes\.apple\.com)/"), lambda r: r.fulfill(status=200, headers={"access-control-allow-origin": "*"}, content_type="application/json", body='{"results":[]}'))
    b.route(re.compile(r"/api/discover\?"), lambda r: r.fulfill(status=200, content_type="application/json", body='{"items":[],"sources":[{"name":"youtube","ok":true,"n":0}]}'))
    guest = new_page(b)
    r = guest.goto(BASE + path)
    need(r and r.status == 200, f"the public link answers {r.status if r else 'nothing'} to somebody else")
    guest.wait_for_timeout(1200)
    text, source = guest.locator("body").inner_text(), guest.content()
    need(NAME.lower() in text.lower(), f"the public page does not say it is about {NAME}")
    need(CURATOR.lower() in text.lower(), "the public page does not say who chose these")
    ids = set(YT.findall(H.unescape(source)))
    need(ids == {one["id"][3:], two["id"][3:]}, f"the page should hold exactly the two ticked videos; it holds {len(ids)}: {sorted(ids)}")
    said = plain(text)
    for c in (one, two):
        need(plain(c["title"]) in said, f"the page does not show the title “{c['title']}”")
        need(plain(c["maker"]) in said, f"the page does not say that “{c['title']}” is by {c['maker']}")
        need(guest.locator(f'a[href*="{c["id"][3:]}"]').count(), f"“{c['title']}” has no link to where it comes from")
    btn = guest.locator("[data-copy]:visible")
    need(btn.count(), "the public page has no way to copy this feed")
    btn.first.click()
    theirs = wait_until(lambda: urlsplit(guest.url).path == "/feeds" and feed(guest, NAME), 15, page=guest)
    need(theirs, f"after pressing copy the person is at {urlsplit(guest.url).path} and has no feed called {NAME}")
    guest.wait_for_timeout(1500)
    theirs, whole = feed(guest, NAME), guest.evaluate("() => JSON.stringify({ ...localStorage })")
    need(len(state(guest)["feeds"]) == 1, f"copying one feed left {len(state(guest)['feeds'])} feeds")
    need(theirs.get("dials") == mine["dials"], f"the copy's dials are {theirs.get('dials')}, the original's {mine['dials']}")
    chans = [[c["id"] for c in f.get("channels") or []] for f in (theirs, mine)]
    need(chans[0] == chans[1] and chans[1], f"the copy has {len(chans[0])} channels, not the same {len(chans[1])} as the original")
    need(theirs.get("id") != mine["id"], "the copy carries the identity of the original feed instead of its own")
    need(not theirs.get("lessons") and not prof(theirs) and not prof(theirs, "by"), "the copy came with what the first person had taught the feed")
    need(not theirs.get("log") and not prof(theirs, "done"), "the copy came with what the first person had watched or put aside")
    pages = [t for _, _, t in heard]
    need(any(path in u and s == 200 for s, u, _ in heard), "the harness did not hear the public page, so leaks cannot be judged") if pages else trouble("the harness heard nothing of what the second person received")
    for k, v in {**secrets, "the title of the unticked video": held["title"], "the title of a refused video": skipped["title"]}.items():
        hit = [u for _, u, t in heard if v.lower() in H.unescape(t).lower()]
        need(not hit, f"the second person received {k} in {urlsplit(hit[0]).path if hit else ''}")
        need(v.lower() not in whole.lower(), f"the second person's browser now holds {k}")

    # ---------- A takes it back ----------
    if not page.locator("dialog[open] [data-unpublish]").count():
        if page.locator("dialog[open]").count():
            page.locator("dialog[open] .x").first.click()
            page.locator("dialog[open]").wait_for(state="hidden")
        open_publish(page)
    off = page.locator("dialog[open] [data-unpublish]:visible")
    need(wait_until(lambda: off.count(), 5, page=page), "the publish dialog offers no way to delete the page")
    off.first.click()
    down = lambda: any(r.method == "DELETE" for r in sent)
    if not wait_until(down, 3, page=page) and off.count():
        off.first.click()  # a delete that asks once whether it is meant
    need(wait_until(down, 5, page=page), "pressing delete never asked for the page to be deleted")
    page.wait_for_timeout(1500)
    r = guest.goto(BASE + path)
    need(r and r.status in (404, 410), f"after it was deleted the public page still answers {r.status if r else 'nothing'}")
    r = guest.reload()
    need(r and r.status in (404, 410), "after a reload the deleted page is back")
    text = guest.locator("body").inner_text()
    need(not set(YT.findall(guest.content())) & ids and CURATOR.lower() not in text.lower(), "the deleted page still shows what was on it")
    on = guest.evaluate("p => [...document.querySelectorAll('a[href]')].filter(a => a.getClientRects().length && new URL(a.href).pathname !== p).length", path)
    need(on, "the deleted page is a dead end: nothing on it leads anywhere")
    return "two ticked picks went public with their source, a stranger copied the choices and nothing else, and deleting took the page down"


run(check)
