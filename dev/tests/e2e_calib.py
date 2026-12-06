# Meter calibration + test kits (owner 2026-12-06): meters and kits listed, a calibration recorded with the paper form's
# readings → Pass / Fail against the form's criteria, next due date, alerts (due soon / today / overdue / failed / never,
# kit expiring / expired) on the dashboard and the alerts page, the form printed filled or blank. SYNTHETIC data only.
import os; os.environ['E2E_PORT'] = '8921'
from harness import *

with sync_playwright() as p:
    harness_browser[0] = p.chromium.launch()
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin'); sb.add_user('worker@example.com', 'work123', role='worker', uid='u-w')
    ctx, pg = new_page(p, sb); login(pg, 'admin@example.com', 'admin123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000); hook_toasts(pg)
    ev = pg.evaluate; pg.on('dialog', lambda d: d.accept())
    check('C1 "Meter calibration" in the menu for the admin', ev("daNavGroups().some(g => g.items.some(i => i[0] === 'calib'))"))
    ev("show('calib')"); pg.wait_for_timeout(300)
    check('C2 empty page invites to add the meters and kits', 'لسه مفيش أجهزة' in content(pg))
    # add a pH/EC meter through the form
    pg.click('#cal-add'); pg.wait_for_timeout(200)
    pg.fill('#cal-e-model', 'PH-METER-X'); pg.fill('#cal-e-serial', 'SN-TEST-001'); pg.fill('#cal-e-location', 'FH'); pg.click('#cal-e-save'); pg.wait_for_timeout(300)
    devs = ev("daClbCfg().devices")
    check('C3 meter saved with every 15 days (default)', len(devs) == 1 and devs[0]['kind'] == 'phec' and devs[0]['every'] == 15 and devs[0]['serial'] == 'SN-TEST-001', devs)
    check('C4 never calibrated → yellow "no calibration recorded"', 'مفيش معايرة متسجلة' in content(pg) and ev("document.querySelector('.cal-dev').dataset.lvl") == 'warn')
    # DO meter + kits added directly (same store as the form)
    ev("""(function(){ var c = daClbCfg(); var t = daToday();
      c.devices.push({id:'do1', kind:'do', model:'DO-METER-Y', serial:'H-TEST', probeSerial:'P-TEST', probeMfg:'W01 / 2026', location:'Fish house', every:15, active:true});
      c.devices.push({id:'k1', kind:'kit', param:'ammonia', name:'Kit A', lot:'L1', expiry:daAddDays(t, 10), active:true});
      c.devices.push({id:'k2', kind:'kit', param:'nitrite', name:'Kit B', lot:'L2', expiry:daAddDays(t, -1), active:true});
      c.devices.push({id:'k3', kind:'kit', param:'kh', name:'Kit C', lot:'L3', expiry:daAddDays(t, 200), active:true}); daClbSave(c); })()""")
    # record a pH/EC calibration: the paper example (4.01 / 6.98, EC 6.44 → 6.51, single-point)
    pid = devs[0]['id']
    ev("daClbOpen('cal', '%s')" % pid); pg.wait_for_timeout(300)
    check('C5 the method is shown on the form', 'بافر 7.00' in content(pg))
    pg.fill('#cal-f-temp', '30'); pg.fill('#cal-f-ph4-read', '4.01'); pg.fill('#cal-f-ph4-adj', '4'); pg.fill('#cal-f-ph7-read', '6.98'); pg.fill('#cal-f-ph7-adj', '7')
    pg.fill('#cal-f-ecLo-std', '6.44'); pg.fill('#cal-f-ecLo-read', '6.51'); pg.fill('#cal-f-ecLo-adj', '6.44'); pg.wait_for_timeout(150)
    vd = pg.inner_text('#cal-verdict')
    check('C6 live verdict: Pass, pH pass, EC pass single-point (+1.1%)', 'Pass' in vd and 'single-point' in vd and '+1.1%' in pg.inner_text('#cal-ok-ecLo'), vd)
    pg.click('#cal-save'); pg.wait_for_timeout(400)
    r = ev("daClbRecs('%s')[0]" % pid)
    check('C7 saved as a calibration record: pass, next due = date + 15, by the admin', r and r['type'] == 'calibration' and r['result'] == 'pass' and r['ph'] == 'pass' and r['ec'] == 'pass' and r['next'] == ev("daAddDays(daToday(), 15)") and r['by'] == 'admin@example.com', r and {k: r[k] for k in ('result', 'ph', 'ec', 'next')})
    check('C8 the meter is green with the next date', ev("document.querySelector('.cal-dev[data-id=\"%s\"]').dataset.lvl" % pid) == 'ok')
    # a failing pH reading
    E = ev("daClbEvalPhec({ph4:{read:'4.08'}, ph7:{read:'7.00'}, ecLo:{std:'1413', read:'1460'}})")
    check('C9 pH 4.08 (outside ±0.05) → fail; EC +3.3% → fail', E['ph'] == 'fail' and E['ec'] == 'fail' and E['result'] == 'fail', E)
    check('C9b unstable reading fails even when close', ev("daClbEvalPhec({ph4:{read:'4.00', stable:'no'}, ph7:{read:'7.00'}}).ph") == 'fail')
    # DO: saturation table, 3 readings, ±0.3, 26–30 °C
    sat = ev("daClbDoSat(29, 0.4)")
    check('C10 DO 100 % saturation at 29 °C / 0.4 ppt ≈ 7.6–7.7 mg/L (APHA)', 7.55 <= sat <= 7.75, sat)
    one = ev("daClbEvalDo({temp:'29', rows:[{read:'7.92', ref:'7.73'}]})")
    check('C11 one reading only → fail: the form needs 3 consecutive stable readings', one['result'] == 'fail' and any('3 consecutive' in w for w in one['why']), one)
    three = ev("daClbEvalDo({temp:'29', rows:[{read:'7.92', ref:'7.73'}, {read:'7.80', ref:'7.73'}, {read:'7.75', ref:'7.73'}]})")
    check('C12 three stable readings within ±0.3 at 29 °C → pass', three['result'] == 'pass', three)
    w31 = ev("daClbEvalDo({temp:'31', rows:[{read:'7.7', ref:'7.7'}, {read:'7.7', ref:'7.7'}, {read:'7.7', ref:'7.7'}]})")
    check('C13 water 31 °C → still pass, with a note (outside the usual 26–30) — temperature is not a pass/fail rule', w31['result'] == 'pass' and any('26–30' in x for x in w31['notes']), w31)
    check('C13b probe temperature not stable → fail', ev("daClbEvalDo({temp:'28', tempStable:'no', rows:[{read:'7.8', ref:'7.8'}, {read:'7.8', ref:'7.8'}, {read:'7.8', ref:'7.8'}]}).result") == 'fail')
    # the DO form: "use reference" fills the three rows
    ev("daClbOpen('cal', 'do1')"); pg.wait_for_timeout(300)
    pg.fill('#cal-f-temp', '29'); pg.fill('#cal-f-salinity', '0.4'); pg.wait_for_timeout(100)
    pg.click('#cal-ref-hint a'); pg.wait_for_timeout(100)
    check('C14 the reference from the saturation table fills the 3 rows', ev("[0,1,2].every(i => document.getElementById('cal-f-rows-' + i + '-ref').value === String(daClbDoSat(29, 0.4)))"))
    tb = ev("(() => { var t = document.getElementById('cal-sat-tbl'); var on = t.querySelector('.cal-sat-on'); return [!!document.getElementById('cal-sat-box'), on ? on.textContent : '', t.textContent.indexOf('0.4 ppt') >= 0]; })()")
    check('C14b the reference table is on the DO form; the typed temperature (29) is lit, with the typed salinity as a column', tb[0] and tb[1].startswith('29.0') and str(sat) in tb[1] and tb[2], tb)
    check('C14c table values = the standard (25 °C fresh 8.26, 30 °C fresh 7.56)', ev("daClbDoSat(25, 0)") == 8.26 and ev("daClbDoSat(30, 0)") == 7.56)
    # alerts: an old pass (overdue), kits expiring / expired
    ev("""addTX({id:'cal-do-old', type:'calibration', unit:'', farm:'', date:daAddDays(daToday(), -20), device:'do1', kind:'do', result:'pass', next:daAddDays(daToday(), -5), form:{}, _skipValidation:true})""")
    A = ev("generateAlerts().filter(a => a.cal).map(a => [a.cal, a.level])")
    check('C15 alerts: DO overdue → critical, kit expiring in 10 days → warn, expired kit → critical, good kit → none', ['do1', 'critical'] in A and ['k1', 'warn'] in A and ['k2', 'critical'] in A and not any(a[0] == 'k3' for a in A) and not any(a[0] == pid for a in A), A)
    ev("(function(){ var c = daClbCfg(); c.devices.push({id:'p2', kind:'phec', model:'PH-2', every:15, active:true}); daClbSave(c); })()")
    ev("addTX({id:'cal-p2-soon', type:'calibration', unit:'', farm:'', date:daAddDays(daToday(), -14), device:'p2', kind:'phec', result:'pass', next:daAddDays(daToday(), 1), form:{}, _skipValidation:true})")
    check('C16 due tomorrow (within 2 days) → warn with the method', ev("(generateAlerts().find(a => a.cal === 'p2') || {}).level") == 'warn' and 'الطريقة' in ev("(generateAlerts().find(a => a.cal === 'p2') || {}).action || ''"))
    ev("addTX({id:'cal-ph-fail', type:'calibration', unit:'', farm:'', date:daToday(), time:'23:59', ts:'99999', device:'%s', kind:'phec', result:'fail', next:daAddDays(daToday(), 15), form:{}, _skipValidation:true})" % pid)
    check('C17 last calibration failed → critical until a passing one', ev("(generateAlerts().find(a => a.cal === '%s') || {}).level" % pid) == 'critical')
    ev("show('dashboard')"); pg.wait_for_timeout(500)
    check('C18 dashboard: a red "🎯 calibration / kit" chip that opens the page', ev("!!document.getElementById('d1-cal') && document.getElementById('d1-cal').classList.contains('red')"))
    pg.click('#d1-cal'); pg.wait_for_timeout(300)
    check('C18b the chip opens the calibration page', ev("currentView") == 'calib')
    # print: filled record + blank form
    ev("daClbPrint('%s', '%s')" % (pid, r['id'])); pg.wait_for_timeout(600)
    pr = ev("document.getElementById('cal-frame').contentWindow.document.body.innerText")
    check('C19 printed pH & EC form: title, serial, readings, Pass ticked, single-point note, next due', 'pH & EC Meter — Calibration Record' in pr and 'SN-TEST-001' in pr and '6.98' in pr and '☑ Pass' in pr and 'single-point' in pr and ev("daPpDmyC(daAddDays(daToday(), 15))") in pr, pr[:400])
    ev("daClbPrint('do1', null)"); pg.wait_for_timeout(600)
    pr2 = ev("document.getElementById('cal-frame').contentWindow.document.body.innerText")
    check('C20b the DO form prints with the saturation table as page 2 (20–35 °C)', ev("document.getElementById('cal-frame').contentWindow.document.querySelectorAll('.cal-pg').length") == 2 and 'DO Saturation Table' in pr2 and '35.0' in pr2 and '9.09' in pr2, pr2[-300:])
    ev("daClbPrintSat()"); pg.wait_for_timeout(500)
    check('C20c the table prints on its own too', ev("document.getElementById('cal-frame').contentWindow.document.querySelectorAll('.cal-pg').length") == 1 and 'DO Saturation Table' in ev("document.getElementById('cal-frame').contentWindow.document.body.innerText"))
    check('C20 blank DO form: device details filled, readings empty, nothing ticked', 'DO Meter — Calibration Record' in pr2 and 'H-TEST' in pr2 and 'P-TEST' in pr2 and '3 consecutive stables' in pr2 and 'Stable before calibration' in pr2 and '26–30' not in pr2 and '☑' not in pr2, pr2[:300])
    # kit renewal: a new box clears the alert
    ev("daClbOpen('edit', 'k2')"); pg.wait_for_timeout(200)
    pg.fill('#cal-e-lot', 'L9'); pg.fill('#cal-e-expiry', ev("daAddDays(daToday(), 300)")); pg.click('#cal-e-save'); pg.wait_for_timeout(300)
    check('C21 a new kit box (lot + expiry) clears its alert', not any(a[0] == 'k2' for a in ev("generateAlerts().filter(a => a.cal).map(a => [a.cal, a.level])")) and ev("daClbDev('k2').lot") == 'L9')
    check('C22 no page errors (admin)', not pg._errs, pg._errs)
    # a worker: no page, no alerts
    ev('doLogout(true)'); pg.wait_for_timeout(400)
    login(pg, 'worker@example.com', 'work123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    check('C23 workers do not see the page or the calibration alerts', not ev("canAccessView('calib')") and not ev("generateAlerts().some(a => a.cal)"))
    check('C24 the devices list synced to the worker\'s device too (a synced setting)', ev("daClbCfg().devices.length") == 6)
    ctx.close()
srv.shutdown()
for n, ok, d in RESULTS: print(('✅ ' if ok else '❌ ') + n + ('' if ok or not d else f'   → {d}'))
print(f"\n{sum(1 for _, o, _ in RESULTS if o)}/{len(RESULTS)} passed")
