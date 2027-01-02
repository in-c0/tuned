"""The person's own link brings everything back elsewhere, loses nothing here and tells the server no names."""
import base64, zlib
from urllib.parse import unquote_plus, urlsplit
from common import *

NAMES = ["Quantum physics", "Pottery", "Tennis"]
EXTRA = "Filmmaking"


def readings(data):
    """Everything a curious server owner could read without a key: raw, percent, base64, deflate."""
    raw = data if isinstance(data, bytes) else data.encode()
    texts = [raw]
    texts.append(unquote_plus(raw.decode("utf-8", "ignore")).encode())
    for tok in re.findall(rb"[A-Za-z0-9+/_-]{24,}", texts[1])[:50]:
        try:
            texts.append(base64.urlsafe_b64decode(tok.replace(b"+", b"-").replace(b"/", b"_") + b"=" * (-len(tok) % 4)))
        except ValueError:
            pass
    for t in list(texts):
        for w in (15, -15, 31):
            try:
                texts.append(zlib.decompressobj(w).decompress(t, 2_000_000))
            except zlib.error:
                pass
    return [t.decode("utf-8", "ignore").lower() for t in texts]


def watch(ctx, log):
    def seen(r):
        u = r.url.split("#")[0]
        # The search itself has to say what to look for; it is anonymous and not part of saving or restoring.
        if not u.startswith(BASE) or (r.method == "GET" and urlsplit(u).path.startswith("/api/discover")):
            return
        try:
            body = r.post_data_buffer or b""
        except PWError:
            body = b""
        log.append((r.method, u, body))
    ctx.on("request", seen)


def essence(f):
    return {"name": f.get("name"), "query": f.get("query"), "dials": f.get("dials"), "terms": prof(f), "by": prof(f, "by"), "done": sorted(prof(f, "done"))}


def check(browser):
    log = []
    one = context(browser)
    watch(one, log)
    page = new_page(one)
    start(page, NAMES)
    for i, n in enumerate(NAMES):
        c = open_feed(page, n)
        press(page, c[0]["id"], "data-up")
        press(page, c[1]["id"], "data-down")
        need(gone(page, c[1]["id"]), "Not here left the card on screen")
        set_algo(page, {"credible": 10 + 20 * i, "odd": 95 - 20 * i})
        settle(page, n)
    mine = {n: essence(feed(page, n)) for n in NAMES}
    need(all(m["terms"] and m["done"] for m in mine.values()), "the feeds learned nothing to restore")

    home(page)
    keep = page.locator("[data-keep]:visible")
    need(keep.count(), "the wall offers no way to keep the feeds or move them to another phone")
    keep.first.click()
    page.locator("dialog[open] [data-make]").click()  # since 2027-01-02 nothing is sent before this is pressed
    field = page.locator("dialog[open] input[data-keep-link]")
    field.wait_for()
    link = wait_until(lambda: re.match(r"https?://", field.input_value()) and field.input_value(), 12, page=page)
    need(link, "the dialog for keeping feeds never filled in a link")
    page.wait_for_timeout(1500)
    page.locator("dialog[open] .x").first.click()

    two = context(browser)
    watch(two, log)
    fresh = new_page(two)
    fresh.goto(link)
    # A link can come from a stranger: it must ask, by name, before this browser takes anything over.
    ask = fresh.locator("dialog[open]").filter(has=fresh.locator("[data-restore]"))
    need(wait_until(lambda: ask.count() and ask.first.is_visible(), 20, page=fresh), "opening a restore link did not ask before taking over this browser; there is no dialog with a restore button")
    said = ask.first.inner_text().lower()
    unnamed = [n for n in NAMES if n.lower() not in said]
    need(not unnamed, f"the restore dialog does not say it would bring {', '.join(unnamed)}")
    need(ask.first.locator("[data-restore]").count() == 1, "the restore dialog has more than one restore button")
    fresh.wait_for_timeout(1500)
    raw = fresh.evaluate("k => localStorage.getItem(k)", KEY)
    need(not state(fresh)["feeds"] and not any(n.lower() in (raw or "").lower() for n in NAMES), "feeds from the link were stored in this browser before the person agreed")
    ask.first.locator("[data-restore]").click()
    wait_until(lambda: all(feed(fresh, n) for n in NAMES), 20, page=fresh)
    names = [f.get("name") for f in state(fresh)["feeds"]]
    need(all(n in names for n in NAMES), f"on a fresh phone the restore link brought back {names or 'no feeds'} instead of {NAMES}")
    for n in NAMES:
        got = essence(feed(fresh, n))
        diff = [k for k in got if got[k] != mine[n][k]]
        need(not diff, f"on a fresh phone {n} came back with different {', '.join(diff)}")
    fresh.goto(FEEDS)
    home(fresh)
    for n in NAMES:
        need(fresh.locator(".tile[data-open]").filter(has_text=n).count(), f"on a fresh phone {n} has no tile")

    # Both sides now move on separately; neither may cost the first one anything.
    add = open_feed(fresh, NAMES[0])
    # A second press on something already liked would take it back, which is meant to travel.
    press(fresh, next(c["id"] for c in add if card(fresh, c["id"]).locator("[data-up][aria-pressed=true], [data-up].on").count() == 0), "data-up")
    set_algo(fresh, {"fun": 5})
    fresh.wait_for_timeout(2500)
    page.locator("[data-new]").first.click()
    page.locator("dialog[open] form input[name=n]").fill(EXTRA)
    page.locator("dialog[open] form input[name=n]").press("Enter")
    page.wait_for_timeout(1500)
    page.goto(FEEDS)
    page.reload()
    page.wait_for_timeout(3000)
    for n in [*NAMES, EXTRA]:
        need(feed(page, n), f"after the other phone changed something and this one reloaded, {n} is gone here")
    for n in NAMES[1:]:
        got = essence(feed(page, n))
        need(got["terms"] == mine[n]["terms"] and got["dials"] == mine[n]["dials"], f"after the other phone changed another feed, {n} here lost its dials or learning")
    lost = [t for t in mine[NAMES[0]]["terms"] if t not in prof(feed(page, NAMES[0]))]
    need(not lost, f"{NAMES[0]} here forgot {', '.join(lost)} after the other phone used it")

    log.append(("LINK", link.split("#")[0], b""))
    say(f"inspected {len(log)} requests to the site, {sum(bool(b) for _, _, b in log)} with a body")
    for method, url, body in log:
        for text in readings(url) + (readings(body) if body else []):
            hit = [n for n in NAMES if n.lower() in text]
            need(not hit, f"the server can read what this person is interested in: “{hit[0] if hit else ''}” is in {method} {url[:90]}")
    return "three feeds came back complete on a fresh phone, nothing was lost on the first one and no interest name reached the server"


run(check)
