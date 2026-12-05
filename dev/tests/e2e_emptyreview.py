# Feed on a tank the app shows empty → review (owner 2026-12-05). Fish-in / transfers are recorded in the app a few days
# late, so a tank with fish shows empty. Every feed-sheet row stays open; such entries are saved flagged on their own
# day, by the worker; the admin records the missing fish-in (then approves) or deletes. The review queue is ordered by
# farm → section → tank. SYNTHETIC data only.
import os; os.environ['E2E_PORT'] = '8916'
from harness import *

with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    sb.add_user('worker@example.com', 'work123', role='worker', perms=['view_dashboard', 'input_feeding', 'input_mortality'])
    # set-up as admin: 2.1 and 2.2 harvested yesterday → the app shows both empty today
    ca, A = new_page(p, sb); login(A, 'admin@example.com', 'admin123'); A.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    A.on('dialog', lambda d: d.accept())
    A.evaluate("""(function(){ var y = daAddDays(daToday(), -1);
      addTX({id:'hv1', type:'harvesting', unit:'F1.S02T01', date:y, fishNo:900, kg:72, _skipValidation:true});
      addTX({id:'hv2', type:'harvesting', unit:'F1.S02T02', date:y, fishNo:700, kg:280, _skipValidation:true}); })()""")
    A.wait_for_timeout(800)
    check('E0 an entry from any other screen on an empty tank is still refused', A.evaluate("validateTX({type:'feeding', unit:'F1.S02T02', date:daToday(), kg:2}).level") == 'block')
    # ── the worker's feed sheet
    cw, W = new_page(p, sb); login(W, 'worker@example.com', 'work123'); W.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    W.on('dialog', lambda d: d.accept())
    W.evaluate("localStorage.setItem(DA_FS_MODE_KEY, JSON.stringify({F1:'meals'}))")
    W.evaluate("window._fs={farm:'F1'}; show('feed-sheet')"); W.wait_for_timeout(600)
    ix = lambda lab: W.evaluate("(window._fs.rows.find(r=>r.no.label==='%s')||{}).i" % lab)
    i22, i21, i11, i13 = ix('2.2'), ix('2.1'), ix('1.1'), ix('1.3')
    check('E1 a tank the app shows empty: its row is OPEN for the worker, marked "empty in the app — goes to review"',
          not W.evaluate("document.getElementById('fs-%d-m0').disabled" % i22) and not W.evaluate("document.getElementById('fs-%d-d').disabled" % i22)
          and W.evaluate("document.getElementById('fs-%d-m0').closest('tr').classList.contains('fs-off')" % i22) and 'هيروح للمراجعة' in W.inner_text('table.fs-t'))
    W.fill('#fs-%d-m0' % i22, '2'); W.fill('#fs-%d-m1' % i22, '2'); W.fill('#fs-%d-sz' % i22, '2'); W.fill('#fs-%d-d' % i22, '1')
    W.fill('#fs-%d-m0' % i21, 'X')                                        # "not fed" on an empty tank: nothing to record
    W.fill('#fs-%d-m0' % i11, '3'); W.fill('#fs-%d-sz' % i11, '2')
    W.fill('#fs-%d-m0' % i13, '1.5'); W.fill('#fs-%d-sz' % i13, '2')
    W.evaluate("daFsSave()"); W.wait_for_timeout(1200)
    f22 = W.evaluate("getTX().find(t=>t.id==='fs-F1.S02T02-'+daToday())"); m22 = W.evaluate("getTX().find(t=>t.id==='fsm-F1.S02T02-'+daToday())")
    check('E2 the feed is SAVED on its own day, by the worker (not refused, not back-filled later)', f22 and f22['date'] == W.evaluate("daToday()") and abs(f22['kg'] - 4) < 1e-9 and f22['by'] == 'worker@example.com', f22)
    check('E3 marked "empty tank", flagged with the warning, pending review', f22 and f22.get('emptyTank') and f22.get('flagged') and 'التانك فاضي' in (f22.get('flagMsg') or '') and f22.get('status') == 'pending', f22)
    check('E4 the deaths on that tank too', m22 and m22.get('emptyTank') and m22.get('count') == 1, m22)
    check('E5 "not fed" on a tank the app shows empty records nothing', W.evaluate("!getTX().some(t=>t.unit==='F1.S02T01' && t.date===daToday())"))
    cw.close()
    # ── the admin's review
    A.evaluate("""(function(){ var d = daToday(), w = {by:'worker@example.com', byName:'worker', byRole:'worker', status:'pending', _skipValidation:true};
      addTX(Object.assign({id:'p-f2', type:'feeding', unit:'F2.S01T01', date:d, kg:1, at:'2020-01-01T00:00:00Z'}, w));
      addTX(Object.assign({id:'p-old', type:'feeding', unit:'F1.S01T02', date:daAddDays(d,-2), kg:2, at:'2030-01-01T00:00:00Z'}, w)); })()""")
    A.evaluate("daRealtimePull && daRealtimePull()"); A.wait_for_timeout(1500)
    A.evaluate("window._rqFilter='all'; show('review-queue')"); A.wait_for_timeout(600)
    order = A.evaluate("window._rqItems.map(t => t.unit + '|' + t.type)")
    want = ['F1.S01T01|feeding', 'F1.S01T02|feeding', 'F1.S01T03|feeding', 'F1.S02T02|feeding', 'F1.S02T02|mortality', 'F2.S01T01|feeding']
    check('E6 review ordered farm → section → tank (not by entry time)', order == want, order)
    check('E7 the tank is the first column', A.evaluate("document.querySelector('.card table thead th').textContent") == 'التانك')
    k = order.index('F1.S02T02|feeding')
    check('E8 the empty-tank entry shows the warning and a "record fish-in" button', A.locator('.et-warn').count() == 2 and A.locator('button.et-fix').count() == 2)
    A.evaluate("rqApprove(%d)" % k); A.wait_for_timeout(300)
    check('E9 approving is refused while the tank is still empty in the app', not A.evaluate("getTX().find(t=>t.id==='fs-F1.S02T02-'+daToday()).reviewedBy"))
    A.evaluate("rqApproveAll()"); A.wait_for_timeout(500)
    left = A.evaluate("window._rqItems.map(t => t.unit + '|' + t.type)")
    check('E10 "approve all" approves the rest and leaves the empty-tank entries waiting', left == ['F1.S02T02|feeding', 'F1.S02T02|mortality'], left)
    # record the missing transfer in: 300 fish from 1.1, today
    A.click('button.et-fix'); A.wait_for_timeout(300)
    check('E11 the fish-in form offers the farm\'s tanks with fish that day, dated the entry day', A.locator('#et-modal').count() == 1 and 'F1.S01T01' in A.inner_text('#et-from') and A.input_value('#et-date') == A.evaluate("daToday()"))
    A.select_option('#et-from', 'F1.S01T01'); A.fill('#et-fish', '300'); A.evaluate("daEtFrom()")
    check('E12 the weight is taken from the source tank', float(A.input_value('#et-wt') or 0) > 0, A.input_value('#et-wt'))
    A.click('#et-save'); A.wait_for_timeout(800)
    tr = A.evaluate("getTX().filter(t=>(t.type==='transfer_in'||t.type==='transfer_out') && t.date===daToday()).map(t=>[t.type,t.unit,t.fishNo])")
    check('E13 a transfer 1.1 → 2.2 of 300 fish is recorded on the real day', sorted(tr) == [['transfer_in', 'F1.S02T02', 300], ['transfer_out', 'F1.S01T01', 300]], tr)
    check('E14 the tank now has fish that day; the card says ready', A.evaluate("daStateAt('F1.S02T02', daToday()).fish") == 300 and 'جاهز للاعتماد' in A.inner_text('.card table'))
    A.evaluate("rqApproveAll()"); A.wait_for_timeout(500)
    rv = A.evaluate("['fs-','fsm-'].map(p => !!getTX().find(t=>t.id===p+'F1.S02T02-'+daToday()).reviewedBy)")
    check('E15 then both entries are approved', rv == [True, True] and A.evaluate("window._rqItems.length") == 0, rv)
    # a new stocking also works
    A.evaluate("""(function(){ addTX({id:'p-e', type:'feeding', unit:'F1.S02T01', date:daToday(), kg:1, emptyTank:true, flagged:true, status:'pending', by:'worker@example.com', byRole:'worker', _skipValidation:true}); })()""")
    A.evaluate("show('review-queue', true)"); A.wait_for_timeout(400)
    A.click('button.et-fix'); A.wait_for_timeout(300)
    A.check('input[name="et-kind"][value="stocking"]'); A.evaluate("daEtKind()"); A.fill('#et-fish', '500'); A.fill('#et-wt', '20'); A.click('#et-save'); A.wait_for_timeout(800)
    check('E16 or a new stocking (fry), and the tank is no longer empty', A.evaluate("getTX().some(t=>t.type==='stocking' && t.unit==='F1.S02T01' && t.fishNo===500)") and A.evaluate("daStateAt('F1.S02T01', daToday()).fish") == 500)
    check('E17 no page errors', not A._errs, A._errs[:3])
    ca.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, d2 in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(d2)[:400]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
