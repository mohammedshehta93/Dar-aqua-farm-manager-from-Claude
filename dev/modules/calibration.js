// ══════════════════════════════════════════════════════════
//  METER CALIBRATION + TEST KITS (owner, 2026-12-06)
// ══════════════════════════════════════════════════════════
// The meters used for the readings (pH & EC, DO) and the test kits (ammonia, pH, KH, nitrite). The owner calibrates
// himself. Each meter: model, serials, place, every how many days (default 15). A calibration is a transactions record
// "calibration" (synced, in the audit trail) with the readings of the paper form; the app works out the difference and
// Pass / Fail against the form's acceptance criteria and the next due date:
//   pH: meter reading within ±0.05 of the buffer (4.00 and 7.00) and stable · EC: within ±2% of the standard and stable
//   (high standard may be N/A → single-point) · DO: difference ≤ ±0.3 mg/L, stable, 3 readings, water 26–30 °C; the
//   100 % saturation reference is offered from the temperature and salinity (Benson & Krause / APHA).
// Kits: lot, opened, expiry. Alerts (generateAlerts → dashboard 🔔 and the alerts page, for whoever may calibrate):
// due within 2 days → warn; due today / overdue / last one failed → critical; never calibrated → warn; a kit expiring
// within 30 days → warn, expired → critical. Print: the company form (DO page, pH & EC page) filled from a record, or
// blank with the meter's details for hand-filling. Serials live in the farm's synced settings, never in the code.
var DA_CLB_KEY = 'daracqua_settings_v2_calib';   // synced: {devices:[…], warn:2, kitWarn:30}
var DA_CLB_KINDS = {phec:{ar:'جهاز pH و EC', en:'pH & EC Meter', icon:'⚗️', every:15}, do:{ar:'جهاز الأكسجين DO', en:'DO Meter', icon:'🫧', every:15}, kit:{ar:'كيت قياس', en:'Test kit', icon:'🧪'}};
var DA_CLB_KITS = {ammonia:'Ammonia (TAN)', ph:'pH', kh:'KH (alkalinity)', nitrite:'Nitrite (NO₂)'};
var DA_CLB_HOW = {
  phec:['نضّف الإلكترود بمية مقطرة ونشّفه بمنديل من غير ما تحكّه', 'pH: حطه في بافر 7.00 لحد ما القراية تثبت واعمل المعايرة، وبعدين بافر 4.00', 'القراية لازم تبقى في حدود ±0.05 من قيمة البافر وثابتة',
    'EC: اشطف وحطه في المحلول القياسي (Low) لحد ما يثبت واعمل المعايرة — والـ High لو موجود', 'القراية في حدود ±2% من قيمة المحلول', 'رجّع الإلكترود في محلول التخزين وسجّل'],
  do:['اتأكد إن الممبرين سليمة ونضيفة ومفيهاش نقط مية من برة', 'حط البروب في هوا رطب في الضل قريب من سطح المية — بعيد عن الشمس والهوا الشديد',
    'استنى لحد ما قراية الحرارة على الجهاز تثبت (كام دقيقة) وبعدين اعمل معايرة الهوا (100%)', 'اكتب حرارة المية والملوحة — الأداة بتحسب القيمة المرجعية من جدول التشبع',
    'سجّل 3 قرايات ثابتة ورا بعض: الفرق عن المرجع ≤ ±0.3 mg/L'],
  kit:['شوف تاريخ الانتهاء ورقم التشغيلة (Lot) على العلبة', 'لما تفتح علبة جديدة سجّل تاريخ الفتح والتشغيلة', 'الكيت المنتهي نتايجه مش موثوقة — غيّره قبل ما ينتهي']};
function daClbCfg(){ var c = {}; try{ c = JSON.parse(localStorage.getItem(DA_CLB_KEY) || '{}') || {}; }catch(e){}
  c.devices = Array.isArray(c.devices) ? c.devices : []; c.warn = c.warn != null ? +c.warn : 2; c.kitWarn = c.kitWarn != null ? +c.kitWarn : 30; return c; }
function daClbSave(c){ localStorage.setItem(DA_CLB_KEY, JSON.stringify(c)); }
function daClbCan(){ return !!currentUser && (currentUserRole === 'admin' || (typeof daHas === 'function' && daHas('calibrate'))); }
function daClbDev(id){ return daClbCfg().devices.filter(function(d){ return d.id === id; })[0] || null; }
function daClbName(d){ return d ? (d.name || (d.kind === 'kit' ? 'كيت ' + (DA_CLB_KITS[d.param] || '') : (DA_CLB_KINDS[d.kind] || {}).ar) + (d.model ? ' — ' + d.model : '')) : ''; }
function daClbRecs(id){ return getTX().filter(function(t){ return t.type === 'calibration' && !t.deleted && (!id || t.device === id); })
  .sort(function(a, b){ return (b.date + (b.time || '') + (b.ts || '')).localeCompare(a.date + (a.time || '') + (a.ts || '')); }); }
function daClbN(v){ if(v === null || v === undefined || v === '') return null; var x = parseFloat(String(v).replace(',', '.').replace(/[٠-٩]/g, function(c){ return c.charCodeAt(0) - 0x660; })); return isNaN(x) ? null : x; }

// DO at 100 % saturation, mg/L, 1 atm (APHA 4500-O / Benson & Krause), temperature °C, salinity ppt
function daClbDoSat(temp, sal){
  var t = daClbN(temp), s = daClbN(sal) || 0; if(t === null || t < 0 || t > 45) return null; var T = t + 273.15;
  var ln = -139.34411 + 1.575701e5 / T - 6.642308e7 / (T * T) + 1.2438e10 / (T * T * T) - 8.621949e11 / (T * T * T * T) - s * (1.7674e-2 - 10.754 / T + 2140.7 / (T * T));
  return +Math.exp(ln).toFixed(2);
}
// the reference table (owner 2026-12-06): mg/L at 100 % air saturation, 760 mmHg, by water temperature (0.5 °C steps)
// and salinity. On the DO calibration screen (the row of the typed temperature lit) and printed as page 2 of the DO form.
var DA_CLB_SAT_SAL = [0, 0.5, 1, 2];
function daClbSatTable(print, temp, sal){
  var t0 = daClbN(temp), rows = [], cols = DA_CLB_SAT_SAL.slice(), sv = daClbN(sal);
  if(sv !== null && cols.indexOf(sv) < 0){ cols.push(sv); cols.sort(function(a, b){ return a - b; }); }
  for(var t = print ? 20 : 24; t <= (print ? 35 : 33) + 1e-9; t += 0.5) rows.push(+t.toFixed(1));
  var near = t0 === null ? null : rows.reduce(function(a, r){ return a === null || Math.abs(r - t0) < Math.abs(a - t0) ? r : a; }, null);
  var cs = print ? 'border:1px solid #000;padding:1px 4px!important;font-size:8.5pt;height:.46cm;text-align:center' : 'padding:4px 6px;border-bottom:1px solid var(--line);text-align:center;font-size:12px';
  var hs = print ? cs + ';background:#d9d9d9;font-weight:700' : cs + ';background:var(--light);font-weight:800';
  return '<table class="cal-sat" style="width:100%;border-collapse:collapse;table-layout:fixed" dir="ltr"><tr><th style="' + hs + '">Temp (°C)</th>' + cols.map(function(c){ return '<th style="' + hs + (c === sv ? ';color:#0f766e' : '') + '">' + c + ' ppt</th>'; }).join('') + '</tr>'
    + rows.map(function(r){ var on = r === near && !print; return '<tr' + (on ? ' class="cal-sat-on" style="background:#ccfbf1;font-weight:800"' : '') + '><td style="' + cs + ';font-weight:700">' + r.toFixed(1) + '</td>' + cols.map(function(c){ return '<td style="' + cs + (c === sv && !print ? ';background:#f0fdfa' : '') + (on && c === sv ? ';background:#99f6e4' : '') + '">' + daClbDoSat(r, c).toFixed(2) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
}
// ── the verdicts (same criteria as the paper form) ──
function daClbEvalPhec(d){
  var out = {rows:{}, ph:'', ec:'', why:[]};
  [['ph4', 4], ['ph7', 7]].forEach(function(x){ var r = d[x[0]] || {}, v = daClbN(r.read); if(v === null){ out.rows[x[0]] = ''; return; }
    var ok = Math.abs(v - x[1]) <= 0.05 + 1e-9 && r.stable !== 'no'; out.rows[x[0]] = ok ? 'ok' : 'bad';
    if(!ok) out.why.push('pH ' + x[1].toFixed(2) + ': ' + (r.stable === 'no' ? 'not stable' : 'reading ' + v + ' outside ±0.05')); });
  out.ph = out.rows.ph4 && out.rows.ph7 ? (out.rows.ph4 === 'ok' && out.rows.ph7 === 'ok' ? 'pass' : 'fail') : (out.rows.ph4 || out.rows.ph7 ? 'fail' : '');
  if(out.ph === 'fail' && !(out.rows.ph4 && out.rows.ph7)) out.why.push('pH: both buffers (4.00 and 7.00) needed');
  var ecAny = false, ecBad = false;
  ['ecLo', 'ecHi'].forEach(function(k){ var r = d[k] || {}, sd = daClbN(r.std), v = daClbN(r.read); if(sd === null || v === null || sd <= 0){ out.rows[k] = sd === null && v === null ? 'na' : ''; return; }
    ecAny = true; var pct = (v - sd) / sd * 100, ok = Math.abs(pct) <= 2 + 1e-9 && r.stable !== 'no'; out.rows[k] = ok ? 'ok' : 'bad'; out.rows[k + 'Pct'] = pct;
    if(!ok){ ecBad = true; out.why.push('EC ' + (k === 'ecLo' ? 'low' : 'high') + ': ' + (r.stable === 'no' ? 'not stable' : (pct >= 0 ? '+' : '') + pct.toFixed(1) + '% outside ±2%')); } });
  out.ec = ecAny ? (ecBad || out.rows.ecLo !== 'ok' ? 'fail' : 'pass') : '';
  if(ecAny && out.rows.ecLo !== 'ok' && out.rows.ecLo !== 'bad') out.why.push('EC: the low standard is needed');
  out.single = ecAny && out.rows.ecHi === 'na';
  out.result = !out.ph && !out.ec ? '' : (out.ph !== 'fail' && out.ec !== 'fail' && out.ph === 'pass' ? 'pass' : 'fail');
  if(!out.ph && out.ec) out.why.push('pH not calibrated');
  return out;
}
function daClbEvalDo(d){
  var out = {rows:[], result:'', why:[]}, n = 0, okN = 0, t = daClbN(d.temp);
  (d.rows || []).forEach(function(r, i){ var v = daClbN(r.read), ref = daClbN(r.ref); if(v === null || ref === null){ out.rows[i] = null; return; }
    var diff = v - ref, ok = Math.abs(diff) <= 0.3 + 1e-9 && r.stable !== 'no'; n++; if(ok) okN++; out.rows[i] = {diff:diff, ok:ok};
    if(!ok) out.why.push('Reading ' + (i + 1) + ': ' + (r.stable === 'no' ? 'not stable' : 'difference ' + (diff >= 0 ? '+' : '') + diff.toFixed(2) + ' outside ±0.3')); });
  if(!n) return out;
  if(n < 3) out.why.push(n + ' reading' + (n > 1 ? 's' : '') + ' — the form needs 3 consecutive stable readings');
  if(d.tempStable === 'no') out.why.push('Probe temperature not stable before calibration');
  // water temperature: a note, not a failure (owner 2026-12-06) — the meter compensates; what matters is a settled probe
  out.notes = t !== null && (t < 26 || t > 30) ? ['Water ' + t + ' °C — outside the usual 26–30 °C'] : [];
  out.result = n >= 3 && okN === n && d.tempStable !== 'no' ? 'pass' : 'fail';
  return out;
}
function daClbEval(kind, d){ return kind === 'do' ? daClbEvalDo(d) : daClbEvalPhec(d); }

// ── where each item stands ──
function daClbStatus(dev, today){
  today = today || daToday(); var c = daClbCfg();
  if(dev.kind === 'kit'){
    if(!dev.expiry) return {lvl:'info', code:'noexp', days:null, txt:'مفيش تاريخ انتهاء متسجل'};
    var k = daDaysBetween(today, dev.expiry);
    return k < 0 ? {lvl:'crit', code:'expired', days:k, txt:'منتهي من ' + (-k) + ' يوم'} : k <= c.kitWarn ? {lvl:'warn', code:'expiring', days:k, txt:'بينتهي بعد ' + k + ' يوم'} : {lvl:'ok', code:'ok', days:k, txt:'صالح لحد ' + daPpDmyC(dev.expiry)};
  }
  var last = daClbRecs(dev.id)[0];
  if(!last) return {lvl:'warn', code:'never', days:null, txt:'مفيش معايرة متسجلة'};
  var due = last.next || daAddDays(last.date, +dev.every || 15), n = daDaysBetween(today, due), base = {due:due, last:last, days:n};
  if(last.result === 'fail') return Object.assign(base, {lvl:'crit', code:'failed', txt:'آخر معايرة (' + daPpDmyC(last.date) + ') فشلت'});
  if(n < 0) return Object.assign(base, {lvl:'crit', code:'overdue', txt:'المعايرة متأخرة ' + (-n) + ' يوم (كانت ' + daPpDmyC(due) + ')'});
  if(n === 0) return Object.assign(base, {lvl:'crit', code:'today', txt:'المعايرة النهارده'});
  if(n <= c.warn) return Object.assign(base, {lvl:'warn', code:'soon', txt:'المعايرة بعد ' + n + ' يوم (' + daPpDmyC(due) + ')'});
  return Object.assign(base, {lvl:'ok', code:'ok', txt:'الجاية ' + daPpDmyC(due) + ' (بعد ' + n + ' يوم)'});
}
function daPpDmyC(d){ var p = String(d || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : (d || ''); }
function daClbAlerts(){
  if(!daClbCan()) return [];
  var out = [];
  daClbCfg().devices.filter(function(d){ return d.active !== false; }).forEach(function(d){ var s = daClbStatus(d); if(s.lvl !== 'warn' && s.lvl !== 'crit') return;
    out.push({level:s.lvl === 'crit' ? 'critical' : 'warn', icon:d.kind === 'kit' ? '🧪' : '🎯', unit:'', section:d.location || '', cal:d.id,
      title:(d.kind === 'kit' ? 'كيت: ' : 'معايرة: ') + daClbName(d), msg:s.txt,
      action:d.kind === 'kit' ? 'غيّر الكيت وسجّل التشغيلة والانتهاء الجديدة' : 'الطريقة: ' + DA_CLB_HOW[d.kind].slice(0, 3).join(' ← ')}); });
  return out;
}

// ── the page ──
function daClbSt(){ var s = window._cal = window._cal || {}; s.mode = s.mode || 'list'; return s; }
function renderCalib(){
  var s = daClbSt();
  if(s.mode === 'edit') return daClbEditHTML(s);
  if(s.mode === 'cal') return daClbFormHTML(s);
  if(s.mode === 'hist') return daClbHistHTML(s);
  var c = daClbCfg(), devs = c.devices.filter(function(d){ return d.active !== false; }), col = {ok:'#15803d', warn:'#b45309', crit:'#b91c1c', info:'#64748b'}, bg = {ok:'#f0fdf4', warn:'#fffbeb', crit:'#fef2f2', info:'#f8fafc'};
  var h = '<div class="ph"><div><h2>🎯 معايرة الأجهزة والكيتات</h2><p style="font-size:11px;color:var(--muted)">الأجهزة اللي بتقيس بيها والكيتات — ميعاد المعايرة، الطريقة، والفورم جاهز للطباعة</p></div>'
    + '<button id="cal-add" class="savebtn" style="width:auto;padding:9px 16px" onclick="daClbOpen(&quot;edit&quot;,&quot;&quot;)">➕ أضف جهاز / كيت</button></div>';
  if(!devs.length) h += '<div class="card" style="text-align:center;padding:24px;color:var(--muted)">لسه مفيش أجهزة — اضغط "➕ أضف جهاز / كيت" وسجّل جهاز الـ pH/EC وجهاز الـ DO والكيتات</div>';
  ['phec', 'do', 'kit'].forEach(function(kind){ var L = devs.filter(function(d){ return d.kind === kind; }); if(!L.length) return;
    h += '<div style="font-weight:800;margin:14px 0 8px">' + DA_CLB_KINDS[kind].icon + ' ' + (kind === 'kit' ? 'الكيتات' : DA_CLB_KINDS[kind].ar) + '</div>';
    L.forEach(function(d){ var S = daClbStatus(d), last = S.last;
      h += '<div class="card cal-dev" data-id="' + daEsc(d.id) + '" data-lvl="' + S.lvl + '" style="margin-bottom:10px;border-inline-start:5px solid ' + col[S.lvl] + ';background:' + bg[S.lvl] + '">'
        + '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start"><div><div style="font-weight:800;font-size:15px">' + daEsc(daClbName(d)) + '</div>'
        + '<div style="font-size:12px;color:var(--muted);margin-top:2px" dir="auto">' + daEsc([d.serial ? 'S/N ' + d.serial : '', d.lot ? 'Lot ' + d.lot : '', d.location || '', d.kind !== 'kit' ? 'كل ' + (d.every || 15) + ' يوم' : (d.opened ? 'اتفتح ' + daPpDmyC(d.opened) : '')].filter(Boolean).join(' · ')) + '</div></div>'
        + '<div class="cal-st" style="font-weight:800;color:' + col[S.lvl] + '">' + (S.lvl === 'crit' ? '🔴 ' : S.lvl === 'warn' ? '🟡 ' : S.lvl === 'ok' ? '✅ ' : '') + daEsc(S.txt) + '</div></div>'
        + (last ? '<div style="font-size:12px;margin-top:6px">آخر معايرة: <b>' + daPpDmyC(last.date) + '</b> — ' + (last.result === 'pass' ? '<b style="color:#15803d">Pass</b>' : '<b style="color:#b91c1c">Fail</b>') + (last.byName ? ' · ' + daEsc(last.byName) : '') + '</div>' : '')
        + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">'
        + (kind !== 'kit' ? '<button class="cal-go" onclick="daClbOpen(&quot;cal&quot;,&quot;' + daEsc(d.id) + '&quot;)" style="padding:8px 14px;border:0;border-radius:8px;background:var(--teal);color:#fff;font:inherit;font-weight:800;cursor:pointer">✍️ سجّل معايرة</button>'
          + '<button class="cal-blank" onclick="daClbPrint(&quot;' + daEsc(d.id) + '&quot;,null)" style="' + daClbBtn() + '">🖨️ فورم فاضي</button>'
          + '<button class="cal-hist" onclick="daClbOpen(&quot;hist&quot;,&quot;' + daEsc(d.id) + '&quot;)" style="' + daClbBtn() + '">📜 السجل</button>'
          + (kind === 'do' ? '<button class="cal-sat-print" onclick="daClbPrintSat()" style="' + daClbBtn() + '">📊 جدول المرجع</button>' : '') : '')
        + '<button class="cal-edit" onclick="daClbOpen(&quot;edit&quot;,&quot;' + daEsc(d.id) + '&quot;)" style="' + daClbBtn() + '">✏️ ' + (kind === 'kit' ? 'تعديل / علبة جديدة' : 'تعديل') + '</button></div>'
        + '<details style="margin-top:8px;font-size:12px"><summary style="cursor:pointer;color:var(--teal);font-weight:700">📋 الطريقة</summary><ol style="margin:6px 0 0;padding-inline-start:20px;line-height:1.8">'
        + DA_CLB_HOW[kind].map(function(x){ return '<li>' + daEsc(x) + '</li>'; }).join('') + '</ol></details></div>'; }); });
  h += '<div class="card" style="margin-top:14px;font-size:12px;display:flex;gap:12px;flex-wrap:wrap;align-items:center">⏰ نبّهني قبل المعايرة بـ <input id="cal-warn" type="number" min="0" max="14" value="' + c.warn + '" style="width:56px;padding:5px;border:1.5px solid var(--line);border-radius:6px;font:inherit"/> يوم'
    + ' · وقبل انتهاء الكيت بـ <input id="cal-kwarn" type="number" min="0" max="120" value="' + c.kitWarn + '" style="width:60px;padding:5px;border:1.5px solid var(--line);border-radius:6px;font:inherit"/> يوم'
    + '<button onclick="daClbWarnSave()" style="' + daClbBtn() + '">💾 حفظ</button></div>';
  return h;
}
function daClbBtn(){ return 'padding:8px 12px;border:1.5px solid var(--line);border-radius:8px;background:#fff;font:inherit;font-weight:700;cursor:pointer'; }
function daClbWarnSave(){ var c = daClbCfg(), w = daClbN((document.getElementById('cal-warn') || {}).value), k = daClbN((document.getElementById('cal-kwarn') || {}).value);
  if(w !== null) c.warn = Math.max(0, Math.min(14, Math.round(w))); if(k !== null) c.kitWarn = Math.max(0, Math.min(120, Math.round(k))); daClbSave(c); toast('✅ اتحفظ'); show('calib', true); }
function daClbOpen(mode, id){ var s = daClbSt(); s.mode = mode; s.dev = id || ''; s.f = null; s.e = null; show('calib', true); }
function daClbBack(){ var s = daClbSt(); s.mode = 'list'; s.f = null; s.e = null; show('calib', true); }
function daClbInp(id, v, ph, extra){ return '<input id="' + id + '" value="' + daEsc(v == null ? '' : v) + '"' + (ph ? ' placeholder="' + daEsc(ph) + '"' : '') + ' autocomplete="off" style="width:100%;min-width:0;padding:8px 6px;border:1.5px solid var(--line);border-radius:8px;font:inherit;box-sizing:border-box"' + (extra || '') + '/>'; }
function daClbFld(label, inner){ return '<div class="field" style="margin:0"><label>' + label + '</label>' + inner + '</div>'; }

// add / edit a meter or kit
function daClbEditHTML(s){
  var d = s.dev ? daClbDev(s.dev) : null;
  if(!s.e) s.e = d ? Object.assign({}, d) : {kind:'phec', every:15, param:'ammonia'};
  var e = s.e, k = e.kind, grid = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px';
  var h = '<div class="ph"><div><h2>' + (d ? '✏️ تعديل ' + daEsc(daClbName(d)) : '➕ جهاز / كيت جديد') + '</h2></div><button onclick="daClbBack()" style="' + daClbBtn() + '">↩️ رجوع</button></div><div class="card">';
  if(!d) h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' + ['phec', 'do', 'kit'].map(function(x){ return '<button id="cal-k-' + x + '" onclick="daClbE(&quot;kind&quot;,&quot;' + x + '&quot;,1)" style="' + daClbBtn() + (k === x ? ';background:var(--teal);color:#fff;border-color:var(--teal)' : '') + '">' + DA_CLB_KINDS[x].icon + ' ' + DA_CLB_KINDS[x].ar + '</button>'; }).join('') + '</div>';
  var I = function(f, label, ph, type){ return daClbFld(label, daClbInp('cal-e-' + f, e[f], ph, ' oninput="daClbE(&quot;' + f + '&quot;,this.value)"' + (type ? ' type="' + type + '"' : '') + (f === 'serial' || f === 'probeSerial' || f === 'lot' ? ' dir="ltr"' : ''))); };
  h += '<div style="' + grid + '">';
  if(k === 'kit'){
    h += daClbFld('القياس', '<select id="cal-e-param" onchange="daClbE(&quot;param&quot;,this.value)" style="width:100%;padding:8px;border:1.5px solid var(--line);border-radius:8px;font:inherit">' + Object.keys(DA_CLB_KITS).map(function(p){ return '<option value="' + p + '"' + (e.param === p ? ' selected' : '') + '>' + DA_CLB_KITS[p] + '</option>'; }).join('') + '</select>')
      + I('name', 'الاسم / الماركة', 'مثلاً API Ammonia') + I('lot', 'رقم التشغيلة (Lot)', '') + I('opened', 'اتفتح يوم', '', 'date') + I('expiry', 'تاريخ الانتهاء *', '', 'date') + I('location', 'المكان', 'Fish House');
  } else {
    h += I('model', 'الموديل', k === 'do' ? 'OxyGuard Polaris C' : 'HI98130') + I('serial', k === 'do' ? 'Handy S/N' : 'Serial No.', '') + I('location', 'المكان', 'FH') + I('every', 'كل كام يوم معايرة', '15', 'number');
    if(k === 'do') h += I('probeSerial', 'Probe S/N', '') + I('probeMfg', 'Probe Mfg. (Week/Year)', 'W14 / 2026') + I('probeStart', 'Probe Start Date', '', 'date') + I('membrane', 'Membrane Last Replaced', '', 'date');
  }
  h += '</div><div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button id="cal-e-save" class="savebtn" style="width:auto;padding:10px 22px" onclick="daClbEditSave()">💾 حفظ</button>'
    + (d ? '<button id="cal-e-off" onclick="daClbEditOff()" style="' + daClbBtn() + ';color:#b91c1c">🗑️ شيله من القايمة</button>' : '') + '</div></div>';
  return h;
}
function daClbE(k, v, redraw){ var s = daClbSt(); s.e = s.e || {}; s.e[k] = v; if(k === 'kind' && v === 'kit') s.e.param = s.e.param || 'ammonia'; if(redraw) show('calib', true); }
function daClbEditSave(){
  var s = daClbSt(), e = s.e || {}, c = daClbCfg();
  ['name', 'model', 'serial', 'location', 'lot', 'probeSerial', 'probeMfg'].forEach(function(f){ if(e[f] != null) e[f] = String(e[f]).trim(); });
  if(e.kind === 'kit' && !e.expiry){ toast('⚠️ اكتب تاريخ انتهاء الكيت'); return; }
  if(e.kind !== 'kit'){ var ev = Math.round(daClbN(e.every) || 0); if(ev < 1 || ev > 365){ toast('⚠️ مدة المعايرة من 1 لـ 365 يوم'); return; } e.every = ev; }
  var i = -1; c.devices.forEach(function(d, j){ if(d.id === e.id) i = j; });
  if(i >= 0) c.devices[i] = e; else { e.id = 'cal' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); e.active = true; c.devices.push(e); }
  daClbSave(c);
  toast('✅ اتحفظ — ' + daClbName(e)); daClbBack();
}
function daClbEditOff(){ var s = daClbSt(), c = daClbCfg(); if(!confirm('تشيل ' + daClbName(daClbDev(s.dev)) + ' من القايمة؟ سجل المعايرات بتاعه هيفضل محفوظ.')) return;
  c.devices.forEach(function(d){ if(d.id === s.dev) d.active = false; }); daClbSave(c); toast('🗑️ اتشال من القايمة'); daClbBack(); }

// record a calibration
function daClbBlank(dev){
  var me = (getSession() || {}).name || '';
  var f = {date:daToday(), time:new Date().toTimeString().slice(0, 5), tech:me, location:dev.location || '', temp:'', corrective:'', verified:me};
  if(dev.kind === 'do') return Object.assign(f, {method:'air', salinity:'', tempStable:'yes', rows:[{}, {}, {}], probeStart:dev.probeStart || '', membrane:dev.membrane || ''});
  return Object.assign(f, {ph4:{}, ph7:{}, electrode:'good', storage:'yes', eCleaned:'yes', ecLo:{std:'', read:'', adj:'', stable:'yes'}, ecHi:{}, probe:'good', pCleaned:'yes', comp:'auto', ecCorrective:''});
}
function daClbFormHTML(s){
  var dev = daClbDev(s.dev); if(!dev){ s.mode = 'list'; return renderCalib(); }
  var f = s.f = s.f || daClbBlank(dev), k = dev.kind, grid = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px';
  var T = function(path, ph, extra){ return daClbInp('cal-f-' + path.replace(/\./g, '-'), daClbGet(f, path), ph, ' oninput="daClbF(&quot;' + path + '&quot;,this.value)"' + (extra || '')); };
  var N = function(path, ph){ return T(path, ph, ' inputmode="decimal" dir="ltr"'); };
  var Y = function(path){ var v = daClbGet(f, path) || 'yes'; return '<button type="button" id="cal-f-' + path.replace(/\./g, '-') + '" class="cal-yn" onclick="daClbTog(&quot;' + path + '&quot;,this)" style="width:100%;max-width:64px;padding:7px 0;border:1.5px solid ' + (v === 'no' ? '#fca5a5;background:#fef2f2;color:#b91c1c' : '#86efac;background:#f0fdf4;color:#15803d') + ';border-radius:8px;font:inherit;font-weight:800;cursor:pointer">' + (v === 'no' ? '✗' : '✓') + '</button>'; };
  var Sel = function(path, opts){ var v = daClbGet(f, path); return '<select id="cal-f-' + path + '" onchange="daClbF(&quot;' + path + '&quot;,this.value)" style="width:100%;padding:8px;border:1.5px solid var(--line);border-radius:8px;font:inherit">' + opts.map(function(o){ return '<option value="' + o[0] + '"' + (v === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; };
  var th = 'padding:5px 2px;background:var(--light);font-size:11px;text-transform:none;letter-spacing:0', td = 'padding:3px 2px;font-size:12px';
  var h = '<div class="ph"><div><h2>✍️ معايرة ' + daEsc(daClbName(dev)) + '</h2><p style="font-size:11px;color:var(--muted)" dir="ltr">' + daEsc(dev.serial ? 'S/N ' + dev.serial : '') + '</p></div><button onclick="daClbBack()" style="' + daClbBtn() + '">↩️ رجوع</button></div>'
    + '<details class="card" style="margin-bottom:10px;font-size:12.5px" open><summary style="cursor:pointer;font-weight:800">📋 الطريقة</summary><ol style="margin:6px 0 0;padding-inline-start:20px;line-height:1.8">' + DA_CLB_HOW[k].map(function(x){ return '<li>' + daEsc(x) + '</li>'; }).join('') + '</ol></details>'
    + '<div class="card" style="margin-bottom:10px"><div style="' + grid + '">' + daClbFld('التاريخ', T('date', '', ' type="date" max="' + daToday() + '"')) + daClbFld('الوقت', T('time', '', ' type="time"')) + daClbFld('الفني (Technician)', T('tech'))
    + daClbFld('المكان', T('location')) + daClbFld('حرارة المية °م', N('temp', '28'));
  if(k === 'do') h += daClbFld('الملوحة ppt', N('salinity', '0.4')) + daClbFld('طريقة المعايرة', Sel('method', [['air', 'Air (100% saturation)'], ['zero', 'Zero-point (Na₂SO₃)']]))
    + daClbFld('Membrane Last Replaced', T('membrane', '', ' type="date"')) + daClbFld('حرارة البروب ثبتت قبل المعايرة؟', Y('tempStable'));
  h += '</div></div>';
  if(k === 'do'){
    var ref = f.method === 'air' ? daClbDoSat(f.temp, f.salinity) : 0;
    h += '<div class="card" style="margin-bottom:10px"><div style="font-weight:800;margin-bottom:6px">القرايات</div>'
      + '<div style="font-size:12px;color:var(--muted);margin-bottom:8px" id="cal-ref-hint">' + (f.method === 'air' ? (ref != null ? 'القيمة المرجعية من جدول التشبع عند ' + f.temp + '°م و ' + (f.salinity || 0) + ' ppt = <b dir="ltr">' + ref + ' mg/L</b> — <a href="#" onclick="daClbUseRef();return false">حطها في القرايات</a>' : 'اكتب حرارة المية عشان الأداة تحسب القيمة المرجعية') : 'Zero-point: القيمة المرجعية 0') + '</div>'
      + '<table class="cal-rt" style="width:100%;border-collapse:collapse;table-layout:fixed"><colgroup><col style="width:7%"/><col style="width:19%"/><col style="width:19%"/><col style="width:19%"/><col style="width:14%"/><col style="width:13%"/><col style="width:9%"/></colgroup><tr><th style="' + th + '">#</th><th style="' + th + '">Time</th><th style="' + th + '">Meter</th><th style="' + th + '">Ref.</th><th style="' + th + '">Diff.</th><th style="' + th + '">Stable</th><th style="' + th + '">OK</th></tr>'
      + [0, 1, 2].map(function(i){ return '<tr><td style="' + td + ';text-align:center;font-weight:700">' + (i + 1) + '</td><td style="' + td + '">' + T('rows.' + i + '.time', '12:00', ' inputmode="numeric" dir="ltr"') + '</td><td style="' + td + '">' + N('rows.' + i + '.read') + '</td><td style="' + td + '">' + N('rows.' + i + '.ref') + '</td><td style="' + td + ';text-align:center" dir="ltr" id="cal-diff-' + i + '"></td><td style="' + td + ';text-align:center">' + Y('rows.' + i + '.stable') + '</td><td style="' + td + ';text-align:center;font-weight:800" id="cal-acc-' + i + '"></td></tr>'; }).join('')
      + '</table><div style="font-size:11px;color:var(--muted);margin-top:4px">mg/L</div>'
      + '<details id="cal-sat-box" style="margin-top:10px"><summary style="cursor:pointer;color:var(--teal);font-weight:800;font-size:13px">📊 جدول المرجع — الأكسجين عند التشبع 100% لكل حرارة</summary><div style="font-size:11px;color:var(--muted);margin:6px 0">mg/L عند 760 mmHg (مستوى سطح البحر) — السطر الملوّن = حرارة المية اللي كتبتها</div><div id="cal-sat-tbl" style="max-height:340px;overflow-y:auto">' + daClbSatTable(false, f.temp, f.salinity) + '</div></details></div>';
  } else {
    var row = function(key, label, buf, kind2){ return '<tr><td style="' + td + ';font-weight:700">' + label + '</td><td style="' + td + '">' + (kind2 === 'ec' ? N(key + '.std', key === 'ecHi' ? 'N/A' : '6.44') : '<b dir="ltr">' + buf + '</b>') + '</td><td style="' + td + '">' + N(key + '.read') + '</td><td style="' + td + '">' + N(key + '.adj') + '</td><td style="' + td + ';text-align:center">' + Y(key + '.stable') + '</td><td style="' + td + ';text-align:center;font-size:12px">' + (kind2 === 'ec' ? '±2%' : '±0.05') + '</td><td style="' + td + ';text-align:center;font-weight:800;font-size:11px" dir="ltr" id="cal-ok-' + key + '"></td></tr>'; };
    var hd = function(a){ return '<colgroup><col style="width:20%"/><col style="width:16%"/><col style="width:16%"/><col style="width:16%"/><col style="width:12%"/><col style="width:9%"/><col style="width:11%"/></colgroup><tr><th style="' + th + '">' + a + '</th><th style="' + th + '">Value</th><th style="' + th + '">Meter</th><th style="' + th + '">Adjusted</th><th style="' + th + '">Stable</th><th style="' + th + ';font-size:10px">Range</th><th style="' + th + '">OK</th></tr>'; };
    h += '<div class="card" style="margin-bottom:10px"><div style="font-weight:800;margin-bottom:8px">A — pH Calibration</div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;table-layout:fixed;min-width:340px">' + hd('Buffer') + row('ph4', 'pH 4', '4.00') + row('ph7', 'pH 7', '7.00') + '</table></div>'
      + '<div style="' + grid + ';margin-top:10px">' + daClbFld('Electrode Condition', Sel('electrode', [['good', 'Good'], ['replace', 'Needs Replacement']])) + daClbFld('Storage Solution Used', Y('storage')) + daClbFld('Electrode Cleaned?', Y('eCleaned')) + daClbFld('Corrective Action (pH)', T('corrective')) + '</div></div>'
      + '<div class="card" style="margin-bottom:10px"><div style="font-weight:800;margin-bottom:8px">B — EC Calibration <span style="font-weight:400;font-size:12px;color:var(--muted)">(الـ High سيبه فاضي لو مش موجود = Single-point)</span></div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;table-layout:fixed;min-width:340px">' + hd('Standard') + row('ecLo', 'Low', '', 'ec') + row('ecHi', 'High', '', 'ec') + '</table></div>'
      + '<div style="' + grid + ';margin-top:10px">' + daClbFld('Probe Condition', Sel('probe', [['good', 'Good'], ['replace', 'Needs Replacement']])) + daClbFld('Probe Cleaned?', Y('pCleaned')) + daClbFld('Temp. Compensation', Sel('comp', [['auto', 'Auto'], ['manual', 'Manual']])) + daClbFld('Corrective Action (EC)', T('ecCorrective')) + '</div></div>';
  }
  h += '<div class="card" style="margin-bottom:10px"><div style="' + grid + '">' + (k === 'do' ? daClbFld('Corrective Action', T('corrective')) : '') + daClbFld('Verified by', T('verified')) + '</div>'
    + '<div id="cal-verdict" style="margin-top:12px;padding:10px;border-radius:10px;font-weight:800"></div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button id="cal-save" class="savebtn" style="width:auto;padding:10px 22px" onclick="daClbSaveRec(false)">💾 حفظ</button><button id="cal-save-print" onclick="daClbSaveRec(true)" style="' + daClbBtn() + '">💾 حفظ و 🖨️ طباعة</button></div></div>';
  setTimeout(daClbLive, 0);
  return h;
}
function daClbGet(o, path){ return path.split('.').reduce(function(a, k){ return a == null ? undefined : a[k]; }, o); }
function daClbF(path, v){ var s = daClbSt(), f = s.f, p = path.split('.'), o = f; for(var i = 0; i < p.length - 1; i++){ o[p[i]] = o[p[i]] || (/^\d+$/.test(p[i + 1]) ? [] : {}); o = o[p[i]]; } o[p[p.length - 1]] = v;
  if(window._daActiveTab) window._daActiveTab.dirty = true;
  if(path === 'method' || ((path === 'temp' || path === 'salinity') && daClbDev(s.dev).kind === 'do')){ var hint = document.getElementById('cal-ref-hint'); if(path === 'method') return show('calib', true);
    var stb = document.getElementById('cal-sat-tbl'); if(stb){ stb.innerHTML = daClbSatTable(false, f.temp, f.salinity); var on = stb.querySelector('.cal-sat-on'); if(on) stb.scrollTop = Math.max(0, on.offsetTop - 120); }
    var ref = daClbDoSat(f.temp, f.salinity); if(hint) hint.innerHTML = ref != null ? 'القيمة المرجعية من جدول التشبع عند ' + daEsc(f.temp) + '°م و ' + daEsc(f.salinity || 0) + ' ppt = <b dir="ltr">' + ref + ' mg/L</b> — <a href="#" onclick="daClbUseRef();return false">حطها في القرايات</a>' : 'اكتب حرارة المية عشان الأداة تحسب القيمة المرجعية'; }
  daClbLive(); }
function daClbTog(path, b){ var v = daClbGet(daClbSt().f, path) === 'no' ? 'yes' : 'no'; daClbF(path, v);
  if(b){ b.textContent = v === 'no' ? '✗' : '✓'; b.style.borderColor = v === 'no' ? '#fca5a5' : '#86efac'; b.style.background = v === 'no' ? '#fef2f2' : '#f0fdf4'; b.style.color = v === 'no' ? '#b91c1c' : '#15803d'; } }
function daClbUseRef(){ var s = daClbSt(), f = s.f, ref = f.method === 'air' ? daClbDoSat(f.temp, f.salinity) : 0; if(ref == null) return;
  f.rows = f.rows || [{}, {}, {}]; f.rows.forEach(function(r, i){ r.ref = String(ref); var e = document.getElementById('cal-f-rows-' + i + '-ref'); if(e) e.value = ref; }); daClbLive(); }
function daClbLive(){
  var s = daClbSt(), dev = daClbDev(s.dev), f = s.f, box = document.getElementById('cal-verdict'); if(!dev || !f || !box) return;
  var E = daClbEval(dev.kind, f), mark = function(v){ return v === 'ok' ? '<span style="color:#15803d">✓</span>' : v === 'bad' ? '<span style="color:#b91c1c">✗</span>' : v === 'na' ? '<span style="color:var(--muted);font-size:11px">N/A</span>' : ''; };
  if(dev.kind === 'do') [0, 1, 2].forEach(function(i){ var r = E.rows[i], a = document.getElementById('cal-acc-' + i), d = document.getElementById('cal-diff-' + i);
    if(d) d.textContent = r ? (r.diff >= 0 ? '+' : '') + r.diff.toFixed(2) : ''; if(a) a.innerHTML = r ? mark(r.ok ? 'ok' : 'bad') : ''; });
  else ['ph4', 'ph7', 'ecLo', 'ecHi'].forEach(function(k){ var e = document.getElementById('cal-ok-' + k); if(e) e.innerHTML = mark(E.rows[k]) + (E.rows[k + 'Pct'] != null ? ' <span style="font-size:11px;font-weight:400" dir="ltr">' + (E.rows[k + 'Pct'] >= 0 ? '+' : '') + E.rows[k + 'Pct'].toFixed(1) + '%</span>' : ''); });
  var nx = daAddDays(f.date || daToday(), +dev.every || 15);
  box.style.background = E.result === 'pass' ? '#dcfce7' : E.result === 'fail' ? '#fee2e2' : 'var(--light)';
  box.innerHTML = !E.result ? '⏳ اكتب القرايات' : (E.result === 'pass' ? '✅ Pass' : '❌ Fail')
    + (dev.kind !== 'do' ? ' <span style="font-weight:400;font-size:12px">(pH: ' + (E.ph || '—') + ' · EC: ' + (E.ec || '—') + (E.single ? ', single-point' : '') + ')</span>' : '')
    + (E.why.length ? '<div style="font-weight:400;font-size:12px;margin-top:4px" dir="ltr">' + E.why.map(daEsc).join('<br>') + '</div>' : '')
    + (E.notes && E.notes.length ? '<div style="font-weight:400;font-size:12px;margin-top:4px;color:#b45309" dir="ltr">⚠️ ' + E.notes.map(daEsc).join('<br>') + '</div>' : '')
    + '<div style="font-weight:400;font-size:12px;margin-top:4px">المعايرة الجاية: <b>' + daPpDmyC(nx) + '</b>' + (E.result === 'fail' ? ' — وهيفضل التنبيه أحمر لحد معايرة ناجحة' : '') + '</div>';
}
function daClbSaveRec(andPrint){
  var s = daClbSt(), dev = daClbDev(s.dev), f = s.f; if(!dev || !f) return;
  if(!f.date || f.date > daToday()){ toast('⚠️ التاريخ'); return; }
  var E = daClbEval(dev.kind, f); if(!E.result){ toast('⚠️ اكتب القرايات الأول'); return; }
  var id = 'cal-' + dev.id + '-' + f.date + '-' + Date.now().toString(36);
  var rec = {id:id, type:'calibration', unit:'', farm:'', date:f.date, time:f.time || '', device:dev.id, kind:dev.kind, devName:daClbName(dev),
    dev:{model:dev.model || '', serial:dev.serial || '', probeSerial:dev.probeSerial || '', probeMfg:dev.probeMfg || ''}, form:JSON.parse(JSON.stringify(f)),
    result:E.result, ph:E.ph || '', ec:E.ec || '', why:E.why, notes:E.notes || [], next:daAddDays(f.date, +dev.every || 15), status:'ok', _skipValidation:true};
  addTX(rec);
  if(dev.kind === 'do' && (f.membrane || f.probeStart)){ var c = daClbCfg(); c.devices.forEach(function(d){ if(d.id === dev.id){ if(f.membrane) d.membrane = f.membrane; if(f.probeStart) d.probeStart = f.probeStart; } }); daClbSave(c); }
  if(window._daActiveTab) window._daActiveTab.dirty = false;
  toast((E.result === 'pass' ? '✅ Pass' : '❌ Fail') + ' — اتسجلت المعايرة · الجاية ' + daPpDmyC(rec.next));
  s.mode = 'list'; s.f = null; show('calib', true);
  if(andPrint) daClbPrint(dev.id, id);
}
function daClbHistHTML(s){
  var dev = daClbDev(s.dev), L = daClbRecs(s.dev);
  var h = '<div class="ph"><div><h2>📜 سجل معايرة ' + daEsc(daClbName(dev)) + '</h2></div><button onclick="daClbBack()" style="' + daClbBtn() + '">↩️ رجوع</button></div>';
  if(!L.length) return h + '<div class="card" style="color:var(--muted)">لسه مفيش معايرات</div>';
  return h + '<div class="card"><table style="width:100%;border-collapse:collapse;font-size:13px"><tr><th style="text-align:start;padding:6px">التاريخ</th><th style="text-align:start;padding:6px">النتيجة</th><th style="text-align:start;padding:6px">الجاية</th><th style="text-align:start;padding:6px">مين</th><th></th></tr>'
    + L.map(function(t){ return '<tr class="cal-rec" style="border-top:1px solid var(--line)"><td style="padding:6px">' + daPpDmyC(t.date) + ' ' + daEsc(t.time || '') + '</td><td style="padding:6px;font-weight:800;color:' + (t.result === 'pass' ? '#15803d' : '#b91c1c') + '">' + (t.result === 'pass' ? 'Pass' : 'Fail') + (t.kind === 'phec' ? ' <span style="font-weight:400;font-size:11px">pH ' + (t.ph || '—') + ' · EC ' + (t.ec || '—') + '</span>' : '') + '</td>'
      + '<td style="padding:6px">' + daPpDmyC(t.next) + '</td><td style="padding:6px">' + daEsc(t.byName || '') + '</td><td style="padding:6px"><button onclick="daClbPrint(&quot;' + daEsc(t.device) + '&quot;,&quot;' + daEsc(t.id) + '&quot;)" style="' + daClbBtn() + '">🖨️</button></td></tr>'; }).join('') + '</table></div>';
}

// ── the paper form (Calibration_Record.docx): DO page · pH & EC page ──
function daClbPrintCss(){
  var C = typeof DA_PP_C !== 'undefined' ? DA_PP_C : {tx:'#1f4e79', lt:'#dbe9f7', hd:'#1f5c99', gr:'#e7e6e6'};
  return '.cal-pg{width:21cm;min-height:29.7cm;padding:1.3cm 1.2cm 1cm;font-size:9.5pt}.cal-pg .pp-hd{width:100%}.cal-pg h3{font-size:10.5pt;margin:.45cm 0 .15cm;color:#000}'
    + '.cal-pg .m{font-size:8.5pt;font-style:italic;margin:0 0 .12cm}.cal-t{width:100%;border-collapse:collapse;table-layout:fixed}.cal-t td,.cal-t th{border:1px solid #000;padding:2px 5px!important;height:.62cm;font-size:9pt;text-align:center}'
    + '.cal-t th,.cal-t td.l{background:' + C.gr + ';font-weight:700}.cal-t td.v{font-family:inherit}.cal-crit{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:.1cm}.cal-crit td{background:#262626;color:#fff;text-align:center;padding:5px!important;font-size:9pt;border:1px solid #fff}'
    + '.cal-crit b{display:block;font-size:10pt}.cal-gap{height:.4cm;border:1px solid #000;background:' + C.gr + ';margin:.3cm 0}.cal-pg .ok{color:#15803d;font-weight:700}.cal-pg .bad{color:#b91c1c;font-weight:700}.cal-note{font-size:8.5pt;margin-top:3px;text-align:left}.cal-pg{page-break-after:always;break-after:page}.cal-pg:last-child{page-break-after:auto;break-after:auto}';
}
function daClbBox(on){ return on ? '☑' : '☐'; }
function daClbPrintPage(dev, rec){
  var f = rec ? rec.form || {} : {}, E = rec ? daClbEval(dev.kind, f) : {rows:{}}, D = rec ? Object.assign({}, dev, rec.dev || {}) : dev, v = function(x){ return daEsc(x == null ? '' : x); };
  var yn = function(x){ return !rec ? '' : x === 'no' ? '✗' : '✓'; }, okm = function(x){ return x === 'ok' ? '<span class="ok">✓</span>' : x === 'bad' ? '<span class="bad">✗</span>' : x === 'na' ? 'N/A' : ''; };
  var logo = typeof daPpLogo === 'function' ? daPpLogo() : '', company = typeof daPpCompany === 'function' ? daPpCompany() : 'Dar Aqua Agriculture';
  var title = dev.kind === 'do' ? 'DO Meter — Calibration Record' : 'pH &amp; EC Meter — Calibration Record';
  var U = function(x){ return '<u>' + (x ? v(x) : '&nbsp;') + '</u>'; };
  var h = '<div class="pp-page cal-pg"><table class="pp-hd"><tr><td class="pp-logo">' + (logo ? '<img src="' + daEsc(logo) + '" alt=""/>' : '') + '</td><td class="pp-ttl"><div class="pp-co">' + v(company) + '</div><div class="pp-tt">' + title + '</div></td>'
    + '<td class="pp-meta"><div class="pp-rev">| Rev.</div><div>Date: ' + U(rec ? daPpDmyC(rec.date) : '') + '</div><div>Technician: ' + U(f.tech) + '</div><div>Location: ' + U(f.location || (!rec ? dev.location : '')) + '</div><div>Water Temp (°C): ' + U(f.temp) + '</div></td></tr></table>';
  var sign = function(res, corr, nx){ return '<table class="cal-t"><colgroup><col style="width:22%"/><col style="width:40%"/><col style="width:18%"/><col style="width:20%"/></colgroup>'
    + '<tr><td class="l">Calibration Result</td><td>' + daClbBox(res === 'pass') + ' Pass &nbsp; ' + daClbBox(res === 'fail') + ' Fail</td><td class="l">Next Cal. Due</td><td>' + (nx ? daPpDmyC(nx) : '') + '</td></tr>'
    + '<tr><td class="l">Corrective Action</td><td colspan="3" style="text-align:left">' + v(corr) + '</td></tr><tr><td class="l">Verified by</td><td>' + v(f.verified) + '</td><td class="l">Signature</td><td></td></tr></table>'; };
  if(dev.kind === 'do'){
    h += '<h3>1. Device Information</h3><table class="cal-t"><colgroup><col style="width:22%"/><col style="width:32%"/><col style="width:22%"/><col style="width:24%"/></colgroup>'
      + '<tr><td class="l">Device Model</td><td>' + v(D.model) + '</td><td class="l">Handy S/N</td><td>' + v(D.serial) + '</td></tr>'
      + '<tr><td class="l">Probe S/N</td><td>' + v(D.probeSerial) + '</td><td class="l">Probe Mfg. Date (Week/Year)</td><td>' + v(D.probeMfg) + '</td></tr>'
      + '<tr><td class="l">Probe Start Date</td><td>' + daPpDmyC(f.probeStart || dev.probeStart || '') + '</td><td class="l">Membrane Last Replaced</td><td>' + daPpDmyC(f.membrane || dev.membrane || '') + '</td></tr>'
      + '<tr><td class="l">Calibration Method</td><td style="text-align:left">' + daClbBox(f.method === 'air') + ' Air (100% saturation)<br>' + daClbBox(f.method === 'zero') + ' Zero-point (Na₂SO₃ solution)</td><td class="l">Salinity (ppt)</td><td>' + v(f.salinity) + '</td></tr></table>'
      + '<h3>2. Calibration Readings</h3><div class="m">Method: Single-point air calibration (100% sat.) or zero-point using sodium sulphite solution</div>'
      + '<div class="cal-note" style="margin:0 0 .12cm">Probe temperature stable before calibration: ' + (rec ? daClbBox(f.tempStable !== 'no') + ' Yes &nbsp; ' + daClbBox(f.tempStable === 'no') + ' No' : '☐ Yes &nbsp; ☐ No') + '</div>'
      + '<table class="cal-t"><tr><th>Reading #</th><th>Time</th><th>Meter Reading (mg/L)</th><th>Reference Value (mg/L)</th><th>Difference</th><th>Stable? (✓/✗)</th><th>Accepted? (✓/✗)</th></tr>'
      + [0, 1, 2].map(function(i){ var r = (f.rows || [])[i] || {}, e = (E.rows || [])[i]; return '<tr><td>' + (i + 1) + '</td><td>' + v(r.time) + '</td><td>' + v(r.read) + '</td><td>' + v(r.ref) + '</td><td>' + (e ? (e.diff >= 0 ? '+' : '') + e.diff.toFixed(2) : '') + '</td><td>' + (e ? yn(r.stable) : '') + '</td><td>' + (e ? okm(e.ok ? 'ok' : 'bad') : '') + '</td></tr>'; }).join('') + '</table>'
      + (rec && E.notes && E.notes.length ? '<div class="cal-note">Note → ' + E.notes.map(daEsc).join(' · ') + '</div>' : '')
      + '<h3>3. Acceptance Criteria</h3><table class="cal-crit"><tr><td>Probe Temperature<b>Stable before calibration</b></td><td>Acceptance<b>Difference ≤ ±0.3 mg/L</b></td><td>Reference<b>DO Saturation Table</b></td><td>Min. Readings<b>3 consecutive stables</b></td></tr></table>'
      + '<h3>4. Result &amp; Sign-off</h3>' + sign(rec && rec.result, [f.corrective].concat(rec && rec.result === 'fail' ? rec.why || [] : []).filter(Boolean).join(' · '), rec && rec.next);
  } else {
    var E2 = E.rows || {}, prow = function(k, label, buf){ var r = f[k] || {}; return '<tr><td style="text-align:left">' + label + '</td><td>' + buf + '</td><td>' + v(r.read) + '</td><td>' + v(r.adj) + '</td><td>' + (r.read ? yn(r.stable) : '') + '</td><td>±0.05</td><td>' + okm(E2[k]) + '</td></tr>'; };
    var erow = function(k, label){ var r = f[k] || {}, na = rec && E2[k] === 'na'; return '<tr><td style="text-align:left">' + label + '</td><td>' + (na ? 'N/A' : v(r.std)) + '</td><td>' + v(r.read) + '</td><td>' + v(r.adj) + '</td><td>' + (r.read ? yn(r.stable) : '') + '</td><td>±2%</td><td>' + (na ? '' : okm(E2[k])) + '</td></tr>'; };
    var hdr = function(a, b, c){ return '<tr><th>' + a + '</th><th>' + b + '</th><th>Meter Reading</th><th>Adjusted To</th><th>Stable? (✓/✗)</th><th>Acceptance Range</th><th>' + c + '</th></tr>'; };
    h += '<h3>Device Information — ' + v(D.model) + '</h3><table class="cal-t"><colgroup><col style="width:22%"/><col style="width:28%"/><col style="width:22%"/><col style="width:28%"/></colgroup>'
      + '<tr><td class="l">Device Model</td><td>' + v(D.model) + '</td><td class="l">Serial No.</td><td>' + v(D.serial) + '</td></tr><tr><td class="l">Location / Area</td><td>' + v(f.location || (!rec ? dev.location : '')) + '</td><td class="l">Water Temp (°C)</td><td>' + v(f.temp) + '</td></tr></table>'
      + '<div class="cal-gap"></div><h3>Section A — pH Calibration</h3><div class="m">Method: 2-point buffer calibration using certified buffer solutions</div>'
      + '<table class="cal-t">' + hdr('Buffer Solution', 'Buffer Value', 'Accepted? (✓/✗)') + prow('ph4', 'pH 4.0 Buffer', '4.00') + prow('ph7', 'pH 7.0 Buffer', '7.00') + '</table>'
      + '<h3>Electrode Condition</h3><table class="cal-t"><tr><th>Electrode Condition</th><th>Storage Solution Used</th><th>Electrode Cleaned? (✓/✗)</th></tr><tr><td>' + daClbBox(rec && f.electrode === 'good') + ' Good &nbsp; ' + daClbBox(rec && f.electrode === 'replace') + ' Needs Replacement</td><td>' + yn(f.storage) + '</td><td>' + yn(f.eCleaned) + '</td></tr></table>'
      + '<h3>pH Result &amp; Sign-off</h3>' + sign(rec && rec.ph, [f.corrective].concat(rec && rec.ph === 'fail' ? (rec.why || []).filter(function(w){ return /^pH/.test(w); }) : []).filter(Boolean).join(' · '), rec && rec.ph && rec.next)
      + '<div class="cal-gap"></div><h3>Section B — EC Calibration</h3><div class="m">Method: 2-point calibration using certified EC standard solutions</div>'
      + '<table class="cal-t">' + hdr('Standard Solution', 'Standard Value', 'OK?') + erow('ecLo', 'Low Standard') + erow('ecHi', 'High Standard') + '</table>'
      + (rec && E.single ? '<div class="cal-note">Note → single-point calibration — high standard not available</div>' : '')
      + '<h3>Probe Condition</h3><table class="cal-t"><tr><th>Probe Condition</th><th>Probe Cleaned? (✓/✗)</th><th>Temp. Compensation</th></tr><tr><td>' + daClbBox(rec && rec.ec && f.probe === 'good') + ' Good &nbsp; ' + daClbBox(rec && rec.ec && f.probe === 'replace') + ' Needs Replacement</td><td>' + (rec && rec.ec ? yn(f.pCleaned) : '') + '</td><td>' + daClbBox(rec && rec.ec && f.comp === 'auto') + ' Auto &nbsp; ' + daClbBox(rec && rec.ec && f.comp === 'manual') + ' Manual</td></tr></table>'
      + '<h3>EC Result &amp; Sign-off</h3>' + sign(rec && rec.ec, [f.ecCorrective].concat(rec && rec.ec === 'fail' ? (rec.why || []).filter(function(w){ return /^EC/.test(w); }) : []).filter(Boolean).join(' · '), rec && rec.ec && rec.next)
      + '<h3>Acceptance Criteria Summary</h3><table class="cal-crit"><tr><td>pH 4.0 Buffer<b>±0.05 pH units</b></td><td>pH 7.0 Buffer<b>±0.05 pH units</b></td><td>EC Low Standard<b>±2% certified value</b></td><td>EC High Standard<b>±2% certified value</b></td></tr></table>';
  }
  h += '</div>';
  if(dev.kind === 'do') h += daClbSatPage(rec ? f.temp : null, rec ? f.salinity : null);
  return h;
}
function daClbSatPage(temp, sal){
  var logo = typeof daPpLogo === 'function' ? daPpLogo() : '', company = typeof daPpCompany === 'function' ? daPpCompany() : 'Dar Aqua Agriculture';
  return '<div class="pp-page cal-pg"><table class="pp-hd"><tr><td class="pp-logo">' + (logo ? '<img src="' + daEsc(logo) + '" alt=""/>' : '') + '</td><td class="pp-ttl"><div class="pp-co">' + daEsc(company) + '</div><div class="pp-tt">DO Saturation Table — Reference Values</div></td>'
    + '<td class="pp-meta"><div class="pp-rev">| Rev.</div><div>Dissolved oxygen at 100% air saturation</div><div>Pressure: 760 mmHg (sea level)</div><div>Unit: mg/L</div></td></tr></table>'
    + '<div class="m" style="margin:.35cm 0 .2cm">Reference for the DO meter calibration (Section 2 of the DO Meter Calibration Record). Values: APHA 4500-O / Benson &amp; Krause.'
    + (daClbN(temp) !== null ? ' This calibration: ' + daEsc(temp) + ' °C, ' + daEsc(sal || 0) + ' ppt → <b>' + daClbDoSat(temp, sal).toFixed(2) + ' mg/L</b>.' : '') + '</div>'
    + daClbSatTable(true, temp, sal) + '</div>';
}
function daClbPrintHTML(devId, recId){
  var dev = daClbDev(devId); if(!dev) return null; var rec = recId ? daClbRecs(devId).filter(function(t){ return t.id === recId; })[0] : null;
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + daEsc(daClbName(dev)) + ' — Calibration Record' + (rec ? ' ' + daPpDmyC(rec.date) : '') + '</title><style>@page{size:A4;margin:0}html,body{margin:0;padding:0;background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + (typeof daPpCss === 'function' ? daPpCss() : '') + daClbPrintCss() + '</style></head><body>' + daClbPrintPage(dev, rec) + '</body></html>';
}
function daClbPrintSat(){
  daClbPrint(null, null, '<!doctype html><html><head><meta charset="utf-8"><title>DO Saturation Table</title><style>@page{size:A4;margin:0}html,body{margin:0;padding:0;background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + (typeof daPpCss === 'function' ? daPpCss() : '') + daClbPrintCss() + '</style></head><body>' + daClbSatPage(null, null) + '</body></html>');
}
function daClbPrint(devId, recId, ready){
  var html = ready || daClbPrintHTML(devId, recId); if(!html) return; window._calLastPrint = html;
  var phone = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  if(phone){ var w = window.open('', '_blank'); if(!w){ toast('⚠️ المتصفح منع فتح صفحة الطباعة — اسمح بالنوافذ المنبثقة'); return; }
    w.document.open(); w.document.write(html.replace('</body>', '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body>')); w.document.close(); return; }
  var old = document.getElementById('cal-frame'); if(old) old.remove();
  var fr = document.createElement('iframe'); fr.id = 'cal-frame'; fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(fr); var d = fr.contentWindow.document; d.open(); d.write(html); d.close();
  var go = function(){ try{ fr.contentWindow.focus(); fr.contentWindow.print(); }catch(e){ toast('⚠️ الطباعة ما اشتغلتش — جرّب تاني'); } };
  if(d.readyState === 'complete') setTimeout(go, 300); else fr.onload = function(){ setTimeout(go, 300); };
}

// ── registration ──
if(!window._daCalWrapped){
  window._daCalWrapped = true;
  VIEWS['calib'] = renderCalib;
  if(typeof getPermsList === 'function'){ var _permsPreCal = getPermsList; getPermsList = function(){ var L = _permsPreCal.apply(this, arguments); if(!L.some(function(p){ return p.id === 'calibrate'; })) L.push({id:'calibrate', icon:'🎯', label:'يسجل معايرة الأجهزة'}); return L; }; }
  var _cavPreCal = canAccessView;
  canAccessView = function(v){ if(v === 'calib') return daClbCan(); return _cavPreCal.apply(this, arguments); };
  var gCal = DA_NAV.filter(function(x){ return x.id === 'entry'; })[0]; if(gCal && !gCal.items.some(function(i){ return i[0] === 'calib'; })) gCal.items.push(['calib', '🎯', 'معايرة الأجهزة', 'Meter Calibration']);
  var _genAlertsPreCal = generateAlerts;
  generateAlerts = function(){ var a = []; try{ a = _genAlertsPreCal.apply(this, arguments) || []; }catch(e){ a = []; } try{ a = a.concat(daClbAlerts()); }catch(e){ console.warn('calibration alerts:', e); } return a; };
  if(typeof renderDashOne === 'function'){ var _d1PreCal = renderDashOne; renderDashOne = function(){ var h = _d1PreCal.apply(this, arguments);
    try{ var A = daClbAlerts(); if(A.length){ var cr = A.filter(function(x){ return x.level === 'critical'; }).length;
      h = h.replace('<span class="d1-chip" id="d1-full"', '<span class="d1-chip' + (cr ? ' red' : '') + '" id="d1-cal" onclick="show(&quot;calib&quot;)">🎯 <b>' + A.length + '</b> <span>معايرة / كيت</span></span><span class="d1-chip" id="d1-full"'); } }catch(e){}
    return h; }; }
}
