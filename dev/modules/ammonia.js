// ══════════════════════════════════════════════════════════
//  FREE AMMONIA (NH₃) FROM TAN · pH · °C (owner 2026-12-03; test e2e_ammonia)
// ══════════════════════════════════════════════════════════
// The farm's "ammonia" box holds TAN (the kit reading, mg/L N; owner confirmed), but the app labelled it "NH₃" and
// compared it with free-NH₃ limits (0.02 / 0.05) → normal RAS TAN raised red alarms. Now:
// (1) a calculator page (TAN + pH + °C → free NH₃, % of TAN, status, the highest TAN that is still safe at that pH / °C,
//     a pH table; can fill from a section's latest readings);
// (2) the weekly testing sheet shows the free NH₃ live under each TAN box, using that section's pH / °C of the day
//     (or the 3 days before) — shown only, never saved as a number;
// (3) the alerts judge free NH₃ (per-farm limits nh3Warn / nh3Crit, default 0.05 / 0.2 mg/L NH₃-N, editable on the alert
//     pages); when no pH / °C is known for that section the TAN itself is judged against a safe TAN limit (2 / 4).
// Emerson et al. 1975: pKa = 0.09018 + 2729.92 / T(K), same formula as the Farm Doctor.
var DA_NH3_TAN = {warn:2, crit:4};   // TAN fallback (mg/L N) when pH / °C are unknown
function daNH3Frac(ph, temp){ var pKa = 0.09018 + 2729.92 / (temp + 273.15); return 1 / (1 + Math.pow(10, pKa - ph)); }
function daNH3Num(v){ if(v === null || v === undefined || v === '') return null; var x = parseFloat(String(v).replace(',', '.')); return isNaN(x) ? null : x; }
function daNH3Calc(tan, ph, temp){
  tan = daNH3Num(tan); ph = daNH3Num(ph); temp = daNH3Num(temp);
  if(tan === null || ph === null || temp === null) return null;
  var f = daNH3Frac(ph, temp); return {nh3:tan * f, frac:f};
}
function daNH3Lim(farm){
  var l = typeof daFarmLIM === 'function' ? daFarmLIM(farm || '') : {};
  return {warn:+l.nh3Warn || 0.05, crit:+l.nh3Crit || 0.2, tanWarn:DA_NH3_TAN.warn, tanCrit:DA_NH3_TAN.crit};
}
function daNH3SecOf(t){
  if(t.scope === 'section') return t.unit;
  var r = typeof daRawUnit === 'function' ? daRawUnit(t.unit) : null;
  return t.section || (r && r.section) || (typeof daSecOf === 'function' ? daSecOf(t.unit) : '');
}
// per section: the daily pH / °C readings by date (worst = highest of the day, the side that makes NH₃ worse)
var _nh3Memo = {v:-1, n:-1, m:{}};
function daNH3Index(){
  var tx = getTX(); if(_nh3Memo.v === _dataVer && _nh3Memo.n === tx.length) return _nh3Memo.m;
  var m = {};
  tx.forEach(function(t){
    if(t.deleted || t.type !== 'water_quality' || !t.date) return;
    var ph = daNH3Num(t.ph), tp = daNH3Num(t.temp); if(ph === null && tp === null) return;
    var s = daNH3SecOf(t); if(!s) return;
    var d = (m[s] = m[s] || {})[t.date] = m[s][t.date] || {ph:null, temp:null};
    if(ph !== null && (d.ph === null || ph > d.ph)) d.ph = ph;
    if(tp !== null && (d.temp === null || tp > d.temp)) d.temp = tp;
  });
  _nh3Memo = {v:_dataVer, n:tx.length, m:m}; return m;
}
// pH / °C to use with a TAN reading: its own when the record has them, else its section's of that day or the 3 before
function daNH3Pair(unit, date, ph, temp, scope){
  ph = daNH3Num(ph); temp = daNH3Num(temp);
  if(ph !== null && temp !== null) return {ph:ph, temp:temp, src:'own', date:date};
  var sec = daNH3SecOf({unit:unit, scope:scope}), days = (daNH3Index()[sec] || {}), from = daAddDays(date, -3), o = {ph:ph, temp:temp, src:'own', date:date};
  Object.keys(days).filter(function(d){ return d >= from && d <= date; }).sort().reverse().forEach(function(d){
    var x = days[d];
    if(o.ph === null && x.ph !== null){ o.ph = x.ph; o.src = 'sec'; o.date = d; }
    if(o.temp === null && x.temp !== null){ o.temp = x.temp; o.src = 'sec'; if(o.date > d) o.date = d; }
  });
  return o;
}
// the verdict for one TAN reading
function daNH3Status(farm, unit, date, tan, ph, temp, scope){
  tan = daNH3Num(tan); if(tan === null) return null;
  var L = daNH3Lim(farm), p = daNH3Pair(unit, date, ph, temp, scope), c = daNH3Calc(tan, p.ph, p.temp), n = function(v, d){ return (+v).toFixed(d); };
  if(c){
    var lvl = c.nh3 >= L.crit ? 'crit' : c.nh3 >= L.warn ? 'warn' : 'ok';
    return {lvl:lvl, basis:'nh3', nh3:c.nh3, frac:c.frac, tan:tan, ph:p.ph, temp:p.temp, src:p.src, pairDate:p.date, lim:L,
      short:'NH₃ حرة=' + n(c.nh3, 3) + ' (TAN ' + tan + ')',
      txt:'أمونيا حرة NH₃ ' + n(c.nh3, 3) + ' mg/L — من TAN ' + tan + ' · pH ' + p.ph + ' · ' + p.temp + '°' + (p.src === 'sec' ? ' (pH والحرارة من قراية السكشن ' + p.date + ')' : '')};
  }
  var lv = tan >= L.tanCrit ? 'crit' : tan >= L.tanWarn ? 'warn' : 'ok';
  return {lvl:lv, basis:'tan', nh3:null, tan:tan, ph:p.ph, temp:p.temp, lim:L, short:'TAN=' + tan + ' (مفيش pH/حرارة)',
    txt:'TAN ' + tan + ' mg/L — مفيش pH وحرارة قريبين للسكشن عشان أحسب الحرة، فاتقارن بحد TAN (' + L.tanWarn + ' / ' + L.tanCrit + ')'};
}
function daNH3Color(lvl){ return lvl === 'crit' ? '#b91c1c' : lvl === 'warn' ? '#b45309' : '#15803d'; }

// ── (1) the calculator page ──
function daNH3CalcState(){ return window._nh3c = window._nh3c || {tan:'', ph:'', temp:'', farm:'', sec:''}; }
function renderNH3Calc(){
  var st = daNH3CalcState(), farms = typeof daFarms === 'function' ? daFarms() : [], inp = 'padding:8px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:14px';
  var secs = st.farm && typeof daWqSections === 'function' ? daWqSections(st.farm) : [];
  var h = '<div class="ph"><div><h2>🧮 حاسبة الأمونيا الحرة</h2><p style="font-size:11px;color:var(--muted)">الكيت بيقيس الأمونيا الكلية TAN — الجزء السام منها (NH₃ الحرة) بيعتمد على الـ pH والحرارة</p></div></div>';
  h += '<div class="card" style="margin-bottom:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">'
    + '<div class="field" style="margin:0"><label>املا من آخر قراءات سكشن (اختياري)</label><select id="nh3-farm" data-nodirty="1" style="' + inp + '" onchange="daNH3CalcFarm(this.value)"><option value="">—</option>'
    + farms.map(function(f){ return '<option value="' + daEsc(f) + '"' + (f === st.farm ? ' selected' : '') + '>' + daEsc(f) + '</option>'; }).join('') + '</select></div>'
    + (st.farm ? '<div class="field" style="margin:0"><label>السكشن</label><select id="nh3-sec" data-nodirty="1" style="' + inp + '" onchange="daNH3CalcSec(this.value)"><option value="">—</option>'
      + secs.map(function(s){ return '<option value="' + daEsc(s) + '"' + (s === st.sec ? ' selected' : '') + '>' + daEsc(s) + '</option>'; }).join('') + '</select></div>' : '')
    + '</div>';
  h += '<div class="card" style="margin-bottom:12px"><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">'
    + [['tan', 'أمونيا كلية TAN', 'mg/L N'], ['ph', 'pH', ''], ['temp', 'الحرارة', '°C']].map(function(f){
      return '<div class="field" style="margin:0"><label>' + f[1] + ' <span style="font-size:10px;color:var(--muted)">' + f[2] + '</span></label><input id="nh3-' + f[0] + '" type="number" step="any" inputmode="decimal" data-nodirty="1" value="' + daEsc(st[f[0]]) + '" oninput="daNH3CalcSet(&quot;' + f[0] + '&quot;,this.value)" style="' + inp + ';width:100%"/></div>'; }).join('')
    + '</div><div id="nh3-src" style="font-size:11px;color:var(--muted);margin-top:6px">' + (st.srcNote || '') + '</div></div>';
  h += '<div id="nh3-out">' + daNH3CalcOut() + '</div>';
  return h;
}
function daNH3CalcOut(){
  var st = daNH3CalcState(), ph = daNH3Num(st.ph), tp = daNH3Num(st.temp), tan = daNH3Num(st.tan), L = daNH3Lim(st.farm), n = function(v, d){ return (+v).toFixed(d); };
  if(ph === null || tp === null) return '<div class="card" style="color:var(--muted);text-align:center;padding:20px">اكتب الـ pH والحرارة (والـ TAN) عشان أحسب</div>';
  var f = daNH3Frac(ph, tp), h = '';
  if(tan !== null){
    var nh3 = tan * f, lvl = nh3 >= L.crit ? 'crit' : nh3 >= L.warn ? 'warn' : 'ok', col = daNH3Color(lvl);
    h += '<div class="card" id="nh3-res" data-lvl="' + lvl + '" style="margin-bottom:12px;border-right:5px solid ' + col + '">'
      + '<div style="font-size:13px;color:var(--muted)">الأمونيا الحرة NH₃</div>'
      + '<div style="font-size:30px;font-weight:800;color:' + col + ';direction:ltr;text-align:right">' + n(nh3, 3) + ' <span style="font-size:14px">mg/L NH₃-N</span></div>'
      + '<div style="font-size:13px">' + (lvl === 'crit' ? '🔴 خطر — فوق ' + L.crit + ': قلّل العلف أو وقّفه، غيّر مية، ومتعلّيش الـ pH' : lvl === 'warn' ? '🟠 انتبه — فوق ' + L.warn + ': قلّل العلف وقيس تاني بكرة' : '🟢 في الأمان (أقل من ' + L.warn + ')') + '</div>'
      + '<div style="font-size:12px;color:var(--muted);margin-top:6px">' + n(f * 100, 2) + '٪ من الـ TAN حرة عند pH ' + ph + ' و' + tp + '° · كـ NH₃ (مش NH₃-N) = ' + n(nh3 * 17 / 14, 3) + ' mg/L</div></div>';
  }
  h += '<div class="card" style="margin-bottom:12px"><div style="font-weight:800;margin-bottom:6px">أعلى TAN مسموح عند pH ' + ph + ' و' + tp + '°</div>'
    + '<div style="display:flex;gap:16px;flex-wrap:wrap;font-size:14px"><div>🟠 تحذير: <b id="nh3-maxw">' + n(L.warn / f, 2) + '</b> mg/L</div><div>🔴 خطر: <b id="nh3-maxc">' + n(L.crit / f, 2) + '</b> mg/L</div></div></div>';
  var rows = [], p;
  for(p = 6.5; p <= 8.76; p += 0.25){ var fr = daNH3Frac(p, tp), on = Math.abs(p - ph) < 0.125; rows.push('<tr' + (on ? ' style="background:#eff6ff;font-weight:800"' : '') + '><td>' + n(p, 2) + '</td><td>' + n(fr * 100, 2) + '٪</td><td>' + n(L.warn / fr, 2) + '</td><td>' + n(L.crit / fr, 2) + '</td>' + (tan !== null ? '<td>' + n(tan * fr, 3) + '</td>' : '') + '</tr>'); }
  h += '<div class="card"><div style="font-weight:800;margin-bottom:6px">لو الـ pH اتغيّر (عند ' + tp + '°)</div><table id="nh3-table" style="width:100%;border-collapse:collapse;font-size:13px;text-align:center" dir="ltr"><thead><tr style="background:#edf4f1;text-transform:none"><th style="text-transform:none">pH</th><th>% free</th><th>TAN max 🟠</th><th>TAN max 🔴</th>' + (tan !== null ? '<th>NH₃ @ TAN ' + tan + '</th>' : '') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>'
    + '<div style="font-size:11px;color:var(--muted);margin-top:6px">الحدود من إعدادات التنبيهات للمزرعة (أمونيا حرة: تحذير ' + L.warn + ' · خطر ' + L.crit + ' mg/L NH₃-N). المعادلة: Emerson وآخرين 1975.</div></div>';
  return h;
}
function daNH3CalcSet(k, v){ var st = daNH3CalcState(); st[k] = v; st.srcNote = ''; var s = document.getElementById('nh3-src'); if(s) s.textContent = ''; var o = document.getElementById('nh3-out'); if(o) o.innerHTML = daNH3CalcOut(); }
function daNH3CalcFarm(f){ var st = daNH3CalcState(); st.farm = f; st.sec = ''; show('nh3-calc', true); }
function daNH3CalcSec(sec){
  var st = daNH3CalcState(); st.sec = sec; if(!sec){ show('nh3-calc', true); return; }
  var tanR = null, today = daToday(), from = daAddDays(today, -10);
  getTX().forEach(function(t){ if(t.deleted || t.type !== 'water_quality' || !t.date || t.date < from || t.date > today || daNH3SecOf(t) !== sec) return;
    var v = daNH3Num(t.ammonia); if(v === null) return; if(!tanR || t.date > tanR.date || (t.date === tanR.date && v > tanR.v)) tanR = {date:t.date, v:v, t:t}; });
  var p = daNH3Pair(sec, tanR ? tanR.date : today, tanR ? tanR.t.ph : null, tanR ? tanR.t.temp : null, 'section');
  if(!tanR || p.ph === null || p.temp === null){   // no TAN, or no pH / °C near it: the section's latest pH / °C
    var q = daNH3Pair(sec, today, null, null, 'section'); if(p.ph === null) p.ph = q.ph; if(p.temp === null) p.temp = q.temp; }
  st.tan = tanR ? String(tanR.v) : ''; st.ph = p.ph === null ? '' : String(p.ph); st.temp = p.temp === null ? '' : String(p.temp);
  st.srcNote = (tanR ? 'TAN من قراية ' + tanR.date : 'مفيش TAN آخر ١٠ أيام') + ' · pH والحرارة: ' + (p.ph === null || p.temp === null ? 'مش كاملين' : (p.date || ''));
  show('nh3-calc', true);
}

// ── (2) live under each TAN box of the weekly testing sheet ──
function daNH3WqwOne(i){
  var el = document.getElementById('wqw-' + i + '-nh3'), inp = document.getElementById('wqw-' + i + '-ammonia'), st = window._wqs || {};
  if(!el || !inp) return;
  var sec = (typeof daWqwSecs === 'function' ? daWqwSecs(st.farm) : [])[i], tan = daNH3Num(inp.value);
  if(!sec || tan === null){ el.innerHTML = ''; return; }
  var r = daNH3Status(String(sec).split('.')[0], sec, st.date || daToday(), tan, null, null, 'section');
  el.innerHTML = r.basis === 'nh3'
    ? '<span style="color:' + daNH3Color(r.lvl) + ';font-weight:700">NH₃ ' + r.nh3.toFixed(3) + '</span> <span style="color:var(--muted)">pH ' + r.ph + ' · ' + r.temp + '°</span>'
    : '<span style="color:' + daNH3Color(r.lvl) + '">مفيش pH/حرارة للسكشن</span>';
  el.dataset.lvl = r.lvl;
}
function daNH3WqwAll(){ document.querySelectorAll('[id^="wqw-"][id$="-ammonia"]').forEach(function(e){ var m = e.id.match(/^wqw-(\d+)-ammonia$/); if(m) daNH3WqwOne(m[1]); }); }

if(!window._daNH3Wrapped){
  window._daNH3Wrapped = true;
  VIEWS['nh3-calc'] = renderNH3Calc; VIEW_PERMS['nh3-calc'] = 'view_dashboard';
  var _cavNH3 = canAccessView;   // admin, engineer and manager (workers see the live value on the weekly sheet)
  canAccessView = function(v){ if(v === 'nh3-calc') return !!currentUser && ['admin', 'engineer', 'manager'].indexOf(currentUserRole) >= 0; return _cavNH3.apply(this, arguments); };
  var gNH3 = DA_NAV.filter(function(g){ return g.id === 'prod'; })[0];
  if(gNH3 && !gNH3.items.some(function(i){ return i[0] === 'nh3-calc'; })){
    var iNH3 = gNH3.items.map(function(i){ return i[0]; }).indexOf('ras-load');
    gNH3.items.splice(iNH3 < 0 ? gNH3.items.length : iNH3 + 1, 0, ['nh3-calc', '🧮', 'حاسبة الأمونيا الحرة', 'Free Ammonia']);
  }
  var _wqsPreNH3 = VIEWS['wq-sheet'];
  if(_wqsPreNH3) VIEWS['wq-sheet'] = function(){
    var h = _wqsPreNH3.apply(this, arguments); if(typeof h !== 'string' || !(window._wqs && window._wqs.mode === 'weekly')) return h;
    h = h.replace(/(<input id="wqw-(\d+)-ammonia"[^>]*\/>)/g, '$1<div class="nh3-live" id="wqw-$2-nh3" style="font-size:10px;margin-top:2px;white-space:nowrap"></div>');
    h = h.replace('</tbody></table></div>', '</tbody></table></div><div style="font-size:11px;color:var(--muted);margin-top:4px">تحت الـ TAN: الأمونيا الحرة محسوبة من pH وحرارة السكشن لنفس اليوم — ' + (canAccessView('nh3-calc') ? '<a href="#" onclick="show(&quot;nh3-calc&quot;);return false">🧮 الحاسبة</a>' : '') + '</div>');
    setTimeout(daNH3WqwAll, 0);
    return h;
  };
  document.addEventListener('input', function(e){ var m = e.target && e.target.id && e.target.id.match(/^wqw-(\d+)-ammonia$/); if(m) daNH3WqwOne(m[1]); });
  // the app's water-quality table: the box holds TAN (owner) — label it so, and judge it the right way round
  // (the old limits flagged values BELOW 0.02 / 0.05; nitrite / nitrate / turbidity had the same flip)
  WQ_PARAMS.forEach(function(p){
    if(p.id === 'ammonia'){ p.lbl = 'TAN'; p.max = 10; p.warn = [null, DA_NH3_TAN.warn]; p.alarm = [null, DA_NH3_TAN.crit]; }
    else if(p.id === 'nitrite'){ p.lbl = 'NO₂-N'; p.warn = [null, 0.5]; p.alarm = [null, 1]; }
    else if(p.id === 'nitrate'){ p.warn = [null, 150]; p.alarm = [null, 300]; }
    else if(p.id === 'turbidity'){ p.warn = [null, 30]; p.alarm = [null, 50]; }
  });
}
