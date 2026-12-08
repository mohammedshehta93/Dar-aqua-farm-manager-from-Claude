# Hatchery add-on, phase 1 (synthetic tanks M1–M4 + resting R1–R2, invented numbers — the repo is public):
# off by default; site in the registry; tanks only in the module (never in farm_units / feed sheet); rounds; plan →
# approval → collection with the Plan-sheet statuses; "no prior plan" flag; change broodstock after 2 collections;
# corrections need a reason, void instead of delete; worker phone screen in 4 languages; site + permission scope.
import os, json; os.environ['E2E_PORT'] = '8893'
import harness
harness.DEFAULT_UNITS[:] = [(f'F2.S01T{t:02d}', 500, 100) for t in range(1, 3)]
from harness import *
with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    sb.add_user('hw@workers.dar-aqua.app', 'work123', role='worker', perms=['hatch_input', 'farm:HT'])
    sb.add_user('fw@workers.dar-aqua.app', 'work123', role='worker', perms=['input_feeding', 'hatch_input', 'farm:F2'])
    sb.add_user('eng@example.com', 'eng123', role='engineer', perms=['hatch_view'])
    c1, pa = new_page(p, sb); login(pa, 'admin@example.com', 'admin123'); pa.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    check('H0 off by default', not pa.evaluate("canAccessView('hatch')"))
    pa.evaluate("show('settings')"); pa.wait_for_timeout(300); pa.click('#feat-hatch'); pa.wait_for_timeout(400)
    check('H1 turned on from 🧩 add-ons; the hatchery site is in the farms registry (→ 📍 site permissions)', pa.evaluate("daFeat('hatch') && canAccessView('hatch') && getFarmsRegistry().HT === 'المفرخ'")
          and pa.evaluate("getPermsList().some(p=>p.id==='farm:HT')"))
    ids = pa.evaluate("getPermsList().map(p=>p.id)")
    check('H2 four hatchery permissions, before the sites', all(x in ids for x in ['hatch_view', 'hatch_input', 'hatch_approve', 'hatch_manage']) and ids.index('hatch_manage') < ids.index('farm:HT'), ids)
    # ── setup: tanks by series ──
    pa.evaluate("show('hatch'); window._ht.tab='setup'; show('hatch',true)"); pa.wait_for_timeout(300)
    pa.fill('#ht-a-prefix', 'M'); pa.fill('#ht-a-from', '1'); pa.fill('#ht-a-to', '4'); pa.click('#ht-a-add'); pa.wait_for_timeout(200)
    pa.fill('#ht-a-prefix', 'R'); pa.fill('#ht-a-from', '1'); pa.fill('#ht-a-to', '2'); pa.select_option('#ht-a-kind', 'rest'); pa.click('#ht-a-add'); pa.wait_for_timeout(200)
    pa.fill('#ht-c-minRest', '30'); pa.click('#ht-c-save'); pa.wait_for_timeout(800)
    cfg = pa.evaluate("daHtCfg()")
    check('H3 tanks saved in the synced hatchery setting (4 mating, 2 resting), defaults 2 collections / 2 days', [t['name'] for t in cfg['tanks']] == ['M1', 'M2', 'M3', 'M4', 'R1', 'R2'] and
          sum(t['kind'] == 'rest' for t in cfg['tanks']) == 2 and cfg['collects'] == 2 and cfg['soon'] == 2 and pa.evaluate("daIsSyncedKey(DA_HT_KEY)"), cfg)
    check('H4 hatchery tanks are NOT farm tanks (no feed sheet, FCR, density)', pa.evaluate("!RAW.some(r=>/^[MR]\\d$/.test(r.unit)) && !getFarmUnits().some(u=>/^[MR]\\d$/.test(u.name||u.unit||''))"))
    # ── stock M1 from the tank card ──
    pa.evaluate("window._ht.tab='plan'; show('hatch',true)"); pa.wait_for_timeout(200)
    check('H5 overview lists the 4 mating tanks, all "not stocked"', pa.evaluate("[...document.querySelectorAll('#ht-plan .ht-row')].map(r=>r.dataset.tank).join()") == 'M1,M2,M3,M4'
          and pa.evaluate("[...document.querySelectorAll('#ht-plan .ht-st')].every(e=>e.dataset.st==='empty')"))
    pa.click('.ht-row[data-tank="M1"]'); pa.wait_for_timeout(200); pa.click('#ht-round-open'); pa.wait_for_timeout(200)
    d20 = pa.evaluate("daAddDays(daToday(),-20)"); d40 = pa.evaluate("daAddDays(daToday(),-40)")
    pa.fill('#ht-f-date', d20); pa.fill('#ht-f-females', '20'); pa.fill('#ht-f-males', '8'); pa.fill('#ht-f-fSize', '200-300'); pa.select_option('#ht-f-source', 'R1'); pa.fill('#ht-f-rest', d40); pa.click('#ht-f-save'); pa.wait_for_timeout(300)
    o = pa.evaluate("(o=>({st:o.status, f:o.round.females, m:o.round.males, rd:o.restDays, sr:o.shortRest, src:o.round.source, sz:o.round.fSize}))(daHtTank('M1'))")
    check('H6 round 1 of M1: 20 ♀ / 8 ♂, from R1, rested 20 days → short rest (< 30), status "no plan"', o == {'st':'noplan', 'f':20, 'm':8, 'rd':20, 'sr':True, 'src':'R1', 'sz':'200-300'}, o)
    # quick setup of the other tanks through the same save function
    pa.evaluate("""[['M2',-10],['M3',-25],['M4',-22]].forEach(x=>daHtSaveRound(x[0],{date:daAddDays(daToday(),x[1]),females:18,males:7,source:'R2',check:'ok'}))""")
    # ── plan → approval → statuses ──
    pa.click('#ht-plan-open'); pa.wait_for_timeout(200)
    sug = pa.evaluate("document.getElementById('ht-f-plan').value")
    check('H7 the plan form suggests start + 19 days', sug == pa.evaluate("daAddDays(daToday(),-1)"), sug)
    pa.fill('#ht-f-plan', pa.evaluate("daAddDays(daToday(),1)")); pa.click('#ht-f-save'); pa.wait_for_timeout(300)
    check('H8 planned, not approved → "No approval"', pa.evaluate("daHtTank('M1').status") == 'noapproval')
    pa.click('#ht-approve'); pa.wait_for_timeout(300)
    t = pa.evaluate("(o=>({st:o.status, d:o.days, ap:o.next.apBy, at:o.next.apAt}))(daHtTank('M1'))")
    check('H9 approved (name + date kept) and 1 day to go → "DUE SOON"', t['st'] == 'soon' and t['d'] == 1 and t['ap'] == 'admin' and t['at'] == pa.evaluate("daToday()"), t)
    pa.evaluate("""(()=>{ let r=daHtCur('M2'); addTX({id:'hc-M2-x',type:'hatch_collect',unit:'',farm:'HT',tank:'M2',round:r.round,no:1,plan:daAddDays(daToday(),6),date:daAddDays(daToday(),6),apBy:'admin',apAt:daToday(),planAt:daToday(),status:'ok',_skipValidation:true});
      r=daHtCur('M3'); addTX({id:'hc-M3-x',type:'hatch_collect',unit:'',farm:'HT',tank:'M3',round:r.round,no:1,plan:daAddDays(daToday(),-1),date:daAddDays(daToday(),-1),apBy:'admin',apAt:daAddDays(daToday(),-5),planAt:daAddDays(daToday(),-5),status:'ok',_skipValidation:true}); _dataVer++; })()""")
    check('H10 6 days away + approved → "Planned"; date passed without a collection → "OVERDUE"', pa.evaluate("daHtTank('M2').status") == 'planned' and pa.evaluate("daHtTank('M3').status") == 'overdue')
    pa.evaluate("window._ht.tank=null; show('hatch',true)"); pa.wait_for_timeout(300)
    sts = pa.evaluate("Object.fromEntries([...document.querySelectorAll('#ht-plan .ht-row')].map(r=>[r.dataset.tank, r.querySelector('.ht-st').dataset.st]))")
    check('H11 the overview shows each tank\'s status like the Plan sheet', sts == {'M1':'soon', 'M2':'planned', 'M3':'overdue', 'M4':'noplan'}, sts)
    # ── worker on a phone ──
    c2, pw = new_page(p, sb); pw.set_viewport_size({'width': 390, 'height': 844}); login(pw, 'hw@workers.dar-aqua.app', 'work123'); pw.wait_for_function('() => !!window._cloudSyncDone', timeout=10000); pw.wait_for_timeout(400); pw.evaluate('daTabRefresh()'); pw.wait_for_timeout(1500)
    check('H12 a hatchery-only worker lands on the hatchery screen, 🐣 in the worker bar, no office page', pw.evaluate("homeView()") == 'hatch-w' and pw.evaluate("!!document.querySelector('#da-wbar button[data-v=\"hatch-w\"]')") and not pw.evaluate("canAccessView('hatch')"))
    pw.evaluate("show('hatch-w')"); pw.wait_for_timeout(300)
    check('H13 tank tiles with their status', pw.evaluate("[...document.querySelectorAll('.htw-tank')].map(b=>b.dataset.tank).join()") == 'M1,M2,M3,M4')
    pw.click('.htw-tank[data-tank="M1"]'); pw.wait_for_timeout(200); pw.click('#htw-collect'); pw.wait_for_timeout(200)
    check('H14 approved plan → no "no prior plan" warning', not pw.evaluate("!!document.getElementById('htw-noplan')"))
    pw.click('#htw-save'); pw.wait_for_timeout(200)
    check('H15 saving without eggs / fry is refused', pw.evaluate("daHtCollects('M1', daHtCur('M1').round).filter(c=>c.actual).length") == 0)
    pw.click('.htw-kind[data-v="eggs"]'); pw.wait_for_timeout(150); pw.fill('#htw-eggs', '4000'); pw.click('#htw-save'); pw.wait_for_timeout(200)
    check('H15b without "how was it estimated" it is refused', pw.evaluate("daHtCollects('M1', daHtCur('M1').round).filter(c=>c.actual).length") == 0)
    pw.click('.htw-method[data-v="volume"]'); pw.wait_for_timeout(150); pw.click('#htw-save'); pw.wait_for_timeout(200)
    r1 = pw.evaluate("daHtCollects('M1', daHtCur('M1').round).filter(c=>c.actual).length")
    pw.fill('#htw-mEggs', '10'); pw.fill('#htw-mFry', '2'); pw.fill('#htw-mWhite', '1'); pw.fill('#htw-mEmpty', '999'); pw.click('#htw-save'); pw.wait_for_timeout(200)
    r2 = pw.evaluate("daHtCollects('M1', daHtCur('M1').round).filter(c=>c.actual).length")
    check('H15c refused: the four female counts missing; more females than the tank has', r1 == 0 and r2 == 0, [r1, r2])
    pw.fill('#htw-mEmpty', '3'); pw.click('#htw-save'); pw.wait_for_timeout(400)
    c = pw.evaluate("daHtCollects('M1', daHtCur('M1').round)[0]")
    check('H16 the planned collection is filled: actual today, eggs, approved plan → not flagged, by the worker; females: 10 fertilised eggs · 2 fry · 1 white eggs · 3 nothing', c['actual'] == pw.evaluate("daToday()") and c['kind'] == 'eggs' and not c['noPlan'] and c['doneBy'] == 'hw' and c['status'] == 'ok'
          and [c.get('mEggs'), c.get('mFry'), c.get('mWhite'), c.get('mEmpty')] == [10, 2, 1, 3], c)
    pw.click('.htw-tank[data-tank="M4"]'); pw.wait_for_timeout(200); pw.click('#htw-collect'); pw.wait_for_timeout(200)
    check('H17 no plan → the worker is told it will be marked "no prior plan"', pw.evaluate("!!document.getElementById('htw-noplan')"))
    pw.click('.htw-day[data-d="' + pw.evaluate("daAddDays(daToday(),-1)") + '"]'); pw.wait_for_timeout(150); pw.click('.htw-kind[data-v="both"]'); pw.wait_for_timeout(150)
    pw.fill('#htw-eggs', '3000'); pw.fill('#htw-fry', '500'); pw.fill('#htw-mEggs', '5'); pw.fill('#htw-mFry', '5'); pw.fill('#htw-mWhite', '0'); pw.fill('#htw-mEmpty', '0'); pw.click('.htw-method[data-v="weight"]'); pw.wait_for_timeout(150); pw.click('#htw-save'); pw.wait_for_timeout(200)
    check('H17b yesterday needs its time (cleared when "yesterday" is chosen)', pw.evaluate("daHtCollects('M4', daHtCur('M4').round).length") == 0)
    pw.fill('#htw-time', '07:30'); pw.click('#htw-save'); pw.wait_for_timeout(400)
    c = pw.evaluate("daHtCollects('M4', daHtCur('M4').round)[0]")
    check('H18 yesterday (backdated) is accepted, flagged noPlan, collection no. 1', c['actual'] == pw.evaluate("daAddDays(daToday(),-1)") and c['noPlan'] and c['no'] == 1 and c['kind'] == 'both', c)
    pw.evaluate("window._htw.tank='M2'; window._htw.step='collect'; window._htw.f={date:daAddDays(daToday(),1), time:'08:00', kind:'fry', fry:100, method:'count', mEggs:0, mFry:2, mWhite:0, mEmpty:0}; daHtWCollect()"); pw.wait_for_timeout(200)
    pw.evaluate("window._htw.tank='M2'; window._htw.step='collect'; window._htw.f={date:daAddDays(daToday(),-11), time:'08:00', kind:'fry', fry:100, method:'count', mEggs:0, mFry:2, mWhite:0, mEmpty:0}; daHtWCollect()"); pw.wait_for_timeout(200)
    check('H19 a future date and a date before the round started are refused', pw.evaluate("daHtCollects('M2', daHtCur('M2').round).filter(c=>c.actual).length") == 0)
    # second collection on M1 (approved before) → change broodstock
    pa.evaluate("daRealtimePull()"); pa.wait_for_timeout(1500)
    pa.evaluate("""(()=>{ let r=daHtCur('M1'); addTX({id:'hc-M1-2',type:'hatch_collect',unit:'',farm:'HT',tank:'M1',round:r.round,no:2,plan:daToday(),date:daToday(),apBy:'admin',apAt:daToday(),planAt:daToday(),status:'ok',_skipValidation:true}); _dataVer++; })()""")
    pa.wait_for_timeout(1200); pw.evaluate("daRealtimePull()"); pw.wait_for_timeout(1500)
    pw.evaluate("window._htw={tank:'M1',step:'collect',f:{date:daToday(),time:'00:00',kind:'fry',fry:700,method:'volume',mEggs:0,mFry:4,mWhite:0,mEmpty:1}}; daHtWCollect()"); pw.wait_for_timeout(400)
    check('H20 after 2 collections → "CHANGE BROODSTOCK"', pw.evaluate("daHtTank('M1').status") == 'change' and pw.evaluate("daHtTank('M1').done") == 2)
    pw.click('.htw-tank[data-tank="M1"]'); pw.wait_for_timeout(200)
    check('H21 the worker sees "the broodstock must be changed"', 'لازم تتغير الأمهات' in pw.inner_text('#htw'))
    pw.click('#htw-round'); pw.wait_for_timeout(200)
    pw.click('.htw-to[data-v="R2"]'); pw.wait_for_timeout(100); pw.fill('#htw-outF', '19'); pw.fill('#htw-females', '22'); pw.fill('#htw-males', '9'); pw.click('.htw-src[data-v="R1"]'); pw.wait_for_timeout(100); pw.click('#htw-save'); pw.wait_for_timeout(400)
    R = pw.evaluate("daHtRounds('M1').map(r=>({n:r.round, f:r.females, m:r.males, out:r.outDate||'', oF:r.outF, oM:r.outM, to:r.outTo||'', src:r.source}))")
    check('H22 change broodstock: round 1 closed (19 ♀ out, ♂ out blank = all 8, to R2), round 2 opened 22 ♀ / 9 ♂ from R1', len(R) == 2 and R[0]['out'] == pw.evaluate("daToday()") and R[0]['oF'] == 19 and R[0]['oM'] == 8 and R[0]['to'] == 'R2'
          and R[1]['n'] == 2 and R[1]['f'] == 22 and R[1]['m'] == 9 and R[1]['src'] == 'R1' and pw.evaluate("daHtTank('M1').status") == 'noplan', R)
    # languages
    chips = pw.evaluate("[...document.querySelectorAll('.ht-lang')].map(b=>b.dataset.l).join()")
    pw.click('.ht-lang[data-l="en"]'); pw.wait_for_timeout(250); en = pw.inner_text('#htw')
    check('H23 the worker screen in Arabic / English (own choice, per device); Urdu / Bengali later (owner)', chips == 'ar,en' and 'Choose the tank' in en and pw.evaluate("document.getElementById('htw').dir") == 'ltr', [chips, en[:80]])
    pw.click('.ht-lang[data-l="ar"]'); pw.wait_for_timeout(200)
    # ── corrections, never deletes ──
    pa.evaluate("daRealtimePull()"); pa.wait_for_timeout(1500)
    cid = pa.evaluate("daHtCollects('M4', daHtCur('M4').round)[0].id")
    pa.evaluate(f"window._daHtAllowDelete=false; deleteTX('{cid}')"); pa.wait_for_timeout(200)
    check('H24 deleting a hatchery record is refused (even for the admin)', pa.evaluate(f"getTX().some(t=>t.id==='{cid}' && !t.deleted)"))
    pa.evaluate("window._ht.tank='M4'; window._ht.form=null; show('hatch',true)"); pa.wait_for_timeout(200)
    pa.click(f'.ht-col[data-id="{cid}"] .ht-fix'); pa.wait_for_timeout(200); pa.fill('#ht-x-actual', pa.evaluate("daAddDays(daToday(),-2)")); pa.click('#ht-x-save'); pa.wait_for_timeout(200)
    check('H25 a correction without a reason is refused', pa.evaluate(f"getTX().find(t=>t.id==='{cid}').actual") == pa.evaluate("daAddDays(daToday(),-1)"))
    pa.fill('#ht-x-reason', 'wrong day written'); pa.click('#ht-x-save'); pa.wait_for_timeout(300)
    t = pa.evaluate(f"getTX().find(t=>t.id==='{cid}')")
    check('H26 with a reason: changed, the reason kept, old value in the history (who + when)', t['actual'] == pa.evaluate("daAddDays(daToday(),-2)") and t['fixReason'] == 'wrong day written'
          and any(h['f'] == 'actual' and h['from'] == pa.evaluate("daAddDays(daToday(),-1)") and h['by'] == 'admin@example.com' for h in t['history']), t.get('history'))
    pa.click(f'.ht-col[data-id="{cid}"] .ht-void'); pa.wait_for_timeout(200); pa.fill('#ht-x-reason', 'entered on the wrong tank'); pa.click('#ht-x-save'); pa.wait_for_timeout(300)
    check('H27 void: kept and struck through, no longer counted', pa.evaluate(f"(t=>t.void && t.voidReason==='entered on the wrong tank' && !t.deleted)(getTX().find(t=>t.id==='{cid}'))") and pa.evaluate("daHtTank('M4').done") == 0
          and 'line-through' in pa.evaluate(f"document.querySelector('.ht-col[data-id=\"{cid}\"]').getAttribute('style')"))
    # ── timeline ──
    pa.evaluate("window._ht.tank=null; show('hatch',true)"); pa.wait_for_timeout(300)
    tl = pa.evaluate("""(()=>{ const rows=[...document.querySelectorAll('#ht-tl tr')].slice(2); const get=n=>rows.find(r=>r.cells[0].textContent===n);
      const cell=(n,d)=>[...get(n).querySelectorAll('.ht-c')].find(c=>c.dataset.d===d);
      return {m2h: cell('M2', daAddDays(daToday(),6))?.textContent, m2blue: cell('M2', daToday())?.style.background, m1start: get('M1').querySelectorAll('.ht-c').length}; })()""")
    check('H28 timeline: H on the planned day, blue while growing to the first collection', tl['m2h'] == 'H' and 'rgb(157, 195, 230)' in (tl['m2blue'] or ''), tl)
    pa.evaluate("let c=daHtCfg(); c.tanks.push({name:'M9',kind:'mate'}); daHtSaveCfg(c); window._ht.tank=null; show('hatch',true)"); pa.wait_for_timeout(300)
    check('H28b an empty tank shows nothing in "days" (no "undefined")', 'undefined' not in pa.inner_text('#ht-plan'))
    pa.evaluate("""(()=>{ const N=Date.now; Date.now=()=>1700000000000; try{ daHtSaveRound('M9',{date:daAddDays(daToday(),-30),females:5,males:2,check:'ok'}); daHtSaveCollect('M9',{date:daAddDays(daToday(),-9),kind:'eggs'}); daHtSaveCollect('M9',{date:daAddDays(daToday(),-3),kind:'fry'}); } finally{ Date.now=N; } _dataVer++; })()""")
    pa.wait_for_timeout(1500)
    ids = [r['id'] for r in sb.tx.values() if (r.get('data') or {}).get('tank') == 'M9' and (r.get('data') or {}).get('type') == 'hatch_collect'] if isinstance(next(iter(sb.tx.values())), dict) else []
    check('H28c two collections saved in the same millisecond reach the cloud as TWO records', len(set(ids)) == 2 and pa.evaluate("daHtTank('M9').status") == 'change', ids)
    # ── scope ──
    c3, pf = new_page(p, sb); login(pf, 'fw@workers.dar-aqua.app', 'work123'); pf.wait_for_function('() => !!window._cloudSyncDone', timeout=10000); pf.wait_for_timeout(300)
    check('H29 a worker of another site (F2) does not get the hatchery even with hatch_input; feed stays his home', not pf.evaluate("canAccessView('hatch-w')") and pf.evaluate("homeView()") == 'feed-sheet')
    c4, pe = new_page(p, sb); login(pe, 'eng@example.com', 'eng123'); pe.wait_for_function('() => !!window._cloudSyncDone', timeout=10000); pe.wait_for_timeout(300)
    pe.evaluate("show('hatch')"); pe.wait_for_timeout(300)
    check('H30 view-only engineer: sees the plan, no record / plan / approve / setup buttons', pe.evaluate("!!document.getElementById('ht-plan')") and not pe.evaluate("!!document.querySelector('.ht-tab[data-t=\"setup\"]')")
          and (pe.click('.ht-row[data-tank="M2"]') or True) and not pe.evaluate("!!document.getElementById('ht-col-open') || !!document.getElementById('ht-plan-open') || !!document.getElementById('ht-approve') || !!document.getElementById('ht-round-open')"))
    pa.evaluate("toggleLang && toggleLang()"); pa.wait_for_timeout(400); pa.evaluate("window._ht.tank=null; show('hatch',true)"); pa.wait_for_timeout(300)
    check('H31 office page in English', 'Collection plan' in pa.inner_text('#content') and 'DUE SOON' in pa.inner_text('#content'))
    pa.evaluate("toggleLang && toggleLang()"); pa.wait_for_timeout(300)
    pa.evaluate("show('dashboard')"); pa.wait_for_timeout(800)
    check('H32 the dashboard\'s "today" lists the hatchery\'s collections and broodstock changes', 'جمعة M1' in pa.inner_text('#da-today') and 'أمهات M1' in pa.inner_text('#da-today'))
    pa.evaluate("show('settings',true)"); pa.wait_for_timeout(200); pa.click('#feat-hatch'); pa.wait_for_timeout(300)
    check('H33 turned off → hidden', not pa.evaluate("canAccessView('hatch')"))
    check('H34 no page errors', not pa._errs and not pw._errs and not pf._errs and not pe._errs, pa._errs + pw._errs + pf._errs + pe._errs)
    for c in (c1, c2, c3, c4): c.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, dt in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(dt)[:300]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
