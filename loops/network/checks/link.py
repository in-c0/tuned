"""A link somebody sent: it plays on its own, on a phone too, makes no feed and teaches none, however it is given."""
from common import *

V = "aaaaaaaaaaa"
SHAPES = [f"https://youtu.be/{V}?si=x", f"https://www.youtube.com/watch?v={V}&t=30", f"https://m.youtube.com/shorts/{V}", f"youtube.com/live/{V}", f"https://music.youtube.com/watch?v={V}", f"https://youtu.be/{V}.", f"look at this https://youtu.be/{V}", f"이거봐:https://youtu.be/{V}"]
OTHERS = ["https://www.youtube.com/@someone", "https://www.youtube.com/playlist?list=PL123", "https://example.com/a", "https://web.archive.org/web/2020/https://example.com/"]


def there(page, how):
    need(wait_until(lambda: page.evaluate("location.hash") == f"#w={V}" and page.locator(f'iframe[src*="{V}"]').count(), 6, page=page), f"{how}: the video did not open on its own, the address is {page.evaluate('location.href')}")


def check(browser):
    page = new_page(context(browser)); asked = []
    page.on("request", lambda r: asked.append(r.url) if "/api/discover" in r.url and V in r.url else None)
    for s in SHAPES:
        first_visit(page); page.locator("[name=n]").first.fill(s); page.locator("[name=n]").first.press("Enter"); there(page, s)
        need(not (state(page) or {}).get("feeds"), f"{s} became a feed"); page.goto("about:blank")
    for s in OTHERS:
        first_visit(page); page.locator("[name=n]").first.fill(s); page.locator("[name=n]").first.press("Enter"); page.wait_for_timeout(500)
        need(not (state(page) or {}).get("feeds") and "not to one YouTube video" in page.locator("body").inner_text(), f"{s} became a feed or nothing was said")
    first_visit(page); page.locator("[data-link]").click(); box = page.locator("dialog[open] [name=u]"); box.fill("https://example.com/x"); box.press("Enter")
    need("not a link" in page.locator("dialog[open] .err").inner_text(), "another address was not refused in words"); box.fill(SHAPES[0]); box.press("Enter"); there(page, "the link dialog")
    need(page.locator("[data-as]").is_visible(), "there is no way from here to a channel"); page.goto("about:blank")
    start(page, ["Tennis"]); before = page.evaluate("localStorage.getItem('tuned.feeds.v1')"); home(page)
    page.evaluate("t => { const d = new DataTransfer(); d.setData('text/plain', t); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }", SHAPES[1]); there(page, "pasting on the wall")
    a, b = json.loads(before)["feeds"][0], state(page)["feeds"][0]; need(a["lessons"] == b["lessons"] and a["profile"] == b["profile"], "the feed learned from it")
    page.goto("about:blank"); page.goto(FEEDS); open_feed(page, "Tennis"); was = state(page)["feeds"][0]["query"]; set_algo(page, fields={"query": SHAPES[0]}); need(state(page)["feeds"][0]["query"] == was, "a link became what the feed should bring")
    need(not asked, f"the link was sent as a search: {asked[:1]}")
    return f"{len(SHAPES)} shapes of a link, a dialog and a paste all open the video on its own; no feed was made or taught and nothing was searched"


run(check)
