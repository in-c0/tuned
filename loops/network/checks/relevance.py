"""Every item is judged against the interest: what is not about it is marked so, and what is about it is not lost.
Plain HTTP against TUNED_API; labels were given by a reader who had not seen how the product decides."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlencode
from common import *

API = os.environ.get("TUNED_API", "https://justtuned.com").rstrip("/")
LABELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "labels")
VERDICTS = (0, 1, 2)


def verdict(item):
    v = item.get("fit")
    return v if type(v) is int and v in VERDICTS else None


def get(url):
    req = urllib.request.Request(url, headers={"user-agent": "tuned-ops-verifier/1.0", "accept": "application/json"})
    handlers = [urllib.request.ProxyHandler({})] if re.search(r"//(localhost|127\.)", API) else []
    with urllib.request.build_opener(*handlers).open(req, timeout=45) as r:
        return json.loads(r.read().decode())


def ask(r):
    """The answer a feed would end up with: asked again while something is still being judged."""
    url = f"{API}/api/discover?" + urlencode({"q": r["query"], "yt": ",".join(r["yt"]), "src": "youtube"})
    items = []
    for n in range(5):
        if n:
            time.sleep(6)
        try:
            items = get(url).get("items") or items
        except Exception:
            if n == 4 and not items:
                raise
            continue
        if items and all(verdict(i) is not None for i in items):
            break
    return items


def share(part, whole):
    return part / whole if whole else 0


def check():
    with open(os.path.join(LABELS, "requests.json"), encoding="utf-8") as f:
        asked = json.load(f)
    with open(os.path.join(LABELS, "labels.jsonl"), encoding="utf-8") as f:
        labels = [json.loads(line) for line in f if line.strip()]
    with ThreadPoolExecutor(4) as pool:
        got = {r["interest"]: {i["id"]: i for i in items} for r, items in zip(asked, pool.map(ask, asked))}

    table, wrong = Counter(), []
    say(f"{'interest':<20}{'label':<6}{'fit 2':>6}{'fit 1':>6}{'fit 0':>6}{'none':>6}{'left':>6}")
    for r in asked:
        name = r["interest"]
        for want in ("yes", "near", "no"):
            rows = [x for x in labels if x["interest"] == name and x["label"] == want and x["id"] in got[name]]
            c = Counter(verdict(got[name][x["id"]]) for x in rows)
            for k, n in c.items():
                table[want, k] += n
            wrong += [f"{name}, labelled {want}, fit {verdict(got[name][x['id']])}: {x['title']}" for x in rows
                      if (want, verdict(got[name][x["id"]])) in (("no", 2), ("yes", 0))]
            if rows:
                say(f"{name:<20}{want:<6}{c[2]:>6}{c[1]:>6}{c[0]:>6}{c[None]:>6}{len(rows):>6}")
    n = {w: sum(v for (a, _), v in table.items() if a == w) for w in ("yes", "near", "no")}
    left, judged = sum(n.values()), sum(v for (_, k), v in table.items() if k is not None)
    for w in ("yes", "near", "no"):
        say(f"{'all':<20}{w:<6}{table[w, 2]:>6}{table[w, 1]:>6}{table[w, 0]:>6}{table[w, None]:>6}{n[w]:>6}")
    for x in wrong[:25]:
        say("wrong ", x)

    need(left >= 200, f"only {left} of {len(labels)} labelled items are still returned, too few to judge; new labels are needed")
    need(n["yes"] and n["no"], "no labelled item that belongs, or none that does not, is still returned; new labels are needed")
    need(share(judged, left) >= 0.9, f"only {judged} of {left} labelled items carry a verdict, so what is off topic still stands in the feed")
    kept_out, lost = table["no", 0] + table["no", 1], table["yes", 0]
    need(share(kept_out, n["no"]) >= 0.85, f"{n['no'] - kept_out} of {n['no']} items about something else are taken for the interest or not judged")
    need(share(lost, n["yes"]) <= 0.10, f"{lost} of {n['yes']} items that belong are thrown out as off topic")
    # One and the same answer for everything would pass the lines above and change nothing in a feed.
    need(share(table["yes", 2], n["yes"]) >= 0.5, f"only {table['yes', 2]} of {n['yes']} items that belong are recognised as being about the interest")
    need(share(table["no", 0], n["no"]) >= 1 / 3, f"only {table['no', 0]} of {n['no']} items about something else would be taken out of the feed")
    return f"{judged} of {left} labelled items judged; {kept_out} of {n['no']} off-topic ones caught, {lost} of {n['yes']} fitting ones lost"


def main():
    code, last = 2, ""
    try:
        code, last = 0, f"PASS {one_line(check())}"
    except Fail as e:
        code, last = 1, f"FAIL {one_line(e)}"
    except (OSError, ValueError) as e:
        last = f"ERROR no usable answer from {API}: {one_line(e)}"
    except Exception:
        traceback.print_exc()
        last = "ERROR the check itself broke, see the traceback"
    say(last)
    sys.exit(code)


main()
