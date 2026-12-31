"""Whatever is sent to the public side: no crash, no markup from strangers, no deletion without the secret."""
from html.parser import HTMLParser
from common import *

GOOD = ["yt:jNQXAC9IVRw", "yt:dQw4w9WgXcQ"]
OPEN = urllib.request.build_opener(*([urllib.request.ProxyHandler({})] if re.search(r"//(localhost|127\.)", BASE) else []))
YT = re.compile(r"(?:watch\?v=|youtu\.be/|/embed/|/vi/|yt:)([\w-]{11})")
made = []


class Trouble(Exception):
    pass


def http(method, path, body=None, headers=None):
    req = urllib.request.Request(BASE + path, data=body, method=method, headers={"user-agent": "tuned-ops-verifier/1.0", **(headers or {})})
    try:
        with OPEN.open(req, timeout=60) as r:
            return r.status, r.headers, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.headers, e.read().decode("utf-8", "replace")


def feed_body(**more):
    f = {"name": "Pottery", "color": "#A85832", "query": "pottery ceramics", "more": "", "less": "", "dials": {"credible": 10, "fresh": 40, "hard": 20, "odd": 40, "fun": 80},
         "src": ["youtube"], "channels": [{"id": "UCqZL_f4Jp8yHnv2KNvcsWeg", "name": "Florian Gadsby"}]}
    return {**f, **more}


def post(what, raw):
    """Send it, insist on no crash, and give back (status, id, secret)."""
    data = raw if raw is None or isinstance(raw, bytes) else json.dumps(raw).encode()
    for _ in range(3):
        code, _, text = http("POST", "/api/public", data if data is not None else b"", {"content-type": "application/json"})
        if code != 429 or re.search(r"today|tomorrow", text, re.I):
            break
        time.sleep(21)
    if code == 429:
        raise Trouble(f"the server is limiting how often this address may publish: {one_line(text, 120)}")
    if code in (502, 503, 504) and re.search("youtube", text, re.I):
        raise Trouble(f"publishing was refused because YouTube did not answer: {code} {one_line(text, 120)}")
    say(f"{what}: {code} {one_line(re.sub(r'(secret\W+)[^\"]+', r'\1...', text), 110)}")
    need(code < 500, f"{what} makes the server fail with {code}")
    try:
        j = json.loads(text)
    except ValueError:
        j = {}
    j = j if isinstance(j, dict) else {}
    if 200 <= code < 300:
        need(j.get("id") and j.get("secret"), f"{what} was accepted without giving back an id and a secret")
        need(re.fullmatch(r"[\w-]+", str(j["id"])), f"the id {j['id']!r} does not fit in a link")
        made.append((j["id"], j["secret"]))
    return code, j.get("id"), j.get("secret")


class Tags(HTMLParser):
    """Finds markup that came from a person and is alive on the page."""
    def __init__(self):
        super().__init__()
        self.bad = []

    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if "tunedx" in (v or "").lower() and (k.startswith("on") or k in ("src", "srcdoc") or (v or "").strip().lower().startswith("javascript:")) or "tunedx" in k:
                self.bad.append(f"<{tag} {k}>")
        if "tunedx" in tag:
            self.bad.append(f"<{tag}>")


def page(cid):
    return http("GET", f"/c/{cid}")


def clean_page(what, cid, secret):
    code, _, text = page(cid)
    need(code == 200, f"{what} was accepted, yet its page answers {code}")
    raw = re.search(r"<script[^>]*>\s*tunedx|<img[^>]*tunedx|</style>\s*<b[^>]*tunedx|<tunedx", text, re.I)
    t = Tags()
    t.feed(text)
    need(not raw and not t.bad, f"{what}: markup from a person is alive on the public page: {one_line(raw.group(0), 60) if raw else t.bad[0] if t.bad else ''}")
    need(secret not in text, f"{what}: the public page gives away the secret that deletes it")
    code, _, api = http("GET", f"/api/public/{cid}")
    need(code < 500, f"reading {what} back fails with {code}")
    need(not (code == 200 and (secret in api or re.search(r"<script[^>]*>\s*tunedx|<img[^>]*tunedx", api, re.I))), f"{what} is kept raw, or its secret can be read back")
    return text


def check():
    # ---------- an honest page ----------
    code, cid, secret = post("an ordinary page", {"feed": feed_body(), "curator": "Quill Harrow", "picks": GOOD})
    need(200 <= code < 300, f"an ordinary page of two real videos cannot be published: the server answers {code}")
    text = clean_page("an ordinary page", cid, secret)
    _, heads, _ = page(cid)
    need(secret not in str(heads), "the headers of the public page give away the secret that deletes it")
    need("Quill Harrow" in text and set(YT.findall(text)) >= {g[3:] for g in GOOD}, "the ordinary page lacks its curator or its two videos")
    meta = any(re.search(r"name\s*=\s*[\"']?robots", m, re.I) and "noindex" in m.lower() for m in re.findall(r"<meta[^>]*>", text, re.I))
    need(meta or "noindex" in (heads.get("x-robots-tag") or "").lower(), "the public page does not ask search engines to stay away (noindex)")

    # ---------- hostile and broken ones ----------
    bad = "<script>tunedx1()</script>"
    img = "\"'><img src=tunedx onerror=tunedx2()>"
    code, i, s = post("markup in the name and curator", {"feed": feed_body(name=f"{bad}Pots", query=img, more=bad, less=img), "curator": f"{img}Eve", "picks": GOOD})
    if i:
        clean_page("markup in the name and curator", i, s)
    code, i, s = post("markup in the colour and channel", {"feed": feed_body(color=f"red\"></style><b onclick=tunedx3()>{bad}", channels=[{"id": "UCqZL_f4Jp8yHnv2KNvcsWeg", "name": f"{bad}{img}"}]), "curator": bad, "picks": GOOD})
    if i:
        clean_page("markup in the colour and channel", i, s)

    code, i, s = post("200 picks", {"feed": feed_body(), "curator": "Quill Harrow", "picks": GOOD + [f"yt:tunedpick{n:02x}" if n < 256 else "" for n in range(198)]})
    if i:
        n = len(set(YT.findall(clean_page("200 picks", i, s))))
        need(n < 200, "a page of 200 picks was taken as it came")
    code, i, s = post("picks that are not YouTube videos", {"feed": feed_body(), "curator": "Quill Harrow", "picks": ["https://evil.example/x", "yt:../../../etc", "gh:123456", f"yt:{img}", GOOD[0]]})
    if i:
        t = clean_page("picks that are not YouTube videos", i, s)
        need("evil.example" not in t and "123456" not in t and "../etc" not in t, "a pick that is not a YouTube video reached the public page")
    code, i, s = post("a body over 60 KB", {"feed": feed_body(more="tunedlong" * 7800), "curator": "Quill Harrow", "picks": GOOD})
    if i:
        need("tunedlong" * 200 not in clean_page("a body over 60 KB", i, s), "70 KB of text from one person were stored and served as they came")
    for what, raw in (("no body", None), ("half a JSON", b'{"feed":'), ("null", b"null"), ("a list", b"[]"), ("an empty object", b"{}")):
        code, i, s = post(what, raw)
        need(400 <= code < 500, f"publishing with {what} is accepted with {code}")

    # ---------- taking it down ----------
    for what, h in (("no secret", {}), ("a wrong secret", {"x-secret": "x" * len(secret)}), ("an empty secret", {"x-secret": ""}), ("the id as secret", {"x-secret": cid})):
        code, _, _ = http("DELETE", f"/api/public/{cid}", headers=h)
        need(400 <= code < 500, f"deleting with {what} answers {code}")
        need(page(cid)[0] == 200, f"the page is gone after a delete with {what}")
    code, _, _ = http("DELETE", f"/api/public/{cid}", headers={"x-secret": secret})
    need(200 <= code < 300, f"its owner cannot delete the page: {code}")
    code, _, text = page(cid)
    need(code in (404, 410) and "Quill Harrow" not in text, f"after its owner deleted it the page still answers {code}")
    code, _, _ = http("DELETE", f"/api/public/{cid}", headers={"x-secret": secret})
    need(200 <= code < 300 or code in (404, 410), f"deleting the same page twice answers {code}")
    need(page(cid)[0] in (404, 410), "the second delete brought the page back")
    return "hostile, oversized and empty requests were refused or cleaned, and only the secret deletes a page"


def main():
    code, last = 2, ""

    def late(*_):
        say(f"ERROR {os.path.basename(sys.argv[0])}: not finished after {LIMIT} s")
        os._exit(2)
    signal.signal(signal.SIGALRM, late)
    signal.alarm(LIMIT)
    try:
        if http("GET", "/feeds")[0] >= 500:
            raise Trouble(f"site is down at {FEEDS}")
        try:
            code, last = 0, f"PASS {one_line(check())}"
        except Fail as e:
            code, last = 1, f"FAIL {one_line(e)}"
        finally:
            for cid, secret in made:  # leave nothing public behind
                try:
                    http("DELETE", f"/api/public/{cid}", headers={"x-secret": secret})
                except OSError:
                    pass
    except (OSError, Trouble) as e:
        code, last = 2, f"ERROR {one_line(e)} ({BASE})"
    except Exception:
        traceback.print_exc()
        code, last = 2, "ERROR the check itself broke, see the traceback"
    say(last)
    sys.exit(code)


main()
