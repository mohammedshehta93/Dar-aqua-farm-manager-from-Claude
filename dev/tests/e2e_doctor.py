# Farm Doctor: water chemistry vs Python, the rules (water first, tilapia diseases, feeding), the farm's records read
# for a section, the page (fields filled, symptoms, diagnose, copy), permissions. SYNTHETIC data only.
import os, math; os.environ['E2E_PORT'] = '8871'
import harness
harness.DEFAULT_UNITS[:] = [('F1.S01T01', 800, 250), ('F1.S01T02', 800, 150), ('F1.S01T03', 1000, 100), ('F1.S02T01', 900, 80)]   # synthetic
from harness import *

def nh3(tan, ph, t):
    pka = 0.09018 + 2729.92 / (t + 273.15); return tan / (1 + 10 ** (pka - ph))
def o2sat(t):
    T = t + 273.15; return math.exp(-139.34411 + 1.575701e5 / T - 6.642308e7 / T**2 + 1.2438e10 / T**3 - 8.621949e11 / T**4)
def co2(alk, ph, t):
    T = t + 273.15; logk1 = -356.3094 - 0.06091964 * T + 21834.37 / T + 126.8339 * math.log10(T) - 1684915 / T**2
    return alk / 50 * 10 ** (-logk1 - ph) * 44
near = lambda a, b, tol=1e-6: a is not None and abs(a - b) <= tol * max(1, abs(b))

with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    sb.add_user('w@workers.dar-aqua.app', 'work123', role='worker', perms=['view_dashboard', 'input_feeding', 'input_mortality', 'input_wq'])
    sb.add_user('eng@example.com', 'eng123', role='engineer', uid='u-eng'); sb.add_user('mgr@example.com', 'mgr123', role='manager', uid='u-mgr')
    c1, pg = new_page(p, sb); login(pg, 'admin@example.com', 'admin123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    ev = pg.evaluate
    check('D1 in the menu (المستشار group, first item) and admin can open it', ev("DA_NAV.find(g=>g.id==='ai').items[0][0]==='doctor' && canAccessView('doctor')"))

    # ── chemistry vs Python ──
    cases = [(2, 7.5, 28), (5, 8.2, 30), (1, 6.8, 22)]
    ok = all(near(ev(f"daDocNH3({a},{b},{c}).nh3"), nh3(a, b, c)) for a, b, c in cases)
    check('D2 free NH₃ = TAN × 1/(1+10^(pKa−pH)), pKa from temperature (3 cases vs Python)', ok, [(ev(f"daDocNH3({a},{b},{c}).nh3"), nh3(a, b, c)) for a, b, c in cases])
    check('D3 DO saturation (Benson–Krause) — 8.26 mg/L at 25 °C, 7.56 at 30 °C', near(ev("daDocO2Sat(25)"), o2sat(25)) and abs(ev("daDocO2Sat(25)") - 8.26) < 0.02 and abs(ev("daDocO2Sat(30)") - 7.56) < 0.03, ev("[daDocO2Sat(25),daDocO2Sat(30)]"))
    check('D4 CO₂ from alkalinity + pH (100 mg/L, pH 7, 25 °C ≈ 19.6 mg/L) vs Python', near(ev("daDocCO2(100,7,25)"), co2(100, 7, 25)) and abs(ev("daDocCO2(100,7,25)") - 19.6) < 0.3 and near(ev("daDocCO2(150,7.4,28)"), co2(150, 7.4, 28)), ev("daDocCO2(100,7,25)"))
    check('D5 salt for nitrite: NO₂ 1.5, Cl 0, 100 m³ → 10×1.5/0.6066×100/1000 = 2.47 kg; enough chloride → 0', near(ev("daDocSaltKg(1.5,0,100)"), 10 * 1.5 / 0.6066 * 100 / 1000) and ev("daDocSaltKg(1.5,20,100)") == 0)
    check('D6 bicarbonate: alkalinity 60 → 120 in 100 m³ = 60×1.68×100/1000 = 10.08 kg', near(ev("daDocBicarbKg(60,100)"), 10.08))

    # ── rules ──
    dx = lambda w, s='{}', mort='none', ctx='{}': ev(f"daDocDiagnose({{w:{w}, s:{s}, mort:'{mort}', lim:{{doCrit:4, doWarn:5, phMin:6.5, phMax:9, tempLo:21, tempHi:32}}, ctx:{ctx}}})")
    ids = lambda r: [c['id'] for c in r['cards']]
    r = dx("{do:3, temp:29}", "{gasp:true}")
    check('D7 low DO + gasping → oxygen card first, critical', ids(r)[0] == 'w-do' and r['cards'][0]['sev'] == 'critical' and r['sev'] == 'critical', ids(r))
    r = dx("{temp:30}", "{spiral:true, popeye:true, bigfish:true}", 'chronic')
    st = [c for c in r['cards'] if c['id'] == 'strep']
    check('D8 spiral swimming + pop-eye at 30° → Streptococcus, strong, with the temperature among the reasons', st and st[0]['conf'] == 'احتمال قوي' and any('30' in w for w in st[0]['why']), r['cards'])
    r = dx("{no2:1.5, cl:2, vol:50, temp:28}", "{browngill:true}")
    n2 = [c for c in r['cards'] if c['id'] == 'w-no2']
    check('D9 nitrite 1.5 with chloride 2 → critical nitrite card naming the salt (kg) for 50 m³', n2 and n2[0]['sev'] == 'critical' and str(round((15 - 2) / 0.6066 * 50 / 1000)) + ' كجم' in n2[0]['first'][0], n2)
    r = dx("{no2:1.5, cl:15}")
    check('D10 chloride 10× nitrite protects → no nitrite card', 'w-no2' not in ids(r), ids(r))
    r = dx("{temp:27}", "{saddle:true, finrot:true, recent:true}")
    check('D11 white saddle + fin rot after handling → columnaris', 'columnaris' in ids(r), ids(r))
    r = dx("{do:6.5}", "{flash:true, mucus:true}")
    check('D12 flashing + mucus with good DO → external parasites; white spots → Ich', 'parasites' in ids(r) and 'ich' in ids(dx("{}", "{whitespots:true}")), ids(r))
    r = dx("{temp:29}", "{recent:true, dark:true}", 'sudden')
    tv = [c for c in r['cards'] if c['id'] == 'tilv']
    check('D13 sudden heavy deaths after stocking → TiLV, critical (biosecurity + PCR)', tv and tv[0]['sev'] == 'critical' and any('PCR' in x for x in tv[0]['confirm']), r['cards'])
    r = dx("{temp:28, ph:7.5, do:6.5, tan:0.5}")
    check('D14 everything in range, no symptoms → no problem', r['cards'] == [] and r['sev'] is None, r['cards'])
    r = dx("{temp:28, do:6}", "{}", 'chronic')
    check('D15 deaths but nothing explains them → "no clear cause" card with what to measure', ids(r) == ['unknown'] and r['cards'][0]['sev'] == 'urgent')
    r = dx("{tan:3, ph:7.8, temp:29, alk:40, vol:100}")
    check('D16 TAN 3 at pH 7.8 / 29° → free NH₃ card; alkalinity 40 → bicarbonate kg', 'w-nh3' in ids(r) and 'w-alk' in ids(r) and '13 كجم' in [c for c in r['cards'] if c['id'] == 'w-alk'][0]['first'][0], r['cards'])
    allc = dx("{do:3, tan:5, ph:8.5, temp:31, no2:2, alk:30, vol:10}", "{" + ",".join(k + ":true" for k in ['spiral', 'popeye', 'saddle', 'finrot', 'hemor', 'ulcer', 'flash', 'mucus', 'whitespots', 'cotton', 'nodules', 'bubbles', 'recent', 'dark']) + "}", 'sudden')
    txt = ' '.join(' '.join(c['first'] + c['confirm']) for c in allc['cards'])
    check('D17 never a drug dose (no mg/kg, no antibiotic names); medicines → vet', 'mg/kg' not in txt and 'أوكسي' not in txt and 'فلورفينيكول' not in txt and 'طبيب بيطري' in txt, txt[:200])
    check('D18 cards ordered by severity (critical first)', [c['sev'] for c in allc['cards']] == sorted([c['sev'] for c in allc['cards']], key=lambda s: {'critical': 0, 'urgent': 1, 'watch': 2}[s]))

    # ── the farm's records for one section (synthetic) ──
    ev("""(function(){ var d = daToday(), add = function(o){ o._skipValidation = true; addTX(o); };
      add({id:'ws-F1.S01-'+d, type:'water_quality', scope:'section', unit:'F1.S01', farm:'F1', date:d, temp:29, ph:7.8, do:6.5});
      add({id:'wn-F1.S01-'+daAddDays(d,-2), type:'water_quality', scope:'section', unit:'F1.S01', farm:'F1', date:daAddDays(d,-2), ammonia:3, nitrite:0.2, alkalinity:90});
      add({id:'wn-F1.S01-'+daAddDays(d,-12), type:'water_quality', scope:'section', unit:'F1.S01', farm:'F1', date:daAddDays(d,-12), ammonia:9, chloride:50});
      add({id:'ws-F1.S02-'+d, type:'water_quality', scope:'section', unit:'F1.S02', farm:'F1', date:d, temp:20});
      add({type:'mortality', source:'sheet', unit:'F1.S01T01', farm:'F1', date:d, count:30, cause:'disease'});
      add({type:'mortality', source:'sheet', unit:'F1.S01T02', farm:'F1', date:daAddDays(d,-8), count:2});
      for(var i = 0; i <= 10; i++) add({type:'feeding', source:'sheet', unit:'F1.S01T01', farm:'F1', date:daAddDays(d,-i), kg:i < 4 ? 3 : 10});   // today (i=0) never counts
      add({type:'feeding', source:'sheet', unit:'F1.S02T01', farm:'F1', date:d, kg:50});
    })()""")
    cx = ev("daDocContext('F1','F1.S01',daToday())")
    check('D19 latest section readings: daily today, weekly 2 days ago; a reading older than 10 days ignored; other section not mixed in',
          cx['w'].get('temp') == 29 and cx['w'].get('tan') == 3 and cx['w'].get('alk') == 90 and 'cl' not in cx['w'] and cx['src']['tan'] == ev("daAddDays(daToday(),-2)"), cx['w'])
    check('D20 section totals: 3 tanks, 2600 − 32 dead = 2568 fish, volume 30 m³, top density (800 − 30 dead) × 250 g / 10 m³ = 19.25 kg/m³',
          cx['tanks'] == 3 and cx['fish'] == 2568 and cx['w'].get('vol') == 30 and abs(cx['densMax'] - 770 * 0.25 / 10) < 0.01, cx)
    check('D21 mortality 30 in 3 days vs 2 in the 14 before → "sudden"; cause recorded', cx['dead3'] == 30 and cx['dead14'] == 2 and cx['mort'] == 'sudden' and sum(cx['causes'].values()) == 30, cx)
    check('D22 feed 3 kg/day (3 whole days before today) vs 10 → 70 % less; another section\'s feed not counted', abs(cx['feedDrop'] - 70) < 0.5 and cx['feed3'] == 9 and cx['feedDays3'] == 3, (cx['feedDrop'], cx['feed3'], cx['feed7']))
    # ── owner 2026-12-03 "reliable data, realistic results" ──
    ev("""(function(){ var d = daToday(), P = daAddDays(d,-20), Q = daAddDays(d,-40), add = function(o){ o._skipValidation = true; addTX(o); };
      add({type:'water_quality', unit:'F1.S02T01', farm:'F1', date:d, do:6.1});
      add({type:'water_quality', unit:'F1.S02T02', farm:'F1', date:d, do:4.2});
      add({type:'water_quality', unit:'F1.S02T01', farm:'F1', date:daAddDays(d,-1), do:2.0});            // older day: not the latest
      add({type:'water_quality', unit:'F1.S02T01', farm:'F1', date:P, ammonia:2, ph:7.0, temp:28});
      add({type:'water_quality', unit:'F1.S02T02', farm:'F1', date:P, ammonia:1.5, ph:8.2, temp:28});
      for(var i = 1; i <= 10; i++){ var day = daAddDays(Q,-i);
        if(i >= 4) { add({type:'feeding', source:'sheet', unit:'F1.S02T01', farm:'F1', date:day, kg:10}); add({type:'feeding', source:'sheet', unit:'F1.S02T02', farm:'F1', date:day, kg:10}); }
        else if(i !== 2) add({type:'feeding', source:'sheet', unit:'F1.S02T01', farm:'F1', date:day, kg:5}); }
      add({type:'feeding', source:'sheet', unit:'F1.S02T01', farm:'F1', date:Q, kg:1});   // today, only one meal recorded so far
    })()""")
    c2 = ev("daDocContext('F1','F1.S02',daToday())")
    check('D36 several tanks the same day → the WORST one (DO 4.2 of 2 tanks), named; an older day\'s lower reading is not "latest"',
          c2['w'].get('do') == 4.2 and c2['srcInfo']['do']['unit'] == 'F1.S02T02' and c2['srcInfo']['do']['n'] == 2, (c2['w'], c2['srcInfo']))
    c3 = ev("daDocContext('F1','F1.S02',daAddDays(daToday(),-20))")
    check('D37 free NH₃ per tank with ITS OWN pH: TAN 1.5 at pH 8.2 beats TAN 2 at pH 7.0 → that sample\'s TAN, pH and °C',
          c3['w'].get('tan') == 1.5 and c3['w'].get('ph') == 8.2 and c3['srcInfo']['ph']['note'] == 'pair' and nh3(1.5, 8.2, 28) > nh3(2, 7.0, 28), (c3['w'], c3['srcInfo']))
    c4 = ev("daDocContext('F1','F1.S02',daAddDays(daToday(),-40))")
    check('D38 feed trend: today\'s half-day not counted, a day nobody recorded skipped (not 0), a tank not fed lately left out → 5 vs 10 kg/day = 50 %',
          c4['feedDays3'] == 2 and c4['feed3'] == 10 and c4['feed7'] == 70 and abs(c4['feedDrop'] - 50) < 0.5, (c4['feedDays3'], c4['feed3'], c4['feed7'], c4['feedDrop']))
    r = dx("{do:6.5, temp:28, ph:7.4, tan:0.5, no2:0.1}", "{recent:true}", 'sudden', "{handlingShare:0.8, causes3:{'تداول':40}}")
    check('D39 sudden deaths recorded as handling after a transfer → "deaths after handling", no virus suspicion', 'handling' in ids(r) and 'tilv' not in ids(r) and 'unknown' not in ids(r), ids(r))
    r = dx("{do:6.5, temp:28, ph:7.4, tan:0.5, no2:0.1}", "{recent:true}", 'sudden')
    tv = [c for c in r['cards'] if c['id'] == 'tilv']
    check('D40 a disease from the records alone (no sign ticked on the fish) → "weak", never an emergency, asks to examine fish', tv and tv[0]['conf'] == 'احتمال ضعيف' and tv[0]['sev'] == 'urgent' and any('افحص' in w for w in tv[0]['why']), r['cards'])
    r = dx("{temp:28, ph:7.4}", "{}", 'chronic', "{o2dead3:5}")
    check('D41 deaths recorded as "low oxygen" with no DO reading → oxygen card + the missing readings are listed', 'o2cause' in ids(r) and 'الأكسجين' in r['missing'] and 'الأمونيا الكلية TAN' in r['missing'], (ids(r), r['missing']))

    # ── the page ──
    ev("window._doc=null; show('doctor')"); pg.wait_for_timeout(400)
    check('D23 page opens on the first farm + section with its readings filled in', pg.input_value('#doc-temp') == '29' and pg.input_value('#doc-tan') == '3' and pg.input_value('#doc-vol') == '30' and pg.input_value('#doc-mort') == 'sudden', [pg.input_value('#doc-' + k) for k in ('temp', 'tan', 'vol')])
    ctxt = pg.inner_text('#doc-ctx')
    check('D24 the records card shows tanks, deaths and the feed drop', '3 تانك' in ctxt and '30' in ctxt and '70' in ctxt, ctxt)
    pg.click('.doc-sym[data-k="spiral"]'); pg.click('.doc-sym[data-k="popeye"]'); pg.fill('#doc-ph', '8'); pg.click('#doc-run'); pg.wait_for_timeout(300)
    cards = pg.evaluate("[...document.querySelectorAll('.doc-card')].map(e=>[e.dataset.id,e.dataset.sev])")
    check('D25 diagnose: Streptococcus critical (sudden deaths from the records), free NH₃ from the edited pH, appetite drop', ['strep', 'critical'] in cards and any(c[0] == 'w-nh3' for c in cards) and any(c[0] == 'appetite' for c in cards), cards)
    check('D26 the edited pH is used (NH₃ at pH 8 > at 7.8)', abs(ev("window._doc.out.water.calc.nh3") - nh3(3, 8, 29)) < 1e-9)
    t = ev("daDocText(window._doc)")
    check('D27 copy text: section, readings, symptoms, problems, vet note', 'F1.S01' in t and 'ستربتوكوكس' in t and 'عوم لولبي' in t and 'الطبيب البيطري' in t and pg.query_selector('#doc-copy') is not None, t[:300])
    check('D33 only the tanks\' volume is known: the field and the salt / bicarbonate rows say the real amount is bigger', 'التانكات بس' in pg.inner_text('#doc-volnote') and 'على حجم التانكات بس' in pg.inner_text('#doc-out'))
    pg.fill('#doc-vol', '45'); pg.click('#doc-volsave'); pg.wait_for_timeout(400)
    ev("daDocLoad('F1','F1.S01'); show('doctor', true)"); pg.wait_for_timeout(300)
    check('D34 the system volume saved for the section (tanks + sump + filters) is used next time; the tanks stay 30', pg.input_value('#doc-vol') == '45' and '✓' in pg.inner_text('#doc-volnote') and ev("window._doc.ctx.tankVol") == 30 and ev("daDocSysVol('F1','F1.S01')") == 45)
    pg.click('#doc-run'); pg.wait_for_timeout(300)
    check('D35 no "tanks only" warning once the system volume is saved', 'على حجم التانكات بس' not in pg.inner_text('#doc-out'))
    pg.select_option('#doc-sec', 'F1.S02'); pg.wait_for_timeout(300)
    check('D28 another section: its own readings, symptoms cleared', pg.input_value('#doc-temp') == '20' and pg.input_value('#doc-tan') == '' and not pg.query_selector('.doc-sym.on'))
    pg.select_option('#doc-farm', ''); pg.wait_for_timeout(300)
    pg.fill('#doc-do', '3'); pg.click('.doc-sym[data-k="gasp"]'); pg.click('#doc-run'); pg.wait_for_timeout(300)
    check('D42 missing readings are said on the page, not silently skipped', 'مفيش قراءة' in pg.inner_text('#doc-missing') and 'الأمونيا' in pg.inner_text('#doc-missing'))
    check('D29 manual entry (no farm): DO 3 + gasping → oxygen first', pg.evaluate("document.querySelector('.doc-card').dataset.id") == 'w-do' and not pg.query_selector('#doc-ctx'))
    check('D30 typing in the doctor does not mark the tab unsaved', '●' not in (pg.inner_text('#da-tabbar') if pg.query_selector('#da-tabbar') else ''))
    c2, pw = new_page(p, sb); login(pw, 'w@workers.dar-aqua.app', 'work123'); pw.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    check('D31 a worker never gets it — even with view_dashboard (owner: admin, engineer, manager only)', not pw.evaluate("canAccessView('doctor')") and pw.evaluate("canAccessView('ai')") and pw.evaluate("!DA_NAV.find(g=>g.id==='ai').items.some(i=>i[0]==='doctor') || !document.querySelector('[data-v=\"doctor\"]') || !canAccessView('doctor')"))
    for em, pwd in (('eng@example.com', 'eng123'), ('mgr@example.com', 'mgr123')):
        cx, px = new_page(p, sb); login(px, em, pwd); px.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
        px.evaluate("show('doctor')"); px.wait_for_timeout(500)
        check('D32 ' + em.split('@')[0] + ' opens the Farm Doctor', px.evaluate("canAccessView('doctor') && currentView==='doctor' && !!document.getElementById('doc-run')"))
        cx.close()
    check('D32 no page errors', not pg._errs and not pw._errs, pg._errs + pw._errs)
    for c in (c1, c2): c.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, dt in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(dt)[:300]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
