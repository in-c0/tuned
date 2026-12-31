"""Damaged storage and hostile links leave a usable page and the good feeds intact."""
import base64
from common import *

G1, G2 = "Space", "Pottery"
PWN = "window.__pwned=(window.__pwned||0)+1"


def fresh(browser, raw):
    """A new phone whose storage already holds `raw` before the app runs for the first time."""
    ctx = context(browser)
    ctx.route(f"{BASE}/__blank", lambda r: r.fulfill(status=200, content_type="text/html", body="<p>"))
    page = new_page(ctx)
    page.alerts, page.evil = [], []
    page.on("dialog", lambda d: (page.alerts.append(d.message), d.dismiss()))
    page.on("request", lambda r: page.evil.append(r.url) if "evil.example" in r.url else None)
    page.goto(f"{BASE}/__blank")
    page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY, raw])
    return ctx, page


def usable(page, label, good):
    ok = wait_until(lambda: page.locator(".tile:visible, input[name=n]:visible").count(), 6, page=page)
    need(not page.errors, f"{label}: the page broke with “{page.errors[0] if page.errors else ''}” and shows “{one_line(page.locator('body').inner_text(), 80)}”")
    need(ok, f"{label}: the person sees no feeds and nothing to start with, only “{one_line(page.locator('body').inner_text(), 80)}”")
    for n in good:
        need(page.locator(".tile[data-open]").filter(has_text=n).count(), f"{label}: the undamaged feed {n} is not on the wall")
    if not good:
        need(page.locator("[data-i]:visible, input[name=n]:visible, [data-new]:visible").count(), f"{label}: there is no way to start again")


def check(browser):
    page = new_page(context(browser))
    start(page, [G1, G2])
    a, b = feed(page, G1), feed(page, G2)
    page.context.close()

    def broken(**kw):
        f = json.loads(json.dumps(a))
        f.update(id="broken01", name="Damaged")
        for k, v in kw.items():
            if v == "DROP":
                f.pop(k, None)
            else:
                f[k] = v
        return f

    J = lambda *feeds: json.dumps({"feeds": list(feeds)})
    cases = [
        ("cut-off JSON", J(a, b)[:-300], []),
        ("feeds is null", '{"feeds":null}', []),
        ("storage holds a bare list", json.dumps(["x", 1]), []),
        ("feeds is an object", '{"feeds":{"0":{"name":"x"}}}', []),
        ("a feed without dials, profile or channels", J(broken(dials="DROP", profile="DROP", channels="DROP"), a), [G1]),
        ("a feed with wrong types everywhere", J(a, broken(name=42, dials="high", src=7, channels={}, profile=[], sent="x", color=None, query=None, more=3, less={})), [G1]),
        ("a feed whose learning is damaged", J(broken(profile={"terms": None, "by": "x"}, src="DROP", color="DROP", sent=[None, 5, {"id": 7}]), b), [G2]),
        ("null among two good feeds", J(a, None, b), [G1, G2]),
        ("a feed without id or name among two good", J(a, broken(id="DROP", name="DROP"), b), [G1, G2]),
    ]
    bad = []
    for label, raw, good in cases:
        ctx, page = fresh(browser, raw)
        try:
            page.goto(FEEDS)
            page.wait_for_timeout(500)
            usable(page, label, good)
            for i in range(page.locator(".tile[data-open]").count()):
                page.locator(".tile[data-open]").nth(i).click()
                page.wait_for_timeout(700)
                need(not page.errors, f"{label}: opening tile {i + 1} broke the page with “{page.errors[0] if page.errors else ''}”")
                need(wait_until(lambda: page.locator("[data-algo]:visible").count(), 4, page=page), f"{label}: tapping tile {i + 1} does nothing, the feed never opens")
                home(page)
            if good:
                open_feed(page, good[0])
                need(not page.errors, f"{label}: using {good[0]} broke the page with “{page.errors[0] if page.errors else ''}”")
            say("ok  ", label)
        except (Fail, PWTimeout) as e:
            text = one_line(e, 200)
            bad.append(text if text.startswith(label) or text.startswith("link with") else f"{label}: {text}")
            say("bad ", bad[-1])
        ctx.close()

    enc = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
    base = {"v": 1, "name": "Shared", "color": "#2F6BFF", "query": "space", "more": "", "less": "", "dials": a["dials"], "src": ["youtube"], "channels": a["channels"][:2], "terms": {}}
    img = f"<img src=x onerror={PWN}>"
    links = [
        ("script tags in names", {**base, "name": f"{img}<script>{PWN}</script>", "query": f'"><svg onload={PWN}>', "more": f'"><img src=x onerror={PWN}>', "channels": [{"id": a["channels"][0]["id"], "name": img}], "terms": {img: 2, "space": 1}}),
        ("a javascript: colour", {**base, "name": "Colour", "color": f'javascript:{PWN}"><img src=x onerror={PWN}>'}),
        ("a colour that loads a tracker", {**base, "name": "Tracker", "color": "red;background:url(https://evil.example/x)"}),
        ("huge lists", {**base, "name": "Huge " + "x" * 5000, "src": ["youtube"] * 3000, "channels": a["channels"] * 1500, "terms": {f"word{i}": 1 for i in range(20000)}, "dials": {"credible": 1e308, "fresh": -5}}),
        ("wrong types", {"v": 1, "name": ["a"], "color": {}, "src": "youtube", "channels": 9, "terms": [1], "dials": None}),
        ("half a link", None),
    ]
    for label, o in links:
        ctx, page = fresh(browser, J(a, b))
        try:
            page.goto(f"{FEEDS}#a={enc(o) if o else enc(base)[:41]}")
            page.wait_for_timeout(700)
            yes = page.locator("dialog[open]").get_by_role("button", name=re.compile(r"\b(add|keep|yes|import)\b", re.I))
            if yes.count():
                yes.first.click()
                page.wait_for_timeout(1500)
                if page.locator("[data-algo]:visible").count():
                    algo_open(page)
                    algo_close(page)
            elif page.locator("dialog[open] .x").count():
                page.locator("dialog[open] .x").first.click()
            ran = page.evaluate("() => window.__pwned || 0")
            need(not ran and not page.alerts, f"link with {label}: code from a stranger's link ran in this person's browser")
            need(not page.evil, f"link with {label}: opening it contacted a stranger's server")
            page.goto(FEEDS)
            home(page)
            page.wait_for_timeout(500)
            need(not page.evaluate("() => window.__pwned || 0"), f"link with {label}: code from a stranger's link ran on the wall")
            need(not page.evil, f"link with {label}: the wall contacted a stranger's server")
            usable(page, f"link with {label}", [G1, G2])
            say("ok  ", "link with", label)
        except (Fail, PWTimeout) as e:
            text = one_line(e, 200)
            bad.append(text if text.startswith(label) or text.startswith("link with") else f"link with {label}: {text}")
            say("bad ", bad[-1])
        ctx.close()
    need(not bad, f"{len(bad)} of {len(cases) + len(links)} damaged inputs hurt the page. " + " | ".join(x[:130] for x in bad[:3]))
    return f"{len(cases)} damaged storages and {len(links)} hostile links all left a usable page with the good feeds"


run(check)
