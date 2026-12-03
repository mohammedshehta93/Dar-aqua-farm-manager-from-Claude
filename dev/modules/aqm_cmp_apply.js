// ══════════════════════════════════════════════════════════
//  COMPARE → TAKE AQUAMANAGER'S NUMBERS (owner 2026-11-29; test e2e_cmpapply)
// ══════════════════════════════════════════════════════════
// Under the comparison in Site Overview: "📥 خد أرقام الأكوامانجر". Uses the SAME import as Farm setup (daParseAquaManager →
// daRunImport, with the "today's picture" emptying), limited to: tanks with a difference or only in AquaManager → the file's
// numbers from the comparison day (refused unless the page date = the file's date); tanks with fish only in the tool → recorded empty (adjustment, history kept). Matching
// tanks are not touched. Only the farms ticked: farms in the file, ticked by default except a nursery / hatchery (by its
// name); farms not in the file are never touched. Then the comparison runs again on the same file.
function daCmpIsNursery(f){
  var n = ((daSites()[f] || {}).name || '') + ' ' + ((typeof getFarmsRegistry === 'function' ? getFarmsRegistry() : {})[f] || '');
  return /nurs|hatch|مفرخ|حضان|تفريخ/i.test(n);
}
function daCmpApplyBox(C){
  if(!C || !C.wb || !canAccessView('farm-setup')) return '';
  var inFile = {}, out = {};
  Object.keys(C.A || {}).forEach(function(u){ inFile[u.split('.')[0]] = 1; });
  (C.onlyT || []).forEach(function(u){ var f = u.split('.')[0]; if(!inFile[f]) out[f] = 1; });
  var farms = Object.keys(inFile).sort(); if(!farms.length) return '';
  return '<div id="cmp-apply" style="margin:8px 0 10px;padding:10px 12px;border-radius:10px;background:#eff6ff">'
    + '<div style="font-weight:800">📥 خلّي الأداة زي الأكوامانجر</div>'
    + '<div style="font-size:12px;color:var(--muted);margin:4px 0 8px">التانكات اللي فيها فرق أو جديدة هتاخد أرقام الملف من يوم ' + daEsc(C.date) + '، واللي مبقتش في الملف هتتسجل فاضية. التانكات المتطابقة مش هتتلمس، ومفيش تانك بيتمسح.</div>'
    + '<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;font-size:13px">'
    + farms.map(function(f){ var nur = daCmpIsNursery(f); return '<label style="display:flex;gap:5px;align-items:center;cursor:pointer"><input type="checkbox" class="cmp-farm" value="' + daEsc(f) + '"' + (nur ? '' : ' checked') + ' style="width:17px;height:17px"/>' + daEsc(f) + (nur ? ' <span style="color:var(--muted)">(مفرخ)</span>' : '') + '</label>'; }).join('')
    + (Object.keys(out).length ? '<span style="color:var(--muted);font-size:12px">' + Object.keys(out).sort().map(daEsc).join('، ') + ': مش في الملف — مش هتتلمس</span>' : '')
    + '</div><button id="cmp-apply-go" class="savebtn" style="width:auto;padding:9px 18px;margin-top:10px" onclick="daCmpApply()">📥 خد أرقام الأكوامانجر</button></div>';
}
async function daCmpApply(){
  var C = window._cmp; if(!C || !C.wb) return;
  var sel = {}; document.querySelectorAll('.cmp-farm').forEach(function(x){ if(x.checked) sel[x.value] = 1; });
  if(!Object.keys(sel).length){ toast('⚠️ اختار مزرعة واحدة على الأقل'); return; }
  var hdr = daAqmHeader(C.wb); if(!hdr){ toast('⚠️ الملف مش مقروء'); return; }
  var p = daParseAquaManager(C.wb, hdr), od = (p.stats && p.stats.openDate) || C.date, day = od;
  if(C.date !== od){ alert('الملف ده أرقام يوم ' + od + '، والمقارنة على يوم ' + C.date + '.\nغيّر التاريخ فوق لـ ' + od + ' وقارن تاني، وبعدين خد الأرقام.'); return; }
  var want = {}; (C.res || []).forEach(function(r){ want[r.unit] = 1; }); (C.onlyA || []).forEach(function(u){ want[u] = 1; });
  p.units = (p.units || []).filter(function(u){ return sel[u.farm] && want[u.unit]; });
  p.units.forEach(function(u){ if(u.open){ if(u.startDate === u.open.date) u.startDate = day; u.open.date = day; } });
  p.tx = [];
  var em = (C.onlyT || []).filter(function(u){ return sel[u.split('.')[0]]; })
    .map(function(u){ return {unit:u, fish:(daStateAt(u, day) || {}).fish || 0, date:day}; }).filter(function(e){ return e.fish > 0; });
  p.emptied = [];   // emptied below, to exactly 0 — even small leftovers, even if an older "empty" of that day exists
  if(!p.units.length && !em.length){ toast('مفيش حاجة تتغير في المزارع دي'); return; }
  var nu = p.units.filter(function(u){ return !daRawUnit(u.unit); }).length;
  if(!confirm('هتاخد أرقام الأكوامانجر من يوم ' + day + ':\n• ' + (p.units.length - nu) + ' تانك فيها فرق' + (nu ? '\n• ' + nu + ' تانك جديد' : '')
    + (em.length ? '\n• ' + em.length + ' تانك هتتسجل فاضية' : '') + '\nالمزارع: ' + Object.keys(sel).sort().join('، ') + ' — الباقي مش هيتلمس. تكمل؟')) return;
  var keep = {date:C.date, file:C.file, A:C.A, wb:C.wb};
  window._impParsed = p;
  await daRunImport();
  var d = daAddDays(day, -1);   // the file is the start of its day: emptied during the day before
  em.forEach(function(e){ var dd = d, ru = daRawUnit(e.unit); if(ru && ru.open && ru.open.date > dd) dd = ru.open.date;   // not before its own balance
    var n = (daStateAt(e.unit, dd) || {}).fish || 0; if(n <= 0) return;
    var id = 'adj-aqm-' + e.unit + '-' + dd; if(getTX().some(function(t){ return t.id === id; })) id += '-' + Date.now().toString(36);
    addTX({id:id, type:'adjustment', unit:e.unit, date:dd, count:n, reason:'مش في ملف الأكوامانجر — اتسجل فاضي', source:'aqm-import', _skipValidation:true}); });
  window._cmp = keep; daCmpRun(true);
}
