// Welfare check logic test: node dev/tests/welfare_unit_test.mjs   (needs NODE_PATH with acorn, like the dev tools)
// Runs the REAL functions from index.html (welfare module + the app helpers it reads: free NH₃, DO saturation, cycles,
// sampling periods) in a sandbox on synthetic records. No browser. The screens are checked by e2e_welfare.py.
import fs from 'fs'; import path from 'path'; import url from 'url'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), acorn = require('acorn');
const here = path.dirname(url.fileURLToPath(import.meta.url)), html = fs.readFileSync(path.join(here, '..', '..', 'index.html'), 'utf8');
const js = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/)[1], fn = {}, vars = {};
acorn.parse(js, { ecmaVersion: 2022 }).body.forEach(n => {
  if (n.type === 'FunctionDeclaration') fn[n.id.name] = js.slice(n.start, n.end);
  if (n.type === 'VariableDeclaration' && n.declarations.length === 1 && n.declarations[0].id.name) vars[n.declarations[0].id.name] = js.slice(n.start, n.end); });
const APP = ['daNH3Frac', 'daNH3Num', 'daNH3Calc', 'daNH3SecOf', 'daNH3Index', 'daNH3Pair', 'daClbN', 'daClbDoSat', 'daAddDays', 'daDaysBetween', 'daFcrSafe',
  'daUnitPeriods', 'daPeriodIssue', 'daStageOf', 'daUnitCycles', 'daTxOrder', 'daEsc'];
const VARS = ['DA_SUB_FIELD', 'DA_TX_PHASE', '_nh3Memo'];
const mod = fs.readFileSync(path.join(here, '..', 'modules', 'welfare.js'), 'utf8');
const RES = []; const check = (name, ok, detail) => RES.push([name, !!ok, detail]);

function sandbox(opts = {}) {
  const ctx = { console, Math, JSON, Object, String, Number, parseFloat, parseInt, isNaN, Date, RegExp, Array };
  ctx.window = ctx; ctx._dataVer = 1; ctx.TX = []; ctx.RAW = [];
  ctx.currentUser = opts.user === undefined ? { email: 'a@b' } : opts.user; ctx.currentUserRole = opts.role || 'admin'; ctx.PERMS = opts.perms || [];
  ctx.hasPerm = p => ctx.currentUserRole === 'admin' || ctx.PERMS.includes(p);
  ctx.getTX = () => ctx.TX; ctx.daTxByUnit = () => { const m = {}; ctx.TX.forEach(t => (m[t.unit] = m[t.unit] || []).push(t)); return m; };
  ctx.daRawUnit = u => ctx.RAW.find(r => r.unit === u) || null;
  ctx._txLiveRows = () => ctx.RAW.map(r => Object.assign({}, r)); ctx.daFarms = () => ['F1']; ctx.daFarmName = () => 'Test farm';
  ctx.daTankNo = u => { const m = /S(\d+)T(\d+)/.exec(u) || [0, 0, 0]; return { s: +m[1], t: +m[2], label: u.split('.').pop() }; };
  ctx.daSecOf = u => (/^(.*?\.?S\d+)T\d+$/i.exec(String(u || '')) || [0, ''])[1];
  ctx.daFarmLIM = () => ({ densAlarm: 25, nh3Warn: 0.05, nh3Crit: 0.2 });
  ctx.daFcrStages = () => [{ i: 0, max: 100, exp: 1.2 }, { i: 1, max: 300, exp: 1.4 }, { i: 2, max: 99999, exp: 1.7 }];
  ctx.daStateEnd = (u, d) => { let fish = 0, wt = 0; ctx.TX.filter(t => t.unit === u && t.date <= d && !t.deleted).sort((a, b) => a.date < b.date ? -1 : 1).forEach(t => {
    if (t.type === 'stocking') { fish += t.fishNo; wt = t.avgWt; } if (t.type === 'mortality') fish -= t.count; if (t.type === 'sampling') wt = t.avgWt; }); return { fish, wt }; };
  ctx.daToday = () => '2027-01-20'; ctx.farmFilter = 'F1';
  ctx.VIEWS = {}; ctx.DA_NAV = [{ id: 'reports', items: [] }]; ctx.getPermsList = () => [{ id: 'input_feeding' }, { id: 'input_sampling' }, { id: 'input_wq' }];
  ctx.canAccessView = () => false; ctx.generateAlerts = () => [{ level: 'warning', msg: 'other' }];
  ctx.document = { createElement: () => ({}), head: { appendChild() {} }, querySelector: () => null };
  ctx.updateTX = (id, ch) => { const t = ctx.TX.find(x => x.id === id); Object.assign(t, ch); ctx._dataVer++; };
  ctx.addTX = o => { delete o._skipValidation; ctx.TX.push(o); ctx._dataVer++; return o; };
  vm.createContext(ctx);
  vm.runInContext(VARS.map(v => vars[v]).join('\n') + '\n' + APP.map(n => { if (!fn[n]) throw new Error('missing app function ' + n); return fn[n]; }).join('\n') + '\n' + mod, ctx);
  return ctx;
}
const D = '2027-01-20', U = 'F1.S01T01';
function farmData(c, o = {}) {
  c.RAW.push({ unit: U, farm: 'F1', section: 'F1.S01', volume: 10 });
  c.TX.push({ id: 'st', type: 'stocking', unit: U, date: '2027-01-01', fishNo: 1000, avgWt: 100 });
  for (let i = 0; i < 20; i++) { const d = c.daAddDays('2027-01-01', i); c.TX.push({ id: 'f' + i, type: 'feeding', unit: U, date: d, kg: o.feed !== undefined && i >= 13 ? o.feed : 3 }); }
  c.TX.push({ id: 'm1', type: 'mortality', unit: U, date: '2027-01-10', count: o.dead || 20 });
  c.TX.push({ id: 'sp', type: 'sampling', unit: U, date: D, avgWt: 150 });
  c.TX.push({ id: 'wq', type: 'water_quality', unit: 'F1.S01', scope: 'section', section: 'F1.S01', date: '2027-01-18', temp: 28, ph: o.ph || 7.5, do: o.do || 6.2 });
  c.TX.push({ id: 'wn', type: 'water_quality', unit: 'F1.S01', scope: 'section', section: 'F1.S01', date: '2027-01-19', ammonia: o.tan || 0.5, nitrite: o.no2 || 0.2 });
}
// 1 — pure scores against the paper's bands
{ const c = sandbox();
  check('W1 DO % saturation bands (70–95 → 1, 50–69 → 2, <30 → 4, >95 → 2 in RAS)', [c.daWfScoreDoPct(80), c.daWfScoreDoPct(60), c.daWfScoreDoPct(20), c.daWfScoreDoPct(120)].join() === '1,2,4,2');
  check('W2 temperature / pH / NH₃ / NO₂ / mortality bands', [c.daWfScoreTemp(28), c.daWfScoreTemp(22), c.daWfScoreTemp(35), c.daWfScorePh(7.5), c.daWfScorePh(9.2), c.daWfScoreNH3(0.03), c.daWfScoreNH3(0.2), c.daWfScoreNO2(0.7), c.daWfScoreMort(8), c.daWfScoreMort(30)].join() === '1,2,3,1,3,1,3,2,1,3');
  check('W3 condition factor K = 100·W/L³ and its bands', Math.abs(c.daWfK(150, 20) - 1.875) < 1e-9 && c.daWfScoreK(1.875) === 1 && c.daWfScoreK(1.3) === 2 && c.daWfScoreK(0.9) === 3);
  check('W4 FCR vs expected: ≤5% over → 1, >20% over → 4, below → 1', c.daWfScoreFcr(1.25, 1.2) === 1 && c.daWfScoreFcr(1.5, 1.2) === 4 && c.daWfScoreFcr(1.0, 1.2) === 1);
  const org = c.daWfOrgans([{}, { gills: 2 }, { gills: 4 }, { gills: 2, para: 3 }, null]);
  check('W5 organs: 4 fish examined, gills abnormal in 3 (1 severe), parasites in 1', org.gills.n === 4 && org.gills.ab === 3 && org.gills.sev === 1 && org.para.ab === 1 && Math.abs(org.eye.w - 1) < 1e-9, org.gills); }
// 2 — a healthy tank: all automatic parts filled from the records
{ const c = sandbox(); farmData(c);
  const r = c.daWfAssess(U, { id: 'wf', date: D, fish: [{}, {}, {}, {}, {}], app: 1, len: 20 });
  const keys = r.items.map(i => i.key).sort().join();
  check('W6 healthy tank: every category scored, overall ≥ 80%, no critical alert', r.overall >= 80 && ['health', 'env', 'beh', 'nut'].every(k => r.cats[k] !== null) && !r.alerts.some(a => a.lvl === 'critical'), JSON.stringify(r.cats) + ' ' + JSON.stringify(r.alerts));
  check('W7 indicators taken from the records: DO, temp, pH, NH₃, NO₂, density, mortality, K, FCR', ['do', 'temp', 'ph', 'nh3', 'no2', 'dens', 'mort', 'k', 'fcr'].every(k => keys.includes(k)), keys);
  const nh3 = r.items.find(i => i.key === 'nh3'), dox = r.items.find(i => i.key === 'do');
  check('W8 free NH₃ worked out from TAN with the section\'s pH and temperature of the days before', nh3 && /TAN 0\.5/.test(nh3.val) && nh3.score === 1, nh3);
  check('W9 DO shown as % saturation (6.2 mg/L at 28 °C ≈ 79%)', dox && /\(79% /.test(dox.val), dox && dox.val); }
// 3 — gills in 3 of 5 + parasites + low appetite → alerts naming the weakest point
{ const c = sandbox(); farmData(c, { tan: 3, ph: 8.2 });
  const r = c.daWfAssess(U, { id: 'wf', date: D, fish: [{ gills: 2 }, { gills: 2 }, { gills: 4 }, {}, { para: 2 }], app: 4 });
  const txt = r.alerts.map(a => a.txt).join(' | ');
  check('W10 3 of 5 fish with gill findings → "check this tank" alert with likely causes', r.alerts.some(a => a.key === 'gills' && a.lvl === 'critical' && /3 من 5/.test(a.txt) && /أمونيا/.test(a.cause)), txt);
  check('W11 parasites seen → alert (vet before any treatment)', r.alerts.some(a => a.key === 'para' && /البيطري/.test(a.cause)), txt);
  check('W12 "did not eat" → critical alert; high free NH₃ → critical alert', r.alerts.some(a => a.key === 'app' && a.lvl === 'critical') && r.alerts.some(a => a.key === 'nh3' && a.lvl === 'critical'), txt);
  check('W13a fish are scored by their worst spot: 3 of 5 sick → health under 80%', r.cats.health < 80, r.cats);
  check('W13 the weakest category is named', r.weak && r.cats[r.weak] === Math.min(...Object.values(r.cats).filter(v => v !== null)), r.cats); }
// 4 — no appetite tap → the feed records stand in for it
{ const c = sandbox(); farmData(c, { feed: 1.5 });
  const r = c.daWfAssess(U, { id: 'wf', date: D, fish: [{}, {}, {}, {}, {}] });
  const f = r.items.find(i => i.key === 'feed');
  check('W14 no appetite tap: behaviour from the feed records (feed down 50% → score 3 + alert)', f && f.score === 3 && r.alerts.some(a => a.key === 'feed'), f); }
// 5 — saving: one record per tank and day, not sent to review, edits in place
{ const c = sandbox({ role: 'worker', perms: ['input_sampling', 'welfare_check'] }); farmData(c); c._sp = { date: D };
  c.daWfAllOk(U); const s = c.daWfGet(U, D); s.sel = 2; c.daWfTapKey(U, 'gills'); c.daWfTapKey(U, 'gills'); c.daWfApp(U, 3);
  check('W15 taps: all healthy, then gills on fish 3 twice = severe (4), appetite "less"', s.fish[2].gills === 4 && s.fish[0] && !Object.keys(s.fish[0]).length && s.app === 3, s);
  c.daWfTapKey(U, 'gills'); check('W16 a third tap clears the spot', !s.fish[2].gills); c.daWfTapKey(U, 'gills');
  const n1 = c.daWfSaveAll({ date: D }), rec = c.TX.find(t => t.id === 'wf-' + U + '-' + D);
  check('W17 saved as ONE welfare record, status observation (not in the review queue)', n1 === 1 && rec && rec.type === 'welfare' && rec.status === 'observation' && rec.farm === 'F1' && rec.fish[2].gills === 2, rec);
  c.daWfApp(U, 1); c.daWfSaveAll({ date: D });
  check('W18 saving again edits the same record', c.TX.filter(t => t.type === 'welfare').length === 1 && rec.app === 1);
  check('W19 untouched tanks are not saved', c.daWfSaveAll({ date: D }) === 0); }
// 6 — who sees it
{ const w = sandbox({ role: 'worker', perms: ['input_sampling'] }); const ok = sandbox({ role: 'worker', perms: ['input_sampling', 'welfare_check'] }); const eng = sandbox({ role: 'engineer', perms: ['view_reports'] });
  check('W20 a worker without the tick sees no health column and saves nothing', w.daWfTh() === '' && w.daWfCell(U, D) === '' && w.daWfRowAfter(U, D) === '' && w.daWfSaveAll({ date: D }) === 0);
  check('W21 the ticked worker gets the column and the panel', /صحة/.test(ok.daWfTh()) && /wf-btn/.test(ok.daWfCell(U, D)));
  check('W22 the report: ticked users and users with reports; plain workers not', ok.daWfCanView() && eng.daWfCanView() && !w.daWfCanView());
  const L = ok.getPermsList().map(p => p.id);
  check('W23 the permission "welfare_check" sits right after samples in the users\' permission list', L.join() === 'input_feeding,input_sampling,welfare_check,input_wq', L);
  check('W24 page registered, in the reports menu, access via the permission', typeof ok.VIEWS.welfare === 'function' && ok.DA_NAV[0].items.some(i => i[0] === 'welfare') && ok.canAccessView('welfare') && !w.canAccessView('welfare'));
  const svg = ok.daWfFishSvg(null), at = z => svg.indexOf('data-z="' + z + '"');
  check('W25b skin is the bottom layer: every smaller part is drawn on top of it and has a wider tap edge', ['fins', 'spine', 'oper', 'gills', 'jaw', 'eye'].every(z => at(z) > at('skin')) && ['oper', 'gills', 'jaw', 'eye'].every(z => svg.slice(at(z), svg.indexOf('</g>', at(z))).includes('wf-hit')));
  check('W25 the panel draws the fish with every spot tappable', ['eye', 'skin', 'fins', 'gills', 'oper', 'jaw', 'spine'].every(z => ok.daWfFishSvg(null).includes('data-z="' + z + '"')) && /طفيليات/.test(ok.daWfPanel(U, D))); }
// 7 — report + alerts page
{ const c = sandbox(); farmData(c, { tan: 3, ph: 8.2 }); c.TX.push({ id: 'wf-old', type: 'welfare', unit: U, date: '2027-01-06', fish: [{}, {}, {}, {}, {}], app: 1 });
  c.TX.push({ id: 'wf-new', type: 'welfare', unit: U, date: D, fish: [{ gills: 2 }, { gills: 2 }, { gills: 2 }, {}, {}], app: 3 });
  const rows = c.daWfRows('F1', D);
  check('W26 report row = the latest check, trend over the checks', rows.length === 1 && rows[0].res.date === D && rows[0].trend.length === 2, rows.map(r => r.trend));
  check('W27 printable report lists the tank and its alerts with causes', /F1/.test(c.daWfPrintHTML('F1', D)) && /أسباب محتملة/.test(c.daWfPrintHTML('F1', D)));
  const A = c.generateAlerts();
  check('W28 checks of the last 14 days add their alerts to the alerts page (others kept)', A.some(a => a.type === 'welfare' && /🩺/.test(a.msg)) && A.some(a => a.msg === 'other'), A.length);
  check('W29 report page renders', /wf-t/.test(c.renderWelfare())); }
for (const [n, ok, d] of RES) console.log((ok ? '✅ ' : '❌ ') + n + (ok ? '' : '  → ' + JSON.stringify(d)).slice(0, 400));
const f = RES.filter(r => !r[1]).length; console.log(`\n${RES.length - f}/${RES.length} passed`); process.exit(f ? 1 : 0);
