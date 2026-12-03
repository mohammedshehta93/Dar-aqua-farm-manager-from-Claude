# Free ammonia from TAN · pH · °C (owner 2026-12-03): calculator page, live value under each TAN box of the weekly
# testing sheet, alerts on FREE NH₃ (per-farm limits) instead of TAN vs free-NH₃ limits. SYNTHETIC data only.
import os, math; os.environ['E2E_PORT'] = '8911'
from harness import *
def nh3(tan, ph, t): pka = 0.09018 + 2729.92 / (t + 273.15); return tan / (1 + 10 ** (pka - ph))
near = lambda a, b, e=1e-9: a is not None and abs(a - b) <= e * max(1, abs(b))

with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    c1, pg = new_page(p, sb); login(pg, 'admin@example.com', 'admin123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    ev = pg.evaluate
    check('A1 the formula = Emerson 1975 (3 cases vs Python)', all(near(ev(f"daNH3Calc({a},{b},{c}).nh3"), nh3(a, b, c)) for a, b, c in [(3, 7.8, 29), (1, 7, 25), (0.5, 8.5, 31)]))
    check('A2 in the "production" menu right after the biofilter load', ev("(() => { var it = DA_NAV.find(g=>g.id==='prod').items.map(i=>i[0]); return it.indexOf('nh3-calc') === it.indexOf('ras-load') + 1; })()"))
    # ── calculator ──
    ev("window._nh3c = null; show('nh3-calc')"); pg.wait_for_timeout(300)
    pg.fill('#nh3-tan', '3'); pg.fill('#nh3-ph', '7.8'); pg.fill('#nh3-temp', '29'); pg.wait_for_timeout(200)
    res = pg.inner_text('#nh3-res'); v = nh3(3, 7.8, 29)
    check('A3 calculator: TAN 3 · pH 7.8 · 29° → free NH₃ with its level (0.05 warn / 0.2 danger)', f'{v:.3f}' in res and pg.get_attribute('#nh3-res', 'data-lvl') == ('crit' if v >= 0.2 else 'warn' if v >= 0.05 else 'ok'), res)
    f = nh3(1, 7.8, 29)
    check('A4 the highest safe TAN at that pH / °C = limit ÷ free fraction', pg.inner_text('#nh3-maxw') == f'{0.05 / f:.2f}' and pg.inner_text('#nh3-maxc') == f'{0.2 / f:.2f}', [pg.inner_text('#nh3-maxw'), 0.05 / f])
    check('A5 a pH table 6.5 → 8.75', pg.locator('#nh3-table tbody tr').count() == 10)
    # records: weekly TAN per section, daily pH / °C per section
    ev("""(function(){ var d = daToday(), add = function(o){ o._skipValidation = true; addTX(o); };
      add({id:'ws-F1.S01-'+d, type:'water_quality', scope:'section', unit:'F1.S01', section:'F1.S01', date:d, temp:30, ph:8.3, do:6});
      add({id:'wn-F1.S01-'+d, type:'water_quality', scope:'section', unit:'F1.S01', section:'F1.S01', date:d, ammonia:3, source:'weekly-n'});
      add({id:'ws-F1.S02-'+daAddDays(d,-1), type:'water_quality', scope:'section', unit:'F1.S02', section:'F1.S02', date:daAddDays(d,-1), temp:25, ph:7.0, do:6});
      add({id:'wn-F1.S02-'+d, type:'water_quality', scope:'section', unit:'F1.S02', section:'F1.S02', date:d, ammonia:1.5, source:'weekly-n'});
      add({id:'wn-F2.S01-'+d, type:'water_quality', scope:'section', unit:'F2.S01', section:'F2.S01', date:d, ammonia:5, source:'weekly-n'});
    })()""")
    pg.select_option('#nh3-farm', 'F1'); pg.wait_for_timeout(200); pg.select_option('#nh3-sec', 'F1.S01'); pg.wait_for_timeout(300)
    check('A6 "fill from a section": its latest TAN + that day\'s pH / °C', [pg.input_value('#nh3-' + k) for k in ('tan', 'ph', 'temp')] == ['3', '8.3', '30'] and f'{nh3(3, 8.3, 30):.3f}' in pg.inner_text('#nh3-res'))
    # ── alerts ──
    al = ev("generateAlerts().filter(a => a.icon === '💧').map(a => [a.unit, a.level, a.detail || a.msg || ''])")
    am = {a[0]: a for a in al}
    check('A7 TAN 3 at pH 8.3 / 30° → free NH₃ ' + f'{nh3(3, 8.3, 30):.2f}' + ' → critical, says "free NH₃"', 'F1.S01' in am and am['F1.S01'][1] == 'critical' and 'NH₃ حرة' in am['F1.S01'][2], al)
    check('A8 TAN 1.5 at pH 7.0 / 25° (yesterday\'s daily reading) → free NH₃ ' + f'{nh3(1.5, 7, 25):.4f}' + ' → NO alarm (the old rule said critical)', 'F1.S02' not in am, al)
    check('A9 TAN 5 with no pH / °C for the section → judged on TAN (≥ 4 = critical), says so', 'F2.S01' in am and am['F2.S01'][1] == 'critical' and 'مفيش pH' in am['F2.S01'][2], al)
    # ── per-farm limits from the alert page ──
    ev("show('alert-settings')"); pg.wait_for_timeout(300)
    pg.fill('#st-nh3-warn', '0.3'); pg.fill('#st-nh3-crit', '1'); ev("saveAlertSettings()"); pg.wait_for_timeout(300)
    lim = ev("daNH3Lim('F1')")
    al2 = {a[0]: a[1] for a in ev("generateAlerts().filter(a => a.icon === '💧').map(a => [a.unit, a.level])")}
    check('A10 free-NH₃ limits are set on the alert page (0.3 / 1) and used: ' + f'{nh3(3, 8.3, 30):.2f}' + ' is then only a warning', lim['warn'] == 0.3 and lim['crit'] == 1 and al2.get('F1.S01') == 'warn', (lim, al2))
    # ── weekly sheet: live under each TAN box ──
    ev("window._wqs = {mode:'weekly', farm:'F1', date:daToday()}; show('wq-sheet')"); pg.wait_for_timeout(500)
    live0 = pg.inner_text('#wqw-0-nh3')
    check('A11 weekly sheet: the saved TAN 3 of S-01 shows its free NH₃ (pH 8.3 · 30°) right under the box', f'{nh3(3, 8.3, 30):.3f}' in live0 and '8.3' in live0, live0)
    pg.fill('#wqw-0-ammonia', '0.5'); pg.wait_for_timeout(200)
    check('A12 typing a new TAN updates it at once, before saving', f'{nh3(0.5, 8.3, 30):.3f}' in pg.inner_text('#wqw-0-nh3') and pg.get_attribute('#wqw-0-nh3', 'data-lvl') == 'ok')
    check('A13 nothing extra is saved: the record still holds only TAN 3 (no NH₃ field)', ev("(() => { var t = getTX().find(t => t.id === 'wn-F1.S01-' + daToday()); return t.ammonia === 3 && !('nh3' in t); })()"))
    hdr = pg.inner_text('table.wqs-t thead')
    check('A14 the sheet says TAN (not "NH₃") and links to the calculator', 'TAN' in hdr and 'NH₃' not in hdr and 'الحاسبة' in content(pg), hdr)
    # ── the old water table judged the wrong way round ──
    st = ev("[_wqStatus('ammonia',0.01), _wqStatus('ammonia',1), _wqStatus('ammonia',2.5), _wqStatus('ammonia',5), _wqStatus('nitrite',0.05), _wqStatus('nitrite',1.2)]")
    check('A15 the water table: low TAN / nitrite are fine (they were red before), high ones are flagged', st == ['ok', 'ok', 'warn', 'alarm', 'ok', 'alarm'], st)
    check('A16 no page errors', not pg._errs, pg._errs[:3])
    c1.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, d2 in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(d2)[:400]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
