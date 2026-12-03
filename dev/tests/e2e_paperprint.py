# Print the paper logs from the records (owner 2026-12-03, ISO audit): Feed Log + Daily Testing Log filled from the
# tool, one sheet per day, same layout as the Word forms; daily totals split equally over the meals in order; meal count
# and times per day; edits on the page only; empty days listed, not printed unless asked. SYNTHETIC farms / data only.
import os, io, json, zipfile, warnings, datetime as dt, docx, openpyxl; warnings.filterwarnings('ignore'); os.environ['E2E_PORT'] = '8908'
import harness
# synthetic farms: F7 = 6 sections × 5 tanks (one meal group), F8 = sections 1–2 × 8 tanks in grams + sections 3–9 × 3 tanks
U = [(f'F7.S{s:02d}T{t:02d}', 500, 50) for s in range(1, 7) for t in range(1, 6)]
U += [(f'F8.S{s:02d}T{t:02d}', 500, 5) for s in range(1, 3) for t in range(1, 9)] + [(f'F8.S{s:02d}T{t:02d}', 400, 60) for s in range(3, 10) for t in range(1, 4)]
harness.DEFAULT_UNITS[:] = U
from harness import *
T = dt.date.today(); D = lambda n: str(T - dt.timedelta(days=n))
D1, D2, D3 = D(1), D(2), D(3)
OUT = os.environ.get('PP_OUT')   # optional: folder to save the printed HTML + images for a look

with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    sb.add_user('w@workers.dar-aqua.app', 'work123', role='worker', perms=['view_dashboard', 'view_reports', 'input_feeding'])
    sb.add_user('eng@example.com', 'eng123', role='engineer', uid='u-eng'); sb.add_user('mgr@example.com', 'mgr123', role='manager', uid='u-mgr')
    c1, pg = new_page(p, sb); login(pg, 'admin@example.com', 'admin123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    ev = pg.evaluate
    pg.on('dialog', lambda d: d.accept())
    LIB = {'docx@8.5.0': '/tmp/jstools/node_modules/docx/build/index.umd.js', 'exceljs@4.4.0': '/tmp/jstools/node_modules/exceljs/dist/exceljs.min.js'}
    lib_hits = []
    def lib_route(route, request):
        for k, f in LIB.items():
            if k in request.url: lib_hits.append(k); return route.fulfill(status=200, body=open(f, encoding='utf-8').read(), content_type='application/javascript')
        return route.abort()
    pg.route('**/cdn.jsdelivr.net/**', lib_route)
    def download(btn):
        with pg.expect_download(timeout=60000) as dl: pg.click(btn)
        d = dl.value; b = open(d.path(), 'rb').read()
        if OUT: os.makedirs(OUT, exist_ok=True); open(os.path.join(OUT, d.suggested_filename), 'wb').write(b)
        return d.suggested_filename, b
    ev("""(() => { var all = daSheetCfgAll(); all.F7 = [{from:1, to:999, meals:['7', '9.30', '12.30', '3.30']}];
      all.F8 = [{from:1, to:2, meals:['8', '10', '12', '2', '4'], unit:'g'}, {from:3, to:999, meals:['7', '11', '3']}];
      localStorage.setItem(DA_SHEET_KEY, JSON.stringify(all)); })()""")
    recs = [
        dict(id=f'fs-F7.S01T01-{D1}', type='feeding', unit='F7.S01T01', date=D1, kg=2.5, size='2', feed='Test Feed 2mm', source='sheet'),
        dict(id=f'fs-F7.S01T02-{D1}', type='feeding', unit='F7.S01T02', date=D1, kg=1.8, size='2', feed='Test Feed 2mm', source='sheet', meals={'7': 0.5, '9.30': 0.4, '12.30': 0.5, '3.30': 0.4}),
        dict(id='q-a', type='feeding', unit='F7.S01T03', date=D1, kg=1.0, feed='Test Feed 3mm'),
        dict(id='q-b', type='feeding', unit='F7.S01T03', date=D1, kg=0.5, feed='Test Feed 3mm'),
        dict(id=f'fs-F7.S02T01-{D1}', type='feeding', unit='F7.S02T01', date=D1, kg=0, fasted=True, source='sheet'),
        dict(id=f'fsm-F7.S01T01-{D1}', type='mortality', unit='F7.S01T01', date=D1, count=3, countRaw='2+1'),
        dict(id='m-b', type='mortality', unit='F7.S02T02', date=D1, count=1),
        dict(id=f'fs-F7.S01T01-{D3}', type='feeding', unit='F7.S01T01', date=D3, kg=1.2, size='2', feed='Test Feed 2mm', source='sheet'),
        dict(id=f'fs-F8.S01T01-{D1}', type='feeding', unit='F8.S01T01', date=D1, kg=0.5, size='1', feed='Test Feed 1mm', source='sheet'),
        dict(id=f'fs-F8.S03T01-{D1}', type='feeding', unit='F8.S03T01', date=D1, kg=0.9, size='2', feed='Test Feed 2mm', source='sheet'),
        dict(id=f'ws-F7.S01-{D1}', type='water_quality', unit='F7.S01', scope='section', date=D1, temp=28, ph=7.2, **{'do': 5.5}, time='08:30', tech='Tech A'),
        dict(id=f'ws-F7.S02-{D1}', type='water_quality', unit='F7.S02', scope='section', date=D1, temp=27.5, ph=7.0, **{'do': 3.5}, notes='aerator on', time='08:30', tech='Tech A'),
        dict(id='wq-t1', type='water_quality', unit='F7.S03T01', date=D1, temp=27, ph=7.1),
        dict(id='wq-t2', type='water_quality', unit='F7.S03T02', date=D1, temp=29, ph=7.3),
    ]
    for r in recs: ev("r => addTX(Object.assign({_skipValidation:true}, r))", r)
    pg.wait_for_timeout(500)
    n_tx = ev("getTX().length")

    check('P1 in the reports menu; admin, engineer, manager only (not a worker, even with view_reports)', ev("DA_NAV.find(g=>g.id==='reports').items[0][0]==='paper-print' && canAccessView('paper-print')"))
    ev("show('paper-print')"); pg.wait_for_timeout(400)
    def build(farm, kind, a, b):
        ev(f"(() => {{ var st = window._pp = window._pp || {{}}; st.farm='{farm}'; st.kind='{kind}'; st.from='{a}'; st.to='{b}'; st.day=null; daPpBuild(); show('paper-print', true); }})()"); pg.wait_for_timeout(400)
    build('F7', 'feed', D3, D1)
    L = ev("window._pp.L.tables.map(t => ({title:t.title, halves:t.map(h => h.tanks.map(x => x.no.label))}))")
    check('P2 F7: one table, two halves of 15 tanks each (sections kept together), title "Feeding Schedule"', len(L) == 1 and [len(h) for h in L[0]['halves']] == [15, 15] and L[0]['halves'][1][0] == '4.1' and L[0]['title'] == 'Feeding Schedule', L)
    check('P3 the first day with records opens; the empty day is listed', ev("window._pp.day") == D3 and ev(f"!window._pp.days['{D2}'].has") and pg.query_selector(f'.pp-chip[data-d="{D2}"]') is not None)
    row = lambda u: ev(f"window._pp.days['{D1}'].rows['{u}']")
    pg.click(f'.pp-chip[data-d="{D1}"]'); pg.wait_for_timeout(300)
    check('P4 a daily TOTAL is split equally over the 4 meals, in order (2.5 → 0.63 0.63 0.62 0.62)', row('F7.S01T01')['m'] == ['0.63', '0.63', '0.62', '0.62'], row('F7.S01T01')['m'])
    check('P5 a recorded meal breakdown is printed as recorded', row('F7.S01T02')['m'] == ['0.5', '0.4', '0.5', '0.4'], row('F7.S01T02')['m'])
    check('P6 two records of one tank are summed, then split (1.5 → 0.38 0.38 0.37 0.37)', row('F7.S01T03')['m'] == ['0.38', '0.38', '0.37', '0.37'], row('F7.S01T03')['m'])
    check('P7 a fasted day prints X in every meal; size and dead as recorded ("2+1")', row('F7.S02T01')['m'] == ['X'] * 4 and row('F7.S01T01')['size'] == '2' and row('F7.S01T01')['dead'] == '2+1' and row('F7.S02T02')['dead'] == '1')
    check('P8 totals under the sheet: feed 5.8 kg, mortality 4; feed type = the products used', pg.inner_text('#pp-tkg') == '5.8 kg' and pg.inner_text('#pp-tdead') == '4' and ev(f"window._pp.days['{D1}'].feedType") == 'Test Feed 2mm / Test Feed 3mm', (pg.inner_text('#pp-tkg'), pg.inner_text('#pp-tdead')))
    shown = ev("[...document.querySelectorAll('#pp-sheet .pp-ft tbody tr')][0].innerText")
    inputs = ev("[...document.querySelectorAll('#pp-sheet .pp-ft tbody tr')][0].querySelectorAll('input').length")
    check('P9 the sheet on screen is the paper table (Tank | 4 times | Size | dead, twice) with editable cells', ev("[...document.querySelectorAll('#pp-sheet thead th')].map(t=>t.querySelector('input')?t.querySelector('input').value:t.innerText).join('|')") == 'Tank|7|9.30|12.30|3.30|Size|dead|Tank|7|9.30|12.30|3.30|Size|dead' and inputs == 12,
          ev("[...document.querySelectorAll('#pp-sheet thead th')].map(t=>t.querySelector('input')?t.querySelector('input').value:t.innerText).join('|')"))
    # meal count per group per day
    pg.click('.pp-n[data-g="0"] >> nth=0'); pg.wait_for_timeout(300)
    check('P10 3 meals instead of 4: totals re-split (2.5 → 0.84 0.83 0.83); a 4-meal breakdown no longer fits → its total is split (1.8 → 0.6 ×3)', row('F7.S01T01')['m'] == ['0.84', '0.83', '0.83'] and row('F7.S01T02')['m'] == ['0.6', '0.6', '0.6'] and ev(f"window._pp.days['{D1}'].g[0].times") == ['7', '9.30', '12.30'],
          (row('F7.S01T01')['m'], row('F7.S01T02')['m']))
    check('P11 the other days keep their own meals', ev(f"window._pp.days['{D3}'].g[0].times.length") == 4)
    # times typed in the header + apply to every day
    t0 = pg.query_selector('#pp-sheet .pp-time[data-g="0"][data-k="0"]'); t0.fill('8'); pg.wait_for_timeout(200)
    check('P12 a meal time typed in the header changes that column (both halves)', ev(f"window._pp.days['{D1}'].g[0].times[0]") == '8' and ev("[...document.querySelectorAll('#pp-sheet .pp-time[data-g=\"0\"][data-k=\"0\"]')].every(x=>x.value==='8')"))
    pg.click('#pp-all-0'); pg.wait_for_timeout(300)
    check('P13 "same meals every day": D-3 gets 8 · 9.30 · 12.30 and its total is split in 3 (1.2 → 0.4 ×3)', ev(f"window._pp.days['{D3}'].g[0].times") == ['8', '9.30', '12.30'] and ev(f"window._pp.days['{D3}'].rows['F7.S01T01'].m") == ['0.4', '0.4', '0.4'])
    # edit a cell
    cell = pg.query_selector('#pp-sheet input[data-u="F7.S01T01"][data-f="m0"]'); cell.fill('0.9'); pg.wait_for_timeout(200)
    check('P14 an edited cell: highlighted on screen, totals follow (5.86 kg), counted as an edit, day chip marked ✎', ev("document.querySelector('#pp-sheet input[data-u=\"F7.S01T01\"][data-f=\"m0\"]').closest('td').classList.contains('pp-ed')") and pg.inner_text('#pp-tkg') == '5.86 kg' and '1 تعديل' in pg.inner_text('#pp-edits') and '✎' in pg.inner_text(f'.pp-chip[data-d="{D1}"]'),
          (pg.inner_text('#pp-tkg'), pg.inner_text('#pp-edits')))
    check('P15 editing never changes the records (same count, same kg)', ev("getTX().length") == n_tx and ev(f"getTX().find(t=>t.id==='fs-F7.S01T01-{D1}').kg") == 2.5)
    pg.fill('#pp-ftype', 'Brand X 2mm'); pg.wait_for_timeout(100)
    # print
    html = ev("daPpPrintHTML()")
    pages = html.count('class="pp-page feed"')
    check('P16 printing: one Letter page per day WITH records (2 of 3), no input boxes, no highlight colour, Rev + date + edits on paper',
          pages == 2 and '@page{size:letter' in html and '<input' not in html and 'class="pp-ed' not in html and 'Rev.AQU-FR-25-01-07' in html and dt.date.fromisoformat(D1).strftime('%d/%m/%Y') in html and '>0.9<' in html and 'Brand X 2mm' in html, (pages, html[:200]))
    ev("window._pp.withEmpty = true")
    check('P17 "print the empty days too" adds the empty day as a blank sheet', ev("daPpPrintHTML()").count('class="pp-page feed"') == 3)
    ev("window._pp.withEmpty = false")
    pg.click('#pp-print'); pg.wait_for_timeout(1200)
    check('P18 "print" goes straight to printing (hidden frame on a computer, no new window) with the 2 sheets', ev("(() => { var f = document.getElementById('pp-frame'); return f ? f.contentWindow.document.querySelectorAll('.pp-page').length : -1; })()") == 2 and len(c1.pages) == 1)
    check('P30 the company logo is built in (Dar Aqua) and the company line reads "Dar Aqua Agriculture"', ev("daPpIsDA()") and ev("DA_PP_LOGO_DA").startswith('data:image/png;base64,') and ev("DA_PP_LOGO_DA") in html and 'Dar Aqua Agriculture' in html, ev("daFarmName()"))
    name, b = download('#pp-word')
    dx = docx.Document(io.BytesIO(b)); z = zipfile.ZipFile(io.BytesIO(b))
    txt = '\n'.join(c.text for tb in dx.tables for r in tb.rows for c in r.cells)
    htxt = '\n'.join(c.text for sec in dx.sections for tb in sec.header.tables for r in tb.rows for c in r.cells)
    check('P31 Word (.docx): one section per day with records (2), same table (Tank | times | Size | dead), the edits, header with logo, Rev, date, feed type',
          name.endswith('.docx') and 'Fish Feed Log' in name and len(dx.sections) == 2 and 'Tank' in txt and '9.30' in txt and '0.9' in txt and '2+1' in txt and 'X' in txt and '5.86 kg' in txt
          and any(n.startswith('word/media/') for n in z.namelist()) and 'Rev.AQU-FR-25-01-07' in htxt and 'Brand X 2mm' in htxt and dt.date.fromisoformat(D1).strftime('%d/%m/%Y') in htxt
          and abs(dx.sections[0].page_width.cm - 21.59) < 0.05, (name, len(dx.sections), htxt[:200]))
    name, b = download('#pp-excel')
    wbk = openpyxl.load_workbook(io.BytesIO(b)); sh = wbk[dt.date.fromisoformat(D1).strftime('%d-%m-%Y')]
    vals = [c.value for r in sh.iter_rows() for c in r if c.value is not None]
    hdr = [c for r in sh.iter_rows() for c in r if c.value == 'Tank'][0]
    check('P32 Excel (.xlsx): one sheet per day (2), numbers as numbers, the same table and header, colours, logo, Letter page',
          name.endswith('.xlsx') and len(wbk.sheetnames) == 2 and 0.9 in vals and 0.83 in vals and '2+1' in vals and 'Brand X 2mm' in ' '.join(map(str, vals)) and hdr.fill.fgColor.rgb == 'FF215E99'
          and any(x.startswith('xl/media/') for x in zipfile.ZipFile(io.BytesIO(b)).namelist()) and sh.page_setup.paperSize in (1, '1') and lib_hits == ['docx@8.5.0', 'exceljs@4.4.0'], (wbk.sheetnames, vals[:20], lib_hits))
    pg.click('#pp-reset'); pg.wait_for_timeout(300)
    check('P19 "back to the tool numbers" undoes this day\'s edits', row('F7.S01T01')['m'][0] == '0.84' and ev(f"window._pp.days['{D1}'].feedType") == 'Test Feed 2mm / Test Feed 3mm' and pg.inner_text('#pp-edits') == 'الأرقام زي ما هي في الأداة')
    # F8: grams group + a second group with 3 meals side by side
    build('F8', 'feed', D1, D1)
    L8 = ev("window._pp.L.tables.map(t => t.map(h => [h.gi, h.tanks.length]))")
    check('P20 F8: one table, the grams group (16 tanks, 5 meals) beside the other group (21 tanks, 3 meals)', L8 == [[[0, 16], [1, 21]]] and ev("[...document.querySelectorAll('#pp-sheet thead th')].length") == 5 + 3 + 6, L8)
    check('P21 grams group: 0.5 kg split in 5 = 100 g each; kg group: 0.9 in 3 = 0.3; total feed 1.4 kg', ev(f"window._pp.days['{D1}'].rows['F8.S01T01'].m") == ['100'] * 5 and ev(f"window._pp.days['{D1}'].rows['F8.S03T01'].m") == ['0.3'] * 3 and pg.inner_text('#pp-tkg') == '1.4 kg')
    # testing log
    build('F7', 'wq', D1, D1)
    W = ev(f"window._pp.days['{D1}']")
    check('P22 testing log: the section readings, time and who checked from the records', W['rows']['F7.S01']['temp'] == '28' and W['rows']['F7.S01']['ph'] == '7.2' and W['rows']['F7.S01']['do'] == '5.5' and W['time'] == '08:30' and W['checked'] == 'Tech A')
    check('P23 a section measured per tank: the average (27 and 29 → 28)', W['rows']['F7.S03']['temp'] == '28' and W['rows']['F7.S03']['ph'] == '7.2', W['rows']['F7.S03'])
    oks = ev("[...document.querySelectorAll('#pp-sheet .pp-ok')].map(x=>x.textContent)")
    check('P24 ✔ / ✘ from the farm limits (DO 3.5 → ✘ with its corrective action printed)', oks[:3] == ['✔', '✘', '✔'] and 'aerator on' in ev("document.querySelector('#pp-sheet').innerHTML"), oks)
    wh = ev("daPpPrintHTML()")
    check('P25 testing log prints on A4 with Rev, acceptance criteria from the limits, 6 sections', '@page{size:A4' in wh and 'Rev.AQU-LG-25-01-01' in wh and 'Acceptance Criteria' in wh and 'DO: &gt; 4 mg/L' in wh and wh.count('class="pp-sec"') == 6)
    pg.query_selector('#pp-sheet input[data-s="F7.S01"][data-f="do"]').fill('3'); pg.wait_for_timeout(200)
    check('P26 editing a reading re-checks it (DO 3 → ✘)', ev("document.querySelectorAll('#pp-sheet .pp-ok')[0].textContent") == '✘')
    name, b = download('#pp-word'); dx = docx.Document(io.BytesIO(b)); txt = '\n'.join(c.text for tb in dx.tables for r in tb.rows for c in r.cells)
    check('P33 testing log in Word: A4, readings, ✘ for the edited DO, corrective action, criteria, checked by', abs(dx.sections[0].page_height.cm - 29.7) < 0.05 and '✘' in txt and 'aerator on' in txt and 'Acceptance Criteria' in txt and 'Tech A' in txt and 'S-06' in txt, txt[:300])
    name, b = download('#pp-excel'); sh = openpyxl.load_workbook(io.BytesIO(b)).active; vals = [c.value for r in sh.iter_rows() for c in r if c.value is not None]
    check('P34 testing log in Excel: readings as numbers, ✘, notes, A4', 28 in vals and 3 in vals and '✘' in vals and 'aerator on' in vals and sh.page_setup.paperSize in (9, '9'), vals[:30])
    # form look settings
    pg.click('details.card summary >> text=شكل الورقة'); pg.fill('#pp-co', 'Test Company'); pg.fill('#pp-house', 'Test House 7'); pg.fill('#pp-rev-wq', 'TST-LG-01')
    png = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'icon-192.png')
    pg.set_input_files('#pp-logo', png); pg.click('#pp-cfg-save'); pg.wait_for_timeout(1200)
    wh = ev("daPpPrintHTML()")
    check('P27 company, house name, Rev and logo saved and printed in the header', 'Test Company' in wh and 'Test House 7' in wh and 'Rev.TST-LG-01' in wh and 'src="data:image/' in wh and ev("DA_PP_LOGO_DA") not in wh, wh[:300])
    ev("daPpLogoDel()"); none = ev("daPpPrintHTML()"); ev("daPpLogoDel(1)"); back = ev("daPpPrintHTML()")
    check('P35 "remove the logo" → no logo; "company logo" → the built-in one again', '<img' not in none and ev("DA_PP_LOGO_DA") in back)
    for em, pw_, ok in (('eng@example.com', 'eng123', True), ('mgr@example.com', 'mgr123', True), ('w@workers.dar-aqua.app', 'work123', False)):
        cx, px = new_page(p, sb); login(px, em, pw_); px.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
        check('P28 ' + em.split('@')[0] + (' can open it' if ok else ' cannot open it'), px.evaluate("canAccessView('paper-print')") == ok)
        cx.close()
    if OUT:
        os.makedirs(OUT, exist_ok=True)
        for farm, kind, name in (('F7', 'feed', 'feed'), ('F8', 'feed', 'feed8'), ('F7', 'wq', 'wq')):
            build(farm, kind, D1, D1); h = ev("daPpPrintHTML()"); open(f'{OUT}/{name}.html', 'w', encoding='utf-8').write(h)
            q = c1.new_page(); q.set_content(h); q.wait_for_timeout(300); q.pdf(path=f'{OUT}/{name}.pdf', prefer_css_page_size=True, print_background=True); q.close()
        ev("show('paper-print', true)"); pg.set_viewport_size({'width': 1300, 'height': 900}); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/screen.png', full_page=True)
    check('P29 no page errors', not pg._errs, pg._errs[:3])
    c1.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, d2 in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(d2)[:400]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
