# A user limited to a site ("📍 the site" = farm:F1) sees ONLY that site's tanks and records on every page, and saving /
# editing / deleting / syncing on that phone never drops another site's records. Synthetic data only (public repo).
import os, re, json; os.environ['E2E_PORT'] = '8851'
from harness import *
with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB(); sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    ca, pa = new_page(p, sb); login(pa, 'admin@example.com', 'admin123'); pa.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
    allp = pa.evaluate("getPermsList().map(x=>x.id).filter(x=>String(x).indexOf('farm:')!==0)")
    pa.evaluate("""(()=>{ const d=daToday(), y=daAddDays(d,-1);
      addTX({id:'zz-f2-feed', type:'feeding', unit:'F2.S01T01', farm:'F2', date:y, feed:12.5, status:'ok', _skipValidation:true});
      addTX({id:'zz-f2-mort', type:'mortality', unit:'F2.S01T01', date:y, dead:3, status:'ok', _skipValidation:true});
      addTX({id:'zz-f2-samp', type:'sampling', unit:'F2.S01T01', farm:'F2', date:y, avgWeight:55, count:30, status:'ok', _skipValidation:true});
      addTX({id:'zz-f2-wq', type:'water_quality', unit:'F2.S01', farm:'F2', scope:'section', date:y, temp:27, ph:7.4, do:6, status:'ok', _skipValidation:true});
      addTX({id:'zz-f2-rev', type:'mortality', unit:'F2.S01T01', farm:'F2', date:d, dead:2, status:'pending', _skipValidation:true});
      addTX({id:'zz-f1-feed', type:'feeding', unit:'F1.S01T01', farm:'F1', date:y, feed:9, status:'ok', _skipValidation:true});
      addTX({id:'zz-f1-wq', type:'water_quality', unit:'F1.S01', farm:'F1', scope:'section', date:y, temp:27, ph:7.3, do:6, status:'ok', _skipValidation:true});
      addTX({id:'zz-f1-s2', type:'feeding', unit:'F1.S02T01', farm:'F1', date:y, feed:7, status:'ok', _skipValidation:true});
      addTX({id:'zz-none', type:'note', date:y, text:'no farm', _skipValidation:true}); })()""")
    pa.wait_for_timeout(1500)
    check('S1 admin: no limit, every site’s records', pa.evaluate("daScopeFarms()") is None and pa.evaluate("getTX().filter(t=>/^zz-/.test(t.id)).length") == 9)
    sb.add_user('wk1@workers.dar-aqua.app', 'pw12345', role='worker', perms=allp + ['farm:F1'])
    sb.add_user('en1@example.com', 'pw12345', role='engineer', perms=allp + ['farm:F1'])
    for em in ['wk1@workers.dar-aqua.app', 'en1@example.com']:
        c, pg = new_page(p, sb); login(pg, em, 'pw12345'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000); pg.wait_for_timeout(1200)
        who = em.split('@')[0]
        check(f'S2 {who}: records of F1 + those without a site only (farm, else the unit’s prefix)',
              sorted(pg.evaluate("getTX().filter(t=>/^zz-/.test(t.id)).map(t=>t.id)")) == ['zz-f1-feed', 'zz-f1-s2', 'zz-f1-wq', 'zz-none']
              and pg.evaluate("_getTXPreSdl().filter(t=>/^zz-f2/.test(t.id)).length") == 5)
        check(f'S3 {who}: tank lists show F1 tanks only', all(u.startswith('F1.') for u in pg.evaluate("allUnitNames()")) and all(r['farm'] == 'F1' for r in pg.evaluate("_txLiveRows().map(r=>({farm:r.farm}))")))
        views = pg.evaluate("Object.keys(VIEWS).filter(v=>{ try{ return canAccessView(v); }catch(e){ return false; } })")
        n0 = pg.evaluate("RAW.length"); f2raw = pg.evaluate("RAW.filter(r=>r.farm==='F2').length")
        leaks = {}
        for v in views:
            pg.evaluate(f"show('{v}', true)"); pg.wait_for_timeout(200)
            html = pg.evaluate("document.getElementById('content').innerHTML"); txt = pg.inner_text('#content')
            hits = sorted(set(re.findall(r'F2\.S\d+(?:T\d+)?', html)))
            if hits or re.search(r'\bF2\b', txt): leaks[v] = hits or [txt[max(0, txt.find('F2') - 30):txt.find('F2') + 30]]
        check(f'S4 {who}: no page out of {len(views)} shows F2 (tanks, records, farms card)', len(views) > 40 and not leaks, leaks)
        check(f'S4b {who}: the RAW / registry swap is undone after the page', pg.evaluate("RAW.length") == n0 and pg.evaluate("RAW.filter(r=>r.farm==='F2').length") == f2raw >= 1
              and 'regFn' not in pg.evaluate("String(getFarmsRegistry)"), (n0, f2raw, pg.evaluate("RAW.length")))
        c.close()
    # ── tanks inside a site (owner 2026-12-28) ──
    pa.evaluate("show('user-management')"); pa.wait_for_timeout(600)
    check('T1 user management: a "🎯 التانكات" box lists each site\u2019s sections and tanks', pa.evaluate("!!document.querySelector('.um-tanks [id=\"perm-sec:F1.S01\"]') && !!document.querySelector('.um-tanks [id=\"perm-tank:F1.S02T01\"]') && !!document.querySelector('.um-tanks [id=\"perm-tank:F2.S01T01\"]')"))
    pa.click('details.um-tk-farm[data-f="F1"] summary'); pa.check('[id="perm-sec:F1.S01"]')
    check('T2 a whole section covers its tanks (ticked + locked) and ticks its site', pa.evaluate("['F1.S01T01','F1.S01T02','F1.S01T03'].every(u=>{ const x=document.getElementById('perm-tank:'+u); return x.checked && x.disabled; }) && document.getElementById('perm-farm:F1').checked"))
    rp = pa.evaluate("readPerms('perm-')")
    check('T3 saved perms: the section (not its tanks) + the site', 'sec:F1.S01' in rp and 'farm:F1' in rp and not any(x.startswith('tank:F1.S01') for x in rp), rp)
    pa.uncheck('[id="perm-sec:F1.S01"]'); pa.uncheck('[id="perm-farm:F1"]')
    pa.fill('#um-name', 'Tanky'); pa.fill('#um-email', 'tanky'); pa.fill('#um-pass', 'farm2026'); pa.check('#perm-input_feeding'); pa.check('#perm-view_dashboard')
    pa.check('[id="perm-tank:F1.S01T02"]'); pa.click('#um-add-btn'); pa.wait_for_timeout(900)
    prof = [u for u in sb.profiles.values() if u.get('email') == 'tanky@workers.dar-aqua.app']
    check('T4 one tank ticked → saved as that tank + its site', prof and 'tank:F1.S01T02' in prof[0]['perms'] and 'farm:F1' in prof[0]['perms'], prof[:1])
    pa.evaluate("show('user-management')"); pa.wait_for_timeout(900)
    badges = pa.evaluate("[...document.querySelectorAll('.um-site')].map(b=>b.textContent)")
    check('T5 the users list shows the tank limit', any('🎯' in b and '1 تانك' in b for b in badges), badges)
    pa.evaluate("_umEditId = _umProfiles.find(x=>x.email==='tanky@workers.dar-aqua.app').id; adminLoadUsers()"); pa.wait_for_timeout(700)
    check('T6 editing the user shows the tank ticked (its site box open)', pg_ok := pa.evaluate("(() => { const x = document.getElementById('eperm-tank:F1.S01T02'); return !!x && x.checked && x.closest('details').open; })()"))
    c, pg = new_page(p, sb); login(pg, 'tanky@workers.dar-aqua.app', 'farm2026'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000); pg.wait_for_timeout(1200)
    check('T7 the worker\u2019s tanks = the ticked tank only', pg.evaluate("allUnitNames()") == ['F1.S01T02'] and pg.evaluate("_txLiveRows().map(r=>r.unit)") == ['F1.S01T02'], pg.evaluate("allUnitNames()"))
    check('T8 records: the section\u2019s reading shows (its tank is there), other tanks\u2019 records do not', sorted(pg.evaluate("getTX().filter(t=>/^zz-/.test(t.id)).map(t=>t.id)")) == ['zz-f1-wq', 'zz-none'])
    pg.evaluate("show('feed-sheet', true)"); pg.wait_for_timeout(500)
    fsr = pg.evaluate("(window._fs && window._fs.rows || []).map(r=>r.unit)")
    check('T9 the feed sheet has that tank only', fsr == ['F1.S01T02'], [fsr, pg.evaluate("[_idxMemo.v, _dataVer, getTX().length, _getTXPreSdl().length, daScopeActive(), window._daScopeOff, Object.keys(daTxByUnit()), daFsRows('F1', daToday()).map(r=>r.unit), getTX().filter(t=>t.unit&&t.unit.indexOf('F1.S01T01')==0).map(t=>t.id+':'+t.farm)]")])
    leaks = {}
    for v in pg.evaluate("Object.keys(VIEWS).filter(v=>{ try{ return canAccessView(v); }catch(e){ return false; } })"):
        pg.evaluate(f"show('{v}', true)"); pg.wait_for_timeout(150)
        hits = sorted(set(re.findall(r'F2\.S\d+(?:T\d+)?|F1\.S01T0[13]|F1\.S02(?:T\d+)?', pg.evaluate("document.getElementById('content').innerHTML"))))
        if hits: leaks[v] = hits
    check('T10 no page shows another tank of the site', not leaks, leaks)
    pg.evaluate("addTX({id:'zz-t-new', type:'feeding', unit:'F1.S01T02', farm:'F1', date:daToday(), feed:2, status:'ok', _skipValidation:true})")
    check('T11 saving on that phone keeps the other tanks\u2019 records', pg.evaluate("['zz-f1-feed','zz-f1-s2','zz-t-new'].every(i=>_getTXPreSdl().some(t=>t.id===i))"))
    c.close()
    sb.add_user('sec2@workers.dar-aqua.app', 'pw12345', role='worker', perms=allp + ['farm:F1', 'sec:F1.S02'])
    c, pg = new_page(p, sb); login(pg, 'sec2@workers.dar-aqua.app', 'pw12345'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000); pg.wait_for_timeout(1000)
    check('T12 a whole section: all its tanks, nothing else', sorted(pg.evaluate("allUnitNames()")) == ['F1.S02T01', 'F1.S02T02'] and sorted(pg.evaluate("getTX().filter(t=>/^zz-/.test(t.id)).map(t=>t.id)")) == ['zz-f1-s2', 'zz-none'])
    c.close()
    # saving on a limited phone keeps the other site's records
    c, pg = new_page(p, sb); login(pg, 'wk1@workers.dar-aqua.app', 'pw12345'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000); pg.wait_for_timeout(1000)
    f2 = "_getTXPreSdl().filter(t=>/^zz-f2/.test(t.id)).length"
    pg.evaluate("addTX({id:'zz-f1-new', type:'feeding', unit:'F1.S01T02', farm:'F1', date:daToday(), feed:4, status:'ok', _skipValidation:true})")
    check('S5 add on a filtered list: saved, other site untouched', pg.evaluate("!!_getTXPreSdl().find(t=>t.id==='zz-f1-new')") and pg.evaluate(f2) == 5)
    pg.evaluate("updateTX('zz-f1-new', {feed:5})")
    check('S6 edit: saved with its history, other site untouched', pg.evaluate("_getTXPreSdl().find(t=>t.id==='zz-f1-new').feed") == 5 and pg.evaluate(f2) == 5)
    pg.evaluate("saveTX(getTX().filter(t=>t.id!=='zz-f1-new'))")
    check('S7 removing from a filtered list removes that record only', pg.evaluate("!_getTXPreSdl().find(t=>t.id==='zz-f1-new')") and pg.evaluate(f2) == 5)
    pg.evaluate("daMergeRows([{data:{id:'zz-f2-cloud', type:'feeding', unit:'F2.S01T02', farm:'F2', date:daToday(), feed:3, ts:new Date().toISOString()}}, {data:{id:'zz-f2-feed', deleted:true}}])")
    check('S8 cloud merge on a limited phone: other site’s new record kept, deleted one removed', pg.evaluate("!!_getTXPreSdl().find(t=>t.id==='zz-f2-cloud') && !_getTXPreSdl().find(t=>t.id==='zz-f2-feed')"))
    check('S8b … and still hidden from the worker', pg.evaluate("!getTX().find(t=>t.id==='zz-f2-cloud')"))
    check('S8c a tank named without a site prefix ("N2") belongs to the farm it was added to', pg.evaluate("daUnitFarmOf('F1.S01T01')") == 'F1' and pg.evaluate("daRecFarm({unit:'Q7'})") == '' and pg.evaluate("daScopeTX([{id:'a',unit:'Q7'},{id:'b',unit:'F2.S01T01'}]).map(t=>t.id).join()") == 'a')
    pg.evaluate("doLogout(true)"); pg.wait_for_timeout(500)
    check('S9 after sign-out the limit is gone (no stale scope)', pg.evaluate("daScopeFarms()") is None)
    c.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, dt in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(dt)[:300]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
