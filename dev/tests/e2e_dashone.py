# One-screen dashboard (owner 2026-12-03: "one page, attractive, fits the screen — no scrolling"). SYNTHETIC data only.
import os, re; os.environ['E2E_PORT'] = '8915'
import harness
harness.DEFAULT_UNITS[:] = [('F1.S0%dT0%d' % (s, t), 800 + 37 * s + 11 * t, 60 + 25 * s + 4 * t) for s in range(1, 6) for t in range(1, 5)] + [('F2.S0%dT0%d' % (s, t), 900 + 13 * t, 120 + 30 * s) for s in range(1, 4) for t in range(1, 4)]
from harness import *
SEED = """(function(){ var d = daToday(), add = function(o){ o._skipValidation = true; addTX(o); }, rows = _txLiveRows();
  for(var i = 0; i < 10; i++){ var day = daAddDays(d, -i);
    rows.forEach(function(r, k){ if(i === 0 && k % 3) return; add({type:'feeding', source:'sheet', unit:r.unit, date:day, kg:2, feed:'Test Feed 3mm'});
      if((k + i) % 5 === 0) add({type:'mortality', source:'sheet', unit:r.unit, date:day, count:1, cause:'طبيعي'}); });
    ['F1.S01','F1.S02','F2.S01'].forEach(function(s, j){ add({id:'ws-' + s + '-' + day, type:'water_quality', scope:'section', unit:s, section:s, date:day, temp:28, ph:7.4, do:j === 1 && i === 0 ? 3.2 : 6.2}); });
  }
  add({id:'wn-F1.S01-' + d, type:'water_quality', scope:'section', unit:'F1.S01', section:'F1.S01', date:d, ammonia:1.2, source:'weekly-n'});
})()"""
fits = lambda pg: pg.evaluate("document.documentElement.scrollHeight <= innerHeight + 1")

with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    c1, pg = new_page(p, sb); pg.set_viewport_size({'width': 1440, 'height': 900})
    login(pg, 'admin@example.com', 'admin123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    ev = pg.evaluate; pg.on('dialog', lambda d: d.accept())
    ev(SEED); ev("localStorage.removeItem('da_dash_full'); localStorage.removeItem('daracqua_wr_seen'); _dataVer++; show('dashboard', true)"); pg.wait_for_timeout(900)
    check('O1 the home page is the one-screen layout: title, 6 tiles, 3 columns, today card inside', pg.locator('#dash1').count() == 1 and pg.locator('#dash1 .d1-k').count() == 6 and pg.locator('#dash1 .d1-col').count() == 3 and pg.locator('#dash1 #da-today').count() == 1)
    check('O2 laptop 1440×900: the page does not scroll', fits(pg), ev("[document.documentElement.scrollHeight, innerHeight]"))
    pg.set_viewport_size({'width': 1366, 'height': 768}); pg.wait_for_timeout(400)
    check('O3 small laptop 1366×768: still no scrolling (resized live)', fits(pg), ev("[document.documentElement.scrollHeight, innerHeight]"))
    pg.set_viewport_size({'width': 1920, 'height': 1080}); pg.wait_for_timeout(400)
    check('O4 big screen 1920×1080: fills it, no scrolling', fits(pg) and ev("document.getElementById('dash1').getBoundingClientRect().bottom") > 1000)
    s = ev("st(rows())")
    k = lambda id: pg.inner_text('#' + id)
    check('O5 the tiles show the farm\'s numbers: tanks, biomass', (str(s['total']) + ' تانك') in k('d1-k-fish') and f"{s['bio'] / 1000:.2f}" in k('d1-k-bio'), [k('d1-k-fish'), k('d1-k-bio'), s])
    y = ev("daDashLogs().filter(l => l.type === 'feed' && l.date === daAddDays(daToday(), -1)).reduce((a, l) => a + l.kg, 0)")
    check('O6 "feed yesterday" = the sum of yesterday\'s records', (f'{y:.1f}' if y < 100 else str(round(y))) in k('d1-k-feed'), [k('d1-k-feed'), y])
    check('O7 7-day charts: 7 bars each, today marked as still being recorded', pg.locator('#d1-week .d1-bars').count() == 2 and pg.locator('#d1-week .d1-bars').first.locator('.d1-b').count() == 7 and pg.locator('#d1-week .d1-b.today').count() == 2)
    wdo = pg.locator('#d1-water .d1-w').nth(1)
    check('O8 water: the LOWEST oxygen of the day is shown, in red', '3.2' in wdo.inner_text() and wdo.get_attribute('data-lvl') == 'crit', wdo.inner_text())
    check('O9 biomass by section: every section, with the farms\' split', pg.locator('#d1-secs .d1-row').count() == 8 and 'F1' in k('d1-secs') and 'F2' in k('d1-secs'))
    check('O10 weekly-report and critical-alert chips on the title line', pg.locator('#dash1 .d1-top #wr-card').count() == 1 and pg.locator('#d1-crit').count() == 1)
    pg.click('#d1-crit'); pg.wait_for_timeout(300)
    check('O11 the alert chip opens the alerts', ev("currentView") == 'alarms', ev("currentView"))
    check('O12 leaving the home page gives the other pages their normal height back', ev("document.querySelector('.shell').style.minHeight") == '')
    ev("show('dashboard')"); pg.wait_for_timeout(500)
    pg.click('#d1-full'); pg.wait_for_timeout(500)
    check('O13 "detailed view" = the previous long dashboard, remembered', pg.locator('#dash1').count() == 0 and 'توزيع الكثافة' in content(pg) and ev("localStorage.getItem('da_dash_full')") == '1')
    pg.click('#d1-short'); pg.wait_for_timeout(500)
    check('O14 and back to the one page', pg.locator('#dash1').count() == 1 and ev("localStorage.getItem('da_dash_full')") is None)
    pg.set_viewport_size({'width': 390, 'height': 844}); ev("show('dashboard', true)"); pg.wait_for_timeout(500)
    check('O15 phone: the blocks stack and the page scrolls normally (no fixed height)', ev("document.getElementById('dash1').style.height") == '' and ev("document.documentElement.scrollHeight") > 1200 and ev("document.documentElement.scrollWidth <= innerWidth + 1"))
    pg.set_viewport_size({'width': 1440, 'height': 900})
    ev("daLangPick('en')"); pg.wait_for_timeout(600)
    ev("show('dashboard', true)"); pg.wait_for_timeout(600)
    left = re.findall(r'[؀-ۿ]+', pg.inner_text('#dash1 .d1-kpis') + pg.inner_text('#d1-week') + pg.inner_text('#d1-water') + pg.inner_text('#d1-secs') + pg.inner_text('#dash1 .d1-top'))
    check('O16 in English the new page has no Arabic left (tiles, charts, water, sections, title line)', not left, left[:12])
    ev("daLangPick('ar')"); pg.wait_for_timeout(300)
    check('O17 no page errors', not pg._errs, pg._errs[:3])
    c1.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, d2 in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(d2)[:400]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
