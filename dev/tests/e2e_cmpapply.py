# Site Overview → compare with AquaManager → "📥 take AquaManager's numbers" (owner 2026-11-29): tanks with a difference or
# only in AquaManager get the file's numbers, tanks only in the tool become empty, matching tanks untouched, a nursery /
# hatchery left alone (unticked when in the file, untouched when not). Synthetic AquaManager files — no farm data in the repo.
import os, datetime as dt, openpyxl; os.environ['E2E_PORT'] = '8907'
from harness import *
HEAD = ['Unit', 'Unit Start Date', 'Fish No', 'UTD Start Av. Wt.', 'Av. Wt.', 'Biomass', 'Fish Density (Kg/m3)', 'UTD Mortality No', 'UTD Feed Kg',
        'UTD Biol. FCR', 'LTD Biol. FCR', 'UTD Av.Wt Growth/Day (gr)', 'UTD Stocking Biomass (Kg)', 'UTD Production Time', 'LTD Production Time']
T = dt.date.today(); D = lambda n: (T - dt.timedelta(days=n))
def row(name, start, fish, wt, mort, feed=10.0):
    days = (T - start).days; bio = fish * wt / 1000
    return [name, dt.datetime.combine(start, dt.time()), fish, wt, wt, bio, bio / 10, mort, feed, 1.5, 1.5, 0.5, bio, days, days]
def aqm(path, rows):
    wb = openpyxl.Workbook(); ws = wb.active; ws.append(HEAD); [ws.append(r) for r in rows]; wb.save(path); return path
SAME = row('F9.S01T02', D(40), 900, 100, 10)
BASE = aqm('/tmp/ca1.xlsx', [row('F9.S01T01', D(40), 900, 100, 10), SAME, row('F9.S01T03', D(40), 900, 100, 10), row('F9.S01T05', D(40), 600, 100, 0), row('F7.S01T01', D(20), 500, 20, 0)])
TODAY = aqm('/tmp/ca2.xlsx', [row('F9.S01T01', D(40), 870, 100, 40), SAME, row('F9.S01T04', D(2), 1000, 5, 0), row('F7.S01T01', D(20), 450, 22, 50)])
fish = lambda pg, u: pg.evaluate(f"(daStateAt('{u}', daToday())||{{}}).fish||0")
with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    ctx, pg = new_page(p, sb); login(pg, 'admin@example.com', 'admin123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    msgs = []; pg.on('dialog', lambda d: (msgs.append(d.message), d.accept()))
    pg.evaluate("daSaveSites({F3:{name:'NURSERY'}, F7:{name:'Hatchery'}})")
    pg.evaluate("show('farm-setup',true)"); pg.wait_for_timeout(400)
    pg.set_input_files('#imp-file', BASE); pg.wait_for_timeout(1500)
    pg.evaluate(f"document.getElementById('imp-opendate').value='{D(10)}'"); pg.click('#imp-go'); pg.wait_for_timeout(2500)
    pg.evaluate("RAW.push({unit:'F3.S01T01',farm:'F3',section:'F3.S01',startDate:daAddDays(daToday(),-5),fishNo:300,startWt:2,avgWt:2,volume:2}); _valCache={t:0,map:{}}; _dataVer++")
    # T05: moved out in the tool with a count that doesn't match AquaManager → 4 fish left; an older "empty" of the same day exists
    pg.evaluate(f"addTX({{id:'to-5',type:'transfer_out',unit:'F9.S01T05',date:'{D(4)}',fishNo:596,_skipValidation:true}}); addTX({{id:'adj-aqm-F9.S01T05-{D(1)}',type:'adjustment',unit:'F9.S01T05',date:'{D(1)}',count:0,source:'aqm-import',_skipValidation:true}})")
    open2 = pg.evaluate("daRawUnit('F9.S01T02').open.date")
    pg.evaluate("show('site-overview',true)"); pg.wait_for_timeout(600)
    with pg.expect_file_chooser() as fc: pg.evaluate("daCmpPick()")
    fc.value.set_files(TODAY); pg.wait_for_timeout(1500)
    mine = "window._cmp.onlyT.filter(u=>/^F[379]\\./.test(u))"   # the mock also seeds demo tanks in F1/F2 (farms not in the file → untouched)
    C = pg.evaluate("({diff:window._cmp.diff, onlyA:window._cmp.onlyA, onlyT:" + mine + "})")
    check('C1 the comparison finds T01 + the hatchery tank different, T04 only in AquaManager, T03 + the nursery only in the tool', C['diff'] == 2 and C['onlyA'] == ['F9.S01T04'] and C['onlyT'] == ['F3.S01T01', 'F9.S01T03', 'F9.S01T05'], C)
    box = pg.inner_text('#cmp-apply') if pg.query_selector('#cmp-apply') else ''
    ticks = pg.evaluate("Object.fromEntries([...document.querySelectorAll('.cmp-farm')].map(x=>[x.value,x.checked]))")
    check('C2 the box offers the farms in the file: F9 ticked, the hatchery F7 unticked', ticks == {'F7': False, 'F9': True}, ticks)
    check('C3 … and says the nursery F3 (not in the file) is not touched', 'F3' in box and 'مش هتتلمس' in box, box[-200:])
    pg.evaluate("window._cmp.date = daAddDays(daToday(), -1)"); pg.evaluate("daCmpApply()"); pg.wait_for_timeout(800)
    check('C11 page date ≠ the file\'s date: refused with the file\'s date, nothing changed', any('غيّر التاريخ' in m for m in msgs) and fish(pg, 'F9.S01T01') == 900, msgs[-1:])
    pg.evaluate("window._cmp.date = daToday()")
    pg.click('#cmp-apply-go'); pg.wait_for_timeout(3500)
    check('C4 T01 (different) took AquaManager\'s fish', fish(pg, 'F9.S01T01') == 870, fish(pg, 'F9.S01T01'))
    check('C5 T04 (only in AquaManager) was added with its fish', fish(pg, 'F9.S01T04') == 1000, fish(pg, 'F9.S01T04'))
    check('C6 T03 (only in the tool) is recorded empty, the tank itself kept', fish(pg, 'F9.S01T03') == 0 and pg.evaluate("!!daRawUnit('F9.S01T03')"))
    check('C12 a small leftover (4 fish, older "empty" of that day present) is emptied to 0 as well', fish(pg, 'F9.S01T05') == 0, fish(pg, 'F9.S01T05'))
    check('C7 the matching tank T02 was not touched (same balance date as before)', pg.evaluate("daRawUnit('F9.S01T02').open.date") == open2 and fish(pg, 'F9.S01T02') == 900)
    check('C8 the hatchery (unticked) and the nursery (not in the file) are untouched', fish(pg, 'F7.S01T01') == 500 and fish(pg, 'F3.S01T01') == 300, (fish(pg, 'F7.S01T01'), fish(pg, 'F3.S01T01')))
    C2 = pg.evaluate("({view:currentView, diff:window._cmp.diff, onlyA:window._cmp.onlyA, onlyT:" + mine + ", res:window._cmp.res.map(r=>r.unit), f1:daRawUnit('F1.S01T01') && (daStateAt('F1.S01T01', daToday())||{}).fish})")
    check('C9 back on Site Overview, compared again: F9 matches now — only the hatchery tank and the nursery remain; farms not in the file (F1) keep their fish', C2['view'] == 'site-overview' and C2['onlyA'] == [] and C2['onlyT'] == ['F3.S01T01'] and C2['res'] == ['F7.S01T01'] and C2['f1'] > 0, C2)
    check('C10 no page errors', not pg._errs, pg._errs[:3])
    ctx.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, d2 in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(d2)[:300]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
