# AquaManager re-imports over time (owner 2026-11-29: "the new tanks don't show"): a tank recorded EMPTY by an earlier
# import (not in that file → adjustment) and restocked later must come back with the new file's fish; records dated
# before a tank's AquaManager balance are inside it — a mortality recorded in the tool before it is not taken twice.
# Synthetic AquaManager files (same columns as the farm's Site Overview export) — no farm data in the repo.
import os, datetime as dt, openpyxl; os.environ['E2E_PORT'] = '8906'
from harness import *
HEAD = ['Unit', 'Unit Start Date', 'Fish No', 'UTD Start Av. Wt.', 'Av. Wt.', 'Biomass', 'Fish Density (Kg/m3)', 'UTD Mortality No', 'UTD Feed Kg',
        'UTD Biol. FCR', 'LTD Biol. FCR', 'UTD Av.Wt Growth/Day (gr)', 'UTD Stocking Biomass (Kg)', 'UTD Production Time', 'LTD Production Time']
T = dt.date.today(); D = lambda n: (T - dt.timedelta(days=n))
def aqm(path, tanks):   # tanks: [(name, start_date, fish, wt, mort)] — the file stands at today
    wb = openpyxl.Workbook(); ws = wb.active; ws.append(HEAD)
    for name, start, fish, wt, mort in tanks:
        days = (T - start).days; bio = fish * wt / 1000
        ws.append([name, dt.datetime.combine(start, dt.time()), fish, wt, wt, bio, bio / 10, mort, 10.0, 1.5, 1.5, 0.5, bio, days, days])
    wb.save(path); return path
F1 = aqm('/tmp/rs1.xlsx', [('F9.S01T01', D(40), 900, 100, 10), ('F9.S01T02', D(40), 900, 100, 10), ('F9.S01T03', D(40), 900, 100, 10)])
F2 = aqm('/tmp/rs2.xlsx', [('F9.S01T01', D(40), 860, 110, 50), ('F9.S01T02', D(40), 880, 110, 30)])          # T03 harvested → not in the file
F3 = aqm('/tmp/rs3.xlsx', [('F9.S01T01', D(40), 800, 120, 110), ('F9.S01T02', D(40), 870, 120, 40), ('F9.S01T03', D(3), 1000, 5, 0)])   # T03 restocked
def imp(pg, f, od):
    pg.evaluate("show('farm-setup',true)"); pg.wait_for_timeout(400)
    pg.set_input_files('#imp-file', f); pg.wait_for_timeout(1500)
    pg.evaluate(f"document.getElementById('imp-opendate').value='{od}'"); pg.click('#imp-go'); pg.wait_for_timeout(2500)
fish = lambda pg, u, d: pg.evaluate(f"(daStateAt('{u}','{d}')||{{}}).fish||0")
with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    ctx, pg = new_page(p, sb); login(pg, 'admin@example.com', 'admin123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    today = pg.evaluate('daToday()')
    imp(pg, F1, str(D(12)))
    check('M1 first file: T03 has its fish', fish(pg, 'F9.S01T03', str(D(10))) == 900)
    imp(pg, F2, str(D(8)))
    check('M2 a later file without T03 records it empty (from the day before that file)', fish(pg, 'F9.S01T03', str(D(8))) == 0 and pg.evaluate("getTX().some(t=>t.type==='adjustment'&&t.unit==='F9.S01T03'&&t.source==='aqm-import')"))
    pg.evaluate(f"addTX({{id:'m-pre',type:'mortality',unit:'F9.S01T01',date:'{D(5)}',count:60,_skipValidation:true}})"); pg.wait_for_timeout(300)
    imp(pg, F3, str(D(1)))
    check('M3 restocked T03 comes back with the new file\'s fish (the old "empty" is before its new balance)', fish(pg, 'F9.S01T03', today) == 1000, fish(pg, 'F9.S01T03', today))
    check('M4 … and the feed sheet shows it with fish', pg.evaluate(f"daFsRows('F9','{today}').some(r=>r.unit==='F9.S01T03'&&r.fish===1000)"))
    check('M5 a mortality recorded before the balance is inside AquaManager\'s number — not taken twice', fish(pg, 'F9.S01T01', today) == 800, fish(pg, 'F9.S01T01', today))
    pg.evaluate(f"addTX({{id:'m-post',type:'mortality',unit:'F9.S01T01',date:'{today}',count:5,_skipValidation:true}})"); pg.wait_for_timeout(300)
    check('M6 a mortality on/after the balance still counts', fish(pg, 'F9.S01T01', str(T + dt.timedelta(days=1))) == 795)
    pg.evaluate("show('farm-setup',true)"); pg.wait_for_timeout(500)
    card = pg.inner_text('#aqo-card') if pg.query_selector('#aqo-card') else ''
    check('M7 the farm-setup card says it plainly: "the tool starts counting from day …"', 'الأداة بتبدأ تحسب من يوم' in card and str(D(1)) in card, card[:200])
    check('M8 no page errors', not pg._errs, pg._errs[:3])
    ctx.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, d2 in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(d2)[:300]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
