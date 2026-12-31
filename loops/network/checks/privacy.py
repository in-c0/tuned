"""Google hears nothing until a video is played, and a shared algorithm does not tell what was watched."""
import base64
from urllib.parse import unquote, urlsplit
from common import *

NAME, OTHER = "Quantum physics", "Space"
GOOGLE = re.compile(r"(^|\.)(youtube-nocookie\.com|youtube\.com|youtu\.be|ytimg\.com|ggpht\.com|google\.[a-z.]+|googleapis\.com|gstatic\.com|googleusercontent\.com|googlevideo\.com|doubleclick\.net|googletagmanager\.com|google-analytics\.com|googlesyndication\.com)$")
THUMB = re.compile(r"(^|\.)(ytimg\.com|ggpht\.com|googleusercontent\.com)$")
INTEREST = {"quantum", "physics", "physic"}


def check(browser):
    ctx = context(browser)
    ctx.add_init_script("""window.__copied = [];
      const keep = async t => { window.__copied.push(String(t)); };
      try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: keep, readText: async () => '' } }); } catch {}
      try { delete navigator.share; Object.defineProperty(navigator, 'share', { configurable: true, value: async d => keep(d.url || d.text) }); } catch {}""")
    page = new_page(ctx)
    log, prompts = [], []
    ctx.on("request", lambda r: log.append((urlsplit(r.url).hostname or "", r.resource_type, r.url)))
    page.on("dialog", lambda d: (prompts.append(d.default_value), d.dismiss()))
    start(page, [NAME, OTHER])
    home(page)
    page.wait_for_timeout(3000)
    vids = [c for c in open_feed(page, NAME) if c["video"]]
    for _ in range(6):  # scrolling must not wake a player either
        page.mouse.wheel(0, 700)
        page.wait_for_timeout(300)
    google = [x for x in log if GOOGLE.search(x[0])]
    early = [x for x in google if not (x[1] == "image" and THUMB.search(x[0]))]
    say(f"before play: {len(log)} requests, {len(google)} to Google hosts, {len(early)} of them not thumbnails")
    need(not early, f"before anything was played the page already contacted {early[0][0] if early else ''} ({early[0][1] if early else ''})")
    need(not page.locator("iframe").count(), "a player is on the page before anything was played")

    c = next((v for v in vids if len({w for w in re.findall(r"[^\W\d_]{4,}", v["title"].lower())} - INTEREST) >= 3), None)
    need(c, f"{NAME} shows no playable video")
    n = len(log)
    press(page, c["id"], "data-play")
    # Proves that the listening above would have noticed.
    need(wait_until(lambda: any(re.search(r"youtube(-nocookie)?\.com$", x[0]) for x in log[n:]), 10, page=page), "pressing play did not load a player")

    d = algo_open(page)
    b = d.locator("[data-a=share]")
    if not b.count():
        b = d.get_by_role("button", name=re.compile("copy algorithm link", re.I))
    need(b.count(), "there is no Copy algorithm link button")
    b.first.click()
    got = wait_until(lambda: page.evaluate("() => window.__copied") or prompts, 6, page=page)
    need(got, "Copy algorithm link copied nothing")
    link = got[-1]
    need("#a=" in link, f"the copied text is not a link to an algorithm: {link[:60]}")
    blob = link.split("#a=")[1]
    text = base64.urlsafe_b64decode(blob + "=" * (-len(blob) % 4)).decode("utf-8", "ignore")
    try:
        text = json.dumps(json.loads(text), ensure_ascii=False)
    except ValueError:
        raise Fail("the shared link cannot be read back, so nobody can verify what it gives away")
    low = (unquote(link.split("#")[0]) + text).lower()
    need(NAME.lower() in low, "the shared link does not even carry the feed's name")
    need(c["id"].lower() not in low and c["id"][3:].lower() not in low, f"the shared algorithm link contains the id of the played video “{c['title']}”")
    need(c["title"].lower() not in low, f"the shared algorithm link contains the title of the played video “{c['title']}”")
    # Titles can also leave word by word: one played video must not be readable from the learned words.
    words = {w for w in re.findall(r"[^\W\d_]{4,}", c["title"].lower())} - INTEREST
    held = set(re.findall(r"[^\W\d_]{4,}", low))
    leak = {w for w in words if w in held or w.rstrip("s") in held}
    say(f"title words found in the link: {sorted(leak)} of {sorted(words)}")
    need(len(leak) < max(3, 0.8 * len(words)), f"the shared algorithm link spells out the title of the one video that was played: {', '.join(sorted(leak))}")
    return "only thumbnails were loaded from Google before play, and the shared link says nothing about the played video"


run(check)
