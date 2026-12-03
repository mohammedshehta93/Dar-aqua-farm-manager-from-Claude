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
var DA_PP_MAXDAYS = 62, DA_PP_ROWS = 28;
var DA_PP_C = {hd:'#215E99', tx:'#1B6CA8', lt:'#DAE9F7', grid:'#83CAEB', alt:'#F4F4F4', gr:'#D9D9D9'};
function daPpCfg(){ var p = daSheetCfgAll()['print']; return p && typeof p === 'object' ? p : {}; }
function daPpRev(kind){ return daSheetCfgAll()[kind === 'wq' ? 'rev:wq' : 'rev:feed'] || (kind === 'wq' ? 'AQU-LG-25-01-01' : 'AQU-FR-25-01-07'); }
function daPpHouse(farm){ var c = daPpCfg(), t = c.titles && c.titles[farm]; if(t) return t; var s = daSites()[farm]; return (s && s.name) || farm; }
function daPpCompany(){ return daPpCfg().company || daFarmName(); }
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
  L.groups.forEach(function(g){ day.g[g.gi] = {times:g.times.slice()}; });
  L.groups.forEach(function(g){
    g.tanks.forEach(function(x){
      var fs = d.feed[x.unit] || [], ms = d.mort[x.unit] || [], base = {total:0};
      fs.forEach(function(t){ base.total += parseFloat(t.kg) || 0; if(t.feed) day.feeds[t.feed] = 1; });
      base.total = +base.total.toFixed(3);
      base.fasted = fs.length > 0 && !(base.total > 0) && fs.some(function(t){ return t.fasted; });
      if(fs.length === 1 && fs[0].meals && typeof fs[0].meals === 'object' && Object.keys(fs[0].meals).length){
        var M = fs[0].meals, labels = g.times.slice();
        Object.keys(M).forEach(function(k){ if(labels.indexOf(k) < 0) labels.push(k); });
        base.pos = g.times.length === labels.length ? g.times.map(function(k){ return M[k]; }) : null;
        base.list = labels.map(function(k){ return M[k]; }).filter(function(v){ return v !== undefined && v !== null && v !== ''; });
      }
      var size = ''; fs.forEach(function(t){ if(!size) size = String(t.size || daSizeOf(t.feed) || ''); });
      var dead = ms.reduce(function(a, t){ return a + (parseInt(t.count) || 0); }, 0);
      var deadTxt = ms.length === 1 && ms[0].countRaw ? String(ms[0].countRaw) : (ms.length ? String(dead) : '');
      if(fs.length || ms.length) day.has = true;
      var m = daPpMeals(base, g.times.length, g);
      day.rows[x.unit] = {gi:g.gi, base:base, m:m.slice(), size:size, dead:deadTxt, o:{m:m.slice(), size:size, dead:deadTxt}};
    });
  });
  day.feedType = Object.keys(day.feeds).join(' / '); day.o = {feedType:day.feedType};
  day.rev = ''; day.app = '';
  return day;
}
function daPpWqDay(farm, date, I){
  var d = I[date] || {feed:{}, mort:{}, wq:[]}, secs = daWqSections(farm), day = {date:date, kind:'wq', has:false, rows:{}, time:'', checked:'', verified:''};
  secs.forEach(function(sec){
    var own = d.wq.filter(function(t){ return t.id === 'ws-' + sec + '-' + date; })[0];
    var pick = own ? [own] : d.wq.filter(function(t){ return t.unit === sec || daSecOf(t.unit) === sec; });
    var avg = function(k, dp){ var v = pick.map(function(t){ return parseFloat(t[k]); }).filter(function(x){ return !isNaN(x); }); return v.length ? String(+(v.reduce(function(a, b){ return a + b; }, 0) / v.length).toFixed(dp)) : ''; };
    var r = {temp:avg('temp', 1), ph:avg('ph', 2), 'do':avg('do', 2), notes:pick.map(function(t){ return t.notes || ''; }).filter(Boolean).join(' · ')};
    if(pick.length) day.has = true;
    if(!day.time) pick.forEach(function(t){ if(!day.time && t.time) day.time = t.time; });
    if(!day.checked) pick.forEach(function(t){ if(!day.checked && t.tech) day.checked = t.tech; });
    r.o = {temp:r.temp, ph:r.ph, 'do':r['do'], notes:r.notes}; day.rows[sec] = r;
  });
  day.secs = secs; day.o = {time:day.time, checked:day.checked, verified:''};
  return day;
}
function daPpBuild(){
  var st = window._pp, I = daPpIndex(st.farm, st.from, st.to);
  st.L = st.kind === 'feed' ? daPpLayout(st.farm) : null;
  st.dates = daPpDates(st.from, st.to); st.days = {};
  st.dates.forEach(function(dt){ st.days[dt] = st.kind === 'feed' ? daPpFeedDay(st.farm, dt, I, st.L) : daPpWqDay(st.farm, dt, I); });
  st.key = [st.farm, st.kind, st.from, st.to].join('|');
  if(!st.day || !st.days[st.day]){ var f = st.dates.filter(function(x){ return st.days[x].has; })[0]; st.day = f || st.dates[0]; }
}
function daPpEdits(day){
  if(!day) return 0; var n = 0;
  if(day.kind === 'feed'){
    Object.keys(day.rows).forEach(function(u){ var r = day.rows[u]; r.m.forEach(function(v, k){ if(v !== (r.o.m[k] === undefined ? '' : r.o.m[k])) n++; }); if(r.size !== r.o.size) n++; if(r.dead !== r.o.dead) n++; });
    if(day.feedType !== day.o.feedType) n++;
  } else {
    Object.keys(day.rows).forEach(function(s){ var r = day.rows[s]; ['temp', 'ph', 'do', 'notes'].forEach(function(k){ if(r[k] !== r.o[k]) n++; }); });
    ['time', 'checked', 'verified'].forEach(function(k){ if(day[k] !== day.o[k]) n++; });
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
    + '.pp-wt td{height:1.02cm}.pp-wt td.pp-sec{font-weight:700}.pp-wt tr.pp-alt td{background:' + C.alt + '}.pp-wt tr.pp-alt td.pp-sec{background:#fff}.pp-wt td.pp-note{text-align:left;font-size:8.5pt;white-space:normal}'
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
  var c = daPpCfg(), feed = day.kind === 'feed', I = function(id, v){ return edit ? '<input data-nodirty="1" id="' + id + '" value="' + daEsc(v || '') + '"' + (v !== (day.kind === 'feed' ? day.o.feedType : day.o.time) ? ' class="pp-ed"' : '') + '/>' : '<u>' + daEsc(v || '') + '</u>'; };
  return '<table class="pp-hd"><tr><td class="pp-logo">' + (c.logo ? '<img src="' + daEsc(c.logo) + '" alt=""/>' : '') + '</td>'
    + '<td class="pp-ttl"><div class="pp-co">' + daEsc(daPpCompany()) + '</div><div class="pp-tt">' + daEsc(feed ? daPpHouse(st.farm) + ' — Fish Feed Log' : 'Fish House Daily Testing Log') + '</div></td>'
    + '<td class="pp-meta"><div class="pp-rev">| Rev.' + daEsc(daPpRev(day.kind)) + '</div><div>Date: <u>' + daPpDmy(day.date) + '</u></div>'
    + '<div>' + (feed ? 'Feed Type: ' + I('pp-ftype', day.feedType) : 'Testing Time: ' + I('pp-time', day.time)) + '</div></td></tr></table>';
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
function daPpWqPage(st, day, edit){
  var lim = daWqLimits(st.farm), rows = '';
  day.secs.forEach(function(sec, i){
    var r = day.rows[sec], v = {temp:daPpNum(r.temp), ph:daPpNum(r.ph), 'do':daPpNum(r['do'])}, iss = daWqIssues(v, lim);
    var ok = v.temp === null && v.ph === null && v['do'] === null ? '' : (iss.length ? '✘' : '✔');
    var cell = function(k, cls){ var ed = r[k] !== r.o[k]; return edit ? '<td class="' + (cls || '') + (ed ? ' pp-ed' : '') + '"><input data-nodirty="1" data-s="' + daEsc(sec) + '" data-f="' + k + '" value="' + daEsc(r[k]) + '"' + (k === 'notes' ? ' dir="auto" style="text-align:left"' : ' inputmode="decimal"') + '/></td>' : '<td class="' + (cls || '') + '">' + daEsc(r[k]) + '</td>'; };
    rows += '<tr class="' + (i % 2 ? '' : 'pp-alt') + '"><td class="pp-sec">S-' + ('0' + daSecNo(sec)).slice(-2) + '</td>' + cell('temp') + cell('ph') + cell('do')
      + '<td class="pp-ok" style="color:' + (ok === '✘' ? '#b91c1c' : '#000') + '">' + ok + '</td>' + cell('notes', 'pp-note') + '</tr>';
  });
  var S = function(id, k){ var v = day[k] || ''; return edit ? '<input data-nodirty="1" id="' + id + '" value="' + daEsc(v) + '"' + (v !== (day.o[k] || '') ? ' class="pp-ed"' : '') + '/>' : daEsc(v); };
  return '<div class="pp-page wq">' + daPpHeader(st, day, edit)
    + '<table class="pp-wt"><colgroup><col style="width:2.97cm"/><col style="width:2.1cm"/><col style="width:2.1cm"/><col style="width:2.1cm"/><col style="width:1.7cm"/><col style="width:5.83cm"/></colgroup>'
    + '<tr><td colspan="6" class="pp-fh">' + daEsc(daPpHouse(st.farm)) + '</td></tr>'
    + '<tr><th>Section</th><th>Temp (°C)</th><th>pH</th><th>DO (mg/L)</th><th>✔ / ✘</th><th>Notes / Corrective Action</th></tr>' + rows
    + '<tr class="pp-cr"><td class="pp-crl">Acceptance Criteria</td><td>Temp: ' + lim.tempLo + '–' + lim.tempHi + ' °C</td><td>pH: ' + lim.phMin + '–' + lim.phMax + '</td><td>DO: &gt; ' + lim.doCrit + ' mg/L</td>'
    + '<td colspan="2">Any reading outside range → corrective action required and noted</td></tr></table>'
    + '<table class="pp-sig"><colgroup><col style="width:3.02cm"/><col style="width:4.92cm"/><col style="width:2.86cm"/><col style="width:5.88cm"/></colgroup>'
    + '<tr><td class="pp-lb">Checked by</td><td>' + S('pp-chk', 'checked') + '</td><td class="pp-lb">Verified by</td><td>' + S('pp-ver', 'verified') + '</td></tr>'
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
    + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button id="pp-print" class="savebtn" style="width:auto;padding:10px 22px" onclick="daPpPrint()">🖨️ طباعة / حفظ PDF</button></div></div>';
  h += '<div class="card" style="margin-bottom:12px"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">'
    + '<div class="field" style="margin:0"><label>السجل</label><select id="pp-kind" data-nodirty="1" style="' + inp + '"><option value="feed"' + (st.kind === 'feed' ? ' selected' : '') + '>سجل العلف (Feed Log)</option><option value="wq"' + (st.kind === 'wq' ? ' selected' : '') + '>سجل القياسات اليومي (Testing Log)</option></select></div>';
  if(!(farmFilter && farmFilter !== 'all')) h += '<div class="field" style="margin:0"><label>المزرعة</label><select id="pp-farm" data-nodirty="1" style="' + inp + '">' + farms.map(function(f){ return '<option' + (f === st.farm ? ' selected' : '') + '>' + daEsc(f) + '</option>'; }).join('') + '</select></div>';
  h += '<div class="field" style="margin:0"><label>من</label><input type="date" id="pp-from" data-nodirty="1" value="' + st.from + '" max="' + daToday() + '" style="' + inp + '"/></div>'
    + '<div class="field" style="margin:0"><label>لحد</label><input type="date" id="pp-to" data-nodirty="1" value="' + st.to + '" max="' + daToday() + '" style="' + inp + '"/></div>'
    + '<button id="pp-show" class="savebtn" style="width:auto;padding:9px 18px" onclick="daPpShow()">عرض</button></div>'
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
    + '<div class="field" style="margin:0"><label>Rev سجل القياسات</label><input id="pp-rev-wq" data-nodirty="1" dir="ltr" value="' + daEsc(daSheetCfgAll()['rev:wq'] || '') + '" placeholder="AQU-LG-25-01-01" style="' + inp + ';width:160px"/></div></div>'
    + '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px"><span style="font-size:13px">اللوجو:</span>'
    + (c.logo ? '<img id="pp-logo-img" src="' + daEsc(c.logo) + '" style="max-height:40px;border:1px solid var(--line);padding:2px;background:#fff"/>' : '<span style="font-size:12px;color:var(--muted)">مفيش</span>')
    + '<input type="file" id="pp-logo" accept="image/*" data-nodirty="1" style="font-size:12px"/>' + (c.logo ? '<button onclick="daPpLogoDel()" style="padding:4px 10px;border:1.5px solid var(--line);background:#fff;border-radius:6px;font:inherit;font-size:12px;cursor:pointer">🗑️ شيل اللوجو</button>' : '') + '</div>'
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
  else { Object.keys(day.rows).forEach(function(s){ var r = day.rows[s]; ['temp', 'ph', 'do', 'notes'].forEach(function(k){ r[k] = r.o[k]; }); }); ['time', 'checked', 'verified'].forEach(function(k){ day[k] = day.o[k]; }); }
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
    var row = t.closest('tr'), x = day.rows[t.getAttribute('data-s')], vv = {temp:daPpNum(x.temp), ph:daPpNum(x.ph), 'do':daPpNum(x['do'])}, iss = daWqIssues(vv, daWqLimits(st.farm)), ok = row && row.querySelector('.pp-ok');
    if(ok){ ok.textContent = vv.temp === null && vv.ph === null && vv['do'] === null ? '' : (iss.length ? '✘' : '✔'); ok.style.color = iss.length ? '#b91c1c' : '#000'; }
  }
  var n = daPpEdits(day), el = document.getElementById('pp-edits'), rb = document.getElementById('pp-reset'); if(el) el.textContent = n ? '✎ ' + n + ' تعديل في اليوم ده' : 'الأرقام زي ما هي في الأداة'; if(rb) rb.style.display = n ? '' : 'none';
  var chip = document.querySelector('.pp-chip[data-d="' + day.date + '"]'); if(chip) chip.textContent = day.date.slice(8) + '/' + day.date.slice(5, 7) + (n ? ' ✎' : '');
});
function daPpPrintHTML(){
  var st = window._pp, days = st.dates.filter(function(d){ return st.days[d].has || st.withEmpty; });
  if(!days.length) return null;
  var size = st.kind === 'feed' ? 'letter' : 'A4', pages = [];
  days.forEach(function(d){ pages = pages.concat(daPpPages(st, st.days[d], false)); });
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + daEsc(daPpHouse(st.farm)) + ' — ' + (st.kind === 'feed' ? 'Fish Feed Log' : 'Daily Testing Log') + ' ' + daPpDmy(st.from) + ' – ' + daPpDmy(st.to) + '</title>'
    + '<style>@page{size:' + size + ';margin:0}html,body{margin:0;padding:0;background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + daPpCss() + '.pp-page{page-break-after:always;break-after:page}.pp-page:last-child{page-break-after:auto;break-after:auto}</style></head><body>'
    + pages.join('') + '</body></html>';
}
function daPpPrint(){
  var st = window._pp; if(!st || !st.days || st.key !== [st.farm, st.kind, st.from, st.to].join('|')){ toast('⚠️ اضغط عرض الأول'); return; }
  var html = daPpPrintHTML(); if(!html){ toast('مفيش أيام متسجلة في المدة دي'); return; }
  var w = window.open('', '_blank'); if(!w){ toast('⚠️ المتصفح منع فتح صفحة الطباعة — اسمح بالنوافذ المنبثقة'); return; }
  w.document.open(); w.document.write(html.replace('</body>', '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body>')); w.document.close();
}
function daPpSaveCfg(){
  var all = daSheetCfgAll(), c = Object.assign({}, daPpCfg()), st = window._pp, v = function(id){ var e = document.getElementById(id); return e ? e.value.trim() : ''; };
  c.company = v('pp-co'); c.titles = Object.assign({}, c.titles || {}); if(v('pp-house')) c.titles[st.farm] = v('pp-house'); else delete c.titles[st.farm];
  if(!c.company) delete c.company;
  var fin = function(){ all['print'] = c; ['feed', 'wq'].forEach(function(k){ var x = v('pp-rev-' + k); if(x) all['rev:' + k] = x; else delete all['rev:' + k]; });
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
function daPpLogoDel(){ var all = daSheetCfgAll(), c = Object.assign({}, daPpCfg()); delete c.logo; all['print'] = c; localStorage.setItem(DA_SHEET_KEY, JSON.stringify(all)); show('paper-print', true); }

if(!window._daPpWrapped){
  window._daPpWrapped = true;
  VIEWS['paper-print'] = renderPaperPrint; VIEW_PERMS['paper-print'] = 'view_reports';
  var _cavPp = canAccessView;   // admin, engineer and manager only (like the Farm Doctor)
  canAccessView = function(v){ if(v === 'paper-print') return !!currentUser && ['admin', 'engineer', 'manager'].indexOf(currentUserRole) >= 0; return _cavPp.apply(this, arguments); };
  var gPp = DA_NAV.filter(function(g){ return g.id === 'reports'; })[0];
  if(gPp && !gPp.items.some(function(i){ return i[0] === 'paper-print'; })) gPp.items.unshift(['paper-print', '🖨️', 'طباعة السجلات', 'Print Logs']);
  if(!document.getElementById('da-pp-css')){ var cs = document.createElement('style'); cs.id = 'da-pp-css'; cs.textContent = daPpCss(); document.head.appendChild(cs); }
}
