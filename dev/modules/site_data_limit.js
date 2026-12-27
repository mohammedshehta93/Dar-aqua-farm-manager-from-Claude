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
function daScopeFarms(){   // null = no limit (admin, or no site ticked)
  var k = (currentUser && (currentUser.id || currentUser.email)) + '|' + currentUserRole + '|' + _dataVer;
  if(window._daScopeK !== k){ window._daScopeK = k; var a = null; try{ a = daUserFarms(); }catch(e){} window._daScopeF = a; }
  return window._daScopeF;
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
function daRecInScope(t, a){ var f = daRecFarm(t); return !f || a.indexOf(f) >= 0; }
function daScopeActive(){ return !(window._daScopeOff > 0) && !!daScopeFarms(); }
function daScopeOffRun(fn, self, args){   // runs fn reading the FULL record list (the sync part of an async fn too)
  window._daScopeOff = (window._daScopeOff || 0) + 1;
  try{ return fn.apply(self, args); } finally { window._daScopeOff--; }
}
function daScopeTX(full){
  var a = daScopeFarms(), m = window._daScopeMemo;
  if(m && m.src === full && m.n === full.length && m.v === _dataVer && m.a === a) return m.out;
  var out = full.filter(function(t){ return daRecInScope(t, a); });
  window._daScopeMemo = {src:full, n:full.length, v:_dataVer, a:a, out:out};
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
  RAW.length = 0; keep.forEach(function(r){ if(!r || !r.farm || a.indexOf(r.farm) >= 0) RAW.push(r); });
  getFarmsRegistry = function(){ var g = regFn.apply(this, arguments), o = {}; Object.keys(g || {}).forEach(function(k){ if(a.indexOf(k) >= 0) o[k] = g[k]; }); return o; };
  try{ return fn.apply(self, args); } finally { RAW.length = 0; keep.forEach(function(r){ RAW.push(r); }); getFarmsRegistry = regFn; }
}

if(!window._daScopeWrapped){
  window._daScopeWrapped = true;
  var _getTXPreSc = getTX, _saveTXPreSc = saveTX, _liveRowsPreSc = _txLiveRows;
  getTX = function(){ var full = _getTXPreSc.apply(this, arguments); try{ if(daScopeActive() && Array.isArray(full)) return daScopeTX(full); }catch(e){} return full; };
  saveTX = function(arr){
    var a = Array.prototype.slice.call(arguments);
    try{ if(daScopeFarms()) a[0] = daScopeMergeSave(arr, _getTXPreSc()); }catch(e){}
    return _saveTXPreSc.apply(this, a);
  };
  _txLiveRows = function(){
    var rows = _liveRowsPreSc.apply(this, arguments);
    try{ if(daScopeActive() && Array.isArray(rows)){ var a = daScopeFarms(); return rows.filter(function(r){ return !r || !r.farm || a.indexOf(r.farm) >= 0; }); } }catch(e){}
    return rows;
  };
  var _unitNamesPreSc = allUnitNames;
  allUnitNames = function(){
    var n = _unitNamesPreSc.apply(this, arguments);
    try{ if(daScopeActive()){ var a = daScopeFarms(); return n.filter(function(u){ var f = daUnitFarmOf(u); return !f || a.indexOf(f) >= 0; }); } }catch(e){}
    return n;
  };
  [['renderSettings', 'settings'], ['renderTraceability', 'traceability']].forEach(function(x){   // pages that read RAW directly
    var f = window[x[0]]; if(typeof f !== 'function') return;
    var w = function(){ return daScopeRender(f, this, arguments); };
    w._orig = f; window[x[0]] = w; if(VIEWS[x[1]] === f) VIEWS[x[1]] = w;
  });
  ['daMergeRows', 'daApplyFull', 'daRunImport', 'daRenameUnit'].forEach(function(n){
    var f = window[n]; if(typeof f !== 'function') return;
    window[n] = function(){ return daScopeOffRun(f, this, arguments); };
  });
}
