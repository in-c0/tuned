"""No sideways scrolling and no unlabelled or tiny buttons, from a small phone to a laptop."""
from common import *

WIDTHS = [(320, 640), (390, 844), (768, 1024), (1280, 800)]
LONG = ["Restoring 1960s Japanese motorcycles in a small apartment", "Donaudampfschifffahrtsgesellschaft", "한국 도자기", "sourdough"]

AUDIT = r"""w => {
  const out = [], name = e => (e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') || '').split(/\s+/).map(i => i && document.getElementById(i)?.textContent || '').join(' ').trim()
    || e.innerText || e.value || [...e.querySelectorAll('img[alt]')].map(i => i.alt).join(' ') || e.querySelector('svg title')?.textContent || e.title || '').trim();
  const root = document.scrollingElement, wide = Math.max(root.scrollWidth, document.body.scrollWidth, innerWidth);
  if (wide > w + 1) {
    const who = [...document.body.querySelectorAll('*')].find(e => { const r = e.getBoundingClientRect(); return r.width && r.right > w + 1 && r.width <= wide + 1 && !e.closest('.zap'); });
    out.push(`the page is ${wide}px wide on a ${w}px screen` + (who ? ` because of “${(name(who) || who.className || who.tagName).toString().slice(0, 40)}”` : ''));
  }
  const dlg = document.querySelector('dialog[open]');
  if (dlg) { const r = dlg.getBoundingClientRect();
    if (dlg.scrollWidth > dlg.clientWidth + 1) out.push(`the dialog scrolls sideways (${dlg.scrollWidth}px inside ${dlg.clientWidth}px)`);
    if (r.left < -1 || r.right > w + 1) out.push('the dialog sticks out of the screen'); }
  const seen = [...(dlg || document).querySelectorAll('button,[role=button],input[type=button],input[type=submit],summary')].filter(e => { const s = getComputedStyle(e); return e.getClientRects().length && s.visibility !== 'hidden' && +s.opacity > 0; });
  for (const e of seen) { const r = e.getBoundingClientRect(), n = name(e);
    if (!/[\p{L}\p{N}]/u.test(n)) out.push(`a button without a name (${e.outerHTML.slice(0, 70)})`);
    if (r.width < 23.5 || r.height < 23.5) out.push(`the button “${n.slice(0, 30)}” is only ${Math.round(r.width)}x${Math.round(r.height)}px`); }
  return { problems: out, buttons: seen.length };
}"""


def check(browser):
    page = new_page(context(browser))
    first_visit(page)
    tiles = page.locator("[data-i]")
    n = min(tiles.count(), 14 - len(LONG))
    names = [tiles.nth(i).inner_text().strip() for i in range(n)]
    tiles.first.click()
    for x in names[1:]:
        add_from_wall(page, x)
    need(wait_until(lambda: len(state(page)["feeds"]) >= n, 6, page=page), "pressing subjects made no feeds")
    for x in LONG:
        add_from_wall(page, x)
    need(len(state(page)["feeds"]) == 14, f"14 interests were chosen, {len(state(page)['feeds'])} exist")
    first = state(page)["feeds"][0]
    saved = page.context.storage_state()
    page.context.close()

    bad, total = [], 0

    def audit(page, w, where):
        nonlocal total
        r = page.evaluate(AUDIT, w)
        total += r["buttons"]
        need(r["buttons"], f"{where} at {w}px has no buttons at all")
        for p in dict.fromkeys(r["problems"]):
            bad.append(f"{where} at {w}px: {p}")

    for w, h in WIDTHS:
        ctx = context(browser, w, h, mobile=w < 1000)
        page = new_page(ctx)
        first_visit(page)
        page.wait_for_timeout(300)
        audit(page, w, "the first screen")
        ctx.close()
        ctx = context(browser, w, h, mobile=w < 1000, storage_state=saved)
        page = new_page(ctx)
        page.goto(FEEDS)
        page.locator(".tile[data-open]").nth(13).wait_for()
        page.wait_for_timeout(2500)
        audit(page, w, "the wall of 14")
        try:
            open_feed(page, first["name"])
            audit(page, w, "a feed")
            algo_open(page)
            page.wait_for_timeout(500)
            audit(page, w, "the algorithm dialog")
        except PWTimeout:
            bad.append(f"at {w}px a feed or its algorithm dialog could not be opened by touch")
        ctx.close()
    for b in bad[:20]:
        say("bad ", b)
    need(not bad, f"{len(bad)} layout problems, first: " + " | ".join(bad[:3]))
    return f"4 screens at 4 widths fit, and all {total} visible buttons are named and big enough"


run(check)
