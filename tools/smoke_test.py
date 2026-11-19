"""Browser acceptance flows. Run against a local static server.

python tools/smoke_test.py http://127.0.0.1:8000/
Requires Python Playwright and its Chromium browser. No game state is made invulnerable:
fast-forward calls the same fixed-step simulation, while building and repairs use real input.
"""
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000/'
problems, checks = [], []
PLACEMENTS = {
    'pushProtection': (4, 2), 'rulesets': (14, 2), 'environments': (7, 10),
    'codeql': (12, 1), 'autofix': (13, 1), 'dependencyReview': (12, 3),
    'dependabot': (11, 1), 'leastPrivilege': (20, 5), 'pinnedActions': (22, 6),
    'attestations': (20, 8), 'verification': (15, 10), 'oidc': (8, 9),
    'secretScanning': (7, 3),
}


def check(name, ok):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name)


def js(page, expr):
    return page.evaluate(f'() => {{ const {{game,ui,actions,hud,progress}} = window.__dtr; return {expr}; }}')


def tile(page, col, row):
    board = page.locator('#board')
    board.scroll_into_view_if_needed()
    box = board.bounding_box()
    page.mouse.click(box['x'] + (col + .5) / 24 * box['width'],
                     box['y'] + (row + .5) / 14 * box['height'])


def build(page, kind):
    page.locator(f'[data-tower="{kind}"]').click()
    tile(page, *PLACEMENTS[kind])


def advance(page, seconds=5):
    page.evaluate('''async (seconds) => {
      const {game,hud} = window.__dtr;
      const {update} = await import('./js/state.js');
      for (let i=0;i<seconds*60;i++) update(game,1/60);
      hud.sync();
    }''', seconds)


def finish_wave(page):
    for _ in range(60):
        advance(page)
        if js(page, "game.status === 'lost' || !game.waveActive"):
            return
        # Manual interventions are real button clicks, not direct entity mutations.
        repairs = page.locator('[data-repair]:enabled')
        while repairs.count():
            repairs.first.click()
            page.evaluate('window.__dtr.hud.sync()')
        if page.locator('#rotate:enabled').count():
            page.locator('#rotate').click()
    raise AssertionError('Encounter failed to settle within five simulated minutes')


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    page.on('pageerror', lambda e: problems.append(str(e)))
    page.on('console', lambda m: problems.append(m.text) if m.type == 'error' else None)
    page.on('requestfailed', lambda r: problems.append(f'failed {r.url}'))
    page.on('response', lambda r: problems.append(f'HTTP {r.status} {r.url}') if r.status >= 400 else None)
    page.goto(URL)
    page.wait_for_function('window.__dtr')
    check('campaign menu and six missions', page.locator('#overlay[open] [data-mission]').count() == 6)
    check('campaign starts progressively locked', page.locator('[data-mission]:disabled').count() == 5)
    page.locator('[data-mission="first-shipment"]').click()
    check('first mission starts with local state', js(page, 'game.credits === 220 && game.stats.delivered === 0'))

    page.locator('[data-tower="pushProtection"]').click()
    tile(page, 3, 3)
    check('wrong gate placement preserves credits', js(page, 'game.towers.length === 0 && game.credits === 220'))
    tile(page, 4, 2)
    build(page, 'secretScanning')
    build(page, 'environments')
    check('zone towers and matching gates build', js(page, 'game.towers.length === 3 && game.credits === 60'))
    check('feature limits available without hover', page.locator('#inspect .feature').is_visible())
    page.locator('#lang').click()
    check('Japanese interface', page.locator('html').get_attribute('lang') == 'ja' and '攻撃' in page.locator('#start-wave').inner_text())
    page.locator('#lang').click()
    page.locator('#mute').click()
    page.wait_for_function('document.querySelector("#mute").getAttribute("aria-pressed") === "true"')
    check('sound toggles', page.locator('#mute').get_attribute('aria-pressed') == 'true')
    page.locator('#mute').click()
    page.locator('#speed').click()
    check('speed toggle', js(page, 'ui.speed === 2'))
    page.locator('#reduced').check()
    check('reduced motion covers canvas state', js(page, 'ui.reduced') and 'reduced' in page.locator('body').get_attribute('class'))
    page.locator('#pause').click()
    check('pause toggles', js(page, 'ui.paused'))
    page.locator('#pause').click()

    page.locator('#start-wave').click()
    page.wait_for_function('window.__dtr.game.units.length > 0')
    page.locator('#pause').click()
    paused_at = js(page, 'game.time')
    page.wait_for_timeout(150)
    check('pause freezes an active simulation', js(page, 'game.time') == paused_at)
    position = js(page, '({col:Math.floor(game.units[0].x),row:Math.floor(game.units[0].y)})')
    tile(page, position['col'], position['row'])
    page.wait_for_function('document.querySelector("#inspect h4")?.textContent === "Evidence"')
    check('convoy inspector shows origin and check evidence', 'Evidence' in page.locator('#inspect').inner_text() and 'Origin' in page.locator('#inspect').inner_text())
    page.locator('#pause').click()
    finish_wave(page)
    check('first assault delivers healthy software', js(page, 'game.stats.delivered === 3 && game.hp === 20'))
    page.locator('#start-wave').click()
    finish_wave(page)
    check('mission victory requires shipping', js(page, "game.status === 'won' && game.stats.delivered >= game.scenario.quota"))
    check('victory timeline and progress', page.locator('#overlay[open] .timeline li').count() > 0 and js(page, 'progress.completed["first-shipment"] === 20'))
    page.locator('[data-action="next"]').click()

    for kind in ['pushProtection', 'rulesets', 'codeql', 'dependencyReview', 'environments']:
        build(page, kind)
    page.locator('#start-wave').click()
    advance(page, 12)
    check('merge gate visibly holds source findings', page.locator('[data-repair]').count() > 0 and js(page, 'game.units.some(u=>u.hold?.reason==="sourceFlaw")'))
    page.locator('[data-repair]').first.click()
    advance(page, 4)
    check('manual patch invalidates old evidence', js(page, 'game.units.some(u=>u.revision===2)'))
    build(page, 'autofix')
    finish_wave(page)
    page.locator('#start-wave').click()
    finish_wave(page)
    check('review / scan / patch / deployment combo wins', js(page, "game.status === 'won'"))
    check('Autofix suggests patches, never heals base', js(page, 'game.history.some(e=>e.type==="patchSuggested") && game.history.some(e=>e.type==="deploymentApproved")'))

    page.locator('[data-action="menu"]').click()
    page.locator('[data-mode="sandbox"]').click()
    check('sandbox unlocks all maps without campaign completion', page.locator('[data-mission]:disabled').count() == 0)
    page.locator('#seed').fill('123')
    page.locator('#intensity').select_option('1.5')
    page.locator('[data-mission="system-siege"]').click()
    check('sandbox applies seed and intensity', js(page, 'game.sandbox && game.seed === 123 && game.intensity === 1.5 && game.scenario.arsenal.length === 13'))
    for kind in PLACEMENTS:
        build(page, kind)
    check('all late-game controls have valid placements', js(page, 'game.towers.length === 13'))
    for _ in range(3):
        page.locator('#start-wave').click()
        finish_wave(page)
    check('full SDLC siege completes', js(page, "game.status === 'won'"))
    check('advisory update is actually deployed', js(page, 'game.history.some(e=>e.type==="advisoryResolved")'))
    check('attestations are verified downstream', js(page, 'game.history.some(e=>e.type==="artifactVerified")'))
    check('sandbox does not unlock campaign progress', not js(page, 'Boolean(progress.completed["system-siege"])'))
    page.locator('[data-action="restart"]').click()
    check('retry clears mission queues and evidence', js(page, 'game.wave===0 && game.units.length===0 && game.history.length===0 && game.exposures.size===0 && !game.debt'))

    # Keyboard placement works without aiming with the mouse.
    page.locator('[data-tower="pushProtection"]').click()
    page.locator('#board').focus()
    page.keyboard.press('Enter')
    check('keyboard can place a boundary defence', js(page, 'game.towers.some(t=>t.type==="pushProtection")'))
    page.keyboard.press('u')
    check('keyboard upgrades selected tower', js(page, 'game.towers[0].level === 1'))
    page.keyboard.press('s')
    check('keyboard sells selected tower', js(page, 'game.towers.length === 0'))

    page.locator('#mission-menu').click()
    page.locator('[data-mission="first-shipment"]').click()
    page.locator('#start-wave').click()
    advance(page, 180)
    check('unsafe delivery produces an explicit defeat', js(page, "game.status === 'lost' && game.hp === 0") and page.locator('#overlay[open] [data-action="restart"]').is_visible())
    page.locator('[data-action="restart"]').click()
    check('defeat retry restores the scenario budget', js(page, 'game.credits === 220 && game.hp === 20 && game.units.length === 0'))

    for width in [1024, 390]:
        page.set_viewport_size({'width': width, 'height': 900})
        check(f'{width}px layout has no document-wide overflow', page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
        check(f'{width}px controls remain reachable', page.locator('#mission-menu').is_visible() and page.locator('#start-wave').is_visible())
    page.reload()
    page.wait_for_function('window.__dtr')
    check('progress survives reload', js(page, 'progress.completed["first-shipment"] === 20'))

    blocked = browser.new_context()
    blocked.add_init_script('Object.defineProperty(window,"localStorage",{get(){throw new DOMException("denied","SecurityError")}})')
    denied = blocked.new_page()
    denied.goto(URL)
    denied.wait_for_function('window.__dtr')
    check('storage denial is explicit, game remains playable', denied.locator('#storage-warning').is_visible() and denied.locator('[data-mission="first-shipment"]:enabled').count() == 1)
    blocked.close()
    corrupt = browser.new_context()
    corrupt.add_init_script('localStorage.setItem("defend-system-v2","null")')
    corrupt_page = corrupt.new_page()
    corrupt_page.goto(URL)
    corrupt_page.wait_for_function('window.__dtr')
    check('corrupt progress is surfaced and safely reset', corrupt_page.locator('#storage-warning').is_visible() and corrupt_page.locator('[data-mission]:disabled').count() == 5)
    corrupt.close()
    browser.close()

for problem in problems:
    print('ERROR', problem)
failed = sum(not ok for _, ok in checks)
print(f'{len(checks)-failed}/{len(checks)} checks passed; {len(problems)} browser/network errors')
sys.exit(1 if failed or problems else 0)
