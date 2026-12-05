// ══════════════════════════════════════════════════════════
//  PRINT THE PAPER LOGS FROM THE RECORDS (owner 2026-12-03, ISO audit; test e2e_paperprint)
// ══════════════════════════════════════════════════════════
// The farm's own paper forms — Fish Feed Log and Daily Testing Log — filled from what was recorded in the tool, one
// sheet per day, same layout as the Word forms (header with logo / company / title / Rev, same columns, same colours).
// Feed: a tank with a meal breakdown keeps it; a tank recorded as a daily TOTAL is split EQUALLY over the day's meals,
// in order (rounding remainder to the first meals, sum = total exactly). Meal times and the NUMBER of meals are taken
// from the feed sheet's groups (daSheetGroups) and can be changed per day and per group (times change with the water
// temperature), or applied to every day. Every cell can be edited before printing; edits stay on this page (highlighted
// on screen only) and never change the records. Days with nothing recorded are listed, not filled, and not printed
// unless asked. Printing opens the sheets in a new window (Print / Save as PDF): Letter for the feed log, A4 for the
// testing log, like the Word forms. Admin, engineer and manager only.
// Form look per farm in the synced sheets config (DA_SHEET_KEY): 'print' = {company, logo (data URL), titles:{farm}},
// Rev codes 'rev:feed' / 'rev:wq' (same keys the feed and testing sheets already use).
// Dar Aqua's logo is built in (owner 2026-12-03) and used when the tenant is Dar Aqua and no other logo was chosen
// (logo 'none' = no logo). Output: print straight away (hidden frame; a new window on phones), or download Word (.docx,
// one section per sheet, docx@8.5.0) / Excel (.xlsx, one worksheet per day, exceljs@4.4.0) — libraries loaded from the
// CDN only when a download is asked for (online only).
// owner 2026-12-05: two more testing forms — the WEEKLY testing log (NH₃ · NO₂ · NO₃, + alkalinity where the farm records
// it; its own Rev per farm: FH1 AQU-FR-25-01-02, FH2 AQU-FR-25-01-01) and the NURSERY daily testing log (every nursery /
// hatchery farm's sections on one sheet, "Fish Nursery", Rev AQU-LG-25-01-01). The testing sheets share one builder,
// driven by a spec (daPpSpec: columns, acceptance criteria, header lines); st.kind = feed | wq | wqw | nwq.
var DA_PP_MAXDAYS = 62, DA_PP_ROWS = 28;
var DA_PP_C = {hd:'#215E99', tx:'#1B6CA8', lt:'#DAE9F7', grid:'#83CAEB', alt:'#F4F4F4', gr:'#D9D9D9'};
var DA_PP_LOGO_DA = 'data:image/png;base64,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';
function daPpIsDA(){ return /dar\s*aqua/i.test(daFarmName() || ''); }
function daPpLogo(){ var l = daPpCfg().logo; if(l === 'none') return ''; return l || (daPpIsDA() ? DA_PP_LOGO_DA : ''); }
function daPpCfg(){ var p = daSheetCfgAll()['print']; return p && typeof p === 'object' ? p : {}; }
function daPpRev(kind, farm){
  var all = daSheetCfgAll();
  if(kind === 'wqw'){ var f = farm || (window._pp || {}).farm || '', hs = daPpHouse(f); return all['rev:wqw:' + f] || (/(^|\D)2(\D|$)/.test(hs) ? 'AQU-FR-25-01-01' : /(^|\D)1(\D|$)/.test(hs) ? 'AQU-FR-25-01-02' : ''); }
  if(kind === 'nwq') return all['rev:nwq'] || 'AQU-LG-25-01-01';
  return all[kind === 'wq' ? 'rev:wq' : 'rev:feed'] || (kind === 'wq' ? 'AQU-LG-25-01-01' : 'AQU-FR-25-01-07');
}
// the testing forms: columns, criteria (as printed on the farm's forms), header lines, sections
var DA_PP_WQW = [['ammonia', 'NH₃ free (mg/L)', 'Free NH₃: < 0.5', 2, function(v){ return v >= 0.5; }], ['nitrite', 'NO₂ (mg/L)', 'NO₂: < 0.3', 2, function(v){ return v >= 0.3; }],
  ['nitrate', 'NO₃ (mg/L)', 'NO₃: < 50', 1, function(v){ return v >= 50; }], ['alkalinity', 'Alkalinity (mg/L)', 'Alkalinity: 80–150', 1, function(v){ return v < 80 || v > 150; }]];
function daPpHasAlk(farm){ return getTX().some(function(t){ var u = String(t.unit || ''); return !t.deleted && t.type === 'water_quality' && (u === farm || u.indexOf(farm + '.') === 0) && daPpNum(t.alkalinity) !== null; }); }
function daPpNurseryFarms(farm){ var n = typeof daCmpIsNursery === 'function' ? daFarms().filter(daCmpIsNursery) : []; return n.length ? n : [farm]; }
function daPpSpec(st, kind){
  kind = kind || st.kind;
  if(kind === 'wqw'){
    var F = DA_PP_WQW.filter(function(f){ return f[0] !== 'alkalinity' || daPpHasAlk(st.farm); }).map(function(f){ return {k:f[0], h:f[1], crit:f[2], dp:f[3], bad:f[4]}; });
    return {kind:kind, title:'Fish House Weekly Testing Log', house:daPpHouse(st.farm), meta:['tech', 'time'], own:'wn-', fields:F, secs:daWqSections(st.farm),
      isBad:function(v){ return F.some(function(f){ return v[f.k] !== null && f.bad(v[f.k]); }); }};
  }
  var nur = kind === 'nwq', lim = nur ? {tempLo:21, tempHi:32, phMin:6, phMax:8, doCrit:4} : daWqLimits(st.farm);
  var D = [{k:'temp', h:'Temp (°C)', crit:'Temp: ' + lim.tempLo + '–' + lim.tempHi + ' °C', dp:1, bad:function(v){ return v < lim.tempLo || v > lim.tempHi; }},
    {k:'ph', h:'pH', crit:'pH: ' + lim.phMin + '–' + lim.phMax, dp:2, bad:function(v){ return v < lim.phMin || v > lim.phMax; }},
    {k:'do', h:'DO (mg/L)', crit:'DO: > ' + lim.doCrit + ' mg/L', dp:2, bad:function(v){ return v <= lim.doCrit; }}];
  return {kind:kind, title:nur ? 'Nursery Daily Testing Log' : 'Fish House Daily Testing Log', house:nur ? 'Fish Nursery' : daPpHouse(st.farm), meta:['time'], own:'ws-', full:nur, fields:D,
    secs:nur ? daPpNurseryFarms(st.farm).reduce(function(a, f){ return a.concat(daWqSections(f)); }, []) : daWqSections(st.farm),
    isBad:nur ? function(v){ return D.some(function(f){ return v[f.k] !== null && f.bad(v[f.k]); }); } : function(v){ return daWqIssues(v, lim).length > 0; }};
}
function daPpSecLabel(S, sec){ return S.full ? sec : 'S-' + ('0' + daSecNo(sec)).slice(-2); }
function daPpOk(S, r){ var v = {}, any = false; S.fields.forEach(function(f){ v[f.k] = daPpNum(r[f.k]); if(v[f.k] !== null) any = true; }); var ok = any ? (S.isBad(v) ? '✘' : '✔') : (r.noFree ? '?' : ''); return ok === '✔' && r.noFree && daPpNum(r.ammonia) === null ? '?' : ok; }   // '?': free NH₃ unknown (no pH/°C)
function daPpTitle(st){ return st.kind === 'feed' ? 'Fish Feed Log' : (st.S || daPpSpec(st)).title; }
function daPpHouse(farm){ var c = daPpCfg(), t = c.titles && c.titles[farm]; if(t) return t; var s = daSites()[farm]; return (s && s.name) || farm; }
function daPpCompany(){ return daPpCfg().company || (daPpIsDA() ? 'Dar Aqua Agriculture' : daFarmName()); }
function daPpDates(from, to){ var o = [], d = from; while(d <= to && o.length <= DA_PP_MAXDAYS){ o.push(d); d = daAddDays(d, 1); } return o; }
function daPpDmy(d){ var p = String(d || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : d; }
function daPpKg(v){ return String(+(+v).toFixed(3)); }
function daPpNum(v){ var n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isNaN(n) ? null : n; }

// equal split of a daily total over n meals, in order (remainder to the first meals); grams groups → whole grams
function daPpSplit(total, n, grams){
  if(!(total > 0) || !(n >= 1)) return [];
  var step = grams ? 1 : (Math.abs(total * 100 - Math.round(total * 100)) < 1e-6 ? 10 : 1);   // 0.01 kg when the total allows it
  var units = Math.round(total * 1000 / step), per = Math.floor(units / n), rem = units - per * n, out = [];
  for(var k = 0; k < n; k++){ var g = (per + (k < rem ? 1 : 0)) * step; out.push(grams ? String(g) : daPpKg(g / 1000)); }
  return out;
}

// every record of the farm in the range, by date (one pass)
function daPpIndex(farm, from, to){
  var I = {};
  getTX().forEach(function(t){
    if(!t || t.deleted || !t.date || t.date < from || t.date > to) return;
    var u = String(t.unit || ''); if(u !== farm && u.indexOf(farm + '.') !== 0) return;
    var d = I[t.date] = I[t.date] || {feed:{}, mort:{}, wq:[]};
    if(t.type === 'feeding') (d.feed[u] = d.feed[u] || []).push(t);
    else if(t.type === 'mortality') (d.mort[u] = d.mort[u] || []).push(t);
    else if(t.type === 'water_quality') d.wq.push(t);
  });
  return I;
}

// the feed log layout of a farm: meal groups → halves of at most DA_PP_ROWS tanks → tables of two halves (one page each)
function daPpLayout(farm){
  var units = {};
  _txLiveRows().forEach(function(r){ if(r.farm === farm || String(r.unit).indexOf(farm + '.') === 0) units[r.unit] = 1; });
  getTX().forEach(function(t){ if(t.unit && String(t.unit).indexOf(farm + '.') === 0 && daTankNo(t.unit)) units[t.unit] = 1; });
  var tanks = Object.keys(units).map(function(u){ return {unit:u, no:daTankNo(u)}; }).filter(function(x){ return x.no; })
    .sort(function(a, b){ return a.no.s - b.no.s || a.no.t - b.no.t; });
  var cfg = daSheetGroups(farm), used = {}, groups = [];
  cfg.forEach(function(g, gi){
    var tk = tanks.filter(function(x){ return !used[x.unit] && x.no.s >= g.from && x.no.s <= g.to; });
    tk.forEach(function(x){ used[x.unit] = 1; });
    if(tk.length) groups.push({gi:gi, unit:g.unit || '', times:g.meals.slice(), tanks:tk});
  });
  var left = tanks.filter(function(x){ return !used[x.unit]; });
  if(left.length) groups.push({gi:cfg.length, unit:'', times:DA_SHEET_DEFAULT[0].meals.slice(), tanks:left});
  var halves = [];
  groups.forEach(function(g){
    var n = g.tanks.length, k = Math.ceil(n / DA_PP_ROWS), start = 0;
    for(var i = 0; i < k; i++){
      var end = i === k - 1 ? n : start + Math.ceil((n - start) / (k - i));
      if(i < k - 1){   // snap to a section boundary when it is within 2 rows (the paper keeps sections together)
        var best = null;
        for(var j = Math.max(start + 1, end - 2); j <= Math.min(n - 1, end + 2, start + DA_PP_ROWS); j++)
          if(g.tanks[j].no.s !== g.tanks[j - 1].no.s && (best === null || Math.abs(j - end) < Math.abs(best - end) || (Math.abs(j - end) === Math.abs(best - end) && j > best))) best = j;
        if(best !== null) end = best;
      }
      halves.push({gi:g.gi, tanks:g.tanks.slice(start, end)}); start = end;
    }
  });
  var tables = [];
  for(var h = 0; h < halves.length; h += 2) tables.push(halves.slice(h, h + 2));
  tables.forEach(function(t, i){
    var secs = []; t.forEach(function(hf){ hf.tanks.forEach(function(x){ if(secs.indexOf(x.no.s) < 0) secs.push(x.no.s); }); });
    t.title = tables.length === 1 ? 'Feeding Schedule' : 'Feeding Schedule ' + (i + 1) + ' — Section ' + (secs.length <= 3 ? secs.slice(0, -1).join(', ') + (secs.length > 1 ? ' & ' : '') + secs[secs.length - 1] : secs[0] + ' to ' + secs[secs.length - 1]);
  });
  var gmap = {}; groups.forEach(function(g){ gmap[g.gi] = g; });
  return {groups:groups, gmap:gmap, tables:tables};
}

// meal values of one tank for n meals: the recorded breakdown when it fits, else the total split equally
function daPpMeals(base, n, g){
  var out = [], k;
  for(k = 0; k < n; k++) out.push('');
  if(base.fasted){ for(k = 0; k < n; k++) out[k] = 'X'; return out; }
  var fmt = function(v){ return v === 'x' ? 'X' : (g.unit === 'g' ? String(Math.round(v * 1000)) : daPpKg(v)); };
  if(base.pos && base.pos.length === n) return base.pos.map(function(v){ return v === undefined || v === '' ? '' : fmt(v); });
  if(base.list && base.list.length && base.list.length <= n){ base.list.forEach(function(v, i){ out[i] = fmt(v); }); return out; }
  if(base.total > 0) return daPpSplit(base.total, n, g.unit === 'g');
  return out;
}
function daPpFeedDay(farm, date, I, L){
  var d = I[date] || {feed:{}, mort:{}, wq:[]}, day = {date:date, kind:'feed', has:false, g:{}, rows:{}, feeds:{}};
  L.groups.forEach(function(g){   // the feeds the worker wrote for that day (feed sheet, owner 2026-12-05), else the group's set times
    var tt = null; g.tanks.forEach(function(x){ (d.feed[x.unit] || []).forEach(function(t){ if(!tt && !t.fasted && Array.isArray(t.feedTimes) && t.feedTimes.length) tt = t.feedTimes; }); });
    day.g[g.gi] = {times:(tt || g.times).slice()}; });
  L.groups.forEach(function(g){
    var gt = day.g[g.gi].times;
    g.tanks.forEach(function(x){
      var fs = d.feed[x.unit] || [], ms = d.mort[x.unit] || [], base = {total:0};
      fs.forEach(function(t){ base.total += parseFloat(t.kg) || 0; if(t.feed) day.feeds[t.feed] = 1; });
      base.total = +base.total.toFixed(3);
      base.fasted = fs.length > 0 && !(base.total > 0) && fs.some(function(t){ return t.fasted; });
      if(fs.length === 1 && fs[0].meals && typeof fs[0].meals === 'object' && Object.keys(fs[0].meals).length){
        var M = fs[0].meals, labels = gt.slice();
        Object.keys(M).forEach(function(k){ if(labels.indexOf(k) < 0) labels.push(k); });
        base.pos = gt.length === labels.length ? gt.map(function(k){ return M[k]; }) : null;
        base.list = labels.map(function(k){ return M[k]; }).filter(function(v){ return v !== undefined && v !== null && v !== ''; });
      }
      var size = ''; fs.forEach(function(t){ if(!size) size = String(t.size || daSizeOf(t.feed) || ''); });
      var dead = ms.reduce(function(a, t){ return a + (parseInt(t.count) || 0); }, 0);
      var deadTxt = ms.length === 1 && ms[0].countRaw ? String(ms[0].countRaw) : (ms.length ? String(dead) : '');
      if(fs.length || ms.length) day.has = true;
      var m = daPpMeals(base, gt.length, g);
      day.rows[x.unit] = {gi:g.gi, base:base, m:m.slice(), size:size, dead:deadTxt, o:{m:m.slice(), size:size, dead:deadTxt}};
    });
  });
  day.feedType = Object.keys(day.feeds).join(' / '); day.o = {feedType:day.feedType};
  day.rev = ''; day.app = '';
  return day;
}
// Weekly log: the worker writes TOTAL ammonia (TAN); the form's NH₃ column is the toxic FREE ammonia (owner, 2026-12-05).
// Worked out from the section's pH and °C of that day (or the 3 days before — same rule as the alerts, daNH3Pair).
// No pH/°C → the cell stays empty and the note says the TAN, so a total is never printed or judged as free ammonia.
function daPpFreeNH3(r, sec, date, pick){
  var tan = daPpNum(r.ammonia); r.tan = r.ammonia; if(tan === null || typeof daNH3Pair !== 'function') return;
  var own = pick.filter(function(t){ return daPpNum(t.ph) !== null && daPpNum(t.temp) !== null; })[0] || {};
  var pr = daNH3Pair(sec, date, own.ph, own.temp, 'section'), c = daNH3Calc(tan, pr.ph, pr.temp);
  if(c){ r.ammonia = c.nh3 > 0 && c.nh3 < 0.001 ? '<0.001' : String(+c.nh3.toFixed(3)); return; }
  r.ammonia = ''; r.noFree = true;
  r.notes = ['TAN ' + r.tan + ' — no pH/°C to work out free NH₃'].concat(r.notes ? [r.notes] : []).join(' · ');
}
function daPpWqDay(st, date, I){
  var S = st.S, d = I[date] || {feed:{}, mort:{}, wq:[]}, keys = S.fields.map(function(f){ return f.k; });
  var day = {date:date, kind:S.kind, has:false, rows:{}, time:'', tech:'', checked:'', verified:'', fields:keys}, tk = '';
  var hasAny = function(t){ return keys.some(function(k){ return daPpNum(t[k]) !== null; }); };
  S.secs.forEach(function(sec){
    var own = d.wq.filter(function(t){ return t.id === S.own + sec + '-' + date && hasAny(t); })[0];
    var pick = own ? [own] : d.wq.filter(function(t){ return (t.unit === sec || daSecOf(t.unit) === sec) && hasAny(t); });
    var r = {notes:pick.map(function(t){ return t.notes || ''; }).filter(Boolean).join(' · ')};
    S.fields.forEach(function(f){ var v = pick.map(function(t){ return daPpNum(t[f.k]); }).filter(function(x){ return x !== null; });
      r[f.k] = v.length ? String(+(v.reduce(function(a, b){ return a + b; }, 0) / v.length).toFixed(f.dp)) : ''; });
    if(S.kind === 'wqw' && r.ammonia !== '') daPpFreeNH3(r, sec, date, pick);
    if(pick.length) day.has = true;
    pick.forEach(function(t){ if(!day.time && t.time) day.time = t.time; if(!tk && t.tech) tk = t.tech; if(!day.tech && (t.tech || t.byName)) day.tech = t.tech || t.byName; });
    r.o = {}; keys.concat(['notes']).forEach(function(k){ r.o[k] = r[k]; }); day.rows[sec] = r;
  });
  if(S.meta.indexOf('tech') < 0) day.checked = tk;   // daily forms: who tested signs "Checked by" (as before)
  day.secs = S.secs; day.o = {time:day.time, tech:day.tech, checked:day.checked, verified:''};
  return day;
}
function daPpBuild(){
  var st = window._pp, I = {};
  (st.kind === 'nwq' ? daPpNurseryFarms(st.farm) : [st.farm]).forEach(function(f){ var J = daPpIndex(f, st.from, st.to);
    Object.keys(J).forEach(function(d){ var x = I[d] = I[d] || {feed:{}, mort:{}, wq:[]}; x.wq = x.wq.concat(J[d].wq); Object.assign(x.feed, J[d].feed); Object.assign(x.mort, J[d].mort); }); });
  st.L = st.kind === 'feed' ? daPpLayout(st.farm) : null;
  st.S = st.kind === 'feed' ? null : daPpSpec(st);
  st.dates = daPpDates(st.from, st.to); st.days = {};
  st.dates.forEach(function(dt){ st.days[dt] = st.kind === 'feed' ? daPpFeedDay(st.farm, dt, I, st.L) : daPpWqDay(st, dt, I); });
  st.key = [st.farm, st.kind, st.from, st.to].join('|');
  if(!st.day || !st.days[st.day]){ var f = st.dates.filter(function(x){ return st.days[x].has; })[0]; st.day = f || st.dates[0]; }
}
function daPpEdits(day){
  if(!day) return 0; var n = 0;
  if(day.kind === 'feed'){
    Object.keys(day.rows).forEach(function(u){ var r = day.rows[u]; r.m.forEach(function(v, k){ if(v !== (r.o.m[k] === undefined ? '' : r.o.m[k])) n++; }); if(r.size !== r.o.size) n++; if(r.dead !== r.o.dead) n++; });
    if(day.feedType !== day.o.feedType) n++;
  } else {
    Object.keys(day.rows).forEach(function(s){ var r = day.rows[s]; (day.fields || ['temp', 'ph', 'do']).concat(['notes']).forEach(function(k){ if(r[k] !== r.o[k]) n++; }); });
    ['time', 'tech', 'checked', 'verified'].forEach(function(k){ if((day[k] || '') !== (day.o[k] || '')) n++; });
  }
  return n;
}
function daPpTotals(day){
  var kg = 0, dead = 0, L = window._pp.L;
  Object.keys(day.rows).forEach(function(u){
    var r = day.rows[u], g = L.gmap[r.gi];
    r.m.forEach(function(v){ var n = daPpNum(v); if(n !== null) kg += g && g.unit === 'g' ? n / 1000 : n; });
    String(r.dead || '').split('+').forEach(function(x){ var n = parseInt(x, 10); if(!isNaN(n)) dead += n; });
  });
  return {kg:+kg.toFixed(2), dead:dead};
}

// ── the sheet (same HTML on screen — with inputs — and on paper) ──
function daPpCss(){
  var C = DA_PP_C;
  return '.pp-page th,.pp-page td{text-transform:none;letter-spacing:normal;line-height:1.15;vertical-align:middle}.pp-page *{box-sizing:border-box}'
    + '.pp-page{background:#fff;color:#000;font-family:Calibri,Carlito,"Segoe UI",Arial,sans-serif;box-sizing:border-box;position:relative;overflow:hidden}'
    + '.pp-page.feed{width:21.59cm;height:27.94cm;padding:.85cm 1.27cm .67cm}.pp-page.wq{width:21cm;height:29.7cm;padding:1.45cm .9cm 1.4cm}'
    + '.pp-page table{border-collapse:collapse;table-layout:fixed}.pp-hd{width:100%;margin:0 auto}.pp-page.wq .pp-hd{width:19.3cm}'
    + '.pp-hd td{border:1px solid #000;vertical-align:middle}.pp-hd .pp-logo{width:2.4cm;text-align:center;padding:2px}.pp-hd .pp-logo img{max-width:2.2cm;max-height:1.35cm}'
    + '.pp-hd .pp-ttl{text-align:center;color:' + C.tx + ';padding:4px}.pp-co{font-size:8.5pt;font-weight:700}.pp-tt{font-size:14pt;font-weight:700;margin-top:2px}'
    + '.pp-hd .pp-meta{width:4.6cm;background:' + C.lt + ';font-size:8.5pt;padding:3px 6px;line-height:1.5}.pp-rev{font-size:7pt;font-weight:700;text-align:right}'
    + '.pp-meta u{text-decoration:none;border-bottom:1px solid #000;display:inline-block;min-width:1.8cm;padding:0 2px}'
    + '.pp-sch{color:' + C.tx + ';font-weight:700;font-size:9.5pt;margin:.42cm 0 .3cm}'
    + '.pp-ft{width:100%}.pp-ft th{background:' + C.hd + ';color:#fff;font-size:9pt;font-weight:700;border:1px solid ' + C.grid + ';padding:0 2px;overflow:hidden}'
    + '.pp-ft td{border:1px solid ' + C.grid + ';font-size:9.5pt;text-align:center;padding:0 2px;overflow:hidden;white-space:nowrap}.pp-ft td.pp-tk{font-weight:700}'
    + '.pp-sum{width:18.3cm;margin:.5cm auto 0}.pp-sum td{border:1px solid #000;font-size:9pt;height:.42cm;padding:0 4px}.pp-sum td.pp-lb{background:' + C.hd + ';color:#fff;font-weight:700;text-align:center}'
    + '.pp-wt{width:16.8cm;margin:.7cm auto 0}.pp-wt td,.pp-wt th{border:1px solid #000;font-size:9.5pt;text-align:center;padding:0 3px}'
    + '.pp-wt .pp-fh{background:' + C.hd + ';color:#fff;font-size:13pt;font-weight:700;height:1.1cm}.pp-wt th{background:' + C.hd + ';color:#fff;font-weight:700;height:.9cm}'
    + '.pp-wt td{height:1.02cm}.pp-wt.pp-dense td{height:.8cm}.pp-wt td.pp-sec{font-weight:700}.pp-wt tr.pp-alt td{background:' + C.alt + '}.pp-wt tr.pp-alt td.pp-sec{background:#fff}.pp-wt td.pp-note{text-align:left;font-size:8.5pt;white-space:normal}'
    + '.pp-wt .pp-ok{font-size:12pt;font-weight:700}.pp-wt tr.pp-cr td{background:' + C.gr + ';font-size:8pt;height:.75cm}.pp-wt tr.pp-cr td.pp-crl{background:' + C.hd + ';color:#fff;font-weight:700;font-size:8.5pt}'
    + '.pp-sig{width:16.7cm;margin:1.2cm auto 0}.pp-sig td{border:1px solid #000;font-size:9pt;height:.45cm;padding:0 4px}.pp-sig td.pp-lb{background:' + C.hd + ';color:#fff;font-weight:700}'
    + '.pp-page input{width:100%;box-sizing:border-box;border:0;background:transparent;font:inherit;color:inherit;text-align:inherit;padding:0;margin:0;outline:none}'
    + '.pp-page input:focus{background:#e0f2fe}.pp-page th input{color:#fff;text-align:center;font-weight:700}.pp-page th input:focus{background:#1e3a5f}'
    + '.pp-page .pp-ed,.pp-page .pp-ed input{background:#fef08a}.pp-meta input{border-bottom:1px solid #000;width:2.9cm}'
    // the app's own table styles (screen only): no sticky / left-aligned headers, no extra padding, keep the last row's bottom line
    + '.pp-page td,.pp-page th{padding:0 2px!important;position:static}.pp-page th{text-align:center}.pp-page .pp-cr td{white-space:normal}'
    + '.pp-page .pp-hd tr:last-child td,.pp-page .pp-sum tr:last-child td,.pp-page .pp-wt tr:last-child td,.pp-page .pp-sig tr:last-child td{border-bottom:1px solid #000}'
    + '.pp-page .pp-ft tr:last-child td{border-bottom:1px solid ' + C.grid + '}.pp-page .pp-ft tr:last-child td[style*="border:0"]{border:0}';
}
function daPpHeader(st, day, edit){
  var logo = daPpLogo(), feed = day.kind === 'feed', S = st.S || (feed ? null : daPpSpec(st, day.kind));
  var I = function(id, k){ var v = day[k] || ''; return edit ? '<input data-nodirty="1" id="' + id + '" value="' + daEsc(v) + '"' + (v !== (day.o[k] || '') ? ' class="pp-ed"' : '') + '/>' : '<u>' + daEsc(v) + '</u>'; };
  var lines = feed ? ['Feed Type: ' + I('pp-ftype', 'feedType')] : S.meta.map(function(k){ return k === 'tech' ? 'Technician: ' + I('pp-tech', 'tech') : 'Testing Time: ' + I('pp-time', 'time'); });
  return '<table class="pp-hd"><tr><td class="pp-logo">' + (logo ? '<img src="' + daEsc(logo) + '" alt=""/>' : '') + '</td>'
    + '<td class="pp-ttl"><div class="pp-co">' + daEsc(daPpCompany()) + '</div><div class="pp-tt">' + daEsc(feed ? daPpHouse(st.farm) + ' — Fish Feed Log' : S.title) + '</div></td>'
    + '<td class="pp-meta"><div class="pp-rev">| Rev.' + daEsc(daPpRev(day.kind, st.farm)) + '</div><div>Date: <u>' + daPpDmy(day.date) + '</u></div>'
    + lines.map(function(x){ return '<div>' + x + '</div>'; }).join('') + '</td></tr></table>';
}
function daPpFeedPages(st, day, edit){
  var L = st.L, pages = [], tot = daPpTotals(day);
  L.tables.forEach(function(tb, ti){
    var R = Math.max.apply(null, tb.map(function(h){ return h.tanks.length; })), rh = Math.min(0.92, 19.6 / (R + 1)).toFixed(2);
    var cols = '', head = '<tr style="height:' + Math.max(0.66, +rh).toFixed(2) + 'cm">';
    tb.forEach(function(hf, hi){
      var g = L.gmap[hf.gi], n = day.g[hf.gi].times.length, mw = ((9.4 - 4.1) / Math.max(n, 1)).toFixed(2);
      cols += '<col style="width:1.5cm"/>' + day.g[hf.gi].times.map(function(){ return '<col style="width:' + mw + 'cm"/>'; }).join('') + '<col style="width:1.3cm"/><col style="width:1.3cm"/>';
      head += '<th>Tank</th>' + day.g[hf.gi].times.map(function(t, k){ return '<th>' + (edit ? '<input data-nodirty="1" class="pp-time" data-g="' + hf.gi + '" data-k="' + k + '" value="' + daEsc(t) + '"/>' : daEsc(t)) + '</th>'; }).join('') + '<th>Size</th><th>dead</th>';
    });
    if(tb.length === 1) cols += '<col style="width:9.4cm"/>';
    head += (tb.length === 1 ? '<th style="background:#fff;border:0"></th>' : '') + '</tr>';
    var body = '';
    for(var i = 0; i < R; i++){
      body += '<tr style="height:' + rh + 'cm">';
      tb.forEach(function(hf){
        var x = hf.tanks[i], n = day.g[hf.gi].times.length;
        if(!x){ body += '<td></td>' + new Array(n + 3).join('<td></td>'); return; }
        var r = day.rows[x.unit], cell = function(v, o, key){ var ed = v !== (o === undefined ? '' : o); return edit ? '<td' + (ed ? ' class="pp-ed"' : '') + '><input data-nodirty="1" inputmode="decimal" data-u="' + daEsc(x.unit) + '" data-f="' + key + '" value="' + daEsc(v) + '"/></td>' : '<td>' + daEsc(v) + '</td>'; };
        body += '<td class="pp-tk">' + daEsc(x.no.label) + '</td>' + r.m.map(function(v, k){ return cell(v, r.o.m[k], 'm' + k); }).join('') + cell(r.size, r.o.size, 'size') + cell(r.dead, r.o.dead, 'dead');
      });
      if(tb.length === 1) body += '<td style="border:0"></td>';
      body += '</tr>';
    }
    var p = '<div class="pp-page feed">' + daPpHeader(st, day, edit) + '<div class="pp-sch">' + daEsc(tb.title) + '</div>'
      + '<table class="pp-ft"><colgroup>' + cols + '</colgroup><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
    if(ti === L.tables.length - 1){
      var S = function(id, v, o){ return edit ? '<input data-nodirty="1" id="' + id + '" value="' + daEsc(v || '') + '"' + ((v || '') !== (o || '') ? ' class="pp-ed"' : '') + '/>' : daEsc(v || ''); };
      p += '<table class="pp-sum"><colgroup><col style="width:3.69cm"/><col style="width:4.88cm"/><col style="width:3.48cm"/><col style="width:6.28cm"/></colgroup>'
        + '<tr><td class="pp-lb">Total feed</td><td id="pp-tkg" style="text-align:center">' + (tot.kg ? daPpKg(tot.kg) + ' kg' : '') + '</td><td class="pp-lb">Reviewed by</td><td>' + S('pp-rev-by', day.rev, '') + '</td></tr>'
        + '<tr><td class="pp-lb">Total mortality</td><td id="pp-tdead" style="text-align:center">' + (day.has ? tot.dead : '') + '</td><td class="pp-lb">Approved by</td><td>' + S('pp-app-by', day.app, '') + '</td></tr></table>';
    }
    pages.push(p + '</div>');
  });
  return pages;
}
function daPpWqW(n){ return n > 3 ? [2.6].concat(Array.apply(null, Array(n)).map(function(){ return +(7.4 / n).toFixed(3); }), [1.4, 5.4]) : [2.97, 2.1, 2.1, 2.1, 1.7, 5.83]; }
function daPpWqPage(st, day, edit){
  var S = st.S || daPpSpec(st, day.kind), F = S.fields, W = daPpWqW(F.length), rows = '';
  day.secs.forEach(function(sec, i){
    var r = day.rows[sec], ok = daPpOk(S, r);
    var cell = function(k, cls){ var ed = r[k] !== r.o[k]; return edit ? '<td class="' + (cls || '') + (ed ? ' pp-ed' : '') + '"><input data-nodirty="1" data-s="' + daEsc(sec) + '" data-f="' + k + '" value="' + daEsc(r[k]) + '"' + (k === 'notes' ? ' dir="auto" style="text-align:left"' : ' inputmode="decimal"') + '/></td>' : '<td class="' + (cls || '') + '">' + daEsc(r[k]) + '</td>'; };
    rows += '<tr class="' + (i % 2 ? '' : 'pp-alt') + '"><td class="pp-sec">' + daEsc(daPpSecLabel(S, sec)) + '</td>' + F.map(function(f){ return cell(f.k); }).join('')
      + '<td class="pp-ok" style="color:' + (ok === '✘' ? '#b91c1c' : '#000') + '">' + ok + '</td>' + cell('notes', 'pp-note') + '</tr>';
  });
  var Sg = function(id, k){ var v = day[k] || ''; return edit ? '<input data-nodirty="1" id="' + id + '" value="' + daEsc(v) + '"' + (v !== (day.o[k] || '') ? ' class="pp-ed"' : '') + '/>' : daEsc(v); };
  return '<div class="pp-page wq">' + daPpHeader(st, day, edit)
    + '<table class="pp-wt' + (day.secs.length > 16 ? ' pp-dense' : '') + '"><colgroup>' + W.map(function(w){ return '<col style="width:' + w + 'cm"/>'; }).join('') + '</colgroup>'
    + '<tr><td colspan="' + (F.length + 3) + '" class="pp-fh">' + daEsc(S.house) + '</td></tr>'
    + '<tr><th>Section</th>' + F.map(function(f){ return '<th>' + daEsc(f.h) + '</th>'; }).join('') + '<th>✔ / ✘</th><th>Notes / Corrective Action</th></tr>' + rows
    + '<tr class="pp-cr"><td class="pp-crl">Acceptance Criteria</td>' + F.map(function(f){ return '<td>' + daEsc(f.crit) + '</td>'; }).join('')
    + '<td colspan="2">Any reading outside range → corrective action required and noted</td></tr></table>'
    + '<table class="pp-sig"><colgroup><col style="width:3.02cm"/><col style="width:4.92cm"/><col style="width:2.86cm"/><col style="width:5.88cm"/></colgroup>'
    + '<tr><td class="pp-lb">Checked by</td><td>' + Sg('pp-chk', 'checked') + '</td><td class="pp-lb">Verified by</td><td>' + Sg('pp-ver', 'verified') + '</td></tr>'
    + '<tr><td class="pp-lb">Signature</td><td></td><td class="pp-lb">Signature</td><td></td></tr></table></div>';
}
function daPpPages(st, day, edit){ return day.kind === 'feed' ? daPpFeedPages(st, day, edit) : [daPpWqPage(st, day, edit)]; }

// ── the page ──
function renderPaperPrint(){
  var st = window._pp = window._pp || {}, farms = daFarms();
  if(farmFilter && farmFilter !== 'all') st.farm = farmFilter;
  if(!st.farm || farms.indexOf(st.farm) < 0) st.farm = farms[0] || '';
  st.kind = st.kind || 'feed'; st.to = st.to || daToday(); st.from = st.from || daToday().slice(0, 8) + '01';
  var inp = 'padding:7px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:13px';
  var h = '<div class="ph"><div><h2>🖨️ طباعة السجلات</h2><p style="font-size:11px;color:var(--muted)">شيتات العلف والقياسات بنفس شكل الورق، متملية من اللي اتسجل — شيت لكل يوم</p></div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button id="pp-print" class="savebtn" style="width:auto;padding:10px 22px" onclick="daPpPrint()">🖨️ طباعة</button>'
    + '<button id="pp-word" onclick="daPpDownload(&quot;docx&quot;)" style="padding:9px 16px;border:1.5px solid #2b579a;background:#fff;color:#2b579a;border-radius:8px;font:inherit;cursor:pointer;font-weight:700">⬇️ Word</button>'
    + '<button id="pp-excel" onclick="daPpDownload(&quot;xlsx&quot;)" style="padding:9px 16px;border:1.5px solid #217346;background:#fff;color:#217346;border-radius:8px;font:inherit;cursor:pointer;font-weight:700">⬇️ Excel</button></div></div>';
  h += '<div class="card" style="margin-bottom:12px"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">'
    + '<div class="field" style="margin:0"><label>السجل</label><select id="pp-kind" data-nodirty="1" style="' + inp + '"><option value="feed"' + (st.kind === 'feed' ? ' selected' : '') + '>سجل العلف (Feed Log)</option><option value="wq"' + (st.kind === 'wq' ? ' selected' : '') + '>سجل القياسات اليومي (Daily Testing Log)</option>'
    + '<option value="wqw"' + (st.kind === 'wqw' ? ' selected' : '') + '>سجل القياسات الأسبوعي (Weekly Testing Log)</option>'
    + '<option value="nwq"' + (st.kind === 'nwq' ? ' selected' : '') + '>سجل قياسات المفرخ اليومي (Nursery Daily Testing Log)</option></select></div>';
  if(!(farmFilter && farmFilter !== 'all')) h += '<div class="field" style="margin:0"><label>المزرعة</label><select id="pp-farm" data-nodirty="1" style="' + inp + '">' + farms.map(function(f){ return '<option' + (f === st.farm ? ' selected' : '') + '>' + daEsc(f) + '</option>'; }).join('') + '</select></div>';
  h += '<div class="field" style="margin:0"><label>من</label><input type="date" id="pp-from" data-nodirty="1" value="' + st.from + '" max="' + daToday() + '" style="' + inp + '"/></div>'
    + '<div class="field" style="margin:0"><label>لحد</label><input type="date" id="pp-to" data-nodirty="1" value="' + st.to + '" max="' + daToday() + '" style="' + inp + '"/></div>'
    + '<button id="pp-show" class="savebtn" style="width:auto;padding:9px 18px" onclick="daPpShow()">عرض</button></div>'
    + (st.kind === 'nwq' ? '<div style="font-size:11px;color:var(--teal);margin-top:6px">سجل المفرخ بيجمع سكاشن مزارع المفرخ كلها في شيت واحد: ' + daEsc(daPpNurseryFarms(st.farm).join('، ')) + '</div>' : '')
    + '<div style="font-size:11px;color:var(--muted);margin-top:6px">أقصى مدة ' + DA_PP_MAXDAYS + ' يوم. أي رقم تقدر تعدّله في الشيت قبل الطباعة — التعديل للورقة بس، ومش بيغيّر السجلات. اللي اتعدّل بيبان أصفر على الشاشة بس.</div></div>';
  if(!st.key || st.key !== [st.farm, st.kind, st.from, st.to].join('|')) return h + daPpSettingsHTML(st) + '<div class="card" style="text-align:center;padding:30px;color:var(--muted)">اختار السجل والمزرعة والمدة، واضغط <b>عرض</b>.</div>';
  var day = st.days[st.day], full = st.dates.filter(function(d){ return st.days[d].has; }), empty = st.dates.filter(function(d){ return !st.days[d].has; });
  h += '<div class="card" style="margin-bottom:12px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">'
    + '<button id="pp-prev" onclick="daPpGo(-1)" style="' + inp + ';cursor:pointer;background:#fff">→ اليوم اللي قبله</button>'
    + '<b style="font-size:15px" id="pp-day">' + daPpDmy(st.day) + '</b>'
    + '<button id="pp-next" onclick="daPpGo(1)" style="' + inp + ';cursor:pointer;background:#fff">اليوم اللي بعده ←</button><span style="flex:1"></span>'
    + '<span style="font-size:12px">📄 <b>' + full.length + '</b> يوم متسجل' + (empty.length ? ' · <span style="color:var(--amber)">' + empty.length + ' يوم مفيهوش تسجيل</span>' : '') + '</span></div>'
    + '<div id="pp-days" style="display:flex;gap:4px;flex-wrap:wrap">' + st.dates.map(function(d){ var D = st.days[d], e = daPpEdits(D);
      return '<button class="pp-chip" data-d="' + d + '" onclick="daPpPick(&quot;' + d + '&quot;)" title="' + (D.has ? 'متسجل' : 'مفيش تسجيل') + (e ? ' · ' + e + ' تعديل' : '') + '" style="padding:3px 7px;border-radius:6px;font:inherit;font-size:11px;cursor:pointer;border:1.5px solid '
        + (d === st.day ? 'var(--teal)' : 'var(--line)') + ';background:' + (D.has ? '#f0fdf4' : '#f8fafc') + ';color:' + (D.has ? 'inherit' : 'var(--muted)') + (d === st.day ? ';font-weight:800' : '') + '">' + d.slice(8) + '/' + d.slice(5, 7) + (e ? ' ✎' : '') + '</button>'; }).join('') + '</div>'
    + '<label style="display:flex;gap:6px;align-items:center;font-size:12px;margin-top:8px;cursor:pointer"><input type="checkbox" id="pp-empty" data-nodirty="1"' + (st.withEmpty ? ' checked' : '') + ' onchange="window._pp.withEmpty=this.checked"/> اطبع الأيام اللي مفيهاش تسجيل كمان (فاضية)</label></div>';
  if(st.kind === 'feed') h += daPpGroupsHTML(st, day);
  var e = daPpEdits(day);
  h += '<div class="card" style="margin-bottom:12px;padding:10px">'
    + (day.has ? '' : '<div style="color:var(--amber);font-size:13px;margin-bottom:8px">⚠️ مفيش تسجيل في اليوم ده — الشيت فاضي.</div>')
    + '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;font-size:12px"><span id="pp-edits">' + (e ? '✎ ' + e + ' تعديل في اليوم ده' : 'الأرقام زي ما هي في الأداة') + '</span>'
    + ('<button id="pp-reset" onclick="daPpReset()" style="' + (e ? '' : 'display:none;') + 'padding:4px 10px;border:1.5px solid var(--line);background:#fff;border-radius:6px;font:inherit;font-size:12px;cursor:pointer">↩️ رجّع أرقام الأداة</button>') + '</div>'
    + '<div id="pp-sheet" style="overflow:auto;background:#e5e7eb;padding:10px;border-radius:8px" dir="ltr"><div style="display:flex;flex-direction:column;gap:10px;width:max-content;margin:0 auto">'
    + daPpPages(st, day, true).map(function(p){ return '<div style="box-shadow:0 2px 8px #0003">' + p + '</div>'; }).join('') + '</div></div></div>';
  return h + daPpSettingsHTML(st);
}
function daPpGroupsHTML(st, day){
  var L = st.L; if(!L || !L.groups.length) return '';
  return '<div class="card" style="margin-bottom:12px"><div class="card-title">🕐 الوجبات في يوم ' + daPpDmy(day.date) + '</div>'
    + '<div style="font-size:11px;color:var(--muted);margin-bottom:8px">المواعيد بتتكتب في رأس الجدول في الشيت. غيّر عدد الوجبات من هنا، والعلف اللي متسجل إجمالي بيتقسم بالتساوي على الوجبات بالترتيب.</div>'
    + L.groups.map(function(g){
      var secs = g.tanks.map(function(x){ return x.no.s; }), lo = Math.min.apply(null, secs), hi = Math.max.apply(null, secs), n = day.g[g.gi].times.length;
      return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0"><b style="min-width:110px">' + (lo === hi ? 'سكشن ' + lo : 'سكاشن ' + lo + ' – ' + hi) + '</b>'
        + '<span style="font-size:12px">عدد الوجبات:</span><button class="pp-n" data-g="' + g.gi + '" onclick="daPpCount(' + g.gi + ',-1)" style="width:30px;height:30px;border:1.5px solid var(--line);background:#fff;border-radius:6px;cursor:pointer">−</button>'
        + '<b id="pp-n-' + g.gi + '">' + n + '</b><button class="pp-n" data-g="' + g.gi + '" onclick="daPpCount(' + g.gi + ',1)" style="width:30px;height:30px;border:1.5px solid var(--line);background:#fff;border-radius:6px;cursor:pointer">+</button>'
        + '<span style="font-size:12px;color:var(--muted)" dir="ltr">' + day.g[g.gi].times.map(daEsc).join(' · ') + '</span>'
        + '<button id="pp-all-' + g.gi + '" onclick="daPpAll(' + g.gi + ')" style="padding:4px 10px;border:1.5px solid var(--line);background:#fff;border-radius:6px;font:inherit;font-size:12px;cursor:pointer">📅 نفس الوجبات لكل الأيام</button></div>';
    }).join('') + '</div>';
}
function daPpSettingsHTML(st){
  var c = daPpCfg(), inp = 'padding:7px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:13px';
  return '<details class="card" style="margin-bottom:12px"><summary style="cursor:pointer;font-weight:700">⚙️ شكل الورقة (اللوجو والعنوان ورقم الـ Rev)</summary>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-top:10px">'
    + '<div class="field" style="margin:0"><label>اسم الشركة (فوق العنوان)</label><input id="pp-co" data-nodirty="1" dir="ltr" value="' + daEsc(c.company || '') + '" placeholder="' + daEsc(daFarmName()) + '" style="' + inp + ';width:200px"/></div>'
    + '<div class="field" style="margin:0"><label>اسم ' + daEsc(st.farm) + ' في العنوان</label><input id="pp-house" data-nodirty="1" dir="ltr" value="' + daEsc((c.titles || {})[st.farm] || '') + '" placeholder="' + daEsc(daPpHouse(st.farm)) + '" style="' + inp + ';width:170px"/></div>'
    + '<div class="field" style="margin:0"><label>Rev سجل العلف</label><input id="pp-rev-feed" data-nodirty="1" dir="ltr" value="' + daEsc(daSheetCfgAll()['rev:feed'] || '') + '" placeholder="AQU-FR-25-01-07" style="' + inp + ';width:160px"/></div>'
    + '<div class="field" style="margin:0"><label>Rev سجل القياسات اليومي</label><input id="pp-rev-wq" data-nodirty="1" dir="ltr" value="' + daEsc(daSheetCfgAll()['rev:wq'] || '') + '" placeholder="AQU-LG-25-01-01" style="' + inp + ';width:160px"/></div>'
    + '<div class="field" style="margin:0"><label>Rev الأسبوعي — ' + daEsc(st.farm) + '</label><input id="pp-rev-wqw" data-nodirty="1" dir="ltr" value="' + daEsc(daSheetCfgAll()['rev:wqw:' + st.farm] || '') + '" placeholder="' + daEsc(daPpRev('wqw', st.farm) || 'AQU-FR-25-01-0x') + '" style="' + inp + ';width:160px"/></div>'
    + '<div class="field" style="margin:0"><label>Rev سجل المفرخ</label><input id="pp-rev-nwq" data-nodirty="1" dir="ltr" value="' + daEsc(daSheetCfgAll()['rev:nwq'] || '') + '" placeholder="AQU-LG-25-01-01" style="' + inp + ';width:160px"/></div></div>'
    + '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px"><span style="font-size:13px">اللوجو:</span>'
    + (daPpLogo() ? '<img id="pp-logo-img" src="' + daEsc(daPpLogo()) + '" style="max-height:40px;border:1px solid var(--line);padding:2px;background:#fff"/>' : '<span style="font-size:12px;color:var(--muted)">مفيش</span>')
    + (c.logo && c.logo !== 'none' || !daPpIsDA() ? '' : '<span style="font-size:11px;color:var(--muted)">' + (c.logo === 'none' ? '' : '(لوجو الشركة)') + '</span>')
    + (c.logo && daPpIsDA() ? '<button onclick="daPpLogoDel(1)" style="padding:4px 10px;border:1.5px solid var(--line);background:#fff;border-radius:6px;font:inherit;font-size:12px;cursor:pointer">↩️ لوجو الشركة</button>' : '')
    + '<input type="file" id="pp-logo" accept="image/*" data-nodirty="1" style="font-size:12px"/>' + (daPpLogo() ? '<button onclick="daPpLogoDel()" style="padding:4px 10px;border:1.5px solid var(--line);background:#fff;border-radius:6px;font:inherit;font-size:12px;cursor:pointer">🗑️ شيل اللوجو</button>' : '') + '</div>'
    + '<button id="pp-cfg-save" class="savebtn" style="width:auto;padding:8px 16px;margin-top:10px" onclick="daPpSaveCfg()">💾 حفظ</button></details>';
}
function daPpShow(){
  var st = window._pp, v = function(id){ var e = document.getElementById(id); return e ? e.value : ''; };
  var nf = v('pp-farm') || st.farm, nk = v('pp-kind') || st.kind, a = v('pp-from'), b = v('pp-to');
  if(!a || !b || a > b){ toast('⚠️ اختار "من" قبل "لحد"'); return; }
  if(daPpDates(a, b).length > DA_PP_MAXDAYS){ toast('⚠️ أقصى مدة ' + DA_PP_MAXDAYS + ' يوم'); return; }
  if(st.days && st.dates && st.dates.some(function(d){ return daPpEdits(st.days[d]); }) && !confirm('فيه تعديلات على الشيتات الحالية هتضيع. تكمل؟')) return;
  st.farm = nf; st.kind = nk; st.from = a; st.to = b; st.day = null; daPpBuild(); show('paper-print', true);
}
function daPpPick(d){ window._pp.day = d; show('paper-print', true); }
function daPpGo(k){ var st = window._pp, i = st.dates.indexOf(st.day) + k; if(i >= 0 && i < st.dates.length){ st.day = st.dates[i]; show('paper-print', true); } }
function daPpRegroup(day, gi){   // meal cells of one group back from the records for the day's meal count
  var L = window._pp.L, g = L.gmap[gi], n = day.g[gi].times.length;
  Object.keys(day.rows).forEach(function(u){ var r = day.rows[u]; if(r.gi !== gi) return; var m = daPpMeals(r.base, n, {unit:g.unit}); r.m = m.slice(); r.o.m = m.slice(); });
}
function daPpMealEdits(day, gi){ return Object.keys(day.rows).some(function(u){ var r = day.rows[u]; return r.gi === gi && r.m.some(function(v, k){ return v !== (r.o.m[k] === undefined ? '' : r.o.m[k]); }); }); }
function daPpCount(gi, k){
  var st = window._pp, day = st.days[st.day], t = day.g[gi].times, n = t.length + k;
  if(n < 1 || n > 8) return;
  if(daPpMealEdits(day, gi) && !confirm('تعديلات الوجبات في المجموعة دي هترجع لأرقام الأداة. تكمل؟')) return;
  if(k > 0){ var def = st.L.gmap[gi].times; t.push(def[t.length] !== undefined ? def[t.length] : ''); } else t.pop();
  daPpRegroup(day, gi); show('paper-print', true);
}
function daPpAll(gi){
  var st = window._pp, src = st.days[st.day].g[gi].times;
  var hit = st.dates.filter(function(d){ return d !== st.day && daPpMealEdits(st.days[d], gi); });
  if(!confirm('مواعيد الوجبات (' + src.join(' · ') + ') هتتحط في كل الأيام من ' + daPpDmy(st.from) + ' لـ ' + daPpDmy(st.to) + (hit.length ? '، وتعديلات الوجبات في ' + hit.length + ' يوم هترجع لأرقام الأداة' : '') + '. تكمل؟')) return;
  st.dates.forEach(function(d){ var D = st.days[d]; if(d === st.day) return; var same = D.g[gi].times.length === src.length; D.g[gi].times = src.slice(); if(!same) daPpRegroup(D, gi); });
  toast('✅ اتطبقت على ' + st.dates.length + ' يوم'); show('paper-print', true);
}
function daPpReset(){
  var st = window._pp, day = st.days[st.day]; if(!confirm('ترجّع كل أرقام اليوم ده زي ما هي في الأداة؟')) return;
  if(day.kind === 'feed'){ Object.keys(day.rows).forEach(function(u){ var r = day.rows[u]; r.m = r.o.m.slice(); r.size = r.o.size; r.dead = r.o.dead; }); day.feedType = day.o.feedType; }
  else { Object.keys(day.rows).forEach(function(s){ var r = day.rows[s]; (day.fields || ['temp', 'ph', 'do']).concat(['notes']).forEach(function(k){ r[k] = r.o[k]; }); }); ['time', 'tech', 'checked', 'verified'].forEach(function(k){ day[k] = day.o[k]; }); }
  show('paper-print', true);
}
// typing in the sheet → the day's state (no re-render while typing; marks and totals updated in place)
document.addEventListener('input', function(e){
  var t = e.target; if(!t || !t.closest || !t.closest('#pp-sheet')) return;
  var st = window._pp, day = st && st.days && st.days[st.day]; if(!day) return;
  var v = t.value, td = t.closest('td'), was;
  if(t.classList.contains('pp-time')){ day.g[t.getAttribute('data-g')].times[+t.getAttribute('data-k')] = v; document.querySelectorAll('#pp-sheet .pp-time[data-g="' + t.getAttribute('data-g') + '"][data-k="' + t.getAttribute('data-k') + '"]').forEach(function(x){ if(x !== t) x.value = v; }); return; }
  if(t.id === 'pp-ftype'){ day.feedType = v; was = day.o.feedType; }
  else if(t.id === 'pp-time'){ day.time = v; was = day.o.time; }
  else if(t.id === 'pp-tech'){ day.tech = v; was = day.o.tech; }
  else if(t.id === 'pp-chk'){ day.checked = v; was = day.o.checked; }
  else if(t.id === 'pp-ver'){ day.verified = v; was = day.o.verified; }
  else if(t.id === 'pp-rev-by'){ day.rev = v; was = ''; }
  else if(t.id === 'pp-app-by'){ day.app = v; was = ''; }
  else if(t.getAttribute('data-u')){
    var r = day.rows[t.getAttribute('data-u')], f = t.getAttribute('data-f');
    if(f.charAt(0) === 'm'){ r.m[+f.slice(1)] = v; was = r.o.m[+f.slice(1)]; } else { r[f] = v; was = r.o[f]; }
  } else if(t.getAttribute('data-s')){
    var w = day.rows[t.getAttribute('data-s')], k = t.getAttribute('data-f'); w[k] = v; was = w.o[k];
  } else return;
  var ed = v !== (was === undefined || was === null ? '' : was);
  if(t.getAttribute('data-u') || t.getAttribute('data-s')){ if(td) td.classList.toggle('pp-ed', ed); } else t.classList.toggle('pp-ed', ed);
  if(day.kind === 'feed'){ var T = daPpTotals(day), a = document.getElementById('pp-tkg'), b = document.getElementById('pp-tdead'); if(a) a.textContent = T.kg ? daPpKg(T.kg) + ' kg' : ''; if(b) b.textContent = day.has || T.dead ? T.dead : ''; }
  else if(t.getAttribute('data-s')){
    var row = t.closest('tr'), x = day.rows[t.getAttribute('data-s')], ok = row && row.querySelector('.pp-ok'), okv = daPpOk(st.S || daPpSpec(st, day.kind), x);
    if(ok){ ok.textContent = okv; ok.style.color = okv === '✘' ? '#b91c1c' : '#000'; }
  }
  var n = daPpEdits(day), el = document.getElementById('pp-edits'), rb = document.getElementById('pp-reset'); if(el) el.textContent = n ? '✎ ' + n + ' تعديل في اليوم ده' : 'الأرقام زي ما هي في الأداة'; if(rb) rb.style.display = n ? '' : 'none';
  var chip = document.querySelector('.pp-chip[data-d="' + day.date + '"]'); if(chip) chip.textContent = day.date.slice(8) + '/' + day.date.slice(5, 7) + (n ? ' ✎' : '');
});
function daPpPrintHTML(){
  var st = window._pp, days = st.dates.filter(function(d){ return st.days[d].has || st.withEmpty; });
  if(!days.length) return null;
  var size = st.kind === 'feed' ? 'letter' : 'A4', pages = [];
  days.forEach(function(d){ pages = pages.concat(daPpPages(st, st.days[d], false)); });
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + daEsc(st.kind === 'nwq' ? 'Fish Nursery' : daPpHouse(st.farm)) + ' — ' + daEsc(daPpTitle(st)) + ' ' + daPpDmy(st.from) + ' – ' + daPpDmy(st.to) + '</title>'
    + '<style>@page{size:' + size + ';margin:0}html,body{margin:0;padding:0;background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + daPpCss() + '.pp-page{page-break-after:always;break-after:page}.pp-page:last-child{page-break-after:auto;break-after:auto}</style></head><body>'
    + pages.join('') + '</body></html>';
}
function daPpReady(){ var st = window._pp; if(!st || !st.days || st.key !== [st.farm, st.kind, st.from, st.to].join('|')){ toast('⚠️ اضغط عرض الأول'); return false; } return true; }
function daPpPrint(){   // straight to the print dialog: a hidden frame (phones: a new window, their browsers print the page otherwise)
  if(!daPpReady()) return;
  var html = daPpPrintHTML(); if(!html){ toast('مفيش أيام متسجلة في المدة دي'); return; }
  var phone = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  if(phone){
    var w = window.open('', '_blank'); if(!w){ toast('⚠️ المتصفح منع فتح صفحة الطباعة — اسمح بالنوافذ المنبثقة'); return; }
    w.document.open(); w.document.write(html.replace('</body>', '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body>')); w.document.close(); return;
  }
  var old = document.getElementById('pp-frame'); if(old) old.remove();
  var f = document.createElement('iframe'); f.id = 'pp-frame'; f.setAttribute('aria-hidden', 'true');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(f);
  var d = f.contentWindow.document; d.open(); d.write(html); d.close();
  var go = function(){ try{ f.contentWindow.focus(); f.contentWindow.print(); }catch(e){ toast('⚠️ الطباعة ما اشتغلتش — جرّب تاني'); } };
  if(d.readyState === 'complete') setTimeout(go, 300); else f.onload = function(){ setTimeout(go, 300); };
}

// ── Word / Excel ──
var DA_PP_LIBS = {docx:{g:'docx', u:['https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js', 'https://unpkg.com/docx@8.5.0/build/index.umd.js']},
  xlsx:{g:'ExcelJS', u:['https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js', 'https://unpkg.com/exceljs@4.4.0/dist/exceljs.min.js']}};
function daPpLib(k){
  var L = DA_PP_LIBS[k]; if(window[L.g]) return Promise.resolve(window[L.g]);
  return L.u.reduce(function(p, url){ return p.catch(function(){ return new Promise(function(res, rej){
    var s = document.createElement('script'); s.src = url; s.async = true;
    s.onload = function(){ window[L.g] ? res(window[L.g]) : rej(new Error('lib')); }; s.onerror = function(){ s.remove(); rej(new Error('net')); };
    document.head.appendChild(s); }); }); }, Promise.reject(new Error('start')));
}
// the sheets as plain data (what the HTML shows), for Word and Excel
function daPpModel(st, day){
  var S = day.kind === 'feed' ? null : (st.S || daPpSpec(st, day.kind));
  var head = {logo:daPpLogo(), company:daPpCompany(), title:S ? S.title : daPpHouse(st.farm) + ' — Fish Feed Log', rev:'| Rev.' + daPpRev(day.kind, st.farm), date:daPpDmy(day.date),
    lines:S ? S.meta.map(function(k){ return k === 'tech' ? 'Technician: ' + (day.tech || '') : 'Testing Time: ' + (day.time || ''); }) : ['Feed Type: ' + (day.feedType || '')]};
  if(S){
    return [{kind:'wq', date:day.date, head:head, house:S.house, cols:S.fields.map(function(f){ return f.h; }), W:daPpWqW(S.fields.length), dense:day.secs.length > 16,
      rows:day.secs.map(function(sec){ var r = day.rows[sec]; return {sec:daPpSecLabel(S, sec), v:S.fields.map(function(f){ return r[f.k]; }), ok:daPpOk(S, r), notes:r.notes}; }),
      crit:S.fields.map(function(f){ return f.crit; }).concat(['Any reading outside range → corrective action required and noted']),
      sig:{checked:day.checked || '', verified:day.verified || ''}}];
  }
  var L = st.L, tot = daPpTotals(day);
  return L.tables.map(function(tb, ti){
    var R = Math.max.apply(null, tb.map(function(h){ return h.tanks.length; }));
    return {kind:'feed', date:day.date, head:head, title:tb.title, R:R, rh:Math.min(0.92, 19.6 / (R + 1)),
      halves:tb.map(function(hf){ return {times:day.g[hf.gi].times.slice(), rows:hf.tanks.map(function(x){ var r = day.rows[x.unit]; return {tank:x.no.label, m:r.m.slice(), size:r.size, dead:r.dead}; })}; }),
      sum:ti === L.tables.length - 1 ? {feed:tot.kg ? daPpKg(tot.kg) + ' kg' : '', dead:day.has ? String(tot.dead) : '', rev:day.rev || '', app:day.app || ''} : null};
  });
}
function daPpB64(url){ var b = atob(String(url).split(',')[1] || ''), u = new Uint8Array(b.length); for(var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function daPpCell(v){ var t = String(v == null ? '' : v).trim(); return /^-?\d+(\.\d+)?$/.test(t) ? +t : t; }
function daPpDocx(D, pages){
  var cm = function(x){ return Math.round(x * 567); }, B = function(c){ var b = {style:D.BorderStyle.SINGLE, size:4, color:c}; return {top:b, bottom:b, left:b, right:b}; };
  var NB = (function(){ var b = {style:D.BorderStyle.NONE, size:0, color:'FFFFFF'}; return {top:b, bottom:b, left:b, right:b}; })();
  var run = function(t, o){ return new D.TextRun({text:String(t == null ? '' : t), font:'Calibri', size:Math.round((o.pt || 9) * 2), bold:!!o.b, color:o.c || '000000'}); };
  var par = function(t, o){ o = o || {}; return new D.Paragraph({alignment:o.al || D.AlignmentType.CENTER, spacing:{before:0, after:0}, children:[run(t, o)]}); };
  var cell = function(kids, w, o){ o = o || {}; return new D.TableCell({width:{size:cm(w), type:D.WidthType.DXA}, columnSpan:o.span, verticalAlign:D.VerticalAlign.CENTER,
    shading:o.fill ? {fill:o.fill, type:D.ShadingType.CLEAR, color:'auto'} : undefined, borders:o.nb ? NB : B(o.bc || '000000'), margins:{left:40, right:40, top:0, bottom:0},
    children:Array.isArray(kids) ? kids : [par(kids, o)]}); };
  var row = function(cells, h){ return new D.TableRow({height:{value:cm(h), rule:D.HeightRule.EXACT}, children:cells}); };
  var table = function(widths, rows){ return new D.Table({width:{size:cm(widths.reduce(function(a, b){ return a + b; }, 0)), type:D.WidthType.DXA}, columnWidths:widths.map(cm), layout:D.TableLayoutType.FIXED, alignment:D.AlignmentType.CENTER, rows:rows}); };
  var gap = function(h){ return new D.Paragraph({spacing:{before:0, after:0, line:cm(h), lineRule:'exact'}, children:[]}); };
  var header = function(p, wide){
    var h = p.head, logo = h.logo ? [new D.Paragraph({alignment:D.AlignmentType.CENTER, children:[new D.ImageRun({data:daPpB64(h.logo), transformation:{width:80, height:60}})]})] : [par('', {})];
    var mw = wide ? 4.6 : 5.23, tw = wide ? 11.6 : 11.75, lw = wide ? 2.4 : 2.36, L = D.AlignmentType.LEFT;
    return table([lw, tw, mw], [new D.TableRow({height:{value:cm(1.5), rule:D.HeightRule.ATLEAST}, children:[cell(logo, lw),
      cell([par(h.company, {pt:8.5, b:1, c:'1B6CA8'}), par(h.title, {pt:14, b:1, c:'1B6CA8'})], tw),
      cell([par(h.rev, {pt:7, b:1, al:D.AlignmentType.RIGHT}), par('Date: ' + h.date, {pt:8.5, al:L})].concat(h.lines.map(function(x){ return par(x, {pt:8.5, al:L}); })), mw, {fill:'DAE9F7'})]})]);
  };
  var sections = pages.map(function(p){
    var feed = p.kind === 'feed', kids = [];
    if(feed){
      kids.push(new D.Paragraph({spacing:{before:cm(0.3), after:cm(0.2)}, children:[run(p.title, {pt:9.5, b:1, c:'1B6CA8'})]}));
      var ws = [], hd = [], body = [];
      p.halves.forEach(function(hf){ var mw = (9.4 - 4.1) / Math.max(hf.times.length, 1); ws.push(1.5); hf.times.forEach(function(){ ws.push(mw); }); ws.push(1.3, 1.3);
        hd.push(cell('Tank', 1.5, {fill:'215E99', c:'FFFFFF', b:1, bc:'83CAEB'})); hf.times.forEach(function(t){ hd.push(cell(t, mw, {fill:'215E99', c:'FFFFFF', b:1, bc:'83CAEB'})); });
        hd.push(cell('Size', 1.3, {fill:'215E99', c:'FFFFFF', b:1, bc:'83CAEB'}), cell('dead', 1.3, {fill:'215E99', c:'FFFFFF', b:1, bc:'83CAEB'})); });
      if(p.halves.length === 1){ ws.push(9.4); hd.push(cell('', 9.4, {nb:1})); }
      for(var i = 0; i < p.R; i++){
        var cs = [];
        p.halves.forEach(function(hf){ var r = hf.rows[i], mw = (9.4 - 4.1) / Math.max(hf.times.length, 1), o = {bc:'83CAEB', pt:9.5};
          cs.push(cell(r ? r.tank : '', 1.5, {bc:'83CAEB', pt:9.5, b:1})); hf.times.forEach(function(t, k){ cs.push(cell(r ? r.m[k] : '', mw, o)); });
          cs.push(cell(r ? r.size : '', 1.3, o), cell(r ? r.dead : '', 1.3, o)); });
        if(p.halves.length === 1) cs.push(cell('', 9.4, {nb:1}));
        body.push(row(cs, p.rh));
      }
      kids.push(table(ws, [row(hd, Math.max(0.66, p.rh))].concat(body)));
      if(p.sum){ var lb = {fill:'215E99', c:'FFFFFF', b:1};
        kids.push(gap(0.5), table([3.69, 4.88, 3.48, 6.28], [row([cell('Total feed', 3.69, lb), cell(p.sum.feed, 4.88), cell('Reviewed by', 3.48, lb), cell(p.sum.rev, 6.28, {al:D.AlignmentType.LEFT})], 0.42),
          row([cell('Total mortality', 3.69, lb), cell(p.sum.dead, 4.88), cell('Approved by', 3.48, lb), cell(p.sum.app, 6.28, {al:D.AlignmentType.LEFT})], 0.42)])); }
    } else {
      var W = p.W, n = p.cols.length, th = {fill:'215E99', c:'FFFFFF', b:1, pt:9.5}, rh = p.dense ? 0.8 : 1.02, rows = [row([cell(p.house, 16.8, {span:n + 3, fill:'215E99', c:'FFFFFF', b:1, pt:13})], 1.1),
        row(['Section'].concat(p.cols, ['✔ / ✘', 'Notes / Corrective Action']).map(function(t, k){ return cell(t, W[k], th); }), 0.9)];
      p.rows.forEach(function(r, i){ var f = i % 2 ? undefined : 'F4F4F4';
        rows.push(row([cell(r.sec, W[0], {b:1, pt:9.5})].concat(r.v.map(function(x, k){ return cell(x, W[k + 1], {fill:f, pt:9.5}); }),
          [cell(r.ok, W[n + 1], {fill:f, pt:12, b:1, c:r.ok === '✘' ? 'B91C1C' : '000000'}), cell(r.notes, W[n + 2], {fill:f, pt:8.5, al:D.AlignmentType.LEFT})]), rh)); });
      rows.push(row([cell('Acceptance Criteria', W[0], {fill:'215E99', c:'FFFFFF', b:1, pt:8.5})].concat(p.crit.slice(0, n).map(function(c, k){ return cell(c, W[k + 1], {fill:'D9D9D9', pt:8}); }),
        [cell(p.crit[n], W[n + 1] + W[n + 2], {span:2, fill:'D9D9D9', pt:8})]), 0.75));
      var lb2 = {fill:'215E99', c:'FFFFFF', b:1, al:D.AlignmentType.LEFT}, l = {al:D.AlignmentType.LEFT};
      kids.push(gap(0.7), table(W, rows), gap(1.2), table([3.02, 4.92, 2.86, 5.88], [row([cell('Checked by', 3.02, lb2), cell(p.sig.checked, 4.92, l), cell('Verified by', 2.86, lb2), cell(p.sig.verified, 5.88, l)], 0.45),
        row([cell('Signature', 3.02, lb2), cell('', 4.92), cell('Signature', 2.86, lb2), cell('', 5.88)], 0.45)]));
    }
    return {properties:{page:{size:feed ? {width:12240, height:15840} : {width:11906, height:16838},
      margin:feed ? {top:cm(0.85), right:cm(1.27), bottom:cm(0.67), left:cm(1.27), header:cm(0.6), footer:0} : {top:cm(1.45), right:cm(0.9), bottom:cm(1.4), left:cm(0.9), header:cm(0.7), footer:0}}},
      headers:{default:new D.Header({children:[header(p, feed)]})}, children:kids};
  });
  return new D.Document({creator:daPpCompany(), title:pages[0].head.title, styles:{default:{document:{run:{font:'Calibri', size:18}}}}, sections:sections});
}
function daPpXlsx(E, pages, st){
  var wb = new E.Workbook(), logo = pages[0] && pages[0].head.logo, img = logo ? wb.addImage({base64:logo, extension:/image\/jpe?g/.test(logo) ? 'jpeg' : 'png'}) : null;
  wb.creator = daPpCompany();
  var thin = function(c){ var b = {style:'thin', color:{argb:'FF' + c}}; return {top:b, bottom:b, left:b, right:b}; };
  var fill = function(c){ return {type:'pattern', pattern:'solid', fgColor:{argb:'FF' + c}}; };
  var font = function(o){ return {name:'Calibri', size:o.pt || 9, bold:!!o.b, color:{argb:'FF' + (o.c || '000000')}}; };
  var put = function(ws, r, c, v, o){ o = o || {}; var x = ws.getCell(r, c); if(v !== undefined) x.value = o.raw ? v : daPpCell(v); x.font = font(o); x.alignment = {horizontal:o.al || 'center', vertical:'middle', wrapText:!!o.wrap};
    if(o.fill) x.fill = fill(o.fill); if(o.bc !== null) x.border = thin(o.bc || '000000'); return x; };
  var box = function(ws, r1, c1, r2, c2, v, o){ for(var r = r1; r <= r2; r++) for(var c = c1; c <= c2; c++) put(ws, r, c, r === r1 && c === c1 ? v : undefined, o); if(r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2); };   // style every cell, value on the first, then merge
  var byDay = {}; pages.forEach(function(p){ (byDay[p.date] = byDay[p.date] || []).push(p); });
  Object.keys(byDay).sort().forEach(function(d){
    var ps = byDay[d], feed = ps[0].kind === 'feed', ws = wb.addWorksheet(d.split('-').reverse().join('-'), {views:[{showGridLines:false}]});
    var N = feed ? Math.max.apply(null, ps.map(function(p){ return p.halves.reduce(function(a, h){ return a + h.times.length + 3; }, 0); })) : ps[0].cols.length + 3;
    N = Math.max(N, feed ? 12 : 6);
    ws.columns = feed ? Array.apply(null, Array(N)).map(function(){ return {width:7.6}; }) : [{width:14}].concat(ps[0].cols.map(function(){ return {width:11}; }), [{width:9}, {width:30}]);
    var r = 1;
    ps.forEach(function(p, pi){
      if(pi) ws.getRow(r - 1).addPageBreak();
      var h = p.head, lc = feed ? 2 : 1, mc = feed ? 3 : 1;
      var M = 2 + h.lines.length;   // header rows: Rev, Date, then the form's lines
      box(ws, r, 1, r + M - 1, lc, '', {});
      if(img !== null) ws.addImage(img, {tl:{col:0.15, row:r - 1 + 0.15}, ext:{width:feed ? 92 : 80, height:feed ? 69 : 60}});
      box(ws, r, lc + 1, r, N - mc, h.company, {pt:8.5, b:1, c:'1B6CA8'}); box(ws, r + 1, lc + 1, r + M - 1, N - mc, h.title, {pt:14, b:1, c:'1B6CA8'});
      box(ws, r, N - mc + 1, r, N, h.rev, {pt:7, b:1, al:'right', fill:'DAE9F7', raw:1}); box(ws, r + 1, N - mc + 1, r + 1, N, 'Date: ' + h.date, {pt:8.5, al:'left', fill:'DAE9F7', raw:1});
      h.lines.forEach(function(x, k){ box(ws, r + 2 + k, N - mc + 1, r + 2 + k, N, x, {pt:8.5, al:'left', fill:'DAE9F7', raw:1}); });
      for(var k0 = 0; k0 < M; k0++) ws.getRow(r + k0).height = 15; r += M + 1;
      if(feed){
        put(ws, r, 1, p.title, {pt:9.5, b:1, c:'1B6CA8', al:'left', bc:null, raw:1}); r++;
        var c = 1, hdo = {b:1, c:'FFFFFF', fill:'215E99', bc:'83CAEB', raw:1};
        p.halves.forEach(function(hf){ put(ws, r, c++, 'Tank', hdo); hf.times.forEach(function(t){ put(ws, r, c++, t, hdo); }); put(ws, r, c++, 'Size', hdo); put(ws, r, c++, 'dead', hdo); });
        ws.getRow(r).height = Math.max(0.66, p.rh) * 28.35; r++;
        for(var i = 0; i < p.R; i++){
          c = 1; p.halves.forEach(function(hf){ var x = hf.rows[i], o = {bc:'83CAEB', pt:9.5};
            put(ws, r, c++, x ? x.tank : '', {bc:'83CAEB', pt:9.5, b:1, raw:1}); hf.times.forEach(function(t, k){ put(ws, r, c++, x ? x.m[k] : '', o); });
            put(ws, r, c++, x ? x.size : '', o); put(ws, r, c++, x ? x.dead : '', {bc:'83CAEB', pt:9.5, raw:1}); });
          ws.getRow(r).height = p.rh * 28.35; r++;
        }
        if(p.sum){ r++; var lb = {b:1, c:'FFFFFF', fill:'215E99', raw:1}, q = Math.floor(N / 4);
          box(ws, r, 1, r, q, 'Total feed', lb); box(ws, r, q + 1, r, 2 * q, p.sum.feed, {raw:1}); box(ws, r, 2 * q + 1, r, 3 * q, 'Reviewed by', lb); box(ws, r, 3 * q + 1, r, N, p.sum.rev, {al:'left', raw:1}); r++;
          box(ws, r, 1, r, q, 'Total mortality', lb); box(ws, r, q + 1, r, 2 * q, p.sum.dead, {}); box(ws, r, 2 * q + 1, r, 3 * q, 'Approved by', lb); box(ws, r, 3 * q + 1, r, N, p.sum.app, {al:'left', raw:1}); r++; }
        r++;
      } else {
        var n = p.cols.length, q = Math.floor(N / 2);
        box(ws, r, 1, r, N, p.house, {pt:13, b:1, c:'FFFFFF', fill:'215E99', raw:1}); ws.getRow(r).height = 31; r++;
        ['Section'].concat(p.cols, ['✔ / ✘', 'Notes / Corrective Action']).forEach(function(t, k){ put(ws, r, k + 1, t, {b:1, c:'FFFFFF', fill:'215E99', pt:9.5, raw:1, wrap:1}); }); ws.getRow(r).height = 26; r++;
        p.rows.forEach(function(x, i){ var f = i % 2 ? undefined : 'F4F4F4';
          put(ws, r, 1, x.sec, {b:1, pt:9.5, raw:1}); x.v.forEach(function(y, k){ put(ws, r, k + 2, y, {fill:f, pt:9.5}); });
          put(ws, r, n + 2, x.ok, {fill:f, pt:12, b:1, c:x.ok === '✘' ? 'B91C1C' : '000000', raw:1}); put(ws, r, n + 3, x.notes, {fill:f, pt:8.5, al:'left', wrap:1, raw:1}); ws.getRow(r).height = p.dense ? 23 : 29; r++; });
        put(ws, r, 1, 'Acceptance Criteria', {b:1, c:'FFFFFF', fill:'215E99', pt:8.5, raw:1, wrap:1}); p.crit.slice(0, n).forEach(function(c, k){ put(ws, r, k + 2, c, {fill:'D9D9D9', pt:8, raw:1, wrap:1}); });
        box(ws, r, n + 2, r, n + 3, p.crit[n], {fill:'D9D9D9', pt:8, raw:1, wrap:1}); ws.getRow(r).height = 24; r += 3;
        var lb2 = {b:1, c:'FFFFFF', fill:'215E99', al:'left', raw:1};
        put(ws, r, 1, 'Checked by', lb2); box(ws, r, 2, r, q, p.sig.checked, {al:'left', raw:1}); put(ws, r, q + 1, 'Verified by', lb2); box(ws, r, q + 2, r, N, p.sig.verified, {al:'left', raw:1}); r++;
        put(ws, r, 1, 'Signature', lb2); box(ws, r, 2, r, q, '', {}); put(ws, r, q + 1, 'Signature', lb2); box(ws, r, q + 2, r, N, '', {}); r++;
      }
    });
    ws.pageSetup = {paperSize:feed ? 1 : 9, orientation:'portrait', fitToPage:true, fitToWidth:1, fitToHeight:ps.length, horizontalCentered:true,
      margins:{left:0.5, right:0.5, top:0.35, bottom:0.3, header:0.2, footer:0.2}, printArea:'A1:' + ws.getColumn(N).letter + (r - 1)};
  });
  return wb;
}
function daPpSave(blob, name){ var a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(u); a.remove(); }, 1500); }
async function daPpDownload(kind){
  if(!daPpReady()) return;
  var st = window._pp, days = st.dates.filter(function(d){ return st.days[d].has || st.withEmpty; });
  if(!days.length){ toast('مفيش أيام متسجلة في المدة دي'); return; }
  var btn = document.getElementById(kind === 'docx' ? 'pp-word' : 'pp-excel'), was = btn ? btn.textContent : '';
  if(btn){ btn.disabled = true; btn.textContent = '⏳ بيجهّز…'; }
  try{
    var lib = await daPpLib(kind), pages = [];
    days.forEach(function(d){ pages = pages.concat(daPpModel(st, st.days[d])); });
    var name = ((st.kind === 'nwq' ? 'Fish Nursery' : daPpHouse(st.farm)) + ' ' + daPpTitle(st) + ' ' + st.from + (st.to !== st.from ? ' to ' + st.to : '')).replace(/[\\/:*?"<>|]+/g, '-');
    if(kind === 'docx') daPpSave(await lib.Packer.toBlob(daPpDocx(lib, pages)), name + '.docx');
    else { var buf = await daPpXlsx(lib, pages, st).xlsx.writeBuffer(); daPpSave(new Blob([buf], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), name + '.xlsx'); }
    toast('✅ اتنزل ' + days.length + ' يوم');
  }catch(e){
    console.warn('pp download', e);
    toast(navigator.onLine === false || /net|start/.test(e && e.message) ? '⚠️ التنزيل محتاج إنترنت (أول مرة) — جرّب تاني وانت متصل' : '⚠️ التنزيل ما اشتغلش — جرّب تاني');
  }finally{ if(btn){ btn.disabled = false; btn.textContent = was; } }
}
function daPpSaveCfg(){
  var all = daSheetCfgAll(), c = Object.assign({}, daPpCfg()), st = window._pp, v = function(id){ var e = document.getElementById(id); return e ? e.value.trim() : ''; };
  c.company = v('pp-co'); c.titles = Object.assign({}, c.titles || {}); if(v('pp-house')) c.titles[st.farm] = v('pp-house'); else delete c.titles[st.farm];
  if(!c.company) delete c.company;
  var fin = function(){ all['print'] = c; ['feed', 'wq', 'nwq'].forEach(function(k){ var x = v('pp-rev-' + k); if(x) all['rev:' + k] = x; else delete all['rev:' + k]; });
    var xw = v('pp-rev-wqw'), kw = 'rev:wqw:' + st.farm; if(xw) all[kw] = xw; else delete all[kw];
    localStorage.setItem(DA_SHEET_KEY, JSON.stringify(all)); toast('✅ اتحفظ شكل الورقة'); show('paper-print', true); };
  var f = (document.getElementById('pp-logo') || {}).files; f = f && f[0];
  if(!f) return fin();
  var rd = new FileReader();
  rd.onload = function(){ var im = new Image(); im.onload = function(){
    var s = Math.min(1, 400 / im.width, 200 / im.height), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(im.width * s)); cv.height = Math.max(1, Math.round(im.height * s));
    var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(im, 0, 0, cv.width, cv.height);
    var url = cv.toDataURL('image/png'); if(url.length > 120000) url = cv.toDataURL('image/jpeg', 0.85);
    c.logo = url; fin(); }; im.onerror = function(){ toast('⚠️ الصورة دي مش مقروءة'); }; im.src = rd.result; };
  rd.readAsDataURL(f);
}
function daPpLogoDel(back){ var all = daSheetCfgAll(), c = Object.assign({}, daPpCfg()); if(back || !daPpIsDA()) delete c.logo; else c.logo = 'none'; all['print'] = c; localStorage.setItem(DA_SHEET_KEY, JSON.stringify(all)); show('paper-print', true); }

if(!window._daPpWrapped){
  window._daPpWrapped = true;
  VIEWS['paper-print'] = renderPaperPrint; VIEW_PERMS['paper-print'] = 'view_reports';
  var _cavPp = canAccessView;   // admin, engineer and manager only (like the Farm Doctor)
  canAccessView = function(v){ if(v === 'paper-print') return !!currentUser && ['admin', 'engineer', 'manager'].indexOf(currentUserRole) >= 0; return _cavPp.apply(this, arguments); };
  var gPp = DA_NAV.filter(function(g){ return g.id === 'reports'; })[0];
  if(gPp && !gPp.items.some(function(i){ return i[0] === 'paper-print'; })) gPp.items.unshift(['paper-print', '🖨️', 'طباعة السجلات', 'Print Logs']);
  if(!document.getElementById('da-pp-css')){ var cs = document.createElement('style'); cs.id = 'da-pp-css'; cs.textContent = daPpCss(); document.head.appendChild(cs); }
}
