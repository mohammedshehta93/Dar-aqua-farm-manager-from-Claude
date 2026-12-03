# "Who recorded what and when" report (owner 2026-12-03, ISO audit): every record of a period with who entered it,
# when, the delay after its day, source, approval and every edit; deleted records (cloud delete marks from any device
# + this device's log); summary per person; filters; print (ar / en) and Excel. Reads only. SYNTHETIC data only.
import os, io, datetime as dt, warnings, openpyxl; warnings.filterwarnings('ignore'); os.environ['E2E_PORT'] = '8909'
import harness
harness.DEFAULT_UNITS[:] = [('F1.S01T01', 800, 250), ('F1.S01T02', 850, 150), ('F1.S02T01', 900, 80), ('F2.S01T01', 1000, 40)]
from harness import *
T = dt.date.today(); D = lambda n: str(T - dt.timedelta(days=n))
FROM, TO = D(20), D(1)
LOC = lambda iso: dt.datetime.fromisoformat(iso + '+00:00').astimezone().strftime('%Y-%m-%d %H:%M')   # entry times show in local time

with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    sb.add_user('w@workers.dar-aqua.app', 'work123', role='worker', perms=['view_dashboard', 'view_reports', 'input_feeding'])
    sb.add_user('eng@example.com', 'eng123', role='engineer', uid='u-eng'); sb.add_user('mgr@example.com', 'mgr123', role='manager', uid='u-mgr')
    c1, pg = new_page(p, sb); login(pg, 'admin@example.com', 'admin123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    ev = pg.evaluate
    pg.on('dialog', lambda d: d.accept())
    pg.route('**/cdn.jsdelivr.net/**', lambda route, req: route.fulfill(status=200, content_type='application/javascript',
        body=open('/tmp/jstools/node_modules/exceljs/dist/exceljs.min.js', encoding='utf-8').read()) if 'exceljs' in req.url else route.abort())
    W = dict(by='w@workers.dar-aqua.app', byName='Worker A', byRole='worker')
    E = dict(by='eng@example.com', byName='Eng B', byRole='engineer')
    recs = [
        dict(id='r1', type='feeding', unit='F1.S01T01', date=D(5), kg=2.5, feed='Test Feed 2mm', source='sheet', at=D(5) + 'T09:10:00Z', **W),
        dict(id='r2', type='mortality', unit='F1.S01T02', date=D(5), count=3, at=D(2) + 'T14:00:00Z', **W),               # 3 days late
        dict(id='r3', type='sampling', unit='F1.S02T01', date=D(4), avgWt=120.5, at=D(3) + 'T07:30:00Z', **E),             # next day
        dict(id='r4', type='feeding', unit='F1.S01T01', date=D(6), kg=1.0, at=D(6) + 'T10:00:00Z'),                        # no name (old)
        dict(id='r5', type='stocking', unit='F1.S02T01', date=D(10), fishNo=900, avgWt=80, source='aqm-import', at=D(1) + 'T06:00:00Z'),  # import
        dict(id='r6', type='water_quality', unit='F2.S01T01', date=D(4), temp=28, ph=7.1, at=D(4) + 'T08:00:00Z', **E),    # other farm
        dict(id='r7', type='feeding', unit='F1.S01T02', date=D(40), kg=9, at=D(40) + 'T08:00:00Z', **W),                   # outside the period
        dict(id='r8', type='mortality', unit='F1.S01T01', date=D(7), count=1, at=D(7) + 'T08:00:00Z', reviewedBy='admin@example.com', reviewedByName='Admin Z', **W),
        dict(id='r9', type='feeding', unit='F1.S02T01', date=D(8), kg=4, at=D(8) + 'T08:00:00Z', **W),                     # will be deleted here
    ]
    ev("rs => { saveTX(getTX().concat(rs)); _dataVer++; }", recs)
    ev("updateTX('r1', {kg: 2.8})")                                   # an edit by the admin
    ev("deleteTX('r9')"); pg.wait_for_timeout(600)                  # deleted on this device → cloud mark + local log
    # a delete made on ANOTHER device: only in the cloud
    sb.tx['r10'] = {'id': 'r10', 'farm_id': 'farm-main', 'data': dict(id='r10', type='mortality', unit='F1.S02T01', date=D(9), count=2, at=D(9) + 'T08:00:00Z',
        deleted=True, deletedAt=D(8) + 'T11:00:00Z', deletedBy='eng@example.com', **W)}
    ev("localStorage.removeItem(DEL_LOG_KEY)")                       # prove deletes come from the cloud too
    before = ev("JSON.stringify(getTX())")

    check('A1 in the reports menu after "print the logs"', ev("(() => { var it = DA_NAV.find(g=>g.id==='reports').items.map(i=>i[0]); return it.indexOf('audit-report') === it.indexOf('paper-print') + 1; })()"))
    ev(f"(() => {{ window._ar = null; var st = daArState(); st.from = '{FROM}'; st.to = '{TO}'; show('audit-report'); }})()"); pg.wait_for_timeout(1200)
    rows = ev("daArRows(daArState()).map(r => r.t.id)")
    check('A2 the period\'s records only (both farms), deleted ones not among them', sorted(rows) == ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r8'], rows)
    s = ev("(() => { var st = daArState(), r = daArRows(st), d = daArDels(st), s = daArSummary(st, r, d); delete s.people; return s; })()")
    check('A3 summary: same day 4/6 (import not timed), next day 1, late 1, edited 1, no name 2 (old + import), 2 deletes', (s['same'], s['timed'], s['d1'], s['late'], s['edited'], s['noname'], s['imp'], s['dels']) == (4, 6, 1, 1, 1, 2, 1, 2), s)
    txt = content(pg)
    check('A4 page: people, entry time, "+3", approval, the edit old → new with who', all(x in txt for x in ['Worker A', 'Eng B', '+3', 'Admin Z', '2.5 → 2.8', LOC(D(2) + 'T14:00:00')]), txt[:600])
    dl = ev("daArDels(daArState()).map(x => [x.t.id, x.by, x.local])")
    check('A5 deletes: this device\'s (from the cloud mark) and another device\'s, with who deleted', sorted(x[0] for x in dl) == ['r10', 'r9'] and dict((x[0], x[1]) for x in dl)['r10'] == 'eng@example.com', dl)
    check('A6 deleted records shown with who deleted them', 'سجلات اتمسحت' in txt and 'Eng B' in txt.split('سجلات اتمسحت')[1])
    ppl = ev("daArSummary(daArState(), daArRows(daArState()), daArDels(daArState())).people.map(p => [p.name, p.recs, p.late, p.edits, p.dels])")
    pm = {x[0]: x[1:] for x in ppl}
    check('A7 per person: Worker A 3 records 1 late; admin 1 edit + 1 delete; Eng B 2 records 1 delete', pm.get('Worker A') == [3, 1, 0, 0] and pm.get('Eng B') == [2, 0, 0, 1] and any(v[2] == 1 and v[3] == 1 for k, v in pm.items() if k not in ('Worker A', 'Eng B')), ppl)
    # filters
    pg.check('#ar-only'); pg.wait_for_timeout(400)
    check('A8 "only what needs a look" = late, edited, no name', sorted(ev("daArRows(daArState()).map(r => r.t.id)")) == ['r1', 'r2', 'r4', 'r5'])
    pg.uncheck('#ar-only'); pg.select_option('#ar-farm', 'F2'); pg.wait_for_timeout(400)
    check('A9 farm filter', ev("daArRows(daArState()).map(r => r.t.id)") == ['r6'])
    pg.select_option('#ar-farm', 'all'); pg.select_option('#ar-user', 'w@workers.dar-aqua.app'); pg.wait_for_timeout(400)
    check('A10 person filter', sorted(ev("daArRows(daArState()).map(r => r.t.id)")) == ['r1', 'r2', 'r8'])
    pg.select_option('#ar-user', ''); pg.select_option('#ar-type', 'mortality'); pg.wait_for_timeout(400)
    check('A11 type filter', sorted(ev("daArRows(daArState()).map(r => r.t.id)")) == ['r2', 'r8'])
    pg.select_option('#ar-type', ''); pg.fill('#ar-from', D(6)); pg.dispatch_event('#ar-from', 'change'); pg.wait_for_timeout(1000)
    check('A12 changing the dates reloads (r4 on its first day kept, r8 day 7 out)', sorted(ev("daArRows(daArState()).map(r => r.t.id)")) == ['r1', 'r2', 'r3', 'r4', 'r6'])
    ev(f"daArSet('from', '{FROM}')"); pg.wait_for_timeout(1000)
    # print
    h = ev("daArPrintHTML()")
    check('A13 printed report (Arabic): title, period, every record, edits, deletes, rtl', 'dir="rtl"' in h and 'مين سجّل إيه وإمتى' in h and FROM in h and h.count('<tr>') >= 7 + 2 + 3 and '2.5 → 2.8' in h and 'Eng B' in h)
    ev("daArSet('lang', 'en')"); h2 = ev("daArPrintHTML()")
    check('A14 English version: ltr, English headings and types', 'dir="ltr"' in h2 and 'Records Audit Trail' in h2 and 'Mortality' in h2 and 'Entered by' in h2 and '3 days' not in h2 and '+3 d' in h2)
    pg.click('#ar-print'); pg.wait_for_timeout(1500)
    check('A15 "print" goes straight to printing in a hidden frame (no new window)', ev("(() => { var f = document.getElementById('ar-frame'); return f ? f.contentWindow.document.querySelectorAll('tbody tr').length : -1; })()") >= 9 and len(c1.pages) == 1)
    # Excel
    with pg.expect_download(timeout=60000) as d: pg.click('#ar-xlsx')
    wb = openpyxl.load_workbook(io.BytesIO(open(d.value.path(), 'rb').read()))
    rec = wb['Records']; vals = [[c.value for c in r] for r in rec.iter_rows(min_row=2)]
    check('A16 Excel: summary + records + deleted sheets; every record with who / when / edits', wb.sheetnames == ['Summary', 'Records', 'Deleted'] and len(vals) == 7
          and any(v[4] == 'Worker A' and '2.5 → 2.8' in (v[10] or '') for v in vals) and wb['Deleted'].max_row == 3, [wb.sheetnames, vals[:2]])
    check('A17 the report changes nothing in the records', ev("JSON.stringify(getTX())") == before)
    ev("show('audit-log')"); pg.wait_for_timeout(400)
    check('A18 the existing audit log page links to the printable report', pg.locator('#al-to-report').count() == 1)
    for em, pw_, ok in (('eng@example.com', 'eng123', True), ('mgr@example.com', 'mgr123', True), ('w@workers.dar-aqua.app', 'work123', False)):
        cx, px = new_page(p, sb); login(px, em, pw_); px.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
        check('A19 ' + em.split('@')[0] + (' can open it' if ok else ' cannot open it'), px.evaluate("canAccessView('audit-report')") == ok)
        cx.close()
    if os.environ.get('AR_OUT'):
        for lg in ('ar', 'en'): ev(f"daArSet('lang', '{lg}')"); open(os.environ['AR_OUT'] + f'/report_{lg}.html', 'w', encoding='utf-8').write(ev("daArPrintHTML()"))
    check('A20 no page errors', not pg._errs, pg._errs[:3])
    c1.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, d2 in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(d2)[:400]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
