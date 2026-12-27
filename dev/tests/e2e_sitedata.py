# A user limited to a site ("📍 the site" = farm:F1) sees ONLY that site's tanks and records on every page, and saving /
# editing / deleting / syncing on that phone never drops another site's records. Synthetic data only (public repo).
import os, re; os.environ['E2E_PORT'] = '8851'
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
      addTX({id:'zz-none', type:'note', date:y, text:'no farm', _skipValidation:true}); })()""")
    pa.wait_for_timeout(1500)
    check('S1 admin: no limit, every site’s records', pa.evaluate("daScopeFarms()") is None and pa.evaluate("getTX().filter(t=>/^zz-/.test(t.id)).length") == 7)
    sb.add_user('wk1@workers.dar-aqua.app', 'pw12345', role='worker', perms=allp + ['farm:F1'])
    sb.add_user('en1@example.com', 'pw12345', role='engineer', perms=allp + ['farm:F1'])
    for em in ['wk1@workers.dar-aqua.app', 'en1@example.com']:
        c, pg = new_page(p, sb); login(pg, em, 'pw12345'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000); pg.wait_for_timeout(1200)
        who = em.split('@')[0]
        check(f'S2 {who}: records of F1 + those without a site only (farm, else the unit’s prefix)',
              sorted(pg.evaluate("getTX().filter(t=>/^zz-/.test(t.id)).map(t=>t.id)")) == ['zz-f1-feed', 'zz-none']
              and pg.evaluate("_getTXPreSc().filter(t=>/^zz-f2/.test(t.id)).length") == 5)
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
    # saving on a limited phone keeps the other site's records
    c, pg = new_page(p, sb); login(pg, 'wk1@workers.dar-aqua.app', 'pw12345'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000); pg.wait_for_timeout(1000)
    f2 = "_getTXPreSc().filter(t=>/^zz-f2/.test(t.id)).length"
    pg.evaluate("addTX({id:'zz-f1-new', type:'feeding', unit:'F1.S01T02', farm:'F1', date:daToday(), feed:4, status:'ok', _skipValidation:true})")
    check('S5 add on a filtered list: saved, other site untouched', pg.evaluate("!!_getTXPreSc().find(t=>t.id==='zz-f1-new')") and pg.evaluate(f2) == 5)
    pg.evaluate("updateTX('zz-f1-new', {feed:5})")
    check('S6 edit: saved with its history, other site untouched', pg.evaluate("_getTXPreSc().find(t=>t.id==='zz-f1-new').feed") == 5 and pg.evaluate(f2) == 5)
    pg.evaluate("saveTX(getTX().filter(t=>t.id!=='zz-f1-new'))")
    check('S7 removing from a filtered list removes that record only', pg.evaluate("!_getTXPreSc().find(t=>t.id==='zz-f1-new')") and pg.evaluate(f2) == 5)
    pg.evaluate("daMergeRows([{data:{id:'zz-f2-cloud', type:'feeding', unit:'F2.S01T02', farm:'F2', date:daToday(), feed:3, ts:new Date().toISOString()}}, {data:{id:'zz-f2-feed', deleted:true}}])")
    check('S8 cloud merge on a limited phone: other site’s new record kept, deleted one removed', pg.evaluate("!!_getTXPreSc().find(t=>t.id==='zz-f2-cloud') && !_getTXPreSc().find(t=>t.id==='zz-f2-feed')"))
    check('S8b … and still hidden from the worker', pg.evaluate("!getTX().find(t=>t.id==='zz-f2-cloud')"))
    check('S8c a tank named without a site prefix ("N2") belongs to the farm it was added to', pg.evaluate("daUnitFarmOf('F1.S01T01')") == 'F1' and pg.evaluate("daRecFarm({unit:'Q7'})") == '' and pg.evaluate("daScopeTX([{id:'a',unit:'Q7'},{id:'b',unit:'F2.S01T01'}]).map(t=>t.id).join()") == 'a')
    pg.evaluate("doLogout(true)"); pg.wait_for_timeout(500)
    check('S9 after sign-out the limit is gone (no stale scope)', pg.evaluate("daScopeFarms()") is None)
    c.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, dt in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(dt)[:300]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
