"""Shared helper for the frozen acceptance checks of Tuned /feeds.
Exit codes: 0 pass, 1 product failure (last stdout line starts with FAIL), 2 site unreachable or browser/harness trouble."""
import json, os, re, signal, sys, time, traceback, urllib.error, urllib.request
from playwright.sync_api import sync_playwright, Error as PWError, TimeoutError as PWTimeout

BASE = os.environ.get("TUNED_URL", "http://localhost:8802").rstrip("/")
FEEDS = BASE + "/feeds"
KEY = "tuned.feeds.v1"
LIMIT = int(os.environ.get("LIMIT", "145"))


class Fail(Exception):
    """The product did not do what a person needs; the text says what they would have seen."""


def need(ok, message):
    if not ok:
        raise Fail(message)


def say(*parts):
    print(*parts, flush=True)


def one_line(s, n=400):
    return re.sub(r"\s+", " ", str(s)).strip()[:n]


def context(browser, width=390, height=844, mobile=True, **kw):
    return browser.new_context(viewport={"width": width, "height": height}, has_touch=mobile, is_mobile=mobile,
                               ignore_https_errors=True, **kw)


def new_page(ctx):
    page = ctx.new_page()
    page.set_default_timeout(12000)
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(one_line(e, 160)))
    return page


def run(check):
    """check(browser) returns a one-line description of what was proven, or raises Fail."""
    name = os.path.basename(sys.argv[0])

    def late(*_):
        say(f"ERROR {name}: not finished after {LIMIT} s")
        os._exit(2)

    signal.signal(signal.SIGALRM, late)
    signal.alarm(LIMIT)
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}) if re.search(r"//(localhost|127\.)", BASE) else urllib.request.ProxyHandler())
        opener.open(FEEDS, timeout=15).read()
    except urllib.error.HTTPError as e:
        if e.code >= 500:
            say(f"ERROR site answered {e.code} at {FEEDS}")
            sys.exit(2)
    except Exception as e:
        say(f"ERROR site unreachable at {FEEDS}: {one_line(e)}")
        sys.exit(2)
    code, last = 2, ""
    try:
        with sync_playwright() as p:
            opts = {"executable_path": "/usr/bin/google-chrome", "args": ["--no-sandbox"]}
            if os.environ.get("https_proxy"):
                opts["proxy"] = {"server": os.environ["https_proxy"], "bypass": "localhost,127.0.0.1"}
            browser = p.chromium.launch(**opts)
            try:
                code, last = 0, f"PASS {one_line(check(browser))}"
            except Fail as e:
                code, last = 1, f"FAIL {one_line(e)}"
            except PWTimeout as e:
                where = [f for f in traceback.extract_tb(e.__traceback__) if "/checks/" in f.filename]
                at = f" (step: {one_line(where[-1].line, 100)})" if where else ""
                code, last = 1, f"FAIL something a person needs next never appeared or could not be pressed{at}: {one_line(e, 260)}"
            finally:
                try:
                    browser.close()
                except PWError:
                    pass
    except PWError as e:
        code, last = 2, f"ERROR browser trouble: {one_line(e)}"
    except Exception:
        traceback.print_exc()
        code, last = 2, "ERROR the check itself broke, see the traceback"
    say(last)
    sys.exit(code)


# ---------- state ----------
def state(page):
    raw = page.evaluate("k => localStorage.getItem(k)", KEY)
    try:
        s = json.loads(raw) if raw else {}
    except ValueError:
        s = {}
    feeds = s.get("feeds") if isinstance(s, dict) else None
    return {"feeds": feeds if isinstance(feeds, list) else []}


def feed(page, name):
    for f in state(page)["feeds"]:
        if isinstance(f, dict) and str(f.get("name", "")).strip().lower() == name.lower():
            return f
    return None


def prof(f, key="terms"):
    return ((f or {}).get("profile") or {}).get(key) or {}


def wait_until(fn, seconds, every=0.3, page=None):
    end = time.time() + seconds
    while True:
        v = fn()
        if v or time.time() > end:
            return v
        page.wait_for_timeout(every * 1000) if page else time.sleep(every)


# ---------- getting to feeds ----------
def first_visit(page):
    page.goto(FEEDS)
    try:
        page.locator("[data-i]").first.wait_for(timeout=15000)
    except PWTimeout:
        raise Fail("a first-time visitor sees no starter interests to pick from")


def pick_starter(page, name):
    i = page.evaluate("n => [...document.querySelectorAll('[data-i]')].findIndex(e => e.innerText.split('\\n').some(l => l.trim().toLowerCase() === n))", name.lower())
    need(i >= 0, f"the first screen has no starter called {name}")
    page.locator("[data-i]").nth(i).click()


def type_interest(page, name):
    box = page.locator("[name=n]:visible").first
    need(box.count(), "the first screen has no box where a person can type their own interest")
    box.fill(name)
    box.press("Enter")
    page.wait_for_timeout(400)


def go(page, names):
    btn = page.locator("#go")
    need(btn.count() and btn.is_enabled(), "after choosing interests the start button is missing or still disabled")
    btn.click()
    wait_until(lambda: all(feed(page, n) for n in names), 8, page=page)
    have = [f.get("name") for f in state(page)["feeds"]]
    missing = [n for n in names if not feed(page, n)]
    need(not missing, f"after Start, {', '.join(missing)} did not become a feed; the feeds are {have}")


def start(page, starters=(), typed=()):
    first_visit(page)
    for n in starters:
        pick_starter(page, n)
    for n in typed[:1]:
        type_interest(page, n)
    # Whoever writes an interest and presses Enter has it at once. Only chosen starters wait for the button.
    if starters and not all(feed(page, n) for n in [*starters, *typed[:1]]):
        go(page, [*starters, *typed[:1]])
    for n in typed[:1]:
        need(wait_until(lambda: feed(page, n), 8, page=page), f"typing {n} and pressing Enter made no feed")
    for n in typed[1:]:
        add_from_wall(page, n)


def home(page):
    page.evaluate("() => { if (location.hash) location.hash = ''; }")
    try:
        page.locator(".tile[data-open]").first.wait_for(timeout=10000)
    except PWTimeout:
        raise Fail("going back to all interests shows no feed tiles" + (f"; the page broke with “{page.errors[0]}”" if page.errors else ""))


def add_from_wall(page, name):
    """New interest from the wall's dialog, the way a returning person does it."""
    home(page)
    page.locator("[data-new]").first.click()
    box = page.locator("dialog[open] form input[name=n]")
    box.fill(name)
    box.press("Enter")
    need(wait_until(lambda: feed(page, name), 8, page=page), f"typing {name} in New interest did not create a feed")


def open_feed(page, name, seconds=25, cards_needed=True):
    f = feed(page, name)
    need(f, f"the feed {name} is gone")
    home(page)
    page.locator(f'.tile[data-open="{f["id"]}"]').click()
    page.wait_for_function("id => location.hash === '#f=' + id", arg=f["id"])
    return settle(page, name, seconds) if cards_needed else []


# ---------- cards ----------
CARDS = r"""() => [...document.querySelectorAll('.item[data-id]')].filter(e => !e.closest('dialog') && !/\b(gone|fly)\b/.test(e.className) && e.getClientRects().length).map(e => {
  const t = e.querySelector('.t'), p = e.querySelector('[data-play]'), by = e.querySelector('.by');
  const title = (t?.innerText || (p?.getAttribute('aria-label') || '').replace(/^Play /, '') || e.querySelector('h2,h3,h4,a')?.innerText || '').trim();
  const parts = (by?.innerText || '').split(/\s+[·•|]\s+|\n/).map(s => s.trim()).filter(Boolean);
  const maker = parts.find(s => !/^(YouTube|video)$/i.test(s) && !/^[\d.,]+\s?[KMB]?\+?\s*(views?|min)\b/i.test(s) && !/^(today|yesterday|just now|new)$/i.test(s) && !/\bago$/i.test(s) && !/^\d+:\d\d/.test(s)) || '';
  return { id: e.dataset.id, title, maker, video: e.dataset.id.startsWith('yt:') };
})"""


def cards(page):
    return page.evaluate(CARDS)


def settle(page, name="the feed", seconds=25, quiet=1.2):
    """Wait until cards are on screen and their order has stopped moving."""
    end, last, since = time.time() + seconds, None, time.time()
    page.wait_for_timeout(300)
    while time.time() < end:
        now = cards(page)
        ids = [c["id"] for c in now]
        if ids != last:
            last, since = ids, time.time()
        elif ids and time.time() - since >= quiet:
            return now
        page.wait_for_timeout(200)
    raise Fail(f"{name} showed {'cards that never stopped moving' if last else 'no cards'} within {seconds} s; the screen says: {one_line(page.locator('body').inner_text(), 160)}")


def show_all(page, rounds=8):
    for _ in range(rounds):
        m = page.locator("[data-more]:visible")
        if not m.count():
            break
        m.first.click()
        page.wait_for_timeout(350)
    return cards(page)


def first_videos(page, n=10):
    for _ in range(8):
        v = [c for c in cards(page) if c["video"]]
        m = page.locator("[data-more]:visible")
        if len(v) >= n or not m.count():
            return v[:n]
        m.first.click()
        page.wait_for_timeout(350)
    return [c for c in cards(page) if c["video"]][:n]


def card(page, cid):
    return page.locator(f'.item[data-id={json.dumps(cid)}]').first


def press(page, cid, attr):
    b = card(page, cid).locator(f"[{attr}]")
    need(b.count(), f"the card has no {attr} button")
    b.first.click()


def gone(page, cid, seconds=4):
    return wait_until(lambda: all(c["id"] != cid for c in cards(page)), seconds, page=page)


# ---------- algorithm dialog ----------
def algo_open(page):
    page.locator("[data-algo]:visible").first.click()
    d = page.locator("dialog[open]")
    d.locator("[data-dial]").first.wait_for()
    return d


def algo_close(page):
    x = page.locator("dialog[open] .x").first
    try:
        x.click(timeout=6000)
    except PWTimeout:
        wide, w = page.evaluate("innerWidth"), page.viewport_size["width"]
        raise Fail(f"the content stretches the page to {wide}px on a {w}px screen and the algorithm dialog cannot be closed" if wide > w + 1
                   else "the close button of the algorithm dialog cannot be pressed")
    page.locator("dialog[open]").wait_for(state="hidden")
    page.wait_for_timeout(300)


def set_algo(page, dials=None, fields=None):
    d = algo_open(page)
    for k, v in (dials or {}).items():
        d.locator(f"[data-dial={k}]").fill(str(v))
    for k, v in (fields or {}).items():
        d.locator(f"[data-f={k}]").fill(v)
    algo_close(page)
