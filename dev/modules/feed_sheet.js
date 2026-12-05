// ══════════════════════════════════════════════════════════
//  DAILY FEED SHEET — the paper Feed Log on screen
// ══════════════════════════════════════════════════════════
// Same layout as the farm's paper log: tanks in sheet order, one column per meal time (meal times per section group),
// pellet size 1/2/3 and dead per tank. One feeding record per tank per day (kg = sum of meals, `meals` keeps the
// breakdown) and one mortality record, with fixed ids so saving again edits instead of duplicating.
// Product (brand) per pellet size is chosen once in the header → stored as `feed` (the inventory name) on each record.
// Like the paper: a group can be entered in GRAMS (stored as kg), X in a meal = not fed (a day of only X/blank with at
// least one X is saved as a "not fed" record: kg 0, fasted:true — so reports don't treat it as missing data), and dead
// can be written "2+1" (two removals) → summed, the raw text kept.
var DA_SHEET_KEY = 'daracqua_plan_v1_sheets';   // synced: {farm: [{from, to, meals:[...]}]}
var DA_SHEET_DEFAULT = [{from:1, to:999, meals:['7', '10', '1', '4']}];
function daSheetCfgAll(){ try{ return JSON.parse(localStorage.getItem(DA_SHEET_KEY) || '{}') || {}; }catch(e){ return {}; } }
function daSheetGroups(farm){ var g = daSheetCfgAll()[farm]; return Array.isArray(g) && g.length ? g : DA_SHEET_DEFAULT; }
function daSheetGroupsText(farm){ return daSheetGroups(farm).map(function(g){ return (g.from === g.to ? g.from : g.from + '-' + (g.to >= 999 ? '' : g.to)) + ' = ' + g.meals.join(', ') + (g.unit === 'g' ? ' | g' : ''); }).join('\n'); }
// "1-3 = 8, 10, 12, 2, 4" · "6-16 = 6:30, 9:30" · "4 = 7, 11, 3" · "1- = 7, 10" (open end) · "1-3 = 8, 10 | g" (grams)
function daParseSheetGroups(text){
  var out = [], bad = [];
  String(text || '').split('\n').forEach(function(line, i){
    line = line.trim(); if(!line) return;
    var unit = '', mu = line.match(/\|\s*(g|gm|gr|grams?|جم|جرام)\s*$/i);
    if(mu){ unit = 'g'; line = line.slice(0, mu.index).trim(); }
    var p = line.split('='); if(p.length !== 2){ bad.push(i + 1); return; }
    var r = p[0].trim().match(/^(\d+)\s*(?:-\s*(\d*))?$/), meals = p[1].split(/[,،]/).map(function(x){ return x.trim(); }).filter(Boolean);
    if(!r || !meals.length){ bad.push(i + 1); return; }
    var g = {from:+r[1], to:r[2] === undefined ? +r[1] : (r[2] === '' ? 999 : +r[2]), meals:meals}; if(unit) g.unit = unit;
    out.push(g);
  });
  return {groups:out, bad:bad};
}
var _daUnitSecVer = -1, _daUnitSecMap = {};
function daUnitSecMap(){   // every tank → its section, the way the daily testing log sees it (imported list + tanks added in setup)
  if(_daUnitSecVer === _dataVer && Object.keys(_daUnitSecMap).length) return _daUnitSecMap;
  var m = {}; RAW.forEach(function(r){ if(r.unit) m[r.unit] = r.section || ''; });
  (typeof getFarmUnits === 'function' ? getFarmUnits() : []).forEach(function(u){ if(u && u.name && !(u.name in m)) m[u.name] = daSecFix(u.section || String(u.name).split('.').slice(0, 2).join('.'), u.farm); });
  _daUnitSecMap = m; _daUnitSecVer = _dataVer; return m;
}
function daTankNo(unit){   // F1.S01T01 · HA.S01.T01 · HA.S1-T1 · and ANY other name: section from the tank's data, number from its name (or its place in the section)
  var u = String(unit || ''), m = /S\s*(\d+)[\s._\-\/]*T(?:ank)?\s*(\d+)/i.exec(u);
  if(m) return {s:+m[1], t:+m[2], label:(+m[1]) + '.' + (+m[2])};
  var map = daUnitSecMap(), sec = map[u]; if(sec === undefined) return null;
  var sm = /S\s*0*(\d+)\s*$/i.exec(sec || '') || /S\s*0*(\d+)/i.exec(sec || ''); if(!sm) return null;
  var rest = sec && u.indexOf(sec) === 0 ? u.slice(sec.length) : u, tm = /(\d+)\D*$/.exec(rest), t;
  if(tm) t = +tm[1];
  else { var mates = Object.keys(map).filter(function(k){ return map[k] === sec; }).sort(function(a, b){ return a.localeCompare(b, undefined, {numeric:true}); }); t = mates.indexOf(u) + 1; }
  return t > 0 ? {s:+sm[1], t:t, label:u} : null;   // a name not in the standard form is shown as it was given
}
function daSizeOf(feed){ var m = /(\d+(?:\.\d+)?)\s*mm/i.exec(String(feed || '')); return m ? m[1] : ''; }
function daSheetProducts(size){
  var all = getFeedTypes(), avail = getAvailableFeedTypes(), seen = {};
  return avail.concat(all).filter(function(f){ if(seen[f]) return false; seen[f] = 1; return daSizeOf(f) === String(size); });
}
// default product for a pellet size on this farm: the last one used, else the first in stock
function daSheetDefaultProduct(farm, size){
  var last = null;
  getTX().forEach(function(t){ if(t.type === 'feeding' && t.feed && daSizeOf(t.feed) === String(size) && String(t.unit).indexOf(farm + '.') === 0 && (!last || t.date > last.date)) last = t; });
  if(last) return last.feed;
  var p = daSheetProducts(size); return p[0] || size + 'mm';
}
function daFsRows(farm, date){
  var units = {}; _txLiveRows().forEach(function(r){ if(r.farm === farm || String(r.unit).indexOf(farm + '.') === 0) units[r.unit] = r; });
  getTX().forEach(function(t){ if(t.unit && String(t.unit).indexOf(farm + '.') === 0 && !units[t.unit] && daTankNo(t.unit)) units[t.unit] = {unit:t.unit, farm:farm}; });
  return Object.keys(units).filter(daTankNo).sort(function(a, b){ var x = daTankNo(a), y = daTankNo(b); return x.s - y.s || x.t - y.t; })
    .map(function(u){ return {unit:u, no:daTankNo(u), fish:(daStateAt(u, date) || {}).fish || 0}; });
}
// which screen a record came from — so the "already recorded elsewhere" note can say where
function daTxSourceLabel(t){
  if(t.source === 'weekly') return 'تغذية الأسبوع';
  if(t.source === 'import') return 'الاستيراد';
  if(t.source === 'sheet') return 'شيت العلف';
  if(t.notes === 'Photo Entry') return 'الإدخال بالصورة';
  return t.type === 'mortality' ? 'شاشة النفوق' : 'شاشة التغذية';
}
function daFsLoad(rows, date){
  var by = {}; rows.forEach(function(r){ by[r.unit] = r; r.feedTx = null; r.mortTx = null; r.otherKg = 0; r.otherDead = 0; r.otherSrc = {}; r.otherWho = {}; });
  getTX().forEach(function(t){
    var r = by[t.unit]; if(!r || t.date !== date || t.deleted) return;
    var mine = t.id === (t.type === 'mortality' ? 'fsm-' : 'fs-') + t.unit + '-' + date;
    if(t.type === 'feeding'){ if(mine) r.feedTx = t; else { r.otherKg += parseFloat(t.kg) || 0; r.otherSrc[daTxSourceLabel(t)] = 1; if(t.byName || t.by) r.otherWho[t.byName || t.by] = 1; } }
    else if(t.type === 'mortality'){ if(mine) r.mortTx = t; else { r.otherDead += parseInt(t.count) || 0; r.otherSrc[daTxSourceLabel(t)] = 1; if(t.byName || t.by) r.otherWho[t.byName || t.by] = 1; } }
  });
}
var DA_FS_MODE_KEY = 'daracqua_plan_v1_fsmode';   // synced: {farm: 'total' | 'meals'}; default total (owner 2026-11-01)
function daFsModes(){ try{ return JSON.parse(localStorage.getItem(DA_FS_MODE_KEY) || '{}') || {}; }catch(e){ return {}; } }
function daFsTotalMode(farm){ return daFsModes()[farm] !== 'meals'; }
function daFsSetMode(m){ var a = daFsModes(); a[window._fs.farm] = m; localStorage.setItem(DA_FS_MODE_KEY, JSON.stringify(a)); show('feed-sheet', true); }
function daFsNum(v){ return v === undefined || v === null || v === '' ? '' : String(+(+v).toFixed(3)); }
function daFsCell(v, unit){ if(v === 'x') return 'X'; if(v === undefined || v === null || v === '') return ''; return unit === 'g' ? String(Math.round(v * 1000)) : daFsNum(v); }
// owner 2026-12-05: in "daily total" mode the worker also writes how many feeds the group got today and their times, so the
// printed Fish Feed Log splits the total over the REAL feeds at the REAL times (no fixed 4 meals to correct afterwards).
// Saved on each feeding record of the group (feedTimes); read back by the sheet and by the print page.
function daFsFtHTML(gi){
  var t = (window._fs.ft || {})[gi] || [], b = 'width:30px;height:30px;border:1.5px solid var(--line);background:#fff;border-radius:6px;cursor:pointer;font:inherit;font-size:16px;line-height:1';
  return '<span style="font-size:12.5px;font-weight:700">🕐 علفات النهارده:</span>'
    + '<button type="button" class="fs-ftb" onclick="daFsFtCount(' + gi + ',-1)" style="' + b + '">−</button><b id="fs-ftn-' + gi + '" style="min-width:16px;text-align:center">' + t.length + '</b>'
    + '<button type="button" class="fs-ftb" onclick="daFsFtCount(' + gi + ',1)" style="' + b + '">+</button>'
    + '<span style="font-size:12px;color:var(--muted);margin-inline-start:6px">المواعيد:</span>'
    + t.map(function(v, k){ return '<input class="fs-ft" id="fs-ft-' + gi + '-' + k + '" value="' + daEsc(v) + '" oninput="daFsFtSet(' + gi + ',' + k + ',this.value)" dir="ltr" inputmode="decimal" autocomplete="off" placeholder="--:--" style="width:64px;padding:5px 6px;border:1.5px solid var(--line);border-radius:6px;font:inherit;font-size:13px;text-align:center"/>'; }).join('');
}
function daFsFtSet(gi, k, v){ var st = window._fs; if(st && st.ft && st.ft[gi]) st.ft[gi][k] = String(v).trim(); }
function daFsFtCount(gi, d){
  var st = window._fs, t = st && st.ft && st.ft[gi]; if(!t) return;
  var n = t.length + d; if(n < 1 || n > 8) return;
  if(d > 0){ var def = (daSheetGroups(st.farm)[gi] || {}).meals || []; t.push(def[t.length] !== undefined ? def[t.length] : ''); } else t.pop();
  var box = document.getElementById('fs-ftbox-' + gi); if(box) box.innerHTML = daFsFtHTML(gi);   // in place: typed numbers stay
  if(window._daActiveTab) window._daActiveTab.dirty = true;
}
function daFsFast(i){
  var r = (window._fs.rows || []).filter(function(x){ return x.i === i; })[0]; if(!r) return;
  r.meals.forEach(function(m, k){ var el = document.getElementById('fs-' + i + '-m' + k); if(el && !el.disabled){ el.value = 'X'; el.dispatchEvent(new Event('input', {bubbles:true})); } });
}

function renderFeedSheet(){
  var st = window._fs = window._fs || {}, farms = daFarms();
  if(farmFilter && farmFilter !== 'all') st.farm = farmFilter;
  if(!st.farm || farms.indexOf(st.farm) < 0) st.farm = farms[0] || '';
  if(!st.date) st.date = daToday();
  st.prod = st.prod || {};
  if(st.prodFarm !== st.farm){ st.prod = {}; st.prodFarm = st.farm; }
  ['1', '2', '3'].forEach(function(z){ if(!st.prod[z]) st.prod[z] = daSheetDefaultProduct(st.farm, z); });
  var rows = st.rows = daFsRows(st.farm, st.date); daFsLoad(rows, st.date);
  if(st.ftKey !== st.farm + '|' + st.date){ st.ft = {}; st.ftKey = st.farm + '|' + st.date; }   // meals fed + times, per group (owner 2026-12-05)
  var cfgG = daSheetGroups(st.farm);
  var tot = daFsTotalMode(st.farm), groups = daSheetGroups(st.farm).map(function(g){ return tot ? Object.assign({}, g, {meals:['اليوم']}) : g; }), canMort = currentUserRole === 'admin' || hasPerm('input_mortality'), canFeed = currentUserRole === 'admin' || hasPerm('input_feeding');
  var canCfg = ['admin', 'manager', 'engineer'].indexOf(currentUserRole) >= 0;
  var inp = 'padding:7px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:13px';
  var h = '<div class="ph"><div><h2>📋 شيت العلف اليومي</h2><p style="font-size:11px;color:var(--muted)">نفس ترتيب الشيت الورق — الكميات بالكيلو لكل وجبة، والأداة بتجمعها</p></div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button id="fs-print" onclick="daOcrPrint(&quot;feed&quot;)" style="padding:9px 14px;border:1.5px solid var(--line);background:#fff;border-radius:8px;font:inherit;cursor:pointer">🖨️ شيت للطباعة</button>'
    + '<button id="fs-photo" onclick="daOcrPick(&quot;feed&quot;)" style="padding:9px 14px;border:1.5px solid var(--teal);background:#fff;color:var(--teal);border-radius:8px;font:inherit;cursor:pointer;font-weight:700">📷 من صورة</button>'
    + '<button id="fs-copy" onclick="daFsCopyAsk()" style="padding:9px 14px;border:1.5px solid var(--line);background:#fff;border-radius:8px;font:inherit;cursor:pointer">📋 نسخ من يوم</button>'
    + '<button id="fs-aqx" onclick="daAqxOpen()" title="انسخ علف اليوم بشكل الأكوامانجر (Paste From Clipboard)" style="padding:9px 14px;border:1.5px solid var(--line);background:#fff;border-radius:8px;font:inherit;cursor:pointer">📤 للأكوامانجر</button>'
    + '<button id="fs-save" class="savebtn" style="width:auto;padding:10px 22px" onclick="daFsSave()">💾 حفظ الشيت</button></div></div>'
    + '<div id="fs-copybox"></div>';
  h += '<div class="card" style="margin-bottom:12px"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">'
    + '<div class="field" style="margin:0"><label>التاريخ</label><input type="date" id="fs-date" value="' + st.date + '" max="' + daToday() + '" style="' + inp + '" onchange="daFsSwitch(&quot;date&quot;,this.value)"/></div>';
  if(!(farmFilter && farmFilter !== 'all')) h += '<div class="field" style="margin:0"><label>المزرعة</label><select id="fs-farm" style="' + inp + '" onchange="daFsSwitch(&quot;farm&quot;,this.value)">'
    + farms.map(function(f){ return '<option' + (f === st.farm ? ' selected' : '') + '>' + daEsc(f) + '</option>'; }).join('') + '</select></div>';
  h += '<div class="field" style="margin:0"><label>الفني</label><input id="fs-tech" data-nodirty="1" value="' + daEsc(st.tech || '') + '" placeholder="اسم اللي ملا الشيت" style="' + inp + ';width:150px" oninput="window._fs.tech=this.value"/></div></div>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">' + ['1', '2', '3'].map(function(z){
      var opts = daSheetProducts(z); if(opts.indexOf(st.prod[z]) < 0) opts.unshift(st.prod[z]);
      return '<div class="field" style="margin:0"><label>نوع العلف — حجم ' + z + ' مم</label><select id="fs-prod-' + z + '" style="' + inp + ';min-width:170px" onchange="window._fs.prod[&quot;' + z + '&quot;]=this.value">'
        + opts.map(function(o){ return '<option' + (o === st.prod[z] ? ' selected' : '') + '>' + daEsc(o) + '</option>'; }).join('') + '</select></div>'; }).join('')
    + '</div><div style="font-size:11px;color:var(--muted);margin-top:6px">الحجم بيتكتب في كل سطر (1 أو 2 أو 3)، والشركة بتتاخد من هنا. الأصناف من مخزون العلف.<br>'
    + '<b>X</b> = متأكلش الوجبة (أو ✕ آخر السطر لليوم كله) · النافق يتكتب زي الورق <b>2+1</b> وبيتجمع · المجموعات المكتوب جنبها "بالجرام" بتتكتب جرام.</div></div>';
  if(!rows.length) return h + '<div class="card" style="text-align:center;padding:40px;color:var(--muted)">مفيش تانكات متسجلة للمزرعة دي.</div>';
  var idx = 0, existing = rows.some(function(r){ return r.feedTx || r.mortTx; });
  if(existing) h += '<div class="card" style="margin-bottom:12px;background:#f0fdf4;font-size:13px">✅ الشيت ده متسجل قبل كده — أي تعديل وحفظ بيعدّل نفس السجلات، مش بيكررها.</div>';
  var elsewhere = rows.filter(function(r){ return r.otherKg > 0 || r.otherDead > 0; }), srcs = {};
  elsewhere.forEach(function(r){ Object.keys(r.otherSrc).forEach(function(k){ srcs[k] = 1; }); });
  if(elsewhere.length) h += '<div class="card" style="margin-bottom:12px;background:#fffbeb;font-size:13px">⚠️ <b>' + elsewhere.length + ' تانك</b> علفهم في اليوم ده متسجل بالفعل من <b>' + daEsc(Object.keys(srcs).join(' + ')) + '</b> (إجمالي '
    + daFsNum(elsewhere.reduce(function(a, r){ return a + r.otherKg; }, 0)) + ' كجم). لو ده نفس العلف، <b>متكتبوش هنا تاني</b> — هيتحسب مرتين.'
    + (['admin', 'manager', 'engineer'].indexOf(currentUserRole) >= 0 && elsewhere.some(function(r){ return (r.otherKg > 0 && !r.feedTx) || (r.otherDead > 0 && !r.mortTx); })
      ? '<div style="margin-top:8px"><button id="fs-adopt" class="savebtn" style="width:auto;padding:7px 16px;background:var(--amber)" onclick="daFsAdopt()">📥 انقلها للشيت</button> <span style="font-size:11px;color:var(--muted)">عشان كل علف اليوم يبقى في مكان واحد وتعدّله من هنا</span></div>' : '')
    + '</div>';
  var used = {};
  groups.forEach(function(g, gi){
    var gr = rows.filter(function(r){ return !used[r.unit] && r.no.s >= g.from && r.no.s <= g.to; });
    if(!gr.length) return;
    gr.forEach(function(r){ used[r.unit] = 1; });
    var secs = gr.map(function(r){ return r.no.s; }), lo = Math.min.apply(null, secs), hi = Math.max.apply(null, secs);
    if(tot && !st.ft[gi]){ var rec = null; gr.forEach(function(r){ var t = r.feedTx; if(!rec && t && !t.fasted && Array.isArray(t.feedTimes) && t.feedTimes.length) rec = t.feedTimes; });
      st.ft[gi] = (rec || (cfgG[gi] || {}).meals || []).slice(); if(!st.ft[gi].length) st.ft[gi] = ['']; }
    h += '<div class="card fs-group" style="margin-bottom:12px;padding:10px"><div class="card-title">' + (lo === hi ? 'سكشن ' + lo : 'سكاشن ' + lo + ' – ' + hi) + ' <span style="font-weight:400;color:var(--muted);font-size:12px">(' + (tot ? 'إجمالي اليوم' : g.meals.length + ' وجبات') + (g.unit === 'g' ? ' — <b style="color:var(--teal)">بالجرام</b>' : ' — بالكيلو') + ')</span></div>'
      + (tot ? '<div class="fs-ftbox" id="fs-ftbox-' + gi + '" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:2px 0 8px">' + daFsFtHTML(gi) + '</div>' : '')
      + '<div style="overflow-x:auto" dir="ltr"><table class="fs-t' + (tot ? ' fs-tot' : '') + '" dir="ltr"><thead><tr><th class="fs-tank">Tank</th>' + (tot ? '<th>Quantity (' + (g.unit === 'g' ? 'g' : 'kg') + ')</th>' : g.meals.map(function(m){ return '<th>' + daEsc(m) + '</th>'; }).join(''))
      + '<th>Size</th><th>dead</th><th class="fs-sumh">الإجمالي</th><th></th></tr></thead><tbody>';
    gr.forEach(function(r){
      var i = idx++, ft = r.feedTx, mt = r.mortTx, meals = (ft && ft.meals) || {}, off = !(r.fish > 0) && !ft && !mt;
      r.i = i; r.meals = g.meals; r.gunit = g.unit || ''; r.gi = gi;
      var dz = ft ? null : daFsDefSize(r.unit, st.date), size = ft ? (ft.size || daSizeOf(ft.feed)) : dz.size;   // the size the tank is on (or pinned) — no formula
      if(tot && ft){ meals = {}; meals[g.meals[0]] = ft.fasted ? 'x' : ft.kg; }   // daily total of whatever was recorded
      else if(ft && !Object.keys(meals).length && ft.kg) meals[g.meals[0]] = ft.kg;   // old record without breakdown
      h += '<tr' + (off ? ' class="fs-off" title="التانك فاضي في الأداة في التاريخ ده — لو فيه سمك فعلاً اكتب، والإدخال هيروح للمراجعة"' : '') + '><td class="fs-tank">' + r.no.label + '</td>'
        + g.meals.map(function(m, k){ return '<td><input type="text" inputmode="decimal" autocomplete="off" class="fs-m" id="fs-' + i + '-m' + k + '" value="' + daFsCell(meals[m], r.gunit) + '"' + (!canFeed ? ' disabled' : '') + '/></td>'; }).join('')
        + '<td><input type="number" inputmode="numeric" min="1" max="3" step="1" class="fs-sz" id="fs-' + i + '-sz" value="' + daEsc(size || '') + '"' + (dz && dz.pinned ? ' title="📌 الحجم الثابت"' : '') + (!canFeed ? ' disabled' : '') + '/></td>'
        + '<td><input type="text" inputmode="tel" autocomplete="off" class="fs-d" id="fs-' + i + '-d" value="' + (mt ? daEsc(mt.countRaw || mt.count) : '') + '"' + (!canMort ? ' disabled' : '') + '/></td>'
        + '<td class="fs-sum" id="fs-' + i + '-sum"></td>'
        + '<td class="fs-note" title="' + daEsc(Object.keys(r.otherWho).length ? 'سجّلها: ' + Object.keys(r.otherWho).join('، ') : '') + '">' + (off ? '' : '<button class="fs-fast" title="متأكلش النهارده (صايم)" onclick="daFsFast(' + i + ')">✕</button> ')
        + (r.otherKg || r.otherDead ? '⚠️ متسجل من ' + daEsc(Object.keys(r.otherSrc).join(' + ')) + ': ' + (r.otherKg ? daFsNum(r.otherKg) + ' كجم' : '') + (r.otherKg && r.otherDead ? ' · ' : '') + (r.otherDead ? r.otherDead + ' نافق' : '') : '') + (off ? '<span class="fs-empty">فاضي في الأداة — هيروح للمراجعة</span>' : '') + '</td></tr>';
    });
    h += '</tbody></table></div></div>';
  });
  var left = rows.filter(function(r){ return !used[r.unit]; });
  if(left.length) h += '<div class="card" style="margin-bottom:12px;color:var(--amber);font-size:12px">⚠️ ' + left.length + ' تانك مش داخلين في أي مجموعة وجبات (' + left.slice(0, 8).map(function(r){ return r.no.label; }).join('، ') + ') — عدّل المواعيد تحت.</div>';
  h += '<div class="card" style="margin-bottom:12px;display:flex;gap:24px;flex-wrap:wrap;font-size:14px;align-items:center"><div>🌾 إجمالي العلف: <b id="fs-tot-kg">0</b> كجم</div><div>💀 إجمالي النفوق: <b id="fs-tot-dead">0</b></div><span style="flex:1"></span>'
    + '<span style="font-size:12px;color:var(--muted)">الإدخال: <a href="#" id="fs-mode" onclick="daFsSetMode(&quot;' + (tot ? 'meals' : 'total') + '&quot;);return false">' + (tot ? 'إجمالي اليوم ← اعرض بالوجبات' : 'بالوجبات ← خليه إجمالي اليوم') + '</a></span></div>';
  if(canCfg) h += '<details class="card" style="margin-bottom:12px"><summary style="cursor:pointer;font-weight:700">⚙️ مواعيد الوجبات لكل مجموعة سكاشن — ' + daEsc(st.farm) + '</summary>'
    + '<div style="font-size:12px;color:var(--muted);margin:8px 0">سطر لكل مجموعة: <code>السكاشن = المواعيد</code> — مثال: <code>1-3 = 8, 10, 12, 2, 4</code></div>'
    + '<textarea id="fs-groups" data-nodirty="1" rows="4" dir="ltr" style="width:100%;' + inp + ';font-family:monospace">' + daEsc(daSheetGroupsText(st.farm)) + '</textarea>'
    + '<div class="field" style="margin:10px 0 0"><label>كود النموذج المطبوع (Rev) — اختياري</label><input id="fs-rev" data-nodirty="1" dir="ltr" value="' + daEsc(daSheetCfgAll()['rev:feed'] || '') + '" placeholder="AQU-FR-25-01-07" style="' + inp + ';width:200px"/></div>'
    + '<button class="savebtn" style="width:auto;padding:8px 16px;margin-top:8px" onclick="daFsSaveGroups()">💾 حفظ المواعيد</button></details>';
  setTimeout(daFsTotals, 0);
  return h;
}
function daFsSwitch(k, v){
  var t = _daActiveTab;
  if(t && t.dirty && !confirm('فيه أرقام اتكتبت ومتحفظتش في الشيت ده. تغيّر ' + (k === 'date' ? 'التاريخ' : 'المزرعة') + ' وتضيعها؟')){
    var el = document.getElementById('fs-' + k); if(el) el.value = window._fs[k]; return;
  }
  window._fs[k] = v; show('feed-sheet', true);
}
function daFsSaveGroups(){
  var r = daParseSheetGroups((document.getElementById('fs-groups') || {}).value);
  if(r.bad.length){ toast('⚠️ السطر ' + r.bad.join('، ') + ' مش مفهوم — اكتبه كده: 1-3 = 8, 10, 12'); return; }
  var all = daSheetCfgAll(); if(r.groups.length) all[window._fs.farm] = r.groups; else delete all[window._fs.farm];
  var rv = document.getElementById('fs-rev'); if(rv){ if(rv.value.trim()) all['rev:feed'] = rv.value.trim(); else delete all['rev:feed']; }
  localStorage.setItem(DA_SHEET_KEY, JSON.stringify(all)); toast('✅ اتحفظت المواعيد'); show('feed-sheet', true);
}
function daFsRead(r){
  var out = {meals:{}, kg:0, bad:false, size:'', dead:null, anyX:false, deadRaw:''}, m0 = document.getElementById('fs-' + r.i + '-m0');
  out.mealLocked = !m0 || m0.disabled;                    // no feeding permission / empty tank: never touch feeding
  r.meals.forEach(function(m, k){
    var el = document.getElementById('fs-' + r.i + '-m' + k); if(!el) return;
    var raw = String(el.value).trim().replace(/[٠-٩]/g, function(c){ return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(',', '.'); if(raw === '') return;
    if(/^[xX×✕]$/.test(raw)){ out.meals[m] = 'x'; out.anyX = true; return; }
    if(!/^\d*\.?\d+$|^\d+\.$/.test(raw)){ out.bad = true; return; }
    var v = parseFloat(raw);
    if(r.gunit === 'g'){ if(v > 0 && v < 1){ out.bad = true; out.gramsHint = true; return; } v = v / 1000; }   // 0.4 in a grams table = typed kilos by mistake
    if(v > 0){ out.meals[m] = +v.toFixed(3); out.kg += v; }
  });
  out.kg = +out.kg.toFixed(3);
  var sz = document.getElementById('fs-' + r.i + '-sz'); out.size = sz ? String(sz.value).trim() : '';
  if(out.size && ['1', '2', '3'].indexOf(out.size) < 0) out.bad = true;
  var d = document.getElementById('fs-' + r.i + '-d');
  out.deadLocked = !d || d.disabled;                     // no permission / empty tank: never touch mortality
  if(d && !d.disabled && String(d.value).trim() !== ''){
    var dr = String(d.value).replace(/\s+/g, '').replace(/[٠-٩]/g, function(c){ return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); });
    if(!/^\d+(\+\d+)*$/.test(dr)) out.bad = true;
    else { out.dead = dr.split('+').reduce(function(a, x){ return a + parseInt(x, 10); }, 0); if(dr.indexOf('+') >= 0) out.deadRaw = dr; }
  }
  return out;
}
function daFsTotals(){
  var st = window._fs; if(!st || !st.rows) return;
  var kg = 0, dead = 0;
  st.rows.forEach(function(r){ if(r.i === undefined) return; var v = daFsRead(r); kg += v.kg; dead += v.dead || 0;
    var s = document.getElementById('fs-' + r.i + '-sum'); if(s) s.textContent = v.kg ? daFsNum(v.kg) : ''; });
  var a = document.getElementById('fs-tot-kg'), b = document.getElementById('fs-tot-dead');
  if(a) a.textContent = daFsNum(kg) || '0'; if(b) b.textContent = dead;
}
document.addEventListener('input', function(e){ if(e.target && e.target.closest && e.target.closest('.fs-t')) daFsTotals(); });

// take over feeding recorded for this date on other (now retired) screens: one sheet record per tank, old ones removed
async function daFsAdopt(){
  var st = window._fs; if(!st || !st.rows) return;
  var t0 = _daActiveTab; if(t0 && t0.dirty && !confirm('فيه أرقام اتكتبت في الشيت ومتحفظتش وهتضيع. تكمل؟')) return;
  var by = {}, mby = {}; st.rows.forEach(function(r){ if(r.otherKg > 0 && !r.feedTx) by[r.unit] = {r:r, list:[]}; if(r.otherDead > 0 && !r.mortTx) mby[r.unit] = {r:r, list:[]}; });
  getTX().forEach(function(t){ if(t.date !== st.date || t.deleted) return;
    var b = by[t.unit]; if(b && t.type === 'feeding' && t.id !== 'fs-' + t.unit + '-' + st.date) b.list.push(t);
    var mb = mby[t.unit]; if(mb && t.type === 'mortality' && t.id !== 'fsm-' + t.unit + '-' + st.date) mb.list.push(t); });
  var units = Object.keys(by).filter(function(u){ return by[u].list.length; }), munits = Object.keys(mby).filter(function(u){ return mby[u].list.length; });
  if(!units.length && !munits.length) return;
  var kgAll = units.reduce(function(a, u){ return a + by[u].list.reduce(function(x, t){ return x + (parseFloat(t.kg) || 0); }, 0); }, 0), srcs = {};
  units.forEach(function(u){ by[u].list.forEach(function(t){ srcs[daTxSourceLabel(t)] = 1; }); }); munits.forEach(function(u){ mby[u].list.forEach(function(t){ srcs[daTxSourceLabel(t)] = 1; }); });
  var deadAll = munits.reduce(function(a, u){ return a + mby[u].list.reduce(function(x, t){ return x + (parseInt(t.count) || 0); }, 0); }, 0);
  if(!confirm('هينقل ' + (units.length ? 'علف ' + units.length + ' تانك (' + daFsNum(kgAll) + ' كجم)' : '') + (units.length && munits.length ? ' و' : '') + (munits.length ? 'نافق ' + munits.length + ' تانك (' + deadAll + ' سمكة)' : '') + ' من ' + Object.keys(srcs).join(' + ') + ' لشيت العلف، والسجلات القديمة هتتشال.\nلو التوزيع على الوجبات مش معروف، الكمية هتتحط في أول وجبة.')) return;
  var now = new Date().toISOString(), adds = [], dels = [], who = currentUser ? {adoptedBy:currentUser.email} : {};
  units.forEach(function(u){
    var b = by[u], r = b.r, kg = 0, perFeed = {}, meals = {}, first = r.meals[0], pending = false, flagged = [];
    b.list.forEach(function(t){
      var k = parseFloat(t.kg) || 0; kg += k; if(t.feed) perFeed[t.feed] = (perFeed[t.feed] || 0) + k;
      var m = r.meals.indexOf(String(t.meal)) >= 0 ? String(t.meal) : first; if(first !== 'اليوم') meals[m] = +((meals[m] || 0) + k).toFixed(3);
      if(t.status === 'pending') pending = true; if(t.flagged) flagged.push(t.flagMsg || '');
      dels.push(t.id);
    });
    var feed = Object.keys(perFeed).sort(function(a, c){ return perFeed[c] - perFeed[a]; })[0] || '', src = b.list[0];
    var rec = Object.assign({id:'fs-' + u + '-' + st.date, type:'feeding', date:st.date, unit:u, kg:+kg.toFixed(3), feed:feed, meal:'شيت', meals:meals,
      size:daSizeOf(feed), tech:'', source:'sheet', adoptedFrom:Object.keys(srcs).join(' + '), at:src.at || now, ts:now,
      by:src.by || '', byName:src.byName || '', byRole:src.byRole || ''}, who);
    if(pending) rec.status = 'pending'; if(flagged.length){ rec.flagged = true; rec.flagMsg = flagged.join(' · '); }
    adds.push(rec);
  });
  munits.forEach(function(u){   // mortality: one fsm record, "a+b" kept, the cause kept when there is only one
    var list = mby[u].list, cnt = 0, parts = [], causes = {}, src = list[0], pending = false;
    list.forEach(function(t){ var c = parseInt(t.count) || 0; cnt += c; parts.push(t.countRaw || c); if(t.cause) causes[t.cause] = 1; if(t.status === 'pending') pending = true; dels.push(t.id); });
    var rec = Object.assign({id:'fsm-' + u + '-' + st.date, type:'mortality', date:st.date, unit:u, count:cnt, countRaw:parts.length > 1 ? parts.join('+') : '',
      cause:Object.keys(causes).length === 1 ? Object.keys(causes)[0] : '', notes:Object.keys(causes).length > 1 ? 'الأسباب: ' + Object.keys(causes).map(daCauseLabel).join('، ') : (src.notes || ''),
      source:'sheet', adoptedFrom:daTxSourceLabel(src), at:src.at || now, ts:now, by:src.by || '', byName:src.byName || '', byRole:src.byRole || ''}, who);
    if(pending) rec.status = 'pending'; adds.push(rec);
  });
  var arr = getTX(), ix = {}; arr.forEach(function(t, i){ ix[t.id] = i; });
  adds.forEach(function(t){ daUnmarkDead(t.id); if(ix[t.id] !== undefined) arr[ix[t.id]] = t; else arr.push(t); });
  saveTX(arr); await idbFlush();
  var failed = adds; if(sbReady && SB_FARM_ID && navigator.onLine) failed = await daUploadTxBatch(adds);
  failed.forEach(function(t){ addToOfflineQueue('upsert_tx', t); });
  dels.forEach(function(id){ deleteTX(id); });
  _invMemo = {k:'', v:null};
  toast('📥 اتنقل للشيت: ' + (units.length ? units.length + ' تانك علف (' + daFsNum(kgAll) + ' كجم)' : '') + (munits.length ? (units.length ? ' · ' : '') + munits.length + ' تانك نافق (' + deadAll + ')' : ''));
  show('feed-sheet', true);
}
function daFsCopyAsk(){
  var b = document.getElementById('fs-copybox'); if(!b) return; var inp = 'padding:7px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:13px';
  b.innerHTML = '<div class="card" style="margin-bottom:12px;border:2px solid var(--teal);display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end"><div class="field" style="margin:0"><label>انسخ كميات وأحجام يوم</label><input type="date" id="fs-copy-date" data-nodirty="1" value="' + daAddDays(window._fs.date, -1) + '" max="' + daToday() + '" style="' + inp + '"/></div>'
    + '<button id="fs-copy-go" class="savebtn" style="width:auto;padding:8px 16px" onclick="daFsCopyFrom(document.getElementById(&quot;fs-copy-date&quot;).value)">📋 نسخ</button><button onclick="document.getElementById(&quot;fs-copybox&quot;).innerHTML=&quot;&quot;" style="' + inp + ';background:#fff;cursor:pointer">إلغاء</button>'
    + '<span style="font-size:11px;color:var(--muted)">بيملا الشاشة بس — راجع وعدّل وبعدين حفظ. النافق مش بيتنسخ.</span></div>';
}
function daFsCopyFrom(src){
  var st = window._fs; if(!st || !st.rows || !src) return;
  if(src === st.date){ toast('⚠️ اختار يوم غير اليوم اللي بتسجله'); return; }
  var by = {}; getTX().forEach(function(t){ if(t.type !== 'feeding' || t.deleted || t.date !== src) return; var b = by[t.unit] = by[t.unit] || {kg:0, fasted:false, size:'', meals:{}};
    b.kg += parseFloat(t.kg) || 0; if(t.fasted) b.fasted = true; if(!b.size) b.size = t.size || daSizeOf(t.feed); Object.keys(t.meals || {}).forEach(function(m){ b.meals[m] = t.meals[m]; }); });
  var has = st.rows.some(function(r){ return r.i !== undefined && r.meals.some(function(m, k){ var e = document.getElementById('fs-' + r.i + '-m' + k); return e && !e.disabled && e.value.trim(); }); });
  if(has && !confirm('فيه كميات مكتوبة في الشيت — هتتبدل بكميات يوم ' + src + '. تكمل؟')) return;
  var n = 0;
  st.rows.forEach(function(r){ if(r.i === undefined) return; var b = by[r.unit], e0 = document.getElementById('fs-' + r.i + '-m0'); if(!e0 || e0.disabled) return;
    r.meals.forEach(function(m, k){ var e = document.getElementById('fs-' + r.i + '-m' + k); if(e) e.value = ''; });
    if(!b) return; n++;
    if(b.fasted && !b.kg){ r.meals.forEach(function(m, k){ var e = document.getElementById('fs-' + r.i + '-m' + k); if(e) e.value = 'X'; }); }
    else if(r.meals[0] === 'اليوم' || !Object.keys(b.meals).length){ e0.value = daFsCell(b.kg, r.gunit); }
    else r.meals.forEach(function(m, k){ var e = document.getElementById('fs-' + r.i + '-m' + k), v = b.meals[m]; if(e && v !== undefined) e.value = daFsCell(v, r.gunit); });
    var sz = document.getElementById('fs-' + r.i + '-sz'); if(sz && b.size && !sz.disabled) sz.value = b.size;
    e0.dispatchEvent(new Event('input', {bubbles:true})); });
  document.getElementById('fs-copybox').innerHTML = ''; daFsTotals();
  toast(n ? '📋 اتنسخ علف ' + n + ' تانك من ' + src + ' — راجع وعدّل واحفظ' : 'مفيش علف متسجل يوم ' + src);
}
async function daFsSave(){
  var st = window._fs; if(!st || !st.rows) return;
  var who = currentUser ? {by:currentUser.email, byName:(getSession() || {}).name || '', byRole:currentUserRole} : {};
  var now = new Date().toISOString(), adds = [], edits = [], dels = [], blocked = [], flagged = 0, bad = [], noSize = [], dup = [];
  st.rows.forEach(function(r){
    if(r.i === undefined) return;
    var v = daFsRead(r); if(v.bad){ bad.push(r.no.label + (v.gramsHint ? ' (الجدول ده بالجرام)' : '')); return; }
    var fid = 'fs-' + r.unit + '-' + st.date, mid = 'fsm-' + r.unit + '-' + st.date, empty = !(r.fish > 0);   // empty in the app that day
    var times = r.meals[0] === 'اليوم' && st.ft && st.ft[r.gi] ? st.ft[r.gi].map(function(x){ return String(x || '').trim(); }) : null;   // feeds given + times
    // feeding
    if(v.mealLocked){ /* leave feeding as it is */ }
    else if(v.kg > 0){
      if(!v.size){ noSize.push(r.no.label); return; }
      var feed = st.prod[v.size] || (v.size + 'mm');
      if(r.otherKg > 0 && !r.feedTx) dup.push(r.no.label);
      if(r.feedTx){
        var ft = r.feedTx;
        if(r.meals[0] === 'اليوم') v.meals = {};
        if(ft.kg !== v.kg || ft.fasted || ft.feed !== feed || (r.meals[0] !== 'اليوم' && JSON.stringify(ft.meals || {}) !== JSON.stringify(v.meals)) || String(ft.size || '') !== v.size
          || (times && JSON.stringify(ft.feedTimes || []) !== JSON.stringify(times))){
          var ch = {kg:v.kg, feed:feed, meals:v.meals, size:v.size, fasted:false, tech:st.tech || ft.tech || ''}; if(times) ch.feedTimes = times;
          edits.push({id:fid, ch:ch}); }
      } else {
        if(r.meals[0] === 'اليوم') v.meals = {};
        var t = Object.assign({id:fid, type:'feeding', date:st.date, unit:r.unit, kg:v.kg, feed:feed, meal:'شيت', meals:v.meals, size:v.size,
          tech:st.tech || '', source:'sheet', at:now, ts:now}, who);
        if(times) t.feedTimes = times;
        if(t.byRole === 'worker') t.status = 'pending';
        if(empty) t._allowEmpty = true;
        var x = validateTX(t); delete t._allowEmpty; if(empty) t.emptyTank = true;   // reviewed: the admin records the missing fish-in or deletes it
        if(x.level === 'block'){ blocked.push(r.no.label + ': ' + x.msgs.join(' ')); }
        else { if(x.level === 'warn'){ t.flagged = true; t.flagMsg = x.msgs.join(' · '); if(!t.status) t.status = 'pending'; flagged++; } adds.push(t); }
      }
    } else if(v.anyX){                                   // not fed today (fasting / not fed) — a record, not missing data
      if(r.feedTx){ var f0 = r.feedTx; if(f0.kg !== 0 || !f0.fasted || JSON.stringify(f0.meals || {}) !== JSON.stringify(v.meals)) edits.push({id:fid, ch:{kg:0, fasted:true, meals:v.meals, feed:'', size:''}}); }
      else if(!empty){ var tf = Object.assign({id:fid, type:'feeding', date:st.date, unit:r.unit, kg:0, fasted:true, feed:'', meal:'شيت', meals:v.meals, size:'', tech:st.tech || '', source:'sheet', at:now, ts:now}, who);
        if(tf.byRole === 'worker') tf.status = 'pending'; adds.push(tf); }
    } else if(r.feedTx) dels.push(fid);
    // mortality
    if(v.deadLocked){ /* leave mortality as it is */ }
    else if(v.dead > 0){
      if(r.mortTx){ if(r.mortTx.count !== v.dead || String(r.mortTx.countRaw || '') !== v.deadRaw) edits.push({id:mid, ch:{count:v.dead, countRaw:v.deadRaw}}); }
      else {
        var m = Object.assign({id:mid, type:'mortality', date:st.date, unit:r.unit, count:v.dead, countRaw:v.deadRaw, cause:'', tech:st.tech || '', source:'sheet', at:now, ts:now}, who);
        if(m.byRole === 'worker') m.status = 'pending';
        if(empty) m._allowEmpty = true;
        var y = validateTX(m); delete m._allowEmpty; if(empty) m.emptyTank = true;
        if(y.level === 'block'){ blocked.push(r.no.label + ' (نافق): ' + y.msgs.join(' ')); }
        else { if(y.level === 'warn'){ m.flagged = true; m.flagMsg = y.msgs.join(' · '); if(!m.status) m.status = 'pending'; flagged++; } adds.push(m); }
      }
    } else if(r.mortTx) dels.push(mid);                  // cleared to 0 / empty → remove the sheet's record
  });
  if(bad.length){ toast('⚠️ أرقام مش صحيحة في: ' + bad.slice(0, 8).join('، ') + ' (الوجبة رقم أو X، الحجم 1 أو 2 أو 3، النافق رقم أو زي 2+1)'); return; }
  if(noSize.length){ toast('⚠️ اكتب الحجم (1 أو 2 أو 3) للتانكات: ' + noSize.slice(0, 10).join('، ')); return; }
  if(!adds.length && !edits.length && !dels.length && !blocked.length){ toast('مفيش تغيير'); return; }
  if(dup.length && !confirm(dup.length + ' تانك عندهم علف متسجل لنفس اليوم من شاشة تانية (' + dup.slice(0, 6).join('، ') + ').\nلو ده نفس العلف، هيتحسب مرتين. تحفظ برضه؟')) return;
  var btn = document.getElementById('fs-save'); if(btn){ btn.disabled = true; btn.textContent = '⏳ جاري الحفظ...'; }
  try{
    if(adds.length){
      var arr = getTX(), ix = {}; arr.forEach(function(t, i){ ix[t.id] = i; });
      adds.forEach(function(t){ daUnmarkDead(t.id); if(ix[t.id] !== undefined) arr[ix[t.id]] = t; else arr.push(t); });
      saveTX(arr); await idbFlush();
      var failed = adds;
      if(sbReady && SB_FARM_ID && navigator.onLine) failed = await daUploadTxBatch(adds);
      failed.forEach(function(t){ addToOfflineQueue('upsert_tx', t); });
    }
    edits.forEach(function(e){ updateTX(e.id, e.ch); });
    dels.forEach(function(id){ deleteTX(id); });
    _invMemo = {k:'', v:null};
  }finally{ if(btn){ btn.disabled = false; btn.textContent = '💾 حفظ الشيت'; } }
  var kg = 0, dead = 0; st.rows.forEach(function(r){ if(r.i !== undefined){ var v = daFsRead(r); kg += v.bad ? 0 : v.kg; dead += v.dead || 0; } });
  toast('✅ اتحفظ شيت ' + st.date + ' — ' + daFsNum(kg) + ' كجم علف · ' + dead + ' نافق' + (flagged ? ' · ' + flagged + ' للمراجعة' : '') + (blocked.length ? ' · ⛔ ' + blocked.length + ' اترفضوا' : ''));
  if(blocked.length) setTimeout(function(){ alert('⛔ اترفضوا ومتحفظوش:\n' + blocked.join('\n')); }, 50);
  show('feed-sheet', true);
}

// ── registration ──
VIEWS['feed-sheet'] = renderFeedSheet; VIEW_PERMS['feed-sheet'] = 'input_feeding';
(function(){
  var g = DA_NAV.filter(function(x){ return x.id === 'entry'; })[0];
  if(g && !g.items.some(function(i){ return i[0] === 'feed-sheet'; })) g.items.splice(0, 0, ['feed-sheet', '📋', 'شيت العلف اليومي', 'Daily Feed Sheet']);
  if(document.getElementById('da-fs-css')) return;
  var c = document.createElement('style'); c.id = 'da-fs-css';
  c.textContent = '.fs-t{border-collapse:collapse;font-size:13px;width:auto}.fs-t th{background:var(--deep);color:#fff;padding:6px 4px;font-weight:700;white-space:nowrap}'
    + '.fs-t td{border-bottom:1px solid var(--line);padding:3px 3px;text-align:center}.fs-t .fs-tank{font-weight:800;position:sticky;left:0;background:#fff;min-width:48px;text-align:left;padding-left:6px}.fs-t th.fs-tank{background:var(--deep)}'
    + '.fs-t input{width:64px;padding:6px 4px;border:1.5px solid var(--line);border-radius:6px;font:inherit;text-align:center}.fs-t input.fs-sz{width:44px}.fs-t input.fs-d{width:58px}'
    + '.fs-t .fs-fast{border:1px solid var(--line);background:#fff;color:var(--muted);border-radius:6px;cursor:pointer;padding:3px 7px;font-size:12px}.fs-t .fs-fast:hover{background:#fee2e2;color:#b91c1c}'
    + '.fs-t input:focus{border-color:var(--teal);outline:none;background:#f0fdfa}.fs-t .fs-sum{font-weight:700;color:var(--deep);min-width:56px;border-left:2px solid var(--line)}.fs-t th.fs-sumh{background:#335c67}'
    + '.fs-t .fs-note{font-size:11px;color:var(--amber);text-align:left;white-space:nowrap;direction:rtl}.fs-t tr.fs-off td.fs-tank{opacity:.5}.fs-t tr.fs-off input{background:#fffbeb;border-style:dashed}.fs-t .fs-empty{color:#b45309;font-size:10.5px}'
    + '@media(max-width:700px){.fs-t input{width:52px;padding:7px 2px}.fs-t input.fs-sz{width:38px}}';
  document.head.appendChild(c);
})();
