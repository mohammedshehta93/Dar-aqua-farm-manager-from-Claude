// ══════════════════════════════════════════════════════════
//  FEED ON A TANK THE APP SHOWS EMPTY → REVIEW (owner 2026-12-05; test e2e_emptyreview)
// ══════════════════════════════════════════════════════════
// Fish-in / transfers are often recorded in the app a few days after they happen, so on those days the app shows a tank
// empty while it has fish (or the other way). The feed sheet now leaves every row open: a worker writes what really
// happened on its own day, in their name. An entry on a tank the app shows empty is saved flagged (emptyTank) and comes
// here with a warning. The admin either records the missing fish-in (transfer from a tank, or new stocking, dated the
// day it really happened) and then approves, or deletes it (the tank really was empty). Approval is refused while the
// tank is still empty in the app (the biomass / FCR would be wrong). The queue is ordered farm → section → tank → day.
function daRqKey(t){
  var u = String(t.unit || ''), f = u.split('.')[0], n = typeof daTankNo === 'function' ? daTankNo(u) : null;
  if(!n){ var sm = /S\s*0*(\d+)/i.exec(u); n = {s:sm ? +sm[1] : 999, t:sm ? 0 : 999}; }
  return {f:f, s:n.s, t:n.t, d:String(t.date || ''), y:String(t.type || '')};
}
function daRqOrder(a, b){
  var x = daRqKey(a), y = daRqKey(b);
  return x.f !== y.f ? (x.f < y.f ? -1 : 1) : x.s !== y.s ? x.s - y.s : x.t !== y.t ? x.t - y.t : x.d !== y.d ? (x.d < y.d ? -1 : 1) : (x.y < y.y ? -1 : x.y > y.y ? 1 : 0);
}
function daEtStillEmpty(t){
  if(!t || !t.emptyTank || t.deleted || !t.unit || !t.date || !daRawUnit(t.unit)) return false;
  return !(((daStateAt(t.unit, t.date) || {}).fish || 0) > 0);
}
function daEtCell(t, i){
  if(!daEtStillEmpty(t)) return '<span style="font-size:11px;color:#15803d">✅ اتسجل دخول السمك للتانك ده — جاهز للاعتماد</span>';
  var what = t.type === 'mortality' ? (parseInt(t.count) || 0) + ' نافق' : daNum(t.kg, 2) + ' كجم علف';
  return '<div class="et-warn" style="font-size:11px;color:#b91c1c;line-height:1.5">⚠️ <b>التانك ده فاضي في الأداة يوم ' + daEsc(t.date) + '</b> ومكتوب فيه ' + daEsc(what) + '.<br>'
    + '<span style="color:var(--muted)">لو فيه سمك فعلاً: سجّل دخوله. لو فاضي فعلاً: احذف الإدخال 🗑️</span></div>'
    + '<button class="et-fix" data-i="' + i + '" onclick="daEtFix(+this.dataset.i)" style="margin-top:5px;padding:4px 10px;border:1.5px solid #0369a1;background:#eff6ff;color:#0369a1;border-radius:6px;font:inherit;font-size:11px;font-weight:700;cursor:pointer">📥 سجّل دخول السمك</button>';
}
// the form: transfer from another tank of the farm, or new stocking — dated the day the fish really went in
function daEtFix(i){
  var t = (window._rqItems || [])[i]; if(!t) return;
  window._etT = t;
  var farm = String(t.unit).split('.')[0], inp = 'padding:8px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:14px;width:100%';
  var src = [];
  (typeof allUnitNames === 'function' ? allUnitNames() : Object.keys(daTxByUnit())).forEach(function(u){
    if(!u || u === t.unit || String(u).split('.')[0] !== farm || src.some(function(x){ return x.u === u; }) || !daRawUnit(u)) return;
    var s = daStateAt(u, t.date) || {}; if((s.fish || 0) > 0) src.push({u:u, fish:s.fish, wt:s.wt || 0});
  });
  src.sort(function(a, b){ return daRqOrder({unit:a.u}, {unit:b.u}); });
  var old = document.getElementById('et-modal'); if(old) old.remove();
  var d = document.createElement('div'); d.id = 'et-modal';
  d.style.cssText = 'position:fixed;inset:0;z-index:9990;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px';
  d.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:440px;width:100%;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,.25)">'
    + '<div style="font-weight:800;font-size:16px;margin-bottom:4px">📥 دخول السمك — ' + daEsc(t.unit) + '</div>'
    + '<div style="font-size:12px;color:var(--muted);margin-bottom:12px">سجّل اللي حصل فعلاً، بتاريخه الحقيقي. بعدها التانك هيبان فيه سمك من اليوم ده، وتقدر تعتمد الإدخال.</div>'
    + '<div style="display:flex;gap:14px;margin-bottom:10px;font-size:13px"><label style="display:flex;gap:5px;align-items:center;cursor:pointer"><input type="radio" name="et-kind" value="transfer" checked onchange="daEtKind()"/> نقل من تانك تاني</label>'
    + '<label style="display:flex;gap:5px;align-items:center;cursor:pointer"><input type="radio" name="et-kind" value="stocking" onchange="daEtKind()"/> تخزين جديد (زريعة)</label></div>'
    + '<div class="field" id="et-from-box" style="margin:0 0 10px"><label>من تانك</label><select id="et-from" style="' + inp + '" onchange="daEtFrom()"><option value="">— اختار —</option>'
    + src.map(function(x){ return '<option value="' + daEsc(x.u) + '" data-wt="' + (+x.wt).toFixed(1) + '">' + daEsc(x.u) + ' — ' + x.fish.toLocaleString('en') + ' سمكة</option>'; }).join('') + '</select></div>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">'
    + '<div class="field" style="margin:0"><label>عدد السمك</label><input id="et-fish" type="number" min="1" step="1" inputmode="numeric" style="' + inp + '"/></div>'
    + '<div class="field" style="margin:0"><label>متوسط الوزن (جم)</label><input id="et-wt" type="number" min="0" step="any" inputmode="decimal" style="' + inp + '"/></div></div>'
    + '<div class="field" style="margin:10px 0 0"><label>تاريخ دخول السمك الحقيقي</label><input id="et-date" type="date" value="' + daEsc(t.date) + '" max="' + daEsc(t.date) + '" style="' + inp + '"/>'
    + '<div style="font-size:11px;color:var(--muted);margin-top:3px">يوم الإدخال (' + daEsc(t.date) + ') أو قبله</div></div>'
    + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button onclick="document.getElementById(&quot;et-modal&quot;).remove()" style="padding:9px 16px;border:1.5px solid var(--line);background:#fff;border-radius:8px;font:inherit;cursor:pointer">إلغاء</button>'
    + '<button id="et-save" class="savebtn" style="width:auto;padding:9px 18px" onclick="daEtSave()">💾 سجّل</button></div></div>';
  document.body.appendChild(d);
}
function daEtKind(){ var k = (document.querySelector('input[name="et-kind"]:checked') || {}).value, b = document.getElementById('et-from-box'); if(b) b.style.display = k === 'stocking' ? 'none' : ''; }
function daEtFrom(){ var s = document.getElementById('et-from'), o = s && s.options[s.selectedIndex], w = document.getElementById('et-wt'); if(o && w && !w.value && +o.dataset.wt > 0) w.value = o.dataset.wt; }
function daEtSave(){
  var t = window._etT; if(!t) return;
  var kind = (document.querySelector('input[name="et-kind"]:checked') || {}).value, g = function(id){ return (document.getElementById(id) || {}).value || ''; };
  var from = g('et-from'), fish = parseInt(g('et-fish')) || 0, wt = parseFloat(g('et-wt')) || 0, date = g('et-date') || t.date;
  if(fish <= 0){ toast('⚠️ اكتب عدد السمك'); return; }
  if(date > t.date){ toast('⚠️ التاريخ لازم يكون ' + t.date + ' أو قبله'); return; }
  if(kind === 'transfer'){
    if(!from){ toast('⚠️ اختار التانك اللي السمك جه منه'); return; }
    var have = (daStateAt(from, date) || {}).fish || 0;
    if(fish > have){ toast('⚠️ ' + from + ' فيه ' + have.toLocaleString('en') + ' سمكة بس يوم ' + date); return; }
    var grp = 'tx_' + Date.now(), note = 'اتسجل من المراجعة — تانك كان فاضي في الأداة';
    addTX({type:'transfer_out', date:date, unit:from, fishNo:fish, avgWt:wt, transferType:'نقل', txGroup:grp, notes:note});
    addTX({type:'transfer_in', date:date, unit:t.unit, fishNo:fish, avgWt:wt, transferType:'نقل', txGroup:grp, notes:note});
  } else {
    addTX({type:'stocking', date:date, unit:t.unit, fishNo:fish, avgWt:wt, notes:'اتسجل من المراجعة — تانك كان فاضي في الأداة'});
  }
  var m = document.getElementById('et-modal'); if(m) m.remove();
  setTimeout(function(){
    if(!daEtStillEmpty(t)) toast('✅ اتسجل دخول ' + fish.toLocaleString('en') + ' سمكة في ' + t.unit + ' — اعتمد الإدخال دلوقتي');
    if(currentView === 'review-queue' && !document.getElementById('tx-review-modal')) show('review-queue', true);
  }, 250);
}
