// ══════════════════════════════════════════════════════════
//  A USER LIMITED TO A SITE SEES ONLY THAT SITE'S DATA — EVERYWHERE (owner, 2026-12-27)
// ══════════════════════════════════════════════════════════
// "📍 the site" in user management (perms 'farm:F1' …) already locked the farm picker and the entry pages, but a worker
// of FH1 still saw FH2's tanks and records on about a dozen pages that read all records directly (reports, unit
// history, survival, review queue, audit log, traceability, RAS load, the dashboard's last activity, the farms card).
// Now the limit is applied where the data is read: for a limited user (not the admin) getTX() returns only the records
// of the allowed site(s) (farm, else the unit's prefix "F2.S01T01" → F2; records with neither are kept) and the tank
// list (_txLiveRows) only the allowed farms' tanks.
// Saving stays safe: saveTX() given a list with only allowed records puts the other sites' records back unchanged
// (so add / edit / delete on a filtered list never drops another site's data); a list that carries other sites'
// records is a full list and is saved as it is. The cloud merge / full load / import / rename read the full list
// (daScopeOff), so syncing on a limited phone keeps every site's records.
// TANKS INSIDE A SITE (owner, 2026-12-28: "why aren't FH1's / FH2's tanks there?"): under the site box a "🎯 التانكات"
// box lists every site's sections and tanks; ticking a section ('sec:F1.S01' = the whole section, tanks added later
// too) or single tanks ('tank:F1.S01T02') limits that site to them (the site is ticked with them). A site with no
// section / tank ticked = all its tanks. Records of a section (readings, unit "F1.S01") show when the section or one of
// its tanks is allowed; records with no tank are kept.
function daScopeFarms(){   // null = no limit (admin, or no site / tank ticked)
  var k = (currentUser && (currentUser.id || currentUser.email)) + '|' + currentUserRole + '|' + _dataVer;
  if(window._daScopeK !== k){
    window._daScopeK = k; var a = null, tk = null;
    try{ a = daUserFarms(); }catch(e){}
    try{ if(currentUser && currentUserRole !== 'admin') daSessionPerms().forEach(function(p){
      var m = /^(sec|tank):(.+)$/.exec(String(p)); if(!m) return; var f = daUnitFarmOf(m[2]) || m[2].split('.')[0]; if(!f) return;
      tk = tk || {}; var o = tk[f] = tk[f] || {sec:{}, tank:{}}; o[m[1]][m[2]] = 1;
      a = a || []; if(a.indexOf(f) < 0) a = a.concat([f]); }); }catch(e){}
    window._daScopeF = a; window._daScopeT = tk;
  }
  return window._daScopeF;
}
function daScopeSync(){   // who is signed in (and with which ticks) changed → bump _dataVer so no cache keeps the old view
  var k = ''; try{ k = (currentUser && (currentUser.id || currentUser.email)) + '|' + currentUserRole + '|' + (localStorage.getItem(SESSION_KEY) || '').length; }catch(e){}
  if(window._daScopeSK !== k){ window._daScopeSK = k; _dataVer++; }
}
function daScopeTanks(){ daScopeFarms(); return window._daScopeT || null; }   // {F1:{sec:{}, tank:{}}} for sites limited to some tanks
function daScopeSecMap(){   // tank → its section, from the tank lists only (never the records: getTX's filter calls this)
  var m = window._daUsMap; if(m && m.v === _dataVer && m.n === RAW.length) return m.m;
  var o = {}, fix = function(sec, farm){ try{ return daSecFix(sec, farm); }catch(e){ return sec; } };
  getFarmUnits().forEach(function(u){ if(u && u.name){ var f = u.farm || String(u.name).split('.')[0]; o[u.name] = fix(u.section || (String(u.name).indexOf('.') > 0 ? String(u.name).split('.').slice(0, 2).join('.') : ''), f); } });
  RAW.forEach(function(r){ if(r && r.unit) o[r.unit] = fix(r.section || String(r.unit).split('.').slice(0, 2).join('.'), r.farm); });
  window._daUsMap = {v:_dataVer, n:RAW.length, m:o}; return o;
}
function daScopeSecOf(u){ var s = daScopeSecMap()[u]; if(s) return s; var m = /^(.+\.S\d+)T\d+/i.exec(String(u || '')); return m ? m[1] : ''; }
function daTankOk(u, f){   // a tank / section name inside site f: allowed by the tank limit?
  var tk = daScopeTanks(), o = tk && tk[f]; if(!o || !u) return true;
  if(o.tank[u] || o.sec[u]) return true;
  var sec = daScopeSecOf(u); if(sec && o.sec[sec]) return true;
  return Object.keys(o.tank).some(function(t){ return daScopeSecOf(t) === u; });   // u is a section holding an allowed tank
}
function daUnitFarmMap(){   // tank name → farm (imported list + tanks added in the tool, e.g. the nursery's "N2" → F3)
  var m = window._daUfMap; if(m && m.v === _dataVer && m.n === RAW.length) return m.m;
  var o = {}; getFarmUnits().forEach(function(u){ if(u && u.name && u.farm) o[u.name] = u.farm; });
  RAW.forEach(function(r){ if(r && r.unit && r.farm) o[r.unit] = r.farm; });
  window._daUfMap = {v:_dataVer, n:RAW.length, m:o}; return o;
}
function daUnitFarmOf(n){   // unknown name without "F2." prefix → '' (kept: not another site's)
  n = String(n || ''); var f = daUnitFarmMap()[n]; if(f) return f;
  return n.indexOf('.') > 0 ? n.split('.')[0] : '';
}
function daRecFarm(t){ if(!t) return ''; return t.farm || (t.unit ? daUnitFarmOf(t.unit) : ''); }
function daRecInScope(t, a){ var f = daRecFarm(t); if(!f) return true; return a.indexOf(f) >= 0 && (!t.unit || daTankOk(t.unit, f)); }
function daScopeActive(){ return !(window._daScopeOff > 0) && !!daScopeFarms(); }
function daScopeOffRun(fn, self, args){   // runs fn reading the FULL record list (the sync part of an async fn too)
  window._daScopeOff = (window._daScopeOff || 0) + 1;
  try{ return fn.apply(self, args); } finally { window._daScopeOff--; _dataVer++; }   // caches built meanwhile held the full list
}
function daScopeTX(full){
  var a = daScopeFarms(), m = window._daScopeMemo;
  if(m && m.src === full && m.n === full.length && m.v === _dataVer && m.a === a && m.t === window._daScopeT) return m.out;
  var out = full.filter(function(t){ return daRecInScope(t, a); });
  window._daScopeMemo = {src:full, n:full.length, v:_dataVer, a:a, t:window._daScopeT, out:out};
  return out;
}
function daScopeMergeSave(arr, full){   // arr holds only allowed records → put the other sites' records back
  var a = daScopeFarms(), have = {};
  if(!a || !Array.isArray(arr) || !Array.isArray(full) || arr === full) return arr;
  for(var i = 0; i < arr.length; i++){ var t = arr[i]; if(t && !daRecInScope(t, a)) return arr; if(t && t.id) have[t.id] = 1; }
  var keep = full.filter(function(t){ return t && !daRecInScope(t, a) && !have[t.id]; });
  return keep.length ? arr.concat(keep) : arr;
}

function daScopeRender(fn, self, args){   // pages reading RAW / the registry directly (farms card, traceability): only the allowed farms
  var a = daScopeActive() ? daScopeFarms() : null; if(!a) return fn.apply(self, args);
  var keep = RAW.slice(), regFn = getFarmsRegistry;
  RAW.length = 0; keep.forEach(function(r){ if(!r || !r.farm || a.indexOf(r.farm) >= 0 && daTankOk(r.unit, r.farm)) RAW.push(r); });
  getFarmsRegistry = function(){ var g = regFn.apply(this, arguments), o = {}; Object.keys(g || {}).forEach(function(k){ if(a.indexOf(k) >= 0) o[k] = g[k]; }); return o; };
  try{ return fn.apply(self, args); } finally { RAW.length = 0; keep.forEach(function(r){ RAW.push(r); }); getFarmsRegistry = regFn; }
}

// ── user management: the "🎯 التانكات" box under the site box ──
function daTkShort(u, sec){ u = String(u); return sec && u.indexOf(sec) === 0 && u.length > sec.length ? u.slice(sec.length).replace(/^[.\s]+/, '') : u; }
function daTkSecNo(sec){ var m = /S\s*0*(\d+)/i.exec(String(sec || '')); return m ? m[1] : sec; }
function daTkBoxHTML(prefix, checked){
  var rows = []; try{ rows = typeof _liveRowsPreSdl === 'function' ? _liveRowsPreSdl() : []; }catch(e){}
  var reg = {}; try{ reg = getFarmsRegistry() || {}; }catch(e){}
  var by = {}; rows.forEach(function(r){ if(!r || !r.unit || !r.farm) return; var sec = r.section || daScopeSecOf(r.unit) || r.farm;
    ((by[r.farm] = by[r.farm] || {})[sec] = by[r.farm][sec] || []).push(r.unit); });
  var farms = Object.keys(by).sort(); if(!farms.length) return '';
  var ck = function(p){ return checked.indexOf(p) >= 0 ? ' checked' : ''; };
  return '<div class="um-tanks" style="margin-top:10px;padding:12px 14px;border:2px solid #0ea5e9;border-radius:12px;background:#f0f9ff">'
    + '<div style="font-weight:800;font-size:15px;margin-bottom:2px">🎯 التانكات — جوه المكان</div>'
    + '<div style="font-size:12px;color:var(--muted);margin-bottom:8px">سيبها فاضية = كل تانكات المكان. علّم سكشن كامل أو تانكات معينة = يشوفها هي بس (ويتعلّم مكانها لوحده).</div>'
    + farms.map(function(f){
      var secs = Object.keys(by[f]).sort(), n = 0;
      var body = secs.map(function(sec){
        var tanks = by[f][sec].sort(), secOn = checked.indexOf('sec:' + sec) >= 0; if(secOn) n++;
        tanks.forEach(function(t){ if(checked.indexOf('tank:' + t) >= 0) n++; });
        return '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 0;border-top:1px dashed var(--line)">'
          + '<label style="display:flex;align-items:center;gap:6px;font-weight:800;min-width:120px;cursor:pointer"><input type="checkbox" class="um-tk um-tk-sec" id="' + prefix + 'sec:' + daEsc(sec) + '" data-pfx="' + prefix + '" data-p="sec:' + daEsc(sec) + '" data-f="' + daEsc(f) + '"' + ck('sec:' + sec) + ' onchange="daTkTick(this)" style="width:17px;height:17px"/>كل سكشن ' + daEsc(daTkSecNo(sec)) + '</label>'
          + tanks.map(function(t){ return '<label title="' + daEsc(t) + '" style="display:flex;align-items:center;gap:4px;padding:3px 8px;background:#fff;border:1px solid var(--line);border-radius:8px;font-size:13px;cursor:pointer"><input type="checkbox" class="um-tk" id="' + prefix + 'tank:' + daEsc(t) + '" data-pfx="' + prefix + '" data-p="tank:' + daEsc(t) + '" data-sec="' + daEsc(sec) + '" data-f="' + daEsc(f) + '"' + (secOn ? ' checked disabled' : ck('tank:' + t)) + ' onchange="daTkTick(this)"/>' + daEsc(daTkShort(t, sec)) + '</label>'; }).join('')
          + '</div>'; }).join('');
      return '<details class="um-tk-farm" data-f="' + daEsc(f) + '"' + (n ? ' open' : '') + ' style="background:#fff;border:1px solid var(--line);border-radius:10px;padding:6px 12px;margin-top:6px">'
        + '<summary style="cursor:pointer;font-weight:800;font-size:14px;padding:4px 0">📍 ' + daEsc(reg[f] && reg[f] !== f ? reg[f] + ' (' + f + ')' : f) + ' <span class="um-tk-n" style="color:#0369a1;font-weight:700">' + (n ? '— ' + n + ' مختار' : '— كل التانكات') + '</span></summary>' + body + '</details>';
    }).join('') + '</div>';
}
function daTkTick(el){   // a section covers its tanks; ticking any tank / section ticks its site too
  var pfx = el.getAttribute('data-pfx'), f = el.getAttribute('data-f');
  if(el.classList.contains('um-tk-sec')){ var sec = el.getAttribute('data-p').slice(4);
    document.querySelectorAll('input.um-tk[data-pfx="' + pfx + '"]').forEach(function(x){ if(x.getAttribute('data-sec') === sec){ x.checked = el.checked; x.disabled = el.checked; } }); }
  var any = [].some.call(document.querySelectorAll('input.um-tk[data-pfx="' + pfx + '"][data-f="' + f + '"]'), function(x){ return x.checked; });
  var site = document.getElementById(pfx + 'farm:' + f); if(site && any) site.checked = true;
  var box = el.closest('details'), n = box ? box.querySelectorAll('input.um-tk-sec:checked').length + box.querySelectorAll('input.um-tk:not(.um-tk-sec):checked:not(:disabled)').length : 0;
  var lab = box && box.querySelector('.um-tk-n'); if(lab) lab.textContent = n ? '— ' + n + ' مختار' : '— كل التانكات';
}
function daTkRead(prefix){   // ticked sections / tanks (a ticked section stands for its tanks) + their sites
  var out = [], farms = {};
  document.querySelectorAll('input.um-tk[data-pfx="' + prefix + '"]').forEach(function(x){
    if(!x.checked || x.disabled) return; out.push(x.getAttribute('data-p')); farms[x.getAttribute('data-f')] = 1; });
  return {perms:out, farms:Object.keys(farms)};
}
function daTkBadge(perms){
  var sec = 0, tank = 0; (perms || []).forEach(function(p){ if(/^sec:/.test(p)) sec++; else if(/^tank:/.test(p)) tank++; });
  if(!sec && !tank) return ''; return ' · 🎯 ' + [sec ? sec + ' سكشن' : '', tank ? tank + ' تانك' : ''].filter(Boolean).join(' + ');
}

if(!window._daScopeWrapped){
  window._daScopeWrapped = true;
  var _getTXPreSdl = getTX, _saveTXPreSdl = saveTX, _liveRowsPreSdl = _txLiveRows;
  getTX = function(){ daScopeSync(); var full = _getTXPreSdl.apply(this, arguments); try{ if(daScopeActive() && Array.isArray(full)) return daScopeTX(full); }catch(e){} return full; };
  saveTX = function(arr){
    var a = Array.prototype.slice.call(arguments);
    try{ if(daScopeFarms()) a[0] = daScopeMergeSave(arr, _getTXPreSdl()); }catch(e){}
    return _saveTXPreSdl.apply(this, a);
  };
  _txLiveRows = function(){
    var rows = _liveRowsPreSdl.apply(this, arguments);
    try{ if(daScopeActive() && Array.isArray(rows)){ var a = daScopeFarms(); return rows.filter(function(r){ return !r || !r.farm || a.indexOf(r.farm) >= 0 && daTankOk(r.unit, r.farm); }); } }catch(e){}
    return rows;
  };
  var _unitNamesPreSdl = allUnitNames;
  allUnitNames = function(){
    var n = _unitNamesPreSdl.apply(this, arguments);
    try{ if(daScopeActive()){ var a = daScopeFarms(); return n.filter(function(u){ var f = daUnitFarmOf(u); return !f || a.indexOf(f) >= 0 && daTankOk(u, f); }); } }catch(e){}
    return n;
  };
  [['renderSettings', 'settings'], ['renderTraceability', 'traceability']].forEach(function(x){   // pages that read RAW directly
    var f = window[x[0]]; if(typeof f !== 'function') return;
    var w = function(){ return daScopeRender(f, this, arguments); };
    w._orig = f; window[x[0]] = w; if(VIEWS[x[1]] === f) VIEWS[x[1]] = w;
  });
  var _permsHtmlPreSdl = umPermsHTML;
  umPermsHTML = function(prefix, checked){ var h = _permsHtmlPreSdl.apply(this, arguments); try{ h += daTkBoxHTML(prefix, checked || []); }catch(e){} return h; };
  var _readPermsPreSdl = readPerms;
  readPerms = function(prefix){ var a = _readPermsPreSdl.apply(this, arguments);
    try{ var t = daTkRead(prefix); t.farms.forEach(function(f){ if(a.indexOf('farm:' + f) < 0) a.push('farm:' + f); }); t.perms.forEach(function(p){ if(a.indexOf(p) < 0) a.push(p); }); }catch(e){}
    return a; };
  var _badgesPreSdl = daSiteBadges;
  daSiteBadges = function(){ var r = _badgesPreSdl.apply(this, arguments);
    try{ var rows = document.querySelectorAll('#content table tbody tr');
      _umProfiles.forEach(function(p, i){ var b = rows[i] && rows[i].querySelector('.um-site'); if(!b || b.getAttribute('data-tk')) return; b.setAttribute('data-tk', '1');
        if(p.role !== 'admin') b.textContent += daTkBadge(p.perms); }); }catch(e){}
    return r; };
  // signing in / out changes what this phone may see → every cache keyed on _dataVer is rebuilt (the tank index, the
  // feed sheet's rows … built for the previous user, or before sign-in, must not show the full data)
  var _setSessPreSdl = setSession, _clrSessPreSdl = clearSession, _uuiPreSdl = updateUserUI, _showPreSdl = show;
  setSession = function(){ var r = _setSessPreSdl.apply(this, arguments); daScopeSync(); return r; };
  clearSession = function(){ var r = _clrSessPreSdl.apply(this, arguments); daScopeSync(); return r; };
  updateUserUI = function(){ daScopeSync(); return _uuiPreSdl.apply(this, arguments); };
  show = function(){ daScopeSync(); return _showPreSdl.apply(this, arguments); };
  ['daMergeRows', 'daApplyFull', 'daRunImport', 'daRenameUnit'].forEach(function(n){
    var f = window[n]; if(typeof f !== 'function') return;
    window[n] = function(){ return daScopeOffRun(f, this, arguments); };
  });
}
