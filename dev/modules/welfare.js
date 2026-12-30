// ══════════════════════════════════════════════════════════
//  TILAPIA WELFARE / HEALTH CHECK — inside the weekly samples sheet (owner, 2026-12-30)
// ══════════════════════════════════════════════════════════
// Workers are few, so the check rides on the weekly weighing: while the sample is in hand, up to 5 fish per tank get one
// tap "all healthy", or a tap on the spot on a fish drawing (eye, skin, fins, gills, operculum, jaw / mouth, spine) plus
// a "parasites" chip. 1 tap = mild, 2 taps = severe, 3rd tap clears. One tap for how the tank ate this week, optional
// mean length (→ condition factor K) and one optional photo. Only users given the permission "welfare_check" (ticked per
// user in Users → permissions; the admin always) see and fill it. Saved with the sheet's own 💾 as ONE record per tank and
// day: type 'welfare', id wf-<unit>-<date>, status 'observation' (not sent to the review queue).
// Everything else is computed from the app's own records: water (DO as % saturation, temperature, pH, free NH₃, NO₂ —
// worst of the 7 days up to the check), density vs the farm's limit, cycle mortality %, FCR of the last sampling period
// vs the expected FCR of its stage, feed trend when appetite was not tapped.
// Indicators and score bands follow Pedrazzani et al. 2020 (Front. Vet. Sci. 7:606388, tilapia on-farm welfare protocol):
// 1 = desired … 3 or 4 = worst. The paper gives no overall index, so the % here is OUR aggregation: each indicator →
// (max − score) / (max − 1), category % = mean of its indicators, overall = mean of the categories present. The fish part
// of "health" = mean over the examined fish of each fish's WORST spot (organ rows are shown, not averaged).
// Adapted for RAS (stated in the report): DO above 95 % saturation is scored 2, not 4 (pure-oxygen systems run above it).
var DA_WF_ORG = [   // key, Arabic label, max score (paper's levels)
  ['eye', 'عين', 4], ['skin', 'جلد', 4], ['fins', 'زعانف', 4], ['gills', 'خياشيم', 4], ['oper', 'غطاء خيشومي', 4],
  ['jaw', 'فك/فم', 3], ['spine', 'عمود فقري', 3], ['para', 'طفيليات', 3]];
var DA_WF_CAUSE = {
  eye:'ستربتوكوكس (جحوظ أو عتامة)، غازات زيادة في المية، إصابة من المسك',
  skin:'المسك والنقل، طفيليات خارجية، بكتيريا (إيروموناس / كولمناريس)، مية مش نضيفة',
  fins:'عض من الكثافة العالية، كولمناريس، احتكاك بالتانك أو الشبك',
  gills:'أمونيا أو نيتريت عالي، أكسجين قليل، طفيليات خياشيم، مواد عالقة كتير',
  oper:'عيوب من التفريخ، نقص فيتامين C، إصابة',
  jaw:'عيوب من التفريخ أو الوراثة، نقص فيتامينات / معادن، اصطدام بالتانك',
  spine:'وراثة، نقص فيتامين C أو فوسفور، صدمة كهربا أو حرارة في الصغر',
  para:'ترايكودينا، مونوجينيا (ديداكتيلوجيرس)، ليرنيا — اعرض عينة على البيطري قبل أي علاج'};
var DA_WF_CAT = {health:'الصحة', env:'البيئة', beh:'السلوك', nut:'التغذية'};
var DA_WF_APP = {1:'أكل كويس', 3:'أقل', 4:'ماأكلش'};
var DA_WF_N = 5;

// ── who ──
function daWfCan(){ try{ return !!currentUser && (currentUserRole === 'admin' || hasPerm('welfare_check')); }catch(e){ return false; } }
function daWfCanView(){ try{ return daWfCan() || (!!currentUser && hasPerm('view_reports')); }catch(e){ return false; } }

// ── records ──
function daWfRec(unit, date){ return (daTxByUnit()[unit] || []).filter(function(t){ return t.type === 'welfare' && t.date === date && !t.deleted; })[0] || null; }
function daWfList(unit, upTo){ return (daTxByUnit()[unit] || []).filter(function(t){ return t.type === 'welfare' && !t.deleted && (!upTo || t.date <= upTo); })
  .sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); }
function daWfFarmOf(unit){ var r = typeof daRawUnit === 'function' ? daRawUnit(unit) : null; return (r && r.farm) || String(unit).split('.')[0]; }

// ── the 1–4 scores (pure) ──
function daWfBand(v, bands){ for(var i = 0; i < bands.length; i++) if(bands[i](v)) return i + 1; return bands.length + 1; }
function daWfScoreDoPct(p){ if(p > 95) return 2; return p >= 70 ? 1 : p >= 50 ? 2 : p >= 30 ? 3 : 4; }
function daWfScoreTemp(t){ return t >= 25 && t <= 32 ? 1 : t >= 20 && t < 25 ? 2 : t > 32 && t < 38 ? 3 : 4; }
function daWfScorePh(p){ return p >= 6 && p <= 8.5 ? 1 : (p > 5.5 && p < 6) || (p > 8.5 && p < 8.9) ? 2 : p >= 8.9 && p < 10 ? 3 : 4; }
function daWfScoreNH3(x){ return x <= 0.05 ? 1 : x < 0.1 ? 2 : 3; }
function daWfScoreNO2(x){ return x <= 0.5 ? 1 : x < 1 ? 2 : 3; }
function daWfScoreDens(d, lim){ if(!(lim > 0)) return null; var r = d / lim; return r <= 1.1 ? 1 : r <= 1.2 ? 2 : 3; }
function daWfScoreMort(p){ return p <= 10 ? 1 : p <= 25 ? 2 : p <= 50 ? 3 : 4; }
function daWfScoreK(k){ return k >= 1.55 && k <= 1.95 ? 1 : (k >= 1.05 && k < 1.55) || (k > 1.95 && k <= 2.35) ? 2 : 3; }
function daWfScoreFcr(fcr, exp){ if(!(fcr > 0) || !(exp > 0)) return null; var over = (fcr - exp) / exp * 100; return over <= 5 ? 1 : over <= 10 ? 2 : over <= 20 ? 3 : 4; }
function daWfScoreFeedDrop(p){ return p >= 30 ? 3 : p >= 15 ? 2 : 1; }
function daWfK(wt, len){ wt = +wt; len = +len; return wt > 0 && len > 0 ? 100 * wt / (len * len * len) : null; }
function daWfNorm(score, max){ return max > 1 ? (max - score) / (max - 1) : 1; }
// fish findings → per organ: how many fish examined, how many abnormal, how many severe, mean normalised welfare
function daWfOrgans(fish){
  var ex = (fish || []).filter(function(f){ return f && typeof f === 'object'; }), out = {};
  DA_WF_ORG.forEach(function(o){ var k = o[0], mx = o[2], ab = 0, sev = 0, sum = 0;
    ex.forEach(function(f){ var s = +f[k] || 1; if(s > mx) s = mx; if(s >= 2) ab++; if(s >= mx) sev++; sum += daWfNorm(s, mx); });
    out[k] = {n:ex.length, ab:ab, sev:sev, w:ex.length ? sum / ex.length : null}; });
  return out;
}
function daWfMean(a){ a = a.filter(function(x){ return x !== null && x !== undefined && !isNaN(x); }); return a.length ? a.reduce(function(s, x){ return s + x; }, 0) / a.length : null; }
function daWfLevel(p){ return p === null ? '' : p >= 80 ? 'good' : p >= 60 ? 'fair' : 'poor'; }
function daWfColor(p){ var l = daWfLevel(p); return l === 'good' ? '#15803d' : l === 'fair' ? '#b45309' : l === 'poor' ? '#b91c1c' : '#64748b'; }

// ── automatic inputs from the app's records ──
var _daWfWqMemo = {v:-1, n:-1, m:{}};
function daWfWqIndex(){   // section → water_quality records (section-level and tank-level)
  var tx = getTX(); if(_daWfWqMemo.v === _dataVer && _daWfWqMemo.n === tx.length) return _daWfWqMemo.m;
  var m = {}; tx.forEach(function(t){ if(t.deleted || t.type !== 'water_quality' || !t.date) return; var s = daNH3SecOf(t); if(s) (m[s] = m[s] || []).push(t); });
  _daWfWqMemo = {v:_dataVer, n:tx.length, m:m}; return m;
}
function daWfNum(v){ if(v === null || v === undefined || v === '') return null; var x = parseFloat(String(v).replace(',', '.')); return isNaN(x) ? null : x; }
function daWfWater(unit, date){   // worst value of each reading over the 7 days up to the check
  var sec = daNH3SecOf({unit:unit}), from = daAddDays(date, -6), o = {}, keep = function(k, score, val, d, extra){ if(score === null) return; if(!o[k] || score > o[k].score || (score === o[k].score && d > o[k].date)) o[k] = Object.assign({score:score, val:val, date:d}, extra || {}); };
  (daWfWqIndex()[sec] || []).forEach(function(t){ if(t.date < from || t.date > date) return;
    var tp = daWfNum(t.temp), ph = daWfNum(t.ph), dox = daWfNum(t['do']), tan = daWfNum(t.ammonia), no2 = daWfNum(t.nitrite);
    if(tp !== null) keep('temp', daWfScoreTemp(tp), tp, t.date);
    if(ph !== null) keep('ph', daWfScorePh(ph), ph, t.date);
    if(dox !== null){ var p = daNH3Pair(t.unit, t.date, null, tp, t.scope), sat = p.temp !== null && typeof daClbDoSat === 'function' ? daClbDoSat(p.temp, 0) : null;
      if(sat > 0){ var pct = dox / sat * 100; keep('do', daWfScoreDoPct(pct), dox, t.date, {pct:pct}); } }
    if(tan !== null){ var q = daNH3Pair(t.unit, t.date, ph, tp, t.scope), c = daNH3Calc(tan, q.ph, q.temp); if(c) keep('nh3', daWfScoreNH3(c.nh3), c.nh3, t.date, {tan:tan}); }
    if(no2 !== null) keep('no2', daWfScoreNO2(no2), no2, t.date); });
  return o;
}
function daWfCycleMort(unit, date){   // dead in the current cycle ÷ all fish that were in it up to the date
  var cyc = (typeof daUnitCycles === 'function' ? daUnitCycles(unit) : []).filter(function(c){ return c.start <= date && (!c.end || c.end >= date); }).pop();
  if(!cyc) return null; var dead = cyc.opening ? cyc.opening.dead : 0, out = 0, from = cyc.opening ? cyc.opening.date : cyc.start;
  (daTxByUnit()[unit] || []).forEach(function(t){ var d = String(t.date || ''); if(t.deleted || d < from || d > date || (cyc.opening && d === from)) return;
    if(t.type === 'mortality') dead += parseInt(t.count) || 0; else if(t.type === 'harvesting' || t.type === 'transfer_out') out += parseInt(t.fishNo) || 0; });
  var now = daStateEnd(unit, date).fish || 0, tot = now + dead + out;
  return tot > 0 ? {pct:dead / tot * 100, dead:dead, since:cyc.start} : null;
}
function daWfDensity(unit, date){
  var row = _txLiveRows().filter(function(r){ return r.unit === unit; })[0] || {}, st = daStateEnd(unit, date), bio = (st.fish || 0) * (st.wt || 0) / 1000;
  var vol = +row.volume || (row.biomass > 0 && row.density > 0 ? row.biomass / row.density : 0); if(!(vol > 0) || !(bio > 0)) return null;
  var lim = typeof daFarmLIM === 'function' ? daFarmLIM(daWfFarmOf(unit)).densAlarm : 25; return {d:bio / vol, lim:lim};
}
function daWfFcr(unit, date){   // the last sampling period that ends on or before the check, vs its stage's expected FCR
  if(typeof daUnitPeriods !== 'function') return null;
  var st = daFcrStages(), ps = daUnitPeriods(unit, (daTxByUnit()[unit] || []).filter(function(t){ return !t.deleted && String(t.date || '') <= date; }))
    .map(function(p){ return Object.assign({stage:daStageOf(p.mid, st)}, p); })
    .filter(function(p){ if(!(p.fcr > 0) || p.to > date) return false; var is = typeof daPeriodIssue === 'function' ? daPeriodIssue(p, st) : null; return !(is && is.drop); });   // no / partial feed: not a real FCR
  var p = ps[ps.length - 1]; if(!p) return null; var exp = st[p.stage].exp;
  return {fcr:p.fcr, exp:exp, from:p.from, to:p.to};
}
function daWfFeedDrop(unit, date){   // feed of the last 7 days vs the 7 before (appetite when it was not tapped)
  var a = 0, b = 0, d1 = daAddDays(date, -6), d0 = daAddDays(date, -13);
  (daTxByUnit()[unit] || []).forEach(function(t){ if(t.deleted || t.type !== 'feeding') return; var d = String(t.date || ''), kg = parseFloat(t.kg) || 0; if(d >= d1 && d <= date) a += kg; else if(d >= d0 && d < d1) b += kg; });
  return b > 0 ? {drop:Math.max(0, (b - a) / b * 100), last:a, prev:b} : null;
}

// ── the result for one check ──
function daWfAssess(unit, rec){
  var date = rec.date, items = [], alerts = [], fish = rec.fish || [], org = daWfOrgans(fish), n = function(v, d){ return (+v).toFixed(d); };
  var add = function(cat, key, label, score, max, val, src){ if(score === null || score === undefined) return; items.push({cat:cat, key:key, label:label, score:score, max:max, w:daWfNorm(score, max), val:val, src:src}); };
  // health — the fish
  DA_WF_ORG.forEach(function(o){ var x = org[o[0]]; if(!x.n) return;
    items.push({cat:'health', key:o[0], label:o[1], score:null, max:o[2], w:x.w, noAgg:true, val:x.ab + ' من ' + x.n + (x.sev ? ' (' + x.sev + ' شديد)' : ''), src:'الفحص'});
    if(o[0] === 'para' && x.ab) alerts.push({lvl:'critical', key:o[0], txt:'طفيليات ظاهرة على ' + x.ab + ' من ' + x.n + ' سمكات', cause:DA_WF_CAUSE.para});
    else if(x.ab >= 3) alerts.push({lvl:'critical', key:o[0], txt:x.ab + ' من ' + x.n + ' سمكات فيها ملاحظة في ' + o[1], cause:DA_WF_CAUSE[o[0]]});
    else if(x.sev) alerts.push({lvl:'warning', key:o[0], txt:'ملاحظة شديدة في ' + o[1] + ' (' + x.sev + ' سمكة)', cause:DA_WF_CAUSE[o[0]]}); });
  var ex = fish.filter(function(f){ return f && typeof f === 'object'; });   // each fish counts by its worst spot (a fish with sick gills is not 7/8 healthy)
  if(ex.length){ var fw = ex.map(function(f){ return Math.min.apply(null, DA_WF_ORG.map(function(o){ var s = Math.min(+f[o[0]] || 1, o[2]); return daWfNorm(s, o[2]); })); }), okN = fw.filter(function(w){ return w >= 1; }).length;
    items.unshift({cat:'health', key:'fishw', label:'السمك المفحوص', score:null, max:4, w:daWfMean(fw), val:okN + ' سليمة من ' + ex.length, src:'الفحص'}); }
  var m = daWfCycleMort(unit, date); if(m){ var ms = daWfScoreMort(m.pct); add('health', 'mort', 'النفوق في الدورة', ms, 4, n(m.pct, 1) + '% (' + m.dead + ' سمكة من ' + m.since + ')', 'سجل النفوق');
    if(ms >= 2) alerts.push({lvl:ms >= 3 ? 'critical' : 'warning', key:'mort', txt:'نفوق الدورة ' + n(m.pct, 1) + '%', cause:'راجع أسباب النفوق المسجلة وجودة المية في نفس الفترة'}); }
  // environment
  var W = daWfWater(unit, date), wl = {do:['الأكسجين', 4], temp:['الحرارة', 4], ph:['pH', 4], nh3:['أمونيا حرة NH₃', 3], no2:['نيتريت', 3]};
  Object.keys(wl).forEach(function(k){ var x = W[k]; if(!x) return;
    var val = k === 'do' ? n(x.val, 1) + ' mg/L (' + Math.round(x.pct) + '% تشبع)' : k === 'nh3' ? n(x.val, 3) + ' mg/L (TAN ' + x.tan + ')' : k === 'temp' ? x.val + ' °C' : String(x.val) + (k === 'no2' ? ' mg/L' : '');
    add('env', k, wl[k][0], x.score, wl[k][1], val + ' · ' + x.date, 'سجل المية');
    if(x.score >= 3 || (x.score === wl[k][1])) alerts.push({lvl:'critical', key:k, txt:wl[k][0] + ' ' + val, cause:'راجع قرايات السكشن والإجراء التصحيحي'}); });
  var D = daWfDensity(unit, date); if(D){ var ds = daWfScoreDens(D.d, D.lim); add('env', 'dens', 'الكثافة', ds, 3, n(D.d, 1) + ' كجم/م³ (الحد ' + D.lim + ')', 'المخزون والحجم');
    if(ds >= 2) alerts.push({lvl:ds === 3 ? 'critical' : 'warning', key:'dens', txt:'الكثافة ' + n(D.d, 1) + ' كجم/م³ فوق الحد ' + D.lim, cause:'فرز أو نقل لتانك تاني أو حصاد جزئي'}); }
  // behaviour — appetite tap, else the feed records
  if(rec.app){ add('beh', 'app', 'الإقبال على الأكل', +rec.app, 4, DA_WF_APP[rec.app] || '', 'العامل');
    if(+rec.app >= 3) alerts.push({lvl:+rec.app === 4 ? 'critical' : 'warning', key:'app', txt:'الأكل: ' + DA_WF_APP[rec.app], cause:'أكسجين أو أمونيا أو حرارة، أو بداية مرض — قارن بقرايات المية'}); }
  else { var F = daWfFeedDrop(unit, date); if(F){ var fs = daWfScoreFeedDrop(F.drop); add('beh', 'feed', 'العلف المتاكل (من السجل)', fs, 3, F.drop > 0 ? 'قل ' + Math.round(F.drop) + '% عن الأسبوع اللي قبله' : 'زي الأسبوع اللي قبله أو أكتر', 'سجل العلف');
    if(fs >= 2) alerts.push({lvl:fs === 3 ? 'critical' : 'warning', key:'feed', txt:'العلف قل ' + Math.round(F.drop) + '% عن الأسبوع اللي قبله', cause:'أكسجين أو أمونيا أو حرارة، أو بداية مرض'}); } }
  // nutrition — K and FCR
  var smp = (daTxByUnit()[unit] || []).filter(function(t){ return t.type === 'sampling' && t.date === date && !t.deleted && parseFloat(t.avgWt) > 0; })[0], K = smp ? daWfK(smp.avgWt, rec.len) : null;
  if(K !== null){ var ks = daWfScoreK(K); add('nut', 'k', 'معامل الحالة K', ks, 3, n(K, 2) + ' (' + Math.round(smp.avgWt) + ' جم · ' + rec.len + ' سم)', 'العينة');
    if(ks === 3) alerts.push({lvl:'warning', key:'k', txt:'معامل الحالة K = ' + n(K, 2), cause:K < 1.55 ? 'السمك رفيع: علف قليل أو مرض مزمن' : 'اتأكد من قياس الطول'}); }
  var Fc = daWfFcr(unit, date); if(Fc){ var fc = daWfScoreFcr(Fc.fcr, Fc.exp); add('nut', 'fcr', 'معدل التحويل FCR', fc, 4, n(Fc.fcr, 2) + ' (المتوقع ' + Fc.exp + ' · ' + Fc.from + ' ← ' + Fc.to + ')', 'العينات والعلف');
    if(fc >= 3) alerts.push({lvl:fc === 4 ? 'critical' : 'warning', key:'fcr', txt:'FCR ' + n(Fc.fcr, 2) + ' أعلى من المتوقع ' + Fc.exp, cause:'علف زيادة، نفوق مش متسجل، أو مشكلة في المية'}); }
  // categories
  var cats = {}; Object.keys(DA_WF_CAT).forEach(function(c){ var w = daWfMean(items.filter(function(i){ return i.cat === c && !i.noAgg; }).map(function(i){ return i.w; })); cats[c] = w === null ? null : Math.round(w * 100); });
  var ov = daWfMean(Object.keys(cats).map(function(c){ return cats[c]; })), weak = null;
  Object.keys(cats).forEach(function(c){ if(cats[c] !== null && (weak === null || cats[c] < cats[weak])) weak = c; });
  var worstItem = items.filter(function(i){ return weak && i.cat === weak && i.key !== 'fishw'; }).sort(function(a, b){ return a.w - b.w; })[0];
  if(weak && cats[weak] < 60) alerts.push({lvl:'warning', key:'weak', txt:'أضعف نقطة: ' + DA_WF_CAT[weak] + ' ' + cats[weak] + '%' + (worstItem ? ' — ' + worstItem.label : ''), cause:worstItem && DA_WF_CAUSE[worstItem.key] || ''});
  var seen = {}; alerts = alerts.filter(function(a){ if(seen[a.key + a.txt]) return false; seen[a.key + a.txt] = 1; return true; })
    .sort(function(a, b){ return (a.lvl === 'critical' ? 0 : 1) - (b.lvl === 'critical' ? 0 : 1); });
  return {unit:unit, date:date, cats:cats, overall:ov === null ? null : Math.round(ov), weak:weak, items:items, alerts:alerts, fishN:org.eye.n, rec:rec};
}
var _daWfAsMemo = {v:-1, m:{}};
function daWfAssessMemo(unit, rec){ if(_daWfAsMemo.v !== _dataVer) _daWfAsMemo = {v:_dataVer, m:{}}; var k = rec.id + '|' + (rec.ts || '') + '|' + (rec.editedAt || ''); return _daWfAsMemo.m[k] || (_daWfAsMemo.m[k] = daWfAssess(unit, rec)); }
function daWfLatest(unit, upTo){ var L = daWfList(unit, upTo); return L.length ? daWfAssessMemo(unit, L[L.length - 1]) : null; }

// ══ the check inside the sampling sheet ══
function daWfState(){ return window._wf = window._wf || {d:{}}; }
function daWfGet(unit, date){
  var S = daWfState(), k = unit + '|' + date, o = S.d[k]; if(o && o.dirty) return o;   // typed but not saved: kept as typed
  var r = daWfRec(unit, date), f = []; for(var i = 0; i < DA_WF_N; i++) f.push(r && r.fish && r.fish[i] ? Object.assign({}, r.fish[i]) : null);   // else follow the saved record (another phone may have saved it)
  return (S.d[k] = {unit:unit, date:date, fish:f, sel:o ? o.sel : 0, app:r ? r.app || null : null, len:r && r.len ? r.len : '', photo:r ? r.photo || null : null, open:o ? o.open : false, dirty:false});
}
function daWfTh(){ return daWfCan() ? '<th>صحة</th>' : ''; }
function daWfCellHtml(unit, date){
  var s = daWfGet(unit, date), ex = s.fish.filter(function(f){ return f; }), ab = 0, bad = 0;
  ex.forEach(function(f){ var a = DA_WF_ORG.some(function(o){ return (+f[o[0]] || 1) >= 2; }); if(a) ab++; if(DA_WF_ORG.some(function(o){ return (+f[o[0]] || 1) >= o[2]; }) || f.para >= 2) bad++; });
  var lbl = !ex.length && !s.app ? '🩺' : ab ? '⚠️ ' + ab : '✓ ' + ex.length, col = bad || +s.app === 4 ? '#b91c1c' : ab || +s.app === 3 ? '#b45309' : ex.length ? '#15803d' : 'var(--teal)';
  var r = !s.dirty && daWfRec(unit, date), res = r ? daWfAssessMemo(unit, r) : null;
  return '<button type="button" class="wf-btn" data-u="' + daEsc(unit) + '" onclick="daWfToggle(this.dataset.u)" style="min-width:58px;padding:7px 8px;border:1.5px solid ' + col + ';color:' + col + ';background:#fff;border-radius:8px;font:inherit;font-size:13px;font-weight:700;cursor:pointer">' + lbl + '</button>'
    + (res && res.overall !== null ? '<div class="wf-pct" style="font-size:11px;font-weight:700;color:' + daWfColor(res.overall) + '">' + res.overall + '%</div>' : '');
}
function daWfCell(unit, date){ return daWfCan() ? '<td class="wf-cell" style="text-align:center">' + daWfCellHtml(unit, date) + '</td>' : ''; }
function daWfRowAfter(unit, date){ if(!daWfCan()) return ''; var s = daWfGet(unit, date);
  return '<tr class="wf-row" data-wf="' + daEsc(unit) + '"' + (s.open ? '' : ' style="display:none"') + '><td colspan="6" style="padding:0">' + (s.open ? daWfPanel(unit, date) : '') + '</td></tr>'; }
function daWfFishSvg(f){
  var z = function(k){ var o = DA_WF_ORG.filter(function(x){ return x[0] === k; })[0], s = f ? +f[k] || 1 : 1; return s >= o[2] ? 'wf-s3' : s >= 2 ? 'wf-s2' : 'wf-s1'; };
  // a zone = its shape(s) + an invisible wider edge on the thin ones + its label; the label is tappable too. Order = layers:
  // the big skin first, so every smaller zone drawn on top of it takes its own taps (gills, gill cover, spine, eye, jaw).
  var g = function(k, shape, lx, ly, lbl, hit){ return '<g class="wf-z ' + z(k) + '" data-z="' + k + '" onclick="daWfTap(this)" style="cursor:pointer">' + shape
    + (hit ? hit.replace(/<path /g, '<path class="wf-hit" ') : '') + '<text x="' + lx + '" y="' + ly + '" font-size="10" text-anchor="middle">' + lbl + '</text></g>'; };
  var GI = 'M92 50 Q116 80 92 110 L112 110 Q136 80 112 50 Z', OP = 'M118 44 Q146 80 118 116 L136 116 Q164 80 136 44 Z', JW = 'M26 72 Q34 64 54 68 L54 92 Q34 96 26 88 Z';
  return '<svg viewBox="0 0 340 160" width="100%" style="max-width:440px;display:block;margin:4px auto;touch-action:manipulation" dir="ltr">'
    + g('skin', '<ellipse cx="165" cy="80" rx="125" ry="42"/>', 222, 108, 'جلد')
    + g('fins', '<path d="M120 46 Q170 6 238 47 Z"/><path d="M284 80 L332 40 L320 80 L332 120 Z"/><path d="M150 117 L168 152 L196 115 Z"/>', 178, 36, 'زعانف')
    + g('spine', '<rect x="162" y="74" width="110" height="12" rx="6"/>', 216, 68, 'عمود فقري')
    + g('oper', '<path d="' + OP + '"/>', 120, 154, 'غطاء خيشومي', '<path d="' + OP + '"/>')
    + g('gills', '<path d="' + GI + '"/>', 92, 136, 'خياشيم', '<path d="' + GI + '"/>')
    + g('jaw', '<path d="' + JW + '"/>', 30, 112, 'فك/فم', '<path d="' + JW + '"/>')
    + g('eye', '<circle cx="78" cy="68" r="10"/><circle class="wf-hit" cx="78" cy="68" r="10"/>', 78, 50, 'عين')
    + '</svg>';
}
function daWfPanel(unit, date){
  var s = daWfGet(unit, date), f = s.fish[s.sel], b = 'padding:8px 11px;border-radius:8px;font:inherit;font-size:13px;cursor:pointer;';
  var chip = function(on, col){ return b + 'border:1.5px solid ' + (on ? col : 'var(--line)') + ';background:' + (on ? col : '#fff') + ';color:' + (on ? '#fff' : 'inherit') + ';font-weight:' + (on ? 700 : 400); };
  var h = '<div class="wf-panel" data-u="' + daEsc(unit) + '" dir="rtl" style="padding:10px;background:var(--light);border-top:1px dashed var(--line)">';
  h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b>🩺 فحص ' + DA_WF_N + ' سمكات — ' + daEsc(daTankNo(unit).label) + '</b>'
    + '<button type="button" class="wf-allok" data-u="' + daEsc(unit) + '" onclick="daWfAllOk(this.dataset.u)" style="' + chip(false) + 'border-color:#15803d;color:#15803d;font-weight:700">✅ الخمسة سليمين</button></div>';
  h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">';
  s.fish.forEach(function(x, i){ var ab = x && DA_WF_ORG.some(function(o){ return (+x[o[0]] || 1) >= 2; }), col = !x ? '#64748b' : ab ? '#b45309' : '#15803d';
    h += '<button type="button" class="wf-fish" data-u="' + daEsc(unit) + '" data-i="' + i + '" onclick="daWfSel(this.dataset.u,+this.dataset.i)" style="' + chip(i === s.sel, '#0f766e') + '">🐟 ' + (i + 1) + ' <span style="color:' + (i === s.sel ? '#fff' : col) + '">' + (!x ? '·' : ab ? '⚠️' : '✓') + '</span></button>'; });
  h += '</div><div class="wf-draw" data-u="' + daEsc(unit) + '">' + daWfFishSvg(f) + '</div>';
  var pa = f ? +f.para || 1 : 1;
  h += '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:6px">'
    + '<button type="button" class="wf-para" data-u="' + daEsc(unit) + '" onclick="daWfTapKey(this.dataset.u,&quot;para&quot;)" style="' + chip(pa >= 2, pa >= 3 ? '#b91c1c' : '#b45309') + '">🪱 طفيليات' + (pa >= 3 ? ' (كتير)' : pa >= 2 ? ' (قليل)' : '') + '</button>'
    + '<button type="button" class="wf-fishok" data-u="' + daEsc(unit) + '" onclick="daWfFishOk(this.dataset.u)" style="' + chip(!!f && !DA_WF_ORG.some(function(o){ return (+f[o[0]] || 1) >= 2; }), '#15803d') + '">✓ سليمة</button></div>';
  h += '<div style="font-size:11px;color:var(--muted);text-align:center;margin-bottom:8px">ضغطة = خفيف · ضغطتين = شديد · التالتة تمسح</div>';
  h += '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><span style="font-size:13px">الأكل:</span>';
  [1, 3, 4].forEach(function(v){ h += '<button type="button" class="wf-app" data-u="' + daEsc(unit) + '" data-v="' + v + '" onclick="daWfApp(this.dataset.u,+this.dataset.v)" style="' + chip(+s.app === v, v === 1 ? '#15803d' : v === 3 ? '#b45309' : '#b91c1c') + '">' + DA_WF_APP[v] + '</button>'; });
  h += '</div><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">'
    + '<div class="field" style="margin:0"><label style="font-size:12px">متوسط الطول (سم) — اختياري</label><input class="wf-len" data-u="' + daEsc(unit) + '" inputmode="decimal" value="' + daEsc(s.len || '') + '" oninput="daWfLen(this)" style="padding:7px 9px;border:1.5px solid var(--line);border-radius:7px;font:inherit;font-size:13px;width:90px;text-align:center"/></div>'
    + '<div class="field" style="margin:0"><label style="font-size:12px">📷 صورة (اختياري)</label><input type="file" accept="image/*" capture="environment" class="wf-photo" data-u="' + daEsc(unit) + '" data-nodirty="1" onchange="daWfPhoto(this)" style="font-size:12px;max-width:190px"/></div>'
    + (s.photo ? '<img src="' + s.photo + '" alt="" style="height:54px;border-radius:6px;border:1px solid var(--line)"/>' : '') + '</div></div>';
  return h;
}
function daWfRedraw(unit){
  var st = window._sp || {}, s = daWfGet(unit, st.date), sel = (window.CSS && CSS.escape) ? CSS.escape(unit) : unit.replace(/"/g, '\\"');
  var tr = document.querySelector('.wf-row[data-wf="' + sel + '"]'), cell = document.querySelector('.sp-t tr[data-u="' + sel + '"] .wf-cell');
  if(tr){ tr.style.display = s.open ? '' : 'none'; tr.firstChild.innerHTML = s.open ? daWfPanel(unit, st.date) : ''; }
  if(cell) cell.innerHTML = daWfCellHtml(unit, st.date);
}
function daWfTouch(s){ s.dirty = true; if(window._daActiveTab) window._daActiveTab.dirty = true; }
function daWfToggle(unit){ var s = daWfGet(unit, (window._sp || {}).date); s.open = !s.open; daWfRedraw(unit); }
function daWfSel(unit, i){ var s = daWfGet(unit, (window._sp || {}).date); s.sel = i; daWfRedraw(unit); }
function daWfAllOk(unit){ var s = daWfGet(unit, (window._sp || {}).date); for(var i = 0; i < DA_WF_N; i++) s.fish[i] = {}; daWfTouch(s); daWfRedraw(unit); }
function daWfFishOk(unit){ var s = daWfGet(unit, (window._sp || {}).date); s.fish[s.sel] = {}; daWfTouch(s); daWfRedraw(unit); }
function daWfTapKey(unit, k){
  var s = daWfGet(unit, (window._sp || {}).date), o = DA_WF_ORG.filter(function(x){ return x[0] === k; })[0]; if(!o) return;
  var f = s.fish[s.sel] = s.fish[s.sel] || {}, cur = +f[k] || 1, nx = cur <= 1 ? 2 : cur < o[2] ? o[2] : 1;
  if(nx === 1) delete f[k]; else f[k] = nx; daWfTouch(s); daWfRedraw(unit);
}
function daWfTap(g){ var p = g.closest('.wf-draw'); if(p) daWfTapKey(p.dataset.u, g.dataset.z); }
function daWfApp(unit, v){ var s = daWfGet(unit, (window._sp || {}).date); s.app = +s.app === v ? null : v; daWfTouch(s); daWfRedraw(unit); }
function daWfLen(el){ var s = daWfGet(el.dataset.u, (window._sp || {}).date); s.len = String(el.value || '').trim(); daWfTouch(s); }
function daWfPhoto(el){
  var file = el.files && el.files[0], unit = el.dataset.u; if(!file) return;
  var rd = new FileReader(); rd.onload = function(){ var im = new Image(); im.onload = function(){
    var mx = 480, sc = Math.min(1, mx / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc);
    cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); var url = cv.toDataURL('image/jpeg', 0.6); if(url.length > 60000) url = cv.toDataURL('image/jpeg', 0.4);
    var s = daWfGet(unit, (window._sp || {}).date); s.photo = url; daWfTouch(s); daWfRedraw(unit); }; im.src = rd.result; }; rd.readAsDataURL(file);
}
// called by daSpSave after its checks: one record per tank and day; returns how many tanks were saved
function daWfSaveAll(st){
  if(!daWfCan()) return 0; var S = daWfState(), n = 0, now = new Date().toISOString();
  Object.keys(S.d).forEach(function(k){ var s = S.d[k]; if(!s.dirty || s.date !== st.date) return;
    var fish = s.fish.map(function(f){ return f ? Object.assign({}, f) : null; }), len = parseFloat(String(s.len || '').replace(',', '.'));
    var rec = {fish:fish, app:s.app || null, len:len > 0 && len < 100 ? len : null, photo:s.photo || null, editedAt:now}, cur = daWfRec(s.unit, s.date);
    var any = fish.some(function(f){ return f; }) || rec.app || rec.len || rec.photo;
    if(cur){ updateTX(cur.id, rec); n++; }
    else if(any){ addTX(Object.assign({id:'wf-' + s.unit + '-' + s.date, type:'welfare', date:s.date, unit:s.unit, farm:daWfFarmOf(s.unit), source:'sheet', status:'observation', _skipValidation:true}, rec)); n++; }
    s.dirty = false; });
  return n;
}

// ══ report page ══
function daWfSpark(pts){   // overall % per check, oldest → newest
  if(pts.length < 2) return ''; var w = 90, h = 26, xs = function(i){ return 3 + i * (w - 6) / (pts.length - 1); }, ys = function(v){ return h - 3 - v / 100 * (h - 6); };
  return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" dir="ltr"><polyline fill="none" stroke="#0f766e" stroke-width="2" points="' + pts.map(function(v, i){ return xs(i).toFixed(1) + ',' + ys(v).toFixed(1); }).join(' ') + '"/>'
    + '<circle cx="' + xs(pts.length - 1).toFixed(1) + '" cy="' + ys(pts[pts.length - 1]).toFixed(1) + '" r="3" fill="' + daWfColor(pts[pts.length - 1]) + '"/></svg>';
}
function daWfRows(farm, upTo){
  var units = _txLiveRows().filter(function(r){ return (r.farm === farm || String(r.unit).indexOf(farm + '.') === 0) && daTankNo(r.unit); }).map(function(r){ return r.unit; });
  var rows = []; units.forEach(function(u){ var L = daWfList(u, upTo); if(!L.length) return; var res = daWfAssessMemo(u, L[L.length - 1]);
    rows.push({u:u, res:res, trend:L.slice(-8).map(function(r){ return daWfAssessMemo(u, r).overall; }).filter(function(v){ return v !== null; })}); });
  return rows.sort(function(a, b){ var x = daTankNo(a.u), y = daTankNo(b.u); return x.s - y.s || x.t - y.t; });
}
function daWfPctCell(p){ return '<td style="text-align:center;font-weight:700;color:' + daWfColor(p) + '">' + (p === null ? '—' : p + '%') + '</td>'; }
function daWfDetail(u, res){
  var h = '<div class="card wf-detail" style="margin-bottom:12px"><div class="card-title">🩺 ' + daEsc(daTankNo(u).label) + ' — ' + res.date + ' · ' + (res.overall === null ? '—' : res.overall + '%') + '</div>';
  if(res.alerts.length) h += '<div style="margin-bottom:10px">' + res.alerts.map(function(a){ return '<div style="padding:8px 10px;margin-bottom:6px;border-radius:8px;border-inline-start:4px solid ' + (a.lvl === 'critical' ? '#b91c1c' : '#b45309') + ';background:#fff"><b>' + (a.lvl === 'critical' ? '🔴 افحص التانك ده: ' : '🟡 ') + daEsc(a.txt) + '</b>' + (a.cause ? '<div style="font-size:12px;color:var(--muted)">أسباب محتملة: ' + daEsc(a.cause) + '</div>' : '') + '</div>'; }).join('') + '</div>';
  h += '<table class="fs-t" style="width:100%"><thead><tr><th>القسم</th><th>المؤشر</th><th>القيمة</th><th>الدرجة</th><th>المصدر</th></tr></thead><tbody>';
  res.items.forEach(function(i){ var p = Math.round(i.w * 100); h += '<tr><td>' + DA_WF_CAT[i.cat] + '</td><td>' + daEsc(i.label) + '</td><td style="font-size:12px">' + daEsc(i.val) + '</td><td style="text-align:center;font-weight:700;color:' + daWfColor(p) + '">' + (i.score ? i.score + '/' + i.max : p + '%') + '</td><td style="font-size:11px;color:var(--muted)">' + daEsc(i.src) + '</td></tr>'; });
  h += '</tbody></table>';
  if(res.rec.photo) h += '<img src="' + res.rec.photo + '" alt="" style="max-width:240px;border-radius:8px;margin-top:8px"/>';
  return h + '</div>';
}
function daWfFoot(){ return '<div style="font-size:11px;color:var(--muted);margin:8px 4px">المؤشرات ودرجاتها من بروتوكول تقييم رفاهية البلطي في المزرعة (Pedrazzani وآخرين 2020، Frontiers in Veterinary Science). البحث مافيهوش نسبة إجمالية، فالنسبة هنا متوسط المؤشرات المتاحة. الأكسجين فوق 95% تشبع محسوب "مقبول" مش "سيئ" عشان أنظمة الراس بالأكسجين النقي. المية: أسوأ قراية في الـ 7 أيام قبل الفحص.</div>'; }
function renderWelfare(){
  var st = window._wfr = window._wfr || {}, farms = daFarms(); if(farmFilter && farmFilter !== 'all') st.farm = farmFilter; if(!st.farm || farms.indexOf(st.farm) < 0) st.farm = farms[0] || '';
  if(!st.date) st.date = daToday();
  var inp = 'padding:7px 9px;border:1.5px solid var(--line);border-radius:7px;font:inherit;font-size:13px';
  var h = '<div class="ph"><div><h2>🩺 صحة ورفاهية السمك</h2><p style="font-size:11px;color:var(--muted)">آخر فحص لكل تانك مع العينات الأسبوعية + المية والنفوق والعلف من السجلات</p></div>'
    + '<button id="wf-print" onclick="daWfPrint()" style="padding:9px 14px;border:1.5px solid var(--line);background:#fff;border-radius:8px;font:inherit;cursor:pointer">🖨️ طباعة التقرير</button></div>';
  h += '<div class="card" style="margin-bottom:12px;display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end"><div class="field" style="margin:0"><label>لحد يوم</label><input type="date" id="wf-date" value="' + st.date + '" max="' + daToday() + '" style="' + inp + '" onchange="window._wfr.date=this.value;show(&quot;welfare&quot;,true)"/></div>'
    + '<div class="field" style="margin:0"><label>المزرعة</label><select id="wf-farm" style="' + inp + '" onchange="window._wfr.farm=this.value;window._wfr.open=null;show(&quot;welfare&quot;,true)">' + farms.map(function(f){ return '<option' + (f === st.farm ? ' selected' : '') + '>' + daEsc(f) + '</option>'; }).join('') + '</select></div></div>';
  var rows = daWfRows(st.farm, st.date);
  if(!rows.length) return h + '<div class="card" style="text-align:center;padding:30px;color:var(--muted)">لسه مفيش فحص صحة متسجل للمزرعة دي. الفحص بيتعمل من شيت العينات.</div>' + daWfFoot();
  var all = daWfMean(rows.map(function(r){ return r.res.overall; })), nAl = rows.filter(function(r){ return r.res.alerts.some(function(a){ return a.lvl === 'critical'; }); }).length;
  h += '<div class="card" style="margin-bottom:12px;display:flex;gap:18px;flex-wrap:wrap"><div><div style="font-size:12px;color:var(--muted)">متوسط المزرعة</div><div id="wf-farm-pct" style="font-size:26px;font-weight:800;color:' + daWfColor(all === null ? null : Math.round(all)) + '">' + (all === null ? '—' : Math.round(all) + '%') + '</div></div>'
    + '<div><div style="font-size:12px;color:var(--muted)">تانكات اتفحصت</div><div style="font-size:26px;font-weight:800">' + rows.length + '</div></div><div><div style="font-size:12px;color:var(--muted)">محتاجة فحص</div><div id="wf-n-alert" style="font-size:26px;font-weight:800;color:' + (nAl ? '#b91c1c' : '#15803d') + '">' + nAl + '</div></div></div>';
  h += '<div class="card" style="margin-bottom:12px;padding:10px"><div style="overflow-x:auto"><table class="fs-t wf-t" style="width:100%"><thead><tr><th>التانك</th><th>آخر فحص</th><th>الإجمالي</th><th>الصحة</th><th>البيئة</th><th>السلوك</th><th>التغذية</th><th>أضعف نقطة</th><th>الاتجاه</th></tr></thead><tbody>';
  rows.forEach(function(r){ var R = r.res, cr = R.alerts.filter(function(a){ return a.lvl === 'critical'; }).length;
    h += '<tr data-u="' + daEsc(r.u) + '" onclick="window._wfr.open=this.dataset.u;show(&quot;welfare&quot;,true)" style="cursor:pointer' + (st.open === r.u ? ';background:var(--light)' : '') + '"><td class="fs-tank">' + (cr ? '🔴 ' : '') + daEsc(daTankNo(r.u).label) + '</td><td style="font-size:12px">' + R.date + '</td>'
      + daWfPctCell(R.overall) + daWfPctCell(R.cats.health) + daWfPctCell(R.cats.env) + daWfPctCell(R.cats.beh) + daWfPctCell(R.cats.nut)
      + '<td style="font-size:12px">' + (R.weak ? DA_WF_CAT[R.weak] : '—') + '</td><td>' + daWfSpark(r.trend) + '</td></tr>'; });
  h += '</tbody></table></div></div>';
  var o = rows.filter(function(r){ return r.u === st.open; })[0]; if(o) h += daWfDetail(o.u, o.res);
  return h + daWfFoot();
}
function daWfPrintHTML(farm, upTo){
  var rows = daWfRows(farm, upTo), c = function(p){ return '<td style="text-align:center;font-weight:700;color:' + daWfColor(p) + '">' + (p === null ? '—' : p + '%') + '</td>'; };
  var h = '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>Welfare ' + daEsc(farm) + ' ' + upTo + '</title><style>body{font-family:Tahoma,Arial,sans-serif;font-size:11px;margin:14mm}h1{font-size:16px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin:6px 0}th,td{border:1px solid #999;padding:3px 5px}th{background:#eef}.al{margin:2px 0}.tk{page-break-inside:avoid;margin-top:10px}@page{size:A4;margin:10mm}</style></head><body>';
  h += '<h1>🩺 تقرير صحة ورفاهية السمك — ' + daEsc(daFarmName()) + ' · ' + daEsc(farm) + '</h1><div>آخر فحص لكل تانك لحد ' + upTo + '</div>';
  h += '<table><thead><tr><th>التانك</th><th>الفحص</th><th>الإجمالي</th><th>الصحة</th><th>البيئة</th><th>السلوك</th><th>التغذية</th><th>أضعف نقطة</th><th>تنبيهات</th></tr></thead><tbody>';
  rows.forEach(function(r){ var R = r.res; h += '<tr><td>' + daEsc(daTankNo(r.u).label) + '</td><td>' + R.date + '</td>' + c(R.overall) + c(R.cats.health) + c(R.cats.env) + c(R.cats.beh) + c(R.cats.nut) + '<td>' + (R.weak ? DA_WF_CAT[R.weak] : '—') + '</td><td>' + R.alerts.length + '</td></tr>'; });
  h += '</tbody></table>';
  rows.filter(function(r){ return r.res.alerts.length; }).forEach(function(r){ h += '<div class="tk"><b>' + daEsc(daTankNo(r.u).label) + '</b>' + r.res.alerts.map(function(a){ return '<div class="al">' + (a.lvl === 'critical' ? '🔴 ' : '🟡 ') + daEsc(a.txt) + (a.cause ? ' — أسباب محتملة: ' + daEsc(a.cause) : '') + '</div>'; }).join('') + '</div>'; });
  return h + daWfFoot() + '</body></html>';
}
function daWfPrint(){
  var st = window._wfr || {}, html = daWfPrintHTML(st.farm, st.date || daToday()), old = document.getElementById('wf-frame'); if(old) old.remove();
  var fr = document.createElement('iframe'); fr.id = 'wf-frame'; fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(fr); var d = fr.contentWindow.document; d.open(); d.write(html); d.close();
  var go = function(){ try{ fr.contentWindow.focus(); fr.contentWindow.print(); }catch(e){ toast('⚠️ الطباعة ما اشتغلتش — جرّب تاني'); } };
  if(d.readyState === 'complete') setTimeout(go, 300); else fr.onload = function(){ setTimeout(go, 300); };
}
// alerts for the alerts page: each tank's latest check, if it is 14 days old or newer
function daWfAlerts(){
  if(!daWfCanView()) return []; var out = [], today = daToday(), from = daAddDays(today, -14);
  daFarms().forEach(function(f){ daWfRows(f, today).forEach(function(r){ if(r.res.date < from) return; var R = r.res;
    R.alerts.filter(function(a){ return a.key !== 'weak'; }).slice(0, 3).forEach(function(a){ out.push({level:a.lvl, unit:r.u, section:daTankNo(r.u).s, type:'welfare', msg:'🩺 ' + a.txt + (a.cause ? ' — ' + a.cause : '')}); }); }); });
  return out;
}

// ── translations of what a worker sees (English, Urdu on top of it) ──
function daWfI18n(){
  var en = [['✅ الخمسة سليمين', '✅ All 5 healthy'], ['ضغطة = خفيف · ضغطتين = شديد · التالتة تمسح', '1 tap = mild · 2 taps = severe · 3rd tap clears'],
    ['متوسط الطول (سم) — اختياري', 'Mean length (cm) — optional'], ['📷 صورة (اختياري)', '📷 Photo (optional)'], ['🪱 طفيليات', '🪱 Parasites'], ['(كتير)', '(many)'], ['(قليل)', '(few)'],
    ['✓ سليمة', '✓ Healthy'], ['الأكل:', 'Feeding:'], ['أكل كويس', 'Ate well'], ['ماأكلش', 'Did not eat'], ['أقل', 'Less'], ['صحة', 'Health'],
    ['غطاء خيشومي', 'Gill cover'], ['عمود فقري', 'Spine'], ['خياشيم', 'Gills'], ['زعانف', 'Fins'], ['فك/فم', 'Jaw/mouth'], ['جلد', 'Skin'], ['عين', 'Eye']];
  var ur = {'✅ All 5 healthy':'✅ پانچوں صحت مند', '1 tap = mild · 2 taps = severe · 3rd tap clears':'ایک بار = ہلکا · دو بار = شدید · تیسری بار صاف',
    'Mean length (cm) — optional':'اوسط لمبائی (سم) — اختیاری', '📷 Photo (optional)':'📷 تصویر (اختیاری)', '🪱 Parasites':'🪱 طفیلیے', '(many)':'(زیادہ)', '(few)':'(کم)',
    '✓ Healthy':'✓ صحت مند', 'Feeding:':'خوراک:', 'Ate well':'اچھا کھایا', 'Did not eat':'نہیں کھایا', 'Less':'کم کھایا', 'Health':'صحت',
    'Gill cover':'گلپھڑے کا ڈھکن', 'Spine':'ریڑھ کی ہڈی', 'Gills':'گلپھڑے', 'Fins':'پر', 'Jaw/mouth':'جبڑا/منہ', 'Skin':'جلد', 'Eye':'آنکھ'};
  try{ if(typeof DA_EN !== 'undefined'){ en.forEach(function(p){ if(!DA_EN.some(function(x){ return x[0] === p[0]; })) DA_EN.push(p); }); DA_EN.sort(function(a, b){ return b[0].length - a[0].length; });
      if(typeof DA_EN_RULES !== 'undefined') DA_EN_RULES.push([/✅ اتحفظ فحص الصحة لـ (\d+) تانك/g, '✅ Health check saved for $1 tank(s)'], [/فحص (\d+) سمكات — (.+)/g, 'Check $1 fish — $2']);
      _daEnPhraseRe = null; _daEnKeys = null; _daEnMemo = {}; _daEnMemoN = 0; } }catch(e){}
  try{ if(typeof DA_UR !== 'undefined'){ Object.keys(ur).forEach(function(k){ DA_UR[k] = ur[k]; }); DA_UR_KEYS = Object.keys(DA_UR).filter(function(k){ return k.length >= 4; }).sort(function(a, b){ return b.length - a.length; });
      if(typeof DA_UR_RULES !== 'undefined') DA_UR_RULES.push([/✅ Health check saved for (\d+) tank\(s\)/g, '✅ $1 ٹینک کی صحت کی جانچ محفوظ'], [/Check (\d+) fish — (.+)/g, '$1 مچھلیوں کی جانچ — $2']);
      _daUrKeyRe = null; _daUrRuleKeys = null; _daUrMemo = {}; _daUrMemoN = 0; } }catch(e){}
}

// ── registration ──
if(!window._daWfWrapped){
  window._daWfWrapped = true;
  VIEWS['welfare'] = renderWelfare;
  if(typeof getPermsList === 'function'){ var _permsPreWf = getPermsList; getPermsList = function(){ var L = _permsPreWf.apply(this, arguments);
    if(!L.some(function(p){ return p.id === 'welfare_check'; })){ var i = L.map(function(p){ return p.id; }).indexOf('input_sampling'), it = {id:'welfare_check', icon:'🩺', label:'فحص صحة السمك مع العينات'}; if(i >= 0) L.splice(i + 1, 0, it); else L.push(it); }
    return L; }; }
  var _cavPreWf = canAccessView;
  canAccessView = function(v){ if(v === 'welfare') return daWfCanView(); return _cavPreWf.apply(this, arguments); };
  var gWf = DA_NAV.filter(function(x){ return x.id === 'reports'; })[0]; if(gWf && !gWf.items.some(function(i){ return i[0] === 'welfare'; })) gWf.items.push(['welfare', '🩺', 'صحة ورفاهية السمك', 'Fish Welfare']);
  var _genAlertsPreWf = generateAlerts;
  generateAlerts = function(){ var a = []; try{ a = _genAlertsPreWf.apply(this, arguments) || []; }catch(e){ a = []; } try{ a = a.concat(daWfAlerts()); }catch(e){ console.warn('welfare alerts:', e); } return a; };
  if(typeof DA_TYPE !== 'undefined') DA_TYPE.welfare = '🩺 فحص صحة'; if(typeof DA_TYPE_SHORT !== 'undefined') DA_TYPE_SHORT.welfare = 'فحص صحة';
  if(typeof DA_AR_TYPE_EN !== 'undefined') DA_AR_TYPE_EN.welfare = 'Health check';
  daWfI18n();
  var css = document.createElement('style'); css.textContent = '.wf-z path,.wf-z ellipse,.wf-z circle,.wf-z rect{stroke:#334155;stroke-width:1.5}.wf-s1 path,.wf-s1 ellipse,.wf-s1 circle,.wf-s1 rect{fill:#e2e8f0}'
    + '.wf-z[data-z="gills"].wf-s1 path{fill:#fca5a5}.wf-z[data-z="eye"].wf-s1 circle{fill:#1e293b}.wf-s2 path,.wf-s2 ellipse,.wf-s2 circle,.wf-s2 rect{fill:#f59e0b}.wf-s3 path,.wf-s3 ellipse,.wf-s3 circle,.wf-s3 rect{fill:#dc2626}'
    + '.wf-z text{fill:#0f172a;font-weight:700;paint-order:stroke;stroke:#fff;stroke-width:3px}'
    + '.wf-z .wf-hit{fill:none!important;stroke:transparent!important;stroke-width:10px!important;pointer-events:stroke}';
  (document.head || document.documentElement).appendChild(css);
}
