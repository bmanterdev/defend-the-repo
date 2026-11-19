"""Headless smoke test for Defend the Repo.

Usage:
  python3 -m http.server 8000 &            # from the project root
  pip install playwright && playwright install chromium
  python tools/smoke_test.py [http://127.0.0.1:8000/] [screenshot-dir]

Plays wave 1 with real input (hotkeys + canvas clicks), exercises upgrade/sell, the JA/EN and mute
toggles, then fast-forwards the remaining waves to an end screen and restarts. Exits non-zero on any
console error, page error, failed request or failed check.
"""
import os
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
COLS, ROWS = 20, 12

problems, checks = [], []


def check(name, ok):
    checks.append((name, bool(ok)))
    print(('  PASS ' if ok else '  FAIL ') + name)


def shot(page, name):
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        page.screenshot(path=os.path.join(SHOTS, name))


def click_tile(page, col, row, **kw):
    box = page.locator('#board').bounding_box()
    page.mouse.click(box['x'] + (col + 0.5) / COLS * box['width'], box['y'] + (row + 0.5) / ROWS * box['height'], **kw)


def js(page, expr):
    return page.evaluate(f'() => {{ const {{ game, ui, actions }} = window.__dtr; return {expr}; }}')


with sync_playwright() as p:
    args = ['--autoplay-policy=no-user-gesture-required']
    try:
        browser = p.chromium.launch(headless=True, args=args)
    except Exception:  # bundled Chromium not downloaded -> use the locally installed Chrome
        browser = p.chromium.launch(headless=True, args=args, channel='chrome')
    page = browser.new_page(viewport={'width': 1440, 'height': 860})
    page.on('console', lambda m: m.type == 'error' and problems.append(f'console: {m.text}'))
    page.on('pageerror', lambda e: problems.append(f'pageerror: {e}'))
    page.on('requestfailed', lambda r: problems.append(f'requestfailed: {r.url}'))
    page.on('response', lambda r: r.status >= 400 and problems.append(f'http {r.status}: {r.url}'))

    page.goto(URL)
    page.wait_for_load_state('networkidle')
    page.wait_for_function('() => window.__dtr')
    page.wait_for_timeout(900)
    print('Boot')
    check('intro overlay visible', page.locator('#overlay.show #begin').is_visible())
    n_towers = page.evaluate("async () => Object.keys((await import('./js/config.js')).TOWERS).length")
    check(f'{n_towers} tower cards generated from config', page.locator('.card').count() == n_towers >= 5)
    shot(page, '01-intro.png')

    page.click('#begin')
    page.wait_for_timeout(400)
    check('intro dismissed', not page.locator('#overlay.show').count())

    print('Build')
    page.hover('.card >> nth=2')
    page.wait_for_timeout(250)
    tip = page.locator('#tooltip')
    check('tooltip shows GitHub feature line', tip.is_visible() and len(tip.locator('.feature').inner_text()) > 20)
    shot(page, '02-tooltip.png')

    start_credits = js(page, 'game.credits')
    for key, col, row in [('1', 4, 4), ('1', 2, 6), ('2', 5, 6), ('4', 4, 8)]:
        page.keyboard.press(key)
        click_tile(page, col, row)
    check('4 towers placed by hotkey + click', js(page, 'game.towers.length') == 4)
    check('credits deducted', js(page, 'game.credits') == start_credits - (55 + 55 + 85 + 70))
    page.keyboard.press('1')
    click_tile(page, 3, 5)  # path tile -> rejected
    check('cannot build on the path', js(page, 'game.towers.length') == 4)
    page.keyboard.press('Escape')

    print('Wave 1')
    page.click('#start-wave')
    page.wait_for_timeout(5500)
    check('wave 1 running with enemies', js(page, 'game.waveActive && game.wave === 1'))
    shot(page, '03-wave1.png')
    page.evaluate('() => { window.__dtr.ui.speed = 8; }')
    page.wait_for_function('() => { const g = window.__dtr.game; return g.wave === 1 && !g.waveActive; }', timeout=60000)
    page.evaluate('() => { window.__dtr.ui.speed = 1; }')
    check('wave 1 cleared', js(page, 'game.status') == 'playing' and js(page, 'game.stats.kills') >= 10)
    check('base survived wave 1', js(page, 'game.hp') > 0)

    print('Upgrade / sell')
    page.evaluate('() => { window.__dtr.game.credits += 200; }')
    click_tile(page, 4, 4)
    page.wait_for_timeout(200)
    check('inspector opens on tower click', page.locator('#inspect').is_visible())
    page.keyboard.press('u')
    check('upgrade to level 2', js(page, 'game.towers[0].level') == 1)
    shot(page, '04-inspect.png')
    before = js(page, 'game.credits')
    click_tile(page, 2, 6)
    page.keyboard.press('s')
    check('sell refunds credits', js(page, 'game.towers.length') == 3 and js(page, 'game.credits') > before)

    print('Toggles')
    page.click('#lang')
    page.wait_for_timeout(200)
    check('JA toggle', page.evaluate('document.documentElement.lang') == 'ja' and 'ウェーブ' in page.locator('#start-wave').inner_text())
    shot(page, '05-ja.png')
    page.click('#lang')
    check('EN toggle back', page.evaluate('document.documentElement.lang') == 'en')
    page.click('#mute'); m1 = page.locator('#mute').get_attribute('class')
    page.click('#mute'); m2 = page.locator('#mute').get_attribute('class')
    check('mute toggles', m1 != m2)
    page.click('#speed')
    check('speed toggle 2x', js(page, 'ui.speed') == 2)

    print('Fast-forward to end screen')
    page.evaluate('''() => {
      const { game, ui, actions } = window.__dtr;
      ui.speed = 32;
      window.__auto = setInterval(() => { if (game.status === 'playing' && !game.waveActive) actions.startWave(); }, 100);
    }''')
    page.wait_for_function("() => ['won', 'lost'].includes(window.__dtr.game.status)", timeout=180000)
    page.wait_for_timeout(2300)
    status = js(page, 'game.status')
    print(f'  ended: {status} on wave {js(page, "game.wave")}')
    check('end overlay shown', page.locator('#overlay.show #restart').is_visible())
    shot(page, '06-end.png')
    page.evaluate('() => clearInterval(window.__auto)')
    page.click('#restart')
    page.wait_for_timeout(300)
    check('restart resets state', js(page, 'game.wave === 0 && game.towers.length === 0 && game.credits === 300 && game.hp === 20'))

    browser.close()

print()
for pr in problems:
    print('PROBLEM', pr)
failed = [n for n, ok in checks if not ok]
print(f'{len(checks) - len(failed)}/{len(checks)} checks passed, {len(problems)} console/network problems')
sys.exit(1 if failed or problems else 0)
