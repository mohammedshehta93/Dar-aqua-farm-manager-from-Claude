# Print the WEEKLY testing log and the NURSERY daily testing log (owner 2026-12-05) — same builder as the daily testing
# log: the farm's own columns, acceptance criteria, Rev per form (weekly: per farm), Technician line on the weekly, every
# nursery farm's sections on one "Fish Nursery" sheet; edits, print, Word and Excel. SYNTHETIC data only.
import os, io, warnings, zipfile, openpyxl; warnings.filterwarnings('ignore'); os.environ['E2E_PORT'] = '8919'
import harness
harness.DEFAULT_UNITS[:] = ([(f'F1.S{s:02d}T01', 500, 300) for s in range(1, 13)] + [(f'F2.S{s:02d}T01', 500, 200) for s in range(1, 17)]
                           + [(f'FH.S{s:02d}T01', 3000, 2) for s in range(1, 6)] + [(f'FN.S{s:02d}T01', 2000, 8) for s in range(1, 4)])
from harness import *
import docx as pydocx

with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    c1, pg = new_page(p, sb); login(pg, 'admin@example.com', 'admin123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    ev = pg.evaluate; pg.on('dialog', lambda d: d.accept())
    for lib, f in (('exceljs', 'exceljs/dist/exceljs.min.js'), ('docx', 'docx/build/index.umd.js')):
        pass
    pg.route('**/cdn.jsdelivr.net/**', lambda route, req: route.fulfill(status=200, content_type='application/javascript',
        body=open('/tmp/jstools/node_modules/' + ('exceljs/dist/exceljs.min.js' if 'exceljs' in req.url else 'docx/build/index.umd.js'), encoding='utf-8').read()))
    # nursery farms are named so (the app's own rule: "nursery / hatchery / مفرخ" in the name); F1 / F2 = Fish House 1 / 2
    ev("""(function(){ var s = daSites(); s.F1 = Object.assign({}, s.F1, {name:'Fish House 1'}); s.F2 = Object.assign({}, s.F2, {name:'Fish House 2'});
      s.FH = Object.assign({}, s.FH, {name:'Fish Hatchery'}); s.FN = Object.assign({}, s.FN, {name:'Fish Nursery'}); daSaveSites(s); })()""")
    ev("""(function(){ var d = daToday(), y = daAddDays(d, -1), add = function(o){ o._skipValidation = true; addTX(o); };
      add({id:'wn-F1.S01-'+d, type:'water_quality', scope:'section', unit:'F1.S01', section:'F1.S01', date:d, ammonia:0.3, nitrite:0.1, nitrate:20, source:'weekly-n', byName:'Tech A'});
      add({id:'wn-F1.S02-'+d, type:'water_quality', scope:'section', unit:'F1.S02', section:'F1.S02', date:d, ammonia:0.8, nitrite:0.1, nitrate:20, source:'weekly-n', byName:'Tech A'});
      add({id:'ws-F1.S01-'+d, type:'water_quality', scope:'section', unit:'F1.S01', section:'F1.S01', date:d, temp:28, ph:7.4, do:6});            // a DAILY reading: not on the weekly sheet
      add({id:'wn-F1.S03-'+d, type:'water_quality', scope:'section', unit:'F1.S03', section:'F1.S03', date:d, ammonia:4, nitrite:0.1, nitrate:20, source:'weekly-n', byName:'Tech A'});
      add({id:'ws-F1.S03-'+y, type:'water_quality', scope:'section', unit:'F1.S03', section:'F1.S03', date:y, temp:30, ph:8.6, do:6});             // yesterday's pH/°C (3-day rule)
      add({id:'wn-F1.S04-'+d, type:'water_quality', scope:'section', unit:'F1.S04', section:'F1.S04', date:d, ammonia:8, nitrite:0.1, nitrate:20, source:'weekly-n', byName:'Tech A'});
      add({id:'ws-F1.S04-'+d, type:'water_quality', scope:'section', unit:'F1.S04', section:'F1.S04', date:d, temp:26, ph:7.0, do:6});
      add({id:'wn-F2.S01-'+d, type:'water_quality', scope:'section', unit:'F2.S01', section:'F2.S01', date:d, ammonia:0.2, nitrite:0.1, nitrate:30, alkalinity:60, source:'weekly-n', byName:'Tech B'});
      add({id:'ws-F2.S01-'+d, type:'water_quality', scope:'section', unit:'F2.S01', section:'F2.S01', date:d, temp:28, ph:7.4, do:6});
      add({id:'wn-F2.S16-'+d, type:'water_quality', scope:'section', unit:'F2.S16', section:'F2.S16', date:d, ammonia:0.1, nitrite:0.1, nitrate:10, alkalinity:120, source:'weekly-n', byName:'Tech B'});
      add({id:'ws-FH.S01-'+d, type:'water_quality', scope:'section', unit:'FH.S01', section:'FH.S01', date:d, temp:27, ph:7.2, do:5.5, time:'08:00', tech:'Tech N'});
      add({id:'ws-FN.S03-'+d, type:'water_quality', scope:'section', unit:'FN.S03', section:'FN.S03', date:d, temp:33, ph:7.0, do:5, time:'08:00'});
      add({id:'ws-FH.S02-'+y, type:'water_quality', scope:'section', unit:'FH.S02', section:'FH.S02', date:y, temp:26, ph:7.1, do:6}); })()""")
    T = ev("daToday()")
    def open_form(kind, farm):
        ev("window._pp = {farm:'%s', kind:'%s', from:'%s', to:'%s'}; daPpBuild(); window._pp.day = '%s'; show('paper-print', true)" % (farm, kind, ev("daAddDays(daToday(), -2)"), T, T)); pg.wait_for_timeout(500)
    # ── weekly, FH1 (no alkalinity recorded)
    open_form('wqw', 'F1')
    sh = pg.inner_text('#pp-sheet')
    check('W1 the weekly form: title, Rev of FH1, Technician + Testing Time lines', 'Fish House Weekly Testing Log' in sh and 'AQU-FR-25-01-02' in sh and 'Technician' in sh and 'Testing Time' in sh, sh[:300])
    heads = ev("[...document.querySelectorAll('#pp-sheet .pp-wt th')].map(x => x.textContent)")
    check('W2 FH1 columns as its form: NH₃ · NO₂ · NO₃ (no alkalinity)', heads == ['Section', 'NH₃ free (mg/L)', 'NO₂ (mg/L)', 'NO₃ (mg/L)', '✔ / ✘', 'Notes / Corrective Action'], heads)
    check('W3 every section S-01 … S-12, the criteria of the form', ev("document.querySelectorAll('#pp-sheet .pp-wt td.pp-sec').length") == 12 and 'NH₃: < 0.5' in sh and 'NO₂: < 0.3' in sh and 'NO₃: < 50' in sh)
    r1 = ev("[...document.querySelectorAll('#pp-sheet .pp-wt tr')].find(r => (r.querySelector('.pp-sec')||{}).textContent === 'S-01').innerHTML")
    r2 = ev("[...document.querySelectorAll('#pp-sheet .pp-wt tr')].find(r => (r.querySelector('.pp-sec')||{}).textContent === 'S-02').querySelector('.pp-ok').textContent")
    row = lambda s: ev("(() => { var r = [...document.querySelectorAll('#pp-sheet .pp-wt tr')].find(r => (r.querySelector('.pp-sec')||{}).textContent === '%s'); return [r.querySelector('input[data-f=ammonia]').value, r.querySelector('.pp-ok').textContent, r.querySelector('input[data-f=notes]').value]; })()" % s)
    s1, s2, s3, s4 = row('S-01'), row('S-02'), row('S-03'), row('S-04')
    check('W4 NH₃ column = FREE ammonia from TAN + that day\'s pH/°C (TAN 0.3, pH 7.4, 28° → 0.005 ✔)', s1[0] == '0.005' and s1[1] == '✔' and 'value="20"' in r1, s1)
    check('W4b TAN 8 at pH 7.0 / 26° → free 0.048 → ✔ (a total is no longer judged as free)', s4[0] == '0.048' and s4[1] == '✔', s4)
    check('W4c TAN 4 with yesterday\'s pH 8.6 / 30° → free ≥ 0.5 → ✘', float(s3[0] or 0) >= 0.5 and s3[1] == '✘', s3)
    check('W4d no pH/°C for the section → NH₃ empty, "?" not ✔, the TAN in the note', s2[0] == '' and s2[1] == '?' and 'TAN 0.8' in s2[2], s2)
    check('W5 the daily reading of the same day is not mixed in; technician from the record', 'value="28"' not in r1 and pg.input_value('#pp-tech') == 'Tech A')
    # ── weekly, FH2 (alkalinity recorded) — its own Rev
    open_form('wqw', 'F2')
    heads = ev("[...document.querySelectorAll('#pp-sheet .pp-wt th')].map(x => x.textContent)")
    sh = pg.inner_text('#pp-sheet')
    check('W6 FH2: + Alkalinity column (80–150), its own Rev AQU-FR-25-01-01, 16 sections', 'Alkalinity (mg/L)' in heads and 'Alkalinity: 80–150' in sh and 'AQU-FR-25-01-01' in sh and ev("document.querySelectorAll('#pp-sheet .pp-wt td.pp-sec').length") == 16, heads)
    a1 = ev("[...document.querySelectorAll('#pp-sheet .pp-wt tr')].find(r => (r.querySelector('.pp-sec')||{}).textContent === 'S-01').querySelector('.pp-ok').textContent")
    check('W7 alkalinity 60 (< 80) → ✘', a1 == '✘', a1)
    # edit a cell → ✔/✘ follows, the record does not change
    pg.fill("#pp-sheet input[data-s='F2.S01'][data-f='alkalinity']", '100'); pg.wait_for_timeout(200)
    a2 = ev("[...document.querySelectorAll('#pp-sheet .pp-wt tr')].find(r => (r.querySelector('.pp-sec')||{}).textContent === 'S-01').querySelector('.pp-ok').textContent")
    check('W8 editing a cell before printing re-checks the row (100 → ✔), the record is untouched', a2 == '✔' and ev("getTX().find(t => t.id === 'wn-F2.S01-' + daToday()).alkalinity") == 60, a2)
    pg.fill('#pp-tech', 'Tech C'); pg.wait_for_timeout(100)
    check('W9 the technician line is editable too', ev("window._pp.days[daToday()].tech") == 'Tech C' and '2' in pg.inner_text('#pp-edits'))
    # print
    pg.click('#pp-print'); pg.wait_for_timeout(1200)
    pr = ev("(() => { var f = document.getElementById('pp-frame'); return f ? f.contentWindow.document.body.innerText : ''; })()")
    check('W10 print: only the day with readings, A4, the edits on paper', 'Fish House Weekly Testing Log' in pr and 'Tech C' in pr and ev("document.getElementById('pp-frame').contentWindow.document.querySelectorAll('.pp-page').length") == 1, pr[:200])
    # Excel + Word
    with pg.expect_download(timeout=60000) as d: pg.click('#pp-excel')
    wb = openpyxl.load_workbook(io.BytesIO(open(d.value.path(), 'rb').read())); ws = wb[wb.sheetnames[0]]
    vals = [c.value for row in ws.iter_rows() for c in row if c.value is not None]
    check('W11 Excel: the weekly form with its columns, criteria, Rev and technician', 'Alkalinity (mg/L)' in vals and 'Alkalinity: 80–150' in vals and any('AQU-FR-25-01-01' in str(v) for v in vals) and any('Tech C' in str(v) for v in vals), vals[:12])
    with pg.expect_download(timeout=60000) as d2: pg.click('#pp-word')
    dx = pydocx.Document(io.BytesIO(open(d2.value.path(), 'rb').read())); t0 = dx.tables[0]
    txt = ' '.join(c.text for r in t0.rows for c in r.cells) + ' ' + ' '.join(c.text for t in dx.sections[0].header.tables for r in t.rows for c in r.cells)
    check('W12 Word: the weekly form (columns, Rev, technician)', 'NH₃ free (mg/L)' in txt and 'Alkalinity (mg/L)' in txt and 'AQU-FR-25-01-01' in txt and 'Tech C' in txt, txt[:300])
    # ── nursery: every nursery farm's sections on one sheet
    open_form('nwq', 'F1')
    sh = pg.inner_text('#pp-sheet')
    secs = ev("[...document.querySelectorAll('#pp-sheet .pp-wt td.pp-sec')].map(x => x.textContent)")
    check('N1 nursery form: title, "Fish Nursery", Rev AQU-LG-25-01-01, no technician line', 'Nursery Daily Testing Log' in sh and 'Fish Nursery' in sh and 'AQU-LG-25-01-01' in sh and 'Technician' not in sh, sh[:300])
    check('N2 the sections of BOTH nursery farms, named like the form (FH.S01 … FN.S03); no fish-house sections', secs == ['FH.S01', 'FH.S02', 'FH.S03', 'FH.S04', 'FH.S05', 'FN.S01', 'FN.S02', 'FN.S03'], secs)
    check('N3 the form\'s criteria (Temp 21–32 · pH 6–8 · DO > 4)', 'Temp: 21–32 °C' in sh and 'pH: 6–8' in sh and 'DO: > 4 mg/L' in sh)
    fn3 = ev("[...document.querySelectorAll('#pp-sheet .pp-wt tr')].find(r => (r.querySelector('.pp-sec')||{}).textContent === 'FN.S03').querySelector('.pp-ok').textContent")
    fh1 = ev("[...document.querySelectorAll('#pp-sheet .pp-wt tr')].find(r => (r.querySelector('.pp-sec')||{}).textContent === 'FH.S01').querySelector('.pp-ok').textContent")
    check('N4 readings filled; 33 °C (> 32) → ✘, 27 °C → ✔; who tested = Checked by; testing time', fn3 == '✘' and fh1 == '✔' and pg.input_value('#pp-chk') == 'Tech N' and pg.input_value('#pp-time') == '08:00', (fn3, fh1))
    check('N5 the days: yesterday (FH.S02 only) and today have readings', ev("Object.keys(window._pp.days).filter(d => window._pp.days[d].has).length") == 2)
    check('N6 the page explains which farms the nursery sheet joins', 'FH' in pg.inner_text('.card') and 'FN' in pg.inner_text('.card'))
    # ── settings: Rev of the weekly form per farm, of the nursery form
    open_form('wqw', 'F1')
    ev("document.querySelector('details.card').open = true"); pg.fill('#pp-rev-wqw', 'AQU-FR-99-01-02'); pg.fill('#pp-rev-nwq', 'AQU-LG-99-01-01'); ev("daPpSaveCfg()"); pg.wait_for_timeout(400)
    check('N7 the Revs are set from the page (weekly per farm; nursery once) and printed', ev("daPpRev('wqw', 'F1')") == 'AQU-FR-99-01-02' and ev("daPpRev('wqw', 'F2')") == 'AQU-FR-25-01-01' and ev("daPpRev('nwq')") == 'AQU-LG-99-01-01')
    # the existing forms still the same
    open_form('wq', 'F1')
    heads = ev("[...document.querySelectorAll('#pp-sheet .pp-wt th')].map(x => x.textContent)")
    check('N8 the daily testing log is unchanged (Temp · pH · DO, S-01 …)', heads == ['Section', 'Temp (°C)', 'pH', 'DO (mg/L)', '✔ / ✘', 'Notes / Corrective Action'] and 'Fish House Daily Testing Log' in pg.inner_text('#pp-sheet'), heads)
    if os.environ.get('PP_OUT'):
        for k, f in (('wqw', 'F2'), ('nwq', 'F1'), ('wqw', 'F1')):
            open_form(k, f); open(os.environ['PP_OUT'] + f'/pp_{k}_{f}.html', 'w', encoding='utf-8').write(ev("daPpPrintHTML()"))
    check('N9 no page errors', not pg._errs, pg._errs[:3])
    c1.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, d3 in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(d3)[:400]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
