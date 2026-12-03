// ══════════════════════════════════════════════════════════
//  ONE-SCREEN DASHBOARD (owner 2026-12-03: "one page, smart, attractive — fits the screen, no scrolling")
// ══════════════════════════════════════════════════════════
// On a laptop the whole home page fits the window: a title line (weekly-report + critical-alert chips), six KPI tiles,
// then three columns that share the rest of the height — the last 7 days (feed + deaths), the water + biomass by section
// (with the farms' split), and "today on the farm" (#da-today, the same card as before). Long lists scroll inside their
// own card, never the page. Narrow screens (phones) stack the same blocks and scroll normally. The previous long
// dashboard is one click away ("العرض التفصيلي", remembered per browser). Read-only; same data as before (rows / st /
// daDashLogs / generateAlerts / daTodayCard / daWeeklyCard). Test e2e_dashone.
var DA_D1_KEY = 'da_dash_full';
function daD1Lang(){ try{ return localStorage.getItem(typeof DA_LANG_KEY !== 'undefined' ? DA_LANG_KEY : 'da_lang') || 'ar'; }catch(e){ return 'ar'; } }
function daD1Full(){ try{ return localStorage.getItem(DA_D1_KEY) === '1'; }catch(e){ return false; } }
function daD1SetFull(on){ try{ if(on) localStorage.setItem(DA_D1_KEY, '1'); else localStorage.removeItem(DA_D1_KEY); }catch(e){} show('dashboard', true); }
function daD1Css(){
  return '<style id="d1-css">'
    + '#dash1{display:flex;flex-direction:column;gap:12px;min-height:0}'
    + '#dash1 .d1-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap}'
    + '#dash1 .d1-hi{flex:1;min-width:220px}#dash1 .d1-hi h2{margin:0;font-size:22px;color:var(--deep)}#dash1 .d1-hi p{margin:2px 0 0;font-size:12px;color:var(--muted)}'
    + '#dash1 .d1-chip{display:inline-flex;align-items:center;gap:7px;padding:7px 13px;border-radius:99px;font-size:12.5px;font-weight:700;cursor:pointer;border:1.5px solid var(--line);background:#fff;white-space:nowrap}'
    + '#dash1 .d1-chip.red{background:#fef2f2;border-color:#fca5a5;color:#b91c1c}#dash1 #wr-card{margin:0!important;padding:7px 13px!important;border-radius:99px!important;gap:7px!important;box-shadow:none}'
    + '#dash1 #wr-card span{font-size:15px!important}#dash1 #wr-card b{font-size:12.5px}#dash1 #wr-card div div{display:none}'
    + '#dash1 .d1-kpis{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}'
    + '#dash1 .d1-k{position:relative;background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px;overflow:hidden;cursor:default}'
    + '#dash1 .d1-k[onclick]{cursor:pointer}#dash1 .d1-k:before{content:"";position:absolute;inset:0 0 auto 0;height:4px;background:var(--acc,#067b72)}'
    + '#dash1 .d1-k .i{position:absolute;top:12px;left:12px;width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:17px;background:var(--accbg,#e6f4f2)}'
    + '#dash1 .d1-k .l{font-size:11.5px;color:var(--muted);font-weight:700}#dash1 .d1-k .v{font-size:25px;font-weight:900;color:var(--deep);line-height:1.15;margin-top:3px;direction:ltr;text-align:right}'
    + '#dash1 .d1-k .v small{font-size:12px;font-weight:700;color:var(--muted);margin-inline-start:3px}#dash1 .d1-k .s{font-size:11px;color:var(--muted);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#dash1 .d1-main{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:12px;flex:1;min-height:0}'
    + '#dash1 .d1-col{display:flex;flex-direction:column;gap:12px;min-height:0}'
    + '#dash1 .d1-card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;min-height:0}'
    + '#dash1 .d1-card.grow{flex:1}#dash1 .d1-t{font-weight:800;font-size:13.5px;color:var(--deep);margin-bottom:8px;display:flex;align-items:center;gap:6px}#dash1 .d1-t .m{margin-inline-start:auto;font-size:11px;color:var(--muted);font-weight:600}'
    + '#dash1 .d1-chart{flex:1;min-height:90px;display:flex;flex-direction:column}#dash1 .d1-chart + .d1-chart{margin-top:10px;padding-top:10px;border-top:1px dashed var(--line)}'
    + '#dash1 .d1-ct{font-size:12px;font-weight:700;color:var(--muted);display:flex;gap:6px;margin-bottom:4px}#dash1 .d1-ct b{color:var(--ink)}'
    + '#dash1 .d1-bars{flex:1;display:flex;align-items:flex-end;gap:8px;min-height:60px}'
    + '#dash1 .d1-b{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;min-width:0}'
    + '#dash1 .d1-b i{display:block;width:100%;border-radius:7px 7px 3px 3px;min-height:3px;background:var(--bc,#0d9488)}#dash1 .d1-b.today i{opacity:.45;background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.55) 0 4px,transparent 4px 8px)}'
    + '#dash1 .d1-b .bv{font-size:11px;font-weight:800;color:var(--ink);margin-bottom:2px}#dash1 .d1-b .bl{font-size:10px;color:var(--muted);margin-top:3px;direction:ltr}'
    + '#dash1 .d1-wq{display:grid;grid-template-columns:1fr 1fr;gap:8px}'
    + '#dash1 .d1-w{border-radius:11px;padding:8px 10px;background:#f6faf9}#dash1 .d1-w .wl{font-size:11px;color:var(--muted);font-weight:700}#dash1 .d1-w .wv{font-size:18px;font-weight:900;direction:ltr;text-align:right}#dash1 .d1-w .ws{font-size:10px;color:var(--muted);direction:ltr;text-align:right}'
    + '#dash1 .d1-list{flex:1;overflow:auto;min-height:0;padding-inline-end:2px}'
    + '#dash1 .d1-row{display:grid;grid-template-columns:62px 1fr 52px;gap:8px;align-items:center;font-size:12px;padding:3px 0}#dash1 .d1-row .tr{height:9px;background:#eef2f1;border-radius:99px;overflow:hidden}#dash1 .d1-row .tr i{display:block;height:100%;border-radius:99px}'
    + '#dash1 .d1-split{display:flex;height:10px;border-radius:99px;overflow:hidden;margin:2px 0 6px}#dash1 .d1-split i{display:block;height:100%}'
    + '#dash1 .d1-leg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11px;color:var(--muted);margin-bottom:6px}#dash1 .d1-leg b{color:var(--ink)}'
    + '#dash1 #da-today{margin:0!important;flex:1;display:flex;flex-direction:column;min-height:0;border-radius:14px}#dash1 #da-today>div[style*="max-height"]{max-height:none!important;flex:1;min-height:0}'
    + '#dash1 .d1-empty{flex:1;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:12px;text-align:center}'
    + '@media (max-width:1100px){#dash1 .d1-kpis{grid-template-columns:repeat(3,1fr)}#dash1 .d1-main{grid-template-columns:1fr 1fr}#dash1 .d1-col.c3{grid-column:1 / -1}}'
    + '@media (max-width:700px){#dash1 .d1-kpis{grid-template-columns:repeat(2,1fr)}#dash1 .d1-main{grid-template-columns:1fr}#dash1 .d1-chart{min-height:150px}#dash1 .d1-list{max-height:320px}#dash1 #da-today>div[style*="max-height"]{max-height:340px!important}}'
    + '</style>';
}
// fit the page to the window (wide screens only); called after every render and on resize
function daD1Fit(){
  var el = document.getElementById('dash1'), sh = document.querySelector('.shell'); if(!el) return;
  if(sh) sh.style.minHeight = '0';   // the shell's own min-height (100vh − top bar) ignores the menu row → the page always scrolled ~90 px
  if(window.innerWidth < 1000 || window.innerHeight < 600){ el.style.height = ''; return; }
  var top = el.getBoundingClientRect().top + window.scrollY, h = Math.max(520, window.innerHeight - top - 14);
  el.style.height = h + 'px';
  var over = document.documentElement.scrollHeight - window.innerHeight;   // the page's own bottom padding / anything below
  if(over > 0 && h - over >= 520) el.style.height = (h - over) + 'px';
}
function daD1Bars(days, color, unit){
  var mx = Math.max.apply(null, days.map(function(d){ return d.v; }).concat([0])) || 1;
  return '<div class="d1-bars" style="--bc:' + color + '">' + days.map(function(d){
    return '<div class="d1-b' + (d.today ? ' today' : '') + '" title="' + daEsc(d.d + ' — ' + d.txt) + '"><span class="bv">' + d.txt + '</span><i style="height:' + Math.max(2, d.v / mx * 100).toFixed(1) + '%"></i><span class="bl">' + d.d.slice(5) + '</span></div>';
  }).join('') + '</div>';
}
function daD1Water(){
  var tx = getTX(), today = daToday(), ff = farmFilter && farmFilter !== 'all' ? farmFilter + '.' : '';
  var P = [['temp', '🌡️', 'الحرارة', '°', 3, 1], ['do', '💨', 'الأكسجين', '', 3, 1], ['ph', '⚗️', 'pH', '', 3, 2], ['ammonia', '☣️', 'TAN', '', 10, 2]];
  return P.map(function(p){
    var from = daAddDays(today, -p[4]), by = {};
    tx.forEach(function(t){ if(t.deleted || t.type !== 'water_quality' || !t.date || t.date < from || t.date > today) return; if(ff && String(t.unit).indexOf(ff) !== 0) return;
      var v = parseFloat(t[p[0]]); if(isNaN(v)) return; (by[t.date] = by[t.date] || []).push({v:v, t:t}); });
    var day = Object.keys(by).sort().pop(); if(!day) return {p:p, none:true};
    var vals = by[day].map(function(x){ return x.v; }), avg = vals.reduce(function(a, b){ return a + b; }, 0) / vals.length, mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    var o = {p:p, day:day, avg:avg, mn:mn, mx:mx, n:vals.length, lvl:'ok'};
    if(p[0] === 'do'){ var lim = typeof daFarmLIM === 'function' ? daFarmLIM(ff ? farmFilter : '') : {doCrit:4, doWarn:5}; o.lvl = mn <= lim.doCrit ? 'crit' : mn < lim.doWarn ? 'warn' : 'ok'; o.worst = mn; }
    else if(p[0] === 'ph'){ o.lvl = mn < 6.5 || mx > 9 ? 'crit' : mn < 6.8 || mx > 8.5 ? 'warn' : 'ok'; }
    else if(p[0] === 'temp'){ o.lvl = mx > 32 || mn < 21 ? 'crit' : mx > 30 || mn < 26 ? 'warn' : 'ok'; }
    else if(p[0] === 'ammonia' && typeof daNH3Status === 'function'){   // the worst free NH₃ of that day
      var w = null; by[day].forEach(function(x){ var r = daNH3Status(String(x.t.unit).split('.')[0], x.t.unit, x.t.date, x.v, x.t.ph, x.t.temp, x.t.scope); if(r && (!w || (r.nh3 || 0) > (w.nh3 || 0) || ({ok:0, warn:1, crit:2}[r.lvl] > {ok:0, warn:1, crit:2}[w.lvl]))) w = r; });
      if(w){ o.lvl = w.lvl; o.nh3 = w.nh3; }
    }
    return o;
  });
}
function renderDashOne(){
  var rs = rows(), s = st(rs), logs = typeof daDashLogs === 'function' ? daDashLogs() : getLogs(), cfg = getSettings(), today = daToday();
  var al = []; try{ al = generateAlerts(); }catch(e){}
  var crit = al.filter(function(a){ return a.level === 'critical'; }).length, warn = al.filter(function(a){ return a.level === 'warn'; }).length;
  var days = []; for(var i = 6; i >= 0; i--) days.push(daAddDays(today, -i));
  var feed = days.map(function(d){ var v = logs.filter(function(l){ return l.type === 'feed' && l.date === d; }).reduce(function(a, l){ return a + (l.kg || 0); }, 0); return {d:d, v:v, today:d === today, txt:v ? (v >= 100 ? Math.round(v) : v.toFixed(1)) : '0'}; });
  var dead = days.map(function(d){ var v = logs.filter(function(l){ return l.type === 'mortality' && l.date === d; }).reduce(function(a, l){ return a + (l.count || 0); }, 0); return {d:d, v:v, today:d === today, txt:String(v)}; });
  var feedSum = feed.reduce(function(a, x){ return a + x.v; }, 0), deadSum = dead.reduce(function(a, x){ return a + x.v; }, 0);
  var yest = feed[5].v, prev = feed.slice(0, 5).filter(function(x){ return x.v > 0; }), prevAvg = prev.length ? prev.reduce(function(a, x){ return a + x.v; }, 0) / prev.length : 0;
  var fChg = prevAvg ? (yest / prevAvg - 1) * 100 : null;
  var avgWt = rs.length ? rs.reduce(function(a, r){ return a + (r.fishNo || 0) * (r.avgWt || 0); }, 0) / Math.max(1, s.fish) : 0;
  var nAl = rs.filter(function(r){ return r.alarm; }).length, nWa = rs.filter(function(r){ return r.warn && !r.alarm; }).length, nOk = rs.length - nAl - nWa;
  var fmtN = function(v){ return v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e4 ? (v / 1e3).toFixed(1) + 'K' : Math.round(v).toLocaleString('en'); };
  var hour = new Date().getHours(), hello = hour < 12 ? 'صباح الخير' : 'مساء الخير', who = ((getSession() || {}).name || '').split(' ')[0];
  var h = daD1Css() + '<div id="dash1">';
  // ── title line + chips
  h += '<div class="d1-top"><div class="d1-hi"><h2><span>' + hello + '</span>' + (who ? ' <span dir="auto">' + daEsc(who) + '</span>' : '') + ' 👋</h2><p>' + daEsc(cfg.species || 'Silver Tilapia') + ' · ' + daEsc(daFarmName()) + (farmFilter && farmFilter !== 'all' ? ' · ' + daEsc(farmFilter) : '') + ' · ' + new Date().toLocaleDateString(daD1Lang() === 'ar' ? 'ar-EG' : 'en-GB', {weekday:'long', day:'numeric', month:'long'}) + '</p></div>';
  try{ h += daWeeklyCard(); }catch(e){}
  if(crit) h += '<span class="d1-chip red" id="d1-crit" onclick="show(&quot;alarms&quot;)">🔴 <b>' + crit + '</b> <span>تنبيه حرج</span></span>';
  h += '<span class="d1-chip" id="d1-full" onclick="daD1SetFull(true)">📋 <span>العرض التفصيلي</span></span></div>';
  // ── KPI tiles
  var tile = function(id, icon, acc, accbg, label, val, unit, sub, go){
    return '<div class="d1-k" id="' + id + '" style="--acc:' + acc + ';--accbg:' + accbg + '"' + (go ? ' onclick="show(&quot;' + go + '&quot;)"' : '') + '><span class="i">' + icon + '</span><div class="l">' + label + '</div><div class="v">' + val + (unit ? '<small>' + unit + '</small>' : '') + '</div><div class="s">' + sub + '</div></div>'; };
  h += '<div class="d1-kpis">'
    + tile('d1-k-fish', '🐟', '#0d9488', '#e6f4f2', 'إجمالي الأسماك', fmtN(s.fish), '', s.total + ' <span>تانك</span> · <span>متوسط</span> ' + Math.round(avgWt) + ' <span>جم</span>', 'site-overview')
    + tile('d1-k-bio', '⚖️', '#0f766e', '#e0f2f1', 'الكتلة الحيوية', (s.bio / 1000).toFixed(2), 'طن', '<span>كثافة متوسطة</span> ' + s.avgD.toFixed(1) + ' <span>كجم/م³</span>', 'site-overview')
    + tile('d1-k-feed', '🌾', '#65a30d', '#ecfccb', 'علف امبارح', yest >= 100 ? Math.round(yest) : yest.toFixed(1), 'كجم', fChg == null ? '<span>مفيش أيام قبلها للمقارنة</span>' : (fChg >= 0 ? '▲ ' : '▼ ') + Math.abs(Math.round(fChg)) + '% <span>عن متوسط الأيام اللي قبلها</span>', 'feed-sheet')
    + tile('d1-k-dead', '💀', '#dc2626', '#fee2e2', 'نفوق ٧ أيام', String(deadSum), 'سمكة', (s.fish ? (deadSum / (s.fish + deadSum) * 100).toFixed(2) : '0') + '% <span>من السمك</span> · ' + dead[5].v + ' <span>امبارح</span>', 'mortality-analysis')
    + tile('d1-k-dens', '📦', nAl ? '#dc2626' : nWa ? '#d97706' : '#16a34a', nAl ? '#fee2e2' : nWa ? '#fef3c7' : '#dcfce7', 'الكثافة', '<span style="color:#dc2626">' + nAl + '</span> · <span style="color:#d97706">' + nWa + '</span>', '', nAl + ' <span>فوق الحد</span> · ' + nWa + ' <span>قريب</span> · ' + nOk + ' <span>أمان</span>', 'alarms')
    + tile('d1-k-al', '🔔', crit ? '#dc2626' : warn ? '#d97706' : '#16a34a', crit ? '#fee2e2' : warn ? '#fef3c7' : '#dcfce7', 'التنبيهات', String(crit + warn), '', crit + ' <span>حرج</span> · ' + warn + ' <span>تحذير</span>', 'alarms')
    + '</div>';
  // ── column 1: the last 7 days
  h += '<div class="d1-main"><div class="d1-col c1"><div class="d1-card grow" id="d1-week"><div class="d1-t">📅 <span>آخر ٧ أيام</span><span class="m">النهارده لسه بيتسجل</span></div>'
    + '<div class="d1-chart"><div class="d1-ct">🌾 <span>العلف (كجم)</span> · <b>' + (feedSum >= 100 ? Math.round(feedSum) : feedSum.toFixed(1)) + '</b></div>' + (feedSum ? daD1Bars(feed, '#0d9488') : '<div class="d1-empty">مفيش علف متسجل</div>') + '</div>'
    + '<div class="d1-chart"><div class="d1-ct">💀 <span>النفوق (سمكة)</span> · <b>' + deadSum + '</b></div>' + (deadSum ? daD1Bars(dead, '#f87171') : '<div class="d1-empty">✅ مفيش نفوق</div>') + '</div>'
    + '</div></div>';
  // ── column 2: water + biomass by section
  var W = daD1Water(), col = {ok:'#15803d', warn:'#b45309', crit:'#b91c1c'};
  h += '<div class="d1-col c2"><div class="d1-card" id="d1-water"><div class="d1-t">💧 <span>المية — آخر قراية</span></div><div class="d1-wq">'
    + W.map(function(w){ var p = w.p;
      if(w.none) return '<div class="d1-w"><div class="wl">' + p[1] + ' <span>' + p[2] + '</span></div><div class="wv" style="color:var(--muted)">—</div><div class="ws"></div></div>';
      var main = p[0] === 'do' ? w.worst : w.avg;
      return '<div class="d1-w" data-lvl="' + w.lvl + '"' + (w.lvl !== 'ok' ? ' style="background:' + (w.lvl === 'crit' ? '#fef2f2' : '#fffbeb') + '"' : '') + '><div class="wl">' + p[1] + ' <span>' + p[2] + '</span>' + (p[0] === 'do' && w.n > 1 ? ' <span>(الأوطى)</span>' : '') + '</div>'
        + '<div class="wv" style="color:' + col[w.lvl] + '">' + main.toFixed(p[5]) + p[3] + '</div>'
        + '<div class="ws">' + (p[0] === 'ammonia' && w.nh3 != null ? 'NH₃ ' + w.nh3.toFixed(3) + ' · ' : '') + w.mn.toFixed(p[5]) + '–' + w.mx.toFixed(p[5]) + ' · ' + w.day.slice(5) + '</div></div>'; }).join('')
    + '</div></div>';
  var secs = {}; rs.forEach(function(r){ var k = r.section || daSecOf(r.unit), x = secs[k] = secs[k] || {bio:0, fish:0, lvl:0}; x.bio += r.biomass || 0; x.fish += r.fishNo || 0; x.lvl = Math.max(x.lvl, r.alarm ? 2 : r.warn ? 1 : 0); });
  var sl = Object.keys(secs).map(function(k){ return {k:k, x:secs[k]}; }).sort(function(a, b){ return b.x.bio - a.x.bio; }), smax = sl.length ? sl[0].x.bio : 1;
  var farms = {}; rs.forEach(function(r){ var f = r.farm || String(r.unit).split('.')[0]; farms[f] = (farms[f] || 0) + (r.biomass || 0); });
  var fk = Object.keys(farms).sort(), fcol = ['#0d9488', '#84cc16', '#0ea5e9', '#f59e0b', '#a855f7', '#ef4444'];
  h += '<div class="d1-card grow" id="d1-secs"><div class="d1-t">⚖️ <span>الكتلة الحيوية بالسكشن</span><span class="m">' + sl.length + ' <span>سكشن</span></span></div>'
    + (fk.length > 1 ? '<div class="d1-split">' + fk.map(function(f, i){ return '<i style="width:' + (farms[f] / Math.max(1, s.bio) * 100).toFixed(2) + '%;background:' + fcol[i % fcol.length] + '"></i>'; }).join('') + '</div>'
      + '<div class="d1-leg">' + fk.map(function(f, i){ return '<span><span style="color:' + fcol[i % fcol.length] + '">●</span> ' + daEsc(f) + ' <b>' + (farms[f] / 1000).toFixed(2) + '</b> <span>طن</span></span>'; }).join('') + '</div>' : '')
    + '<div class="d1-list">' + sl.map(function(x){ var c = x.x.lvl === 2 ? '#ef4444' : x.x.lvl === 1 ? '#f59e0b' : '#14b8a6';
      return '<div class="d1-row" title="' + daEsc(x.k + ' — ' + fmtN(x.x.fish) + ' سمكة') + '"><span style="font-weight:700;direction:ltr;text-align:right">' + daEsc(x.k) + '</span><span class="tr"><i style="width:' + (x.x.bio / smax * 100).toFixed(1) + '%;background:' + c + '"></i></span><span style="text-align:end;font-weight:700;direction:ltr">' + (x.x.bio >= 1000 ? (x.x.bio / 1000).toFixed(2) + 't' : Math.round(x.x.bio) + 'kg') + '</span></div>'; }).join('')
    + '</div></div></div>';
  // ── column 3: today on the farm (the same card as before)
  var td = ''; try{ td = typeof daTodayCard === 'function' ? daTodayCard() : ''; }catch(e){}
  h += '<div class="d1-col c3">' + (td || '<div class="d1-card grow"><div class="d1-empty">—</div></div>') + '</div>';
  h += '</div></div>';
  setTimeout(daD1Fit, 0);
  try{ if(typeof daMtState === 'function' && !daMtState().at && typeof daMtLoad === 'function') daMtLoad().then(function(){   // faults / purchases arrive later (as before)
    var o = document.getElementById('da-today'); if(o && currentView === 'dashboard' && document.getElementById('dash1')){ o.outerHTML = daTodayCard(); } }); }catch(e){}
  return h;
}
if(!window._daD1Wrapped){
  window._daD1Wrapped = true;
  var _dashPreD1 = VIEWS.dashboard;
  VIEWS.dashboard = renderDashboard = function(){
    var n = 0; try{ n = _txLiveRows().length; }catch(e){}
    if(!n || daD1Full()){   // an empty farm keeps its onboarding page; the long dashboard on request
      var h = _dashPreD1.apply(this, arguments);
      return n && typeof h === 'string' ? '<div style="margin-bottom:10px"><span id="d1-short" onclick="daD1SetFull(false)" style="display:inline-flex;gap:6px;align-items:center;padding:7px 13px;border-radius:99px;border:1.5px solid var(--teal);color:var(--teal);font-weight:700;font-size:12.5px;cursor:pointer">✨ <span>الصفحة الواحدة</span></span></div>' + h : h;
    }
    return renderDashOne();
  };
  window.addEventListener('resize', function(){ if(currentView === 'dashboard') daD1Fit(); });
  var _showPreD1 = show;
  show = function(){ var r = _showPreD1.apply(this, arguments);
    try{ if(currentView !== 'dashboard' || !document.getElementById('dash1')){ var sh = document.querySelector('.shell'); if(sh && sh.style.minHeight === '0px') sh.style.minHeight = ''; } }catch(e){}
    return r; };
}
