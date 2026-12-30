# Fish welfare / health check inside the weekly samples sheet: only users given "welfare_check" see it; taps on a fish
# drawing, appetite, save with the sheet → one 'welfare' record; report page + print; English layer for workers.
import os, re; os.environ['E2E_PORT'] = '8960'   # own port (8851 is e2e_sitedata's)
from harness import *
AR = re.compile(r'[\u0600-\u06FF]+')
# a point inside each zone of the fish drawing (SVG units), and the zone a finger there must hit
ZONES = {'eye': (78, 68), 'jaw': (36, 80), 'gills': (112, 80), 'oper': (144, 80), 'spine': (220, 80), 'skin': (230, 104), 'fins': (312, 80), 'fins2': (180, 32), 'fins3': (172, 132)}
def zone_xy(pg, U, x, y): return pg.evaluate(f"""(() => {{ const s=document.querySelector('.wf-panel[data-u="{U}"] svg'); s.scrollIntoView({{block:'center'}});
    const p=s.createSVGPoint(); p.x={x}; p.y={y}; const q=p.matrixTransform(s.getScreenCTM()); return [q.x, q.y]; }})()""")
def zone_at(pg, xy): return pg.evaluate("([x,y]) => { const e=document.elementFromPoint(x,y); const g=e&&e.closest('[data-z]'); return g?g.dataset.z:null; }", xy)
def tap_zone(pg, U, z): xy = zone_xy(pg, U, *ZONES[z]); pg.mouse.click(*xy); pg.wait_for_timeout(100)
def arabic_in(pg, sel): return AR.findall(pg.evaluate("(s => { const e=document.querySelector(s); if(!e) return ''; let t=''; const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT); let n; while((n=w.nextNode())) t+=' '+n.nodeValue; return t; })", sel))
with sync_playwright() as p:
    BROWSER = p.chromium.launch(); harness_browser[0] = BROWSER
    sb = MockSB()
    sb.add_user('sam@workers.dar-aqua.app', 'work123', role='worker', perms=['input_feeding', 'input_sampling'])
    sb.add_user('wel@workers.dar-aqua.app', 'work123', role='worker', perms=['input_feeding', 'input_sampling', 'welfare_check'])
    sb.add_user('admin@example.com', 'admin123', role='admin', uid='u-admin')
    ctx, pg = new_page(p, sb); pg.set_viewport_size({'width': 390, 'height': 844})
    try:   # a crash still prints the checks done so far, plus the error
        # 1 — a worker without the tick: the sheet as before, no health column
        login(pg, 'sam@workers.dar-aqua.app', 'work123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
        pg.click('#da-wbar button[data-v="tx-sampling"]'); pg.wait_for_timeout(400); pg.evaluate("window._sp.farm='F1'; show('tx-sampling',true)"); pg.wait_for_timeout(400)
        check('H1 worker without the permission: no health column, no panel', pg.evaluate("document.querySelectorAll('.wf-btn,.wf-row').length") == 0 and pg.evaluate("document.querySelectorAll('.sp-t tbody tr[data-u]').length") >= 1)
        check('H2 and no welfare report for him', not pg.evaluate("canAccessView('welfare')"))
        pg.evaluate("doLogout(true)"); pg.wait_for_timeout(500)
        # 2 — the ticked worker fills it while weighing
        login(pg, 'wel@workers.dar-aqua.app', 'work123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
        pg.click('#da-wbar button[data-v="tx-sampling"]'); pg.wait_for_timeout(400); pg.evaluate("window._sp.farm='F1'; show('tx-sampling',true)"); pg.wait_for_timeout(400)
        U = pg.evaluate("document.querySelector('.sp-t tbody tr[data-u]').dataset.u")   # ids hold a dot → select them as [id="…"]
        check('H3 ticked worker: a 🩺 button on every tank row', pg.evaluate("document.querySelectorAll('.wf-btn').length") == pg.evaluate("document.querySelectorAll('.sp-t tbody tr[data-u]').length"))
        pg.click(f'.wf-btn[data-u="{U}"]'); pg.wait_for_timeout(150)
        check('H4 tapping it opens the fish drawing under the tank (5 fish, every spot, parasites, appetite)', pg.evaluate(f"!!document.querySelector('.wf-panel[data-u=\"{U}\"] svg [data-z=\"gills\"]')") and pg.evaluate("document.querySelectorAll('.wf-fish').length") == 5 and pg.evaluate("document.querySelectorAll('.wf-app').length") == 3)
        pg.click(f'.wf-allok[data-u="{U}"]'); pg.wait_for_timeout(100)
        pg.click(f'.wf-fish[data-u="{U}"][data-i="2"]'); pg.wait_for_timeout(100)
        hits = {z: zone_at(pg, zone_xy(pg, U, *ZONES[z])) for z in ZONES}
        check('H4b on a phone a finger on each part of the fish hits that part (gills, gill cover, eye, jaw, spine, skin, fins)', all(hits[z] == z.rstrip('23') for z in hits), hits)
        tap_zone(pg, U, 'gills'); tap_zone(pg, U, 'gills')
        check('H5 two taps on the gills = severe (red)', pg.evaluate(f"document.querySelector('.wf-panel[data-u=\"{U}\"] [data-z=\"gills\"]').classList.contains('wf-s3')"))
        pg.click(f'.wf-app[data-u="{U}"][data-v="3"]'); pg.wait_for_timeout(80)
        check('H6 the row button shows 1 fish with a finding', '⚠️ 1' in pg.inner_text(f'.wf-btn[data-u="{U}"]'))
        check('H7 the tab is marked unsaved after taps', pg.evaluate("!!(window._daActiveTab && window._daActiveTab.dirty)"))
        check('H7b the weight box is on the page next to the open panel', pg.evaluate(f"!!document.querySelector('[id=\"sp-wt-{U}\"]')"))
        pg.fill(f'[id="sp-wt-{U}"]', '280'); pg.on('dialog', lambda d: d.accept()); pg.click('#sp-save'); pg.wait_for_timeout(800)
        r = pg.evaluate(f"getTX().find(t=>t.id==='wf-{U}-'+daToday())")
        check('H8 saved with the sheet: one welfare record, not waiting for review', r and r['type'] == 'welfare' and r['status'] == 'observation' and r['fish'][2]['gills'] == 4 and r['app'] == 3, r)
        check('H9 the sample itself saved as before', pg.evaluate(f"!!getTX().find(t=>t.id==='sp-{U}-'+daToday())"))
        check('H10 the row shows the tank\'s welfare % after saving', pg.evaluate(f"!!document.querySelector('.sp-t tr[data-u=\"{U}\"] .wf-pct')"))
        # English for workers
        pg.evaluate("localStorage.setItem('da_lang','en')"); pg.reload(); pg.wait_for_timeout(600); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
        pg.evaluate("show('tx-sampling',true)"); pg.wait_for_timeout(300); pg.evaluate("window._sp.farm='F1'; show('tx-sampling',true)"); pg.wait_for_timeout(300)
        pg.click(f'.wf-btn[data-u="{U}"]'); pg.wait_for_timeout(200)
        check('H11 the panel is in English for an English worker', not arabic_in(pg, f'.wf-panel[data-u="{U}"]'), arabic_in(pg, f'.wf-panel[data-u="{U}"]')[:10])
        pg.evaluate("localStorage.setItem('da_lang','ar')"); pg.evaluate("doLogout(true)"); pg.wait_for_timeout(500)
        # 3 — admin: the tick in the users page, the report, print
        pg.set_viewport_size({'width': 1280, 'height': 900})
        login(pg, 'admin@example.com', 'admin123'); pg.wait_for_function('() => !!window._cloudSyncDone', timeout=10000)
        pg.evaluate("show('user-management')"); pg.wait_for_timeout(500)
        check('H12 users page: "فحص صحة السمك" is a permission you tick per user', pg.evaluate("!!document.getElementById('perm-welfare_check')") and 'فحص صحة السمك' in content(pg))
        check('H13 the new user form does not tick it by default', not pg.evaluate("document.getElementById('perm-welfare_check').checked"))
        pg.evaluate("show('welfare')"); pg.wait_for_timeout(500)
        check('H14 report: the tank with its %, categories and alert', pg.evaluate(f"!!document.querySelector('.wf-t tr[data-u=\"{U}\"]')") and '%' in content(pg))
        pg.click(f'.wf-t tr[data-u="{U}"]'); pg.wait_for_timeout(300)
        check('H15 tapping the tank shows its indicators and possible causes', pg.evaluate("!!document.querySelector('.wf-detail')") and 'السمك المفحوص' in content(pg))
        check('H16 the menu has the report under reports', pg.evaluate("DA_NAV.find(g=>g.id==='reports').items.some(i=>i[0]==='welfare')"))
        pg.evaluate("window.print=()=>{}"); pg.click('#wf-print'); pg.wait_for_timeout(500)
        check('H17 print builds the A4 report', 'تقرير صحة ورفاهية السمك' in pg.evaluate("(document.getElementById('wf-frame')||{contentDocument:{body:{innerText:''}}}).contentDocument.body.innerText"))
        check('H18 no page errors', not pg._errs, pg._errs)
    except Exception as ex:
        check('H99 the suite ran to the end', False, repr(ex)[:600])
    ctx.close()
    fails = [r for r in RESULTS if not r[1]]
    for nm, ok, dt in RESULTS: print(('✅ ' if ok else '❌ ') + nm + ('' if ok else f'  → {str(dt)[:300]}'))
    print(f'\n{len(RESULTS)-len(fails)}/{len(RESULTS)} passed')
