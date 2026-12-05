# Feeds given + their times, written by the worker in the feed sheet's "daily total" mode (owner 2026-12-05), carried to
# the printed Fish Feed Log: the total is split over the REAL number of feeds, under the REAL times (no fixed 4 meals to
# correct afterwards). SYNTHETIC data only.
import os; os.environ['E2E_PORT'] = '8920'
from harness import *

with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    sb.add_user('worker@example.com', 'work123', role='worker', perms=['view_dashboard', 'input_feeding'])
    cw, W = new_page(p, sb); login(W, 'worker@example.com', 'work123'); W.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    W.on('dialog', lambda d: d.accept())
    W.evaluate("localStorage.removeItem(DA_FS_MODE_KEY)")                       # default = daily total
    W.evaluate("window._fs={farm:'F1'}; show('feed-sheet')"); W.wait_for_timeout(500)
    gis = W.evaluate("[...document.querySelectorAll('.fs-ftbox')].map(b => +b.id.split('-').pop())")
    g0 = gis[0]; dflt = W.evaluate("daSheetGroups('F1')[%d].meals" % g0)
    check('T1 total mode: each section group has "feeds today" with the group\'s usual times to start from', len(gis) >= 1 and W.inner_text('#fs-ftn-%d' % g0) == str(len(dflt))
          and [W.input_value('#fs-ft-%d-%d' % (g0, k)) for k in range(len(dflt))] == dflt, (gis, dflt))
    ix = lambda lab: W.evaluate("(window._fs.rows.find(r=>r.no.label==='%s')||{}).i" % lab)
    W.fill('#fs-%d-m0' % ix('1.1'), '3'); W.fill('#fs-%d-sz' % ix('1.1'), '2')
    while W.inner_text('#fs-ftn-%d' % g0) != '3': W.click('#fs-ftbox-%d button.fs-ftb >> nth=%d' % (g0, 0 if int(W.inner_text('#fs-ftn-%d' % g0)) > 3 else 1)); W.wait_for_timeout(80)
    check('T2 changing the count keeps the numbers already typed (no re-draw)', W.input_value('#fs-%d-m0' % ix('1.1')) == '3')
    for k, v in enumerate(['6:30', '11', '4:15']): W.fill('#fs-ft-%d-%d' % (g0, k), v)
    W.evaluate("daFsSave()"); W.wait_for_timeout(800)
    rec = W.evaluate("getTX().find(t => t.id === 'fs-F1.S01T01-' + daToday())")
    check('T3 saved: the total, and the feeds given with their times', rec and abs(rec['kg'] - 3) < 1e-9 and rec.get('feedTimes') == ['6:30', '11', '4:15'], rec)
    W.evaluate("show('feed-sheet', true)"); W.wait_for_timeout(400)
    check('T4 opening the sheet again shows the saved count and times', W.inner_text('#fs-ftn-%d' % g0) == '3' and W.input_value('#fs-ft-%d-2' % g0) == '4:15')
    W.evaluate("window._fs.date = daAddDays(daToday(), -1); window._fs.ftKey = ''; show('feed-sheet', true)"); W.wait_for_timeout(400)
    check('T5 another day starts again from the group\'s usual times', W.inner_text('#fs-ftn-%d' % g0) == str(len(dflt)))
    W.evaluate("window._fs.date = daToday(); show('feed-sheet', true)"); W.wait_for_timeout(400)
    W.fill('#fs-ft-%d-0' % g0, '7'); W.evaluate("daFsSave()"); W.wait_for_timeout(700)
    check('T6 changing only a time is saved too', W.evaluate("getTX().find(t => t.id === 'fs-F1.S01T01-' + daToday()).feedTimes[0]") == '7')
    cw.close()
    # ── the printed Fish Feed Log
    ca, A = new_page(p, sb); login(A, 'admin@example.com', 'admin123'); A.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    A.evaluate("window._pp = {farm:'F1', kind:'feed', from:daToday(), to:daToday()}; daPpBuild(); show('paper-print', true)"); A.wait_for_timeout(500)
    times = A.evaluate("window._pp.days[daToday()].g[%d].times" % g0)
    m = A.evaluate("window._pp.days[daToday()].rows['F1.S01T01'].m")
    heads = A.evaluate("[...document.querySelectorAll('#pp-sheet .pp-ft thead th')].map(x => (x.querySelector('input') || x).value || x.textContent)")
    check('T7 the printed sheet takes the worker\'s feeds and times (3 feeds: 7 · 11 · 4:15)', times == ['7', '11', '4:15'] and all(t in heads for t in ['7', '11', '4:15']), (times, heads[:8]))
    check('T8 the total 3 kg is split equally over the 3 real feeds', m == ['1', '1', '1'], m)
    check('T9 no page errors', not A._errs, A._errs[:3])
    ca.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, d in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(d)[:400]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
