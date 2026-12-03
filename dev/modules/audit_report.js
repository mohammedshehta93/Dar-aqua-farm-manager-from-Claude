// ══════════════════════════════════════════════════════════
//  AUDIT TRAIL REPORT — "who recorded what and when" (owner 2026-12-03, ISO audit; test e2e_auditreport)
// ══════════════════════════════════════════════════════════
// A printable report for any period: every record of that period (by the record's own date) with who entered it, when
// (the device's clock at saving, local time), how late after the record's day, where it came from (feed sheet, import…),
// who approved it, and every later edit (field, old → new, who, when). Deleted records of the period are listed too:
// the delete marks synced to the cloud (deletedBy / deletedAt) plus this device's own delete log. A summary on top:
// share entered the same day, late entries, edited records, records without a name (older than the stamp, or imports),
// and a table per person. Filters: farm, person, record type, "only what needs a look" (late / edited / no name /
// entered before its day). Output: print straight away (same hidden-frame print as the paper logs, Arabic or English),
// or an Excel file (summary + records + deletions). Reads only — nothing here changes a record.
// Admin, engineer and manager only (like the paper logs).
var DA_AR_SCREEN = 300;
var DA_AR_SRC = {'aqm-import':['استيراد الأكوامانجر', 'AquaManager import'], 'import':['استيراد ملف', 'File import'],
  'sheet':['شيت التغذية', 'Feed sheet'], 'wsheet':['شيت المياه', 'Testing sheet'], 'weekly-n':['قياس أسبوعي', 'Weekly test'],
  'harvest':['حصاد', 'Harvest'], 'close':['قفل دورة', 'Cycle close'], 'cycle-close':['قفل دورة', 'Cycle close'],
  'transfer':['نقل', 'Transfer'], 'count-gain':['جرد', 'Stock count']};
var DA_AR_TYPE_EN = {feeding:'Feeding', mortality:'Mortality', sampling:'Sampling', water_quality:'Water test', harvesting:'Harvest',
  transfer_out:'Transfer out', transfer_in:'Transfer in', stocking:'Stocking', treatment:'Treatment', adjustment:'Count adjustment'};
var DA_AR_TYPE_AR = {adjustment:'تعديل عدد'};
var DA_AR_FIELD = {kg:['الكمية', 'Quantity'], count:['العدد', 'Count'], avgWt:['متوسط الوزن', 'Avg weight'], fishNo:['عدد السمك', 'Fish'],
  feed:['العلف', 'Feed'], date:['التاريخ', 'Date'], unit:['التانك', 'Tank'], meals:['الوجبات', 'Meals'], cause:['السبب', 'Cause'],
  temp:['الحرارة', 'Temp'], ph:['pH', 'pH'], 'do':['الأكسجين', 'DO'], ammonia:['الأمونيا', 'Ammonia'], nitrite:['النيتريت', 'Nitrite'],
  dose:['الجرعة', 'Dose'], product:['المنتج', 'Product'], notes:['ملاحظات', 'Notes'], deleted:['إلغاء', 'Cancelled']};
var DA_AR_T = {
  ar:{title:'سجل الإدخالات — مين سجّل إيه وإمتى', farm:'المزرعة', all:'كل المزارع', period:'الفترة', printed:'اتطبع', by:'بواسطة',
    total:'إجمالي السجلات', same:'اتسجلت في نفس اليوم', d1:'بعد يوم', late:'متأخرة أكتر من يوم', edited:'اتعدّلت بعد الإدخال', noname:'من غير اسم',
    imp:'استيراد', dels:'اتمسحت', people:'حسب الشخص', person:'الشخص', role:'الدور', recs:'سجلات', sameP:'نفس اليوم', editsBy:'تعديلات عملها', delsBy:'حذف',
    first:'أول إدخال', last:'آخر إدخال', detail:'السجلات', date:'يوم العملية', tank:'التانك', type:'النوع', value:'القيمة', who:'أدخله', when:'وقت الإدخال',
    delay:'التأخير', src:'المصدر', appr:'اعتمده', hist:'التعديلات', sameDay:'نفس اليوم', before:'قبل يومه', day:'يوم', manual:'يدوي',
    delTitle:'سجلات اتمسحت', delWhen:'وقت الحذف', delBy:'مسحه', note:'الوقت = ساعة الجهاز وقت الحفظ (توقيت محلي). السجلات اللي من غير اسم اتسجلت قبل ما الأداة تبدأ تحفظ الاسم، أو جت من استيراد.',
    localDel:'من الجهاز ده', none:'—', page:'صفحة'},
  en:{title:'Records Audit Trail — who recorded what and when', farm:'Farm', all:'All farms', period:'Period', printed:'Printed', by:'by',
    total:'Total records', same:'Entered the same day', d1:'Next day', late:'Late (over 1 day)', edited:'Edited after entry', noname:'Without a name',
    imp:'Imported', dels:'Deleted', people:'By person', person:'Person', role:'Role', recs:'Records', sameP:'Same day', editsBy:'Edits made', delsBy:'Deletes',
    first:'First entry', last:'Last entry', detail:'Records', date:'Record date', tank:'Tank', type:'Type', value:'Value', who:'Entered by', when:'Entered at',
    delay:'Delay', src:'Source', appr:'Approved by', hist:'Edits', sameDay:'same day', before:'before its day', day:'d', manual:'Manual',
    delTitle:'Deleted records', delWhen:'Deleted at', delBy:'Deleted by', note:'Time = the device clock when saved (local time). Records without a name were saved before the tool stamped names, or came from an import.',
    localDel:'this device', none:'—', page:'Page'}};
var DA_AR_ROLE_EN = {admin:'Admin', manager:'Manager', engineer:'Engineer', worker:'Worker', viewer:'Viewer', technician:'Technician'};

function daArState(){
  var st = window._ar;
  if(!st){ var t = daToday(); st = window._ar = {from:t.slice(0, 8) + '01', to:t, farm:'all', user:'', type:'', only:false, lang:'ar', dels:null, delKey:''}; }
  return st;
}
function daArLocal(iso){   // ISO time → local {day, hm}
  if(!iso) return null; var d = new Date(iso); if(isNaN(d)) return null;
  var p = function(n){ return (n < 10 ? '0' : '') + n; };
  return {day:d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), hm:p(d.getHours()) + ':' + p(d.getMinutes())};
}
function daArFarmOf(unit){ return String(unit || '').split('.')[0]; }
function daArIsImport(t){ return t.source === 'aqm-import' || t.source === 'import'; }
function daArNames(){   // e-mail → name, from the records (edits and deletes store the e-mail only)
  var m = {}; getTX().forEach(function(t){ if(t.by && t.byName) m[t.by] = t.byName; if(t.reviewedBy && t.reviewedByName) m[t.reviewedBy] = t.reviewedByName; });
  var s = getSession() || {}; if(currentUser && currentUser.email && s.name) m[currentUser.email] = s.name;
  return m;
}
function daArWho(email, names){ if(!email) return ''; return names[email] || String(email).split('@')[0]; }
function daArTypeName(k, en){ return en ? (DA_AR_TYPE_EN[k] || k) : (DA_TYPE_SHORT[k] || DA_AR_TYPE_AR[k] || String(DA_TYPE[k] || k).replace(/^[^؀-ۿA-Za-z]+/, '')); }
function daArField(f, en){ var x = DA_AR_FIELD[f]; return x ? x[en ? 1 : 0] : f; }
function daArPlain(v){ if(v === null || v === undefined || v === '') return '—'; if(typeof v === 'object') return Object.keys(v).map(function(k){ return k + ':' + v[k]; }).join(' '); return String(v); }
function daArValue(t, en){   // plain text (escaped where shown)
  var kg = en ? ' kg' : ' كجم', fish = en ? ' fish' : ' سمكة', n = function(v, d){ return daNum(v, d); };
  switch(t.type){
    case 'feeding': return t.fasted ? (en ? 'Not fed' : 'صيام') : n(t.kg, 3) + kg + (t.feed ? ' · ' + t.feed : '');
    case 'mortality': return (parseInt(t.count) || 0) + fish + (t.cause ? ' · ' + (typeof daCauseLabel === 'function' ? daCauseLabel(t.cause) : t.cause) : '');
    case 'sampling': return n(t.avgWt, 1) + ' g';
    case 'water_quality': return ['temp', 'do', 'ph', 'ammonia', 'nitrite'].filter(function(k){ return t[k] !== null && t[k] !== undefined && t[k] !== ''; })
      .map(function(k){ return (k === 'temp' ? 'T' : k === 'do' ? 'DO' : k === 'ph' ? 'pH' : k === 'ammonia' ? 'NH₃' : 'NO₂') + ' ' + t[k]; }).join(' · ');
    case 'harvesting': return (parseInt(t.fishNo) || 0) + fish + ' · ' + n(t.kg, 1) + kg;
    case 'transfer_out': case 'transfer_in': case 'stocking': return (parseInt(t.fishNo) || 0) + fish + (t.avgWt ? ' · ' + n(t.avgWt, 0) + ' g' : '');
    case 'treatment': return (t.product || '') + (t.dose ? ' · ' + t.dose + ' ' + (t.doseUnit || '') : '');
    case 'adjustment': return (parseInt(t.count) || 0) + fish + (t.reason ? ' · ' + t.reason : '');
    default: return [t.fishNo ? t.fishNo + fish : '', t.kg ? n(t.kg, 2) + kg : '', t.title || t.name || ''].filter(Boolean).join(' · ');
  }
}
function daArFarmOk(st, unit){ return !st.farm || st.farm === 'all' || daArFarmOf(unit) === st.farm; }
// one row per record of the period
function daArRows(st){
  var names = daArNames(), out = [];
  getTX().forEach(function(t){
    var d = String(t.date || '').slice(0, 10);
    if(t.deleted || !d || d < st.from || d > st.to || !daArFarmOk(st, t.unit)) return;
    if(st.user && t.by !== st.user) return;
    if(st.type && t.type !== st.type) return;
    var e = daArLocal(t.at), imp = daArIsImport(t), delay = e && !imp ? daDaysBetween(d, e.day) : null;
    var hist = (t.history || []).filter(function(x){ return x && x.f !== 'ts'; });
    var r = {t:t, date:d, e:e, imp:imp, delay:delay, hist:hist, who:t.byName || daArWho(t.by, names), role:t.byRole || '',
      appr:t.reviewedBy ? (t.reviewedByName || daArWho(t.reviewedBy, names)) : ''};
    r.late = delay !== null && delay > 1; r.before = delay !== null && delay < 0; r.noname = !t.by && !t.byName;
    r.flag = r.late || r.before || r.noname || hist.length > 0;
    if(st.only && !r.flag) return;
    out.push(r);
  });
  out.sort(function(a, b){ return a.date !== b.date ? (a.date < b.date ? -1 : 1) : (String(a.t.unit) !== String(b.t.unit) ? (String(a.t.unit) < String(b.t.unit) ? -1 : 1) : (String(a.t.at || '') < String(b.t.at || '') ? -1 : 1)); });
  return out;
}
// deletions of the period: cloud delete marks (all devices) + this device's own log
async function daArLoadDels(st){
  var key = [st.from, st.to].join('|'); if(st.delKey === key && st.dels) return;
  var seen = {}, list = [];
  var add = function(t, at, by, local){ if(!t || !t.id || seen[t.id]) return; var d = String(t.date || '').slice(0, 10); if(d < st.from || d > st.to) return; seen[t.id] = 1; list.push({t:t, at:at, by:by, local:local}); };
  if(typeof sbReady !== 'undefined' && sbReady && SB_FARM_ID && navigator.onLine){
    try{
      for(var page = 0; page < 50; page++){
        var rows = await sbFetch('transactions?farm_id=eq.' + SB_FARM_ID + '&data->>deleted=eq.true&select=data&limit=1000&offset=' + (page * 1000));
        if(!rows || !rows.length) break;
        rows.forEach(function(r){ var t = r.data; if(t && t.deleted) add(t, t.deletedAt || t.ts, t.deletedBy, false); });
        if(rows.length < 1000) break;
      }
    }catch(e){}
  }
  try{ JSON.parse(localStorage.getItem(DEL_LOG_KEY) || '[]').forEach(function(x){ add(x.tx, x.at, x.by, true); }); }catch(e){}
  list.sort(function(a, b){ return String(a.at || '') < String(b.at || '') ? -1 : 1; });
  st.dels = list; st.delKey = key;
}
function daArDels(st){ return (st.dels || []).filter(function(x){ return daArFarmOk(st, x.t.unit) && (!st.type || x.t.type === st.type) && (!st.user || x.by === st.user || x.t.by === st.user); }); }
function daArSummary(st, rows, dels){
  var s = {total:rows.length, same:0, d1:0, late:0, before:0, edited:0, noname:0, imp:0, dels:dels.length, timed:0}, P = {};
  var names = daArNames();
  var person = function(email, name, role){ var k = email || ('?' + (name || '')); return P[k] = P[k] || {name:name || daArWho(email, names) || '—', role:role || '', recs:0, timed:0, same:0, late:0, edits:0, dels:0, first:'', last:''}; };
  rows.forEach(function(r){
    if(r.imp) s.imp++; if(r.noname) s.noname++; if(r.hist.length) s.edited++;
    if(r.delay !== null){ s.timed++; if(r.delay === 0) s.same++; else if(r.delay === 1) s.d1++; else if(r.delay > 1) s.late++; else s.before++; }
    if(!r.noname){ var p = person(r.t.by, r.who, r.role); p.recs++;
      if(r.delay !== null){ p.timed++; if(r.delay === 0) p.same++; if(r.delay > 1) p.late++; }
      var at = String(r.t.at || ''); if(at && (!p.first || at < p.first)) p.first = at; if(at && at > p.last) p.last = at; }
    r.hist.forEach(function(x){ if(x.by) person(x.by, names[x.by], '').edits++; });
  });
  dels.forEach(function(x){ if(x.by) person(x.by, names[x.by], '').dels++; });
  s.people = Object.keys(P).map(function(k){ return P[k]; }).sort(function(a, b){ return b.recs - a.recs; });
  return s;
}
function daArPct(a, b){ return b ? Math.round(a * 100 / b) + '%' : '—'; }
function daArDelayTxt(r, L){ if(r.imp) return L.imp; if(r.delay === null) return L.none; if(r.delay === 0) return L.sameDay; if(r.delay < 0) return L.before; return '+' + r.delay + ' ' + L.day; }
function daArSrc(t, en){ var s = DA_AR_SRC[t.source]; return s ? s[en ? 1 : 0] : (t.source ? String(t.source) : (en ? 'Manual' : 'يدوي')); }
function daArWhen(iso){ var e = daArLocal(iso); return e ? e.day + ' ' + e.hm : '—'; }
function daArHistTxt(r, en, names){ return r.hist.map(function(x){ return daArField(x.f, en) + ': ' + daArPlain(x.from) + ' → ' + daArPlain(x.to) + ' (' + daArWho(x.by, names) + (x.at ? ', ' + daArWhen(x.at) : '') + ')'; }); }
function daArRole(k, en){ return en ? (DA_AR_ROLE_EN[k] || k || '') : (DA_ROLE[k] || k || ''); }

// ── the page ──
function renderAuditReport(){
  var st = daArState(), L = DA_AR_T.ar, names = daArNames();
  if(st.delKey !== [st.from, st.to].join('|')) daArLoadDels(st).then(function(){ if(currentView === 'audit-report') show('audit-report', true); });
  var rows = daArRows(st), dels = daArDels(st), s = daArSummary(st, rows, dels);
  var sel = 'padding:7px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:13px';
  var users = {}; getTX().forEach(function(t){ if(t.by) users[t.by] = t.byName || daArWho(t.by, names); });
  var types = {}; getTX().forEach(function(t){ if(t.type && !t.deleted) types[t.type] = 1; });
  var farms = (typeof daFarms === 'function' ? daFarms() : []);
  var h = '<div class="ph"><div><h2>🧾 تقرير مين سجّل إيه وإمتى</h2><p style="font-size:11px;color:var(--muted)">لأي فترة: كل سجل، مين أدخله، إمتى، اتأخر قد إيه، ومين عدّله — للطباعة في الأوديت</p></div></div>';
  h += '<div class="card" style="margin-bottom:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">'
    + '<label style="font-size:12px;color:var(--muted)">من</label><input id="ar-from" type="date" value="' + daEsc(st.from) + '" style="' + sel + '" onchange="daArSet(&quot;from&quot;,this.value)"/>'
    + '<label style="font-size:12px;color:var(--muted)">لحد</label><input id="ar-to" type="date" value="' + daEsc(st.to) + '" style="' + sel + '" onchange="daArSet(&quot;to&quot;,this.value)"/>'
    + '<select id="ar-farm" style="' + sel + '" onchange="daArSet(&quot;farm&quot;,this.value)"><option value="all">كل المزارع</option>'
    + farms.map(function(f){ return '<option value="' + daEsc(f) + '"' + (f === st.farm ? ' selected' : '') + '>' + daEsc(f) + '</option>'; }).join('') + '</select>'
    + '<select id="ar-user" style="' + sel + '" onchange="daArSet(&quot;user&quot;,this.value)"><option value="">كل الناس</option>'
    + Object.keys(users).sort().map(function(u){ return '<option value="' + daEsc(u) + '"' + (u === st.user ? ' selected' : '') + '>' + daEsc(users[u]) + '</option>'; }).join('') + '</select>'
    + '<select id="ar-type" style="' + sel + '" onchange="daArSet(&quot;type&quot;,this.value)"><option value="">كل الأنواع</option>'
    + Object.keys(types).sort().map(function(k){ return '<option value="' + daEsc(k) + '"' + (k === st.type ? ' selected' : '') + '>' + daEsc(daArTypeName(k)) + '</option>'; }).join('') + '</select>'
    + '<label style="display:flex;gap:5px;align-items:center;font-size:13px;cursor:pointer"><input id="ar-only" type="checkbox"' + (st.only ? ' checked' : '') + ' onchange="daArSet(&quot;only&quot;,this.checked)" style="width:17px;height:17px"/>اللي محتاج مراجعة بس</label>'
    + '</div>';
  h += '<div class="card" style="margin-bottom:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">'
    + '<span style="font-size:13px">لغة التقرير:</span><select id="ar-lang" style="' + sel + '" onchange="daArSet(&quot;lang&quot;,this.value)"><option value="ar"' + (st.lang === 'ar' ? ' selected' : '') + '>عربي</option><option value="en"' + (st.lang === 'en' ? ' selected' : '') + '>English</option></select>'
    + '<button id="ar-print" class="savebtn" style="width:auto;padding:9px 18px" onclick="daArPrint()">🖨️ اطبع</button>'
    + '<button id="ar-xlsx" class="savebtn" style="width:auto;padding:9px 18px;background:#15803d" onclick="daArXlsx()">📊 نزّل Excel</button>'
    + '<span style="font-size:12px;color:var(--muted);margin-inline-start:auto">' + rows.length + ' سجل' + (st.dels ? '' : ' · بيحمّل الحذف…') + '</span></div>';
  h += daGrid([
    daKpi('📋', L.total, s.total),
    daKpi('✅', L.same, daArPct(s.same, s.timed), '#15803d', s.same + ' / ' + s.timed),
    daKpi('🕐', L.late, s.late, s.late ? '#b45309' : '#15803d', L.d1 + ': ' + s.d1),
    daKpi('✏️', L.edited, s.edited, s.edited ? '#b45309' : 'var(--deep)'),
    daKpi('👤', L.noname, s.noname, 'var(--muted)', L.imp + ': ' + s.imp),
    daKpi('🗑️', L.dels, st.dels ? s.dels : '…', s.dels ? '#b91c1c' : 'var(--deep)')
  ], 120);
  if(s.people.length) h += '<div class="card"><div class="card-title">👥 ' + L.people + '</div>' + daTable([L.person, L.role, L.recs, L.sameP, L.late, L.editsBy, L.delsBy, L.first, L.last], s.people.map(function(p){
    return [daEsc(p.name), daEsc(daArRole(p.role)), p.recs, daArPct(p.same, p.timed), p.late, p.edits, p.dels, '<span style="font-size:11px">' + daEsc(p.first ? daArWhen(p.first) : '—') + '</span>', '<span style="font-size:11px">' + daEsc(p.last ? daArWhen(p.last) : '—') + '</span>'];
  })) + '</div>';
  if(!rows.length) h += '<div class="card" style="text-align:center;padding:30px;color:var(--muted)">مفيش سجلات في الفترة دي</div>';
  else h += '<div class="card"><div class="card-title">📋 ' + L.detail + (rows.length > DA_AR_SCREEN ? ' <span style="font-size:11px;color:var(--muted);font-weight:400">— أول ' + DA_AR_SCREEN + ' هنا، والطباعة والـ Excel فيهم الكل (' + rows.length + ')</span>' : '') + '</div>'
    + daTable([L.date, L.tank, L.type, L.value, L.who, L.when, L.delay, L.src, L.appr, L.hist], rows.slice(0, DA_AR_SCREEN).map(function(r){
      var dl = daArDelayTxt(r, L), col = r.late || r.before ? '#b45309' : (r.delay === 0 ? '#15803d' : 'var(--muted)');
      var hist = daArHistTxt(r, false, names);
      return [daEsc(r.date), '<b>' + daEsc(r.t.unit || '') + '</b>', daEsc(daArTypeName(r.t.type)), daEsc(daArValue(r.t, false)),
        r.noname ? '<span style="color:var(--muted)">—</span>' : daEsc(r.who) + '<div style="font-size:10px;color:var(--muted)">' + daEsc(daArRole(r.role)) + '</div>',
        '<span style="font-size:11px">' + daEsc(r.e ? r.e.day + ' ' + r.e.hm : '—') + '</span>', '<span style="color:' + col + ';font-weight:700;font-size:11px">' + daEsc(dl) + '</span>',
        '<span style="font-size:11px">' + daEsc(daArSrc(r.t)) + '</span>', r.appr ? '✅ ' + daEsc(r.appr) : '—',
        hist.length ? '<span style="font-size:11px;color:#b45309">' + hist.map(daEsc).join('<br>') + '</span>' : '—'];
    })) + '</div>';
  if(dels.length) h += '<div class="card"><div class="card-title">🗑️ ' + L.delTitle + '</div>' + daTable([L.date, L.tank, L.type, L.value, L.who, L.delWhen, L.delBy], dels.map(function(x){
    return [daEsc(String(x.t.date || '').slice(0, 10)), daEsc(x.t.unit || ''), daEsc(daArTypeName(x.t.type)), daEsc(daArValue(x.t, false)), daEsc(x.t.byName || daArWho(x.t.by, names) || '—'),
      '<span style="font-size:11px">' + daEsc(daArWhen(x.at)) + '</span>', daEsc(daArWho(x.by, names) || '—') + (x.local ? ' <span style="font-size:10px;color:var(--muted)">(' + L.localDel + ')</span>' : '')];
  })) + '</div>';
  h += '<div style="font-size:11px;color:var(--muted);margin-top:8px">' + L.note + '</div>';
  return h;
}
function daArSet(k, v){
  var st = daArState(); st[k] = v;
  if(k === 'from' || k === 'to'){ if(st.from > st.to){ if(k === 'from') st.to = st.from; else st.from = st.to; } st.dels = null; st.delKey = ''; }
  show('audit-report', true);
}

// ── print ──
function daArPrintHTML(){
  var st = daArState(), en = st.lang === 'en', L = DA_AR_T[en ? 'en' : 'ar'], names = daArNames();
  var rows = daArRows(st), dels = daArDels(st), s = daArSummary(st, rows, dels), E = daEsc;
  var logo = typeof daPpLogo === 'function' ? daPpLogo() : '', company = typeof daPpCompany === 'function' ? daPpCompany() : daFarmName();
  var me = (getSession() || {}).name || (currentUser ? currentUser.email : '');
  var nowIso = new Date().toISOString();
  var tbl = function(heads, body, cls){ return '<table class="' + (cls || '') + '"><thead><tr>' + heads.map(function(x){ return '<th>' + E(x) + '</th>'; }).join('') + '</tr></thead><tbody>'
    + body.map(function(r){ return '<tr>' + r.map(function(c){ return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>'; };
  var css = '@page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:0;font-size:9.5px}'
    + '.hd{display:flex;align-items:center;gap:12px;border-bottom:2px solid #215E99;padding-bottom:6px;margin-bottom:8px}.hd img{height:46px}'
    + '.hd .t{flex:1}.hd h1{font-size:15px;margin:0;color:#215E99}.hd .c{font-weight:700;font-size:12px}.meta{font-size:10px;color:#333;margin-top:2px}'
    + '.kp{display:flex;gap:6px;margin:6px 0 10px}.kp div{flex:1;border:1px solid #83CAEB;border-radius:4px;padding:4px 6px;text-align:center}.kp b{display:block;font-size:13px;color:#215E99}'
    + 'h2{font-size:11.5px;color:#215E99;margin:10px 0 4px}table{width:100%;border-collapse:collapse;page-break-inside:auto}tr{page-break-inside:avoid}'
    + 'thead{display:table-header-group}th{background:#215E99;color:#fff;font-weight:700;padding:3px 4px;border:1px solid #215E99;text-align:start}'
    + 'td{padding:2.5px 4px;border:1px solid #bcd;vertical-align:top}tbody tr:nth-child(even) td{background:#F4F8FC}.w{color:#b45309;font-weight:700}.g{color:#15803d}.h{color:#b45309}.m{color:#666}'
    + '.note{margin-top:8px;font-size:9px;color:#444}';
  var head = '<div class="hd">' + (logo ? '<img src="' + logo + '" alt=""/>' : '') + '<div class="t"><div class="c">' + E(company) + '</div><h1>' + E(L.title) + '</h1>'
    + '<div class="meta">' + E(L.farm) + ': ' + E(st.farm === 'all' ? L.all : st.farm) + ' · ' + E(L.period) + ': ' + (en ? E(st.from) + ' → ' + E(st.to) : 'من ' + E(st.from) + ' لحد ' + E(st.to))
    + (st.user ? ' · ' + E(L.person) + ': ' + E(names[st.user] || daArWho(st.user, names)) : '') + (st.type ? ' · ' + E(L.type) + ': ' + E(daArTypeName(st.type, en)) : '')
    + ' · ' + E(L.printed) + ': ' + E(daArWhen(nowIso)) + ' ' + E(L.by) + ' ' + E(me) + '</div></div></div>';
  var kp = '<div class="kp">' + [[L.total, s.total], [L.same, daArPct(s.same, s.timed) + ' (' + s.same + '/' + s.timed + ')'], [L.d1, s.d1], [L.late, s.late], [L.edited, s.edited], [L.noname, s.noname + (s.imp ? ' · ' + L.imp + ' ' + s.imp : '')], [L.dels, s.dels]]
    .map(function(x){ return '<div>' + E(x[0]) + '<b>' + E(x[1]) + '</b></div>'; }).join('') + '</div>';
  var ppl = s.people.length ? '<h2>' + E(L.people) + '</h2>' + tbl([L.person, L.role, L.recs, L.sameP, L.late, L.editsBy, L.delsBy, L.first, L.last], s.people.map(function(p){
    return [E(p.name), E(daArRole(p.role, en)), p.recs, daArPct(p.same, p.timed), p.late, p.edits, p.dels, E(p.first ? daArWhen(p.first) : '—'), E(p.last ? daArWhen(p.last) : '—')]; })) : '';
  var det = '<h2>' + E(L.detail) + ' (' + rows.length + ')</h2>' + tbl([L.date, L.tank, L.type, L.value, L.who, L.when, L.delay, L.src, L.appr, L.hist], rows.map(function(r){
    var dl = daArDelayTxt(r, L), cls = r.late || r.before ? 'w' : (r.delay === 0 ? 'g' : 'm');
    return [E(r.date), E(r.t.unit || ''), E(daArTypeName(r.t.type, en)), E(daArValue(r.t, en)), r.noname ? '<span class="m">—</span>' : E(r.who), E(r.e ? r.e.day + ' ' + r.e.hm : '—'),
      '<span class="' + cls + '">' + E(dl) + '</span>', E(daArSrc(r.t, en)), r.appr ? E(r.appr) : '—', daArHistTxt(r, en, names).map(function(x){ return '<span class="h">' + E(x) + '</span>'; }).join('<br>') || '—'];
  }));
  var dl = dels.length ? '<h2>' + E(L.delTitle) + ' (' + dels.length + ')</h2>' + tbl([L.date, L.tank, L.type, L.value, L.who, L.delWhen, L.delBy], dels.map(function(x){
    return [E(String(x.t.date || '').slice(0, 10)), E(x.t.unit || ''), E(daArTypeName(x.t.type, en)), E(daArValue(x.t, en)), E(x.t.byName || daArWho(x.t.by, names) || '—'), E(daArWhen(x.at)), E(daArWho(x.by, names) || '—') + (x.local ? ' (' + E(L.localDel) + ')' : '')]; })) : '';
  return '<!DOCTYPE html><html lang="' + (en ? 'en' : 'ar') + '" dir="' + (en ? 'ltr' : 'rtl') + '"><head><meta charset="utf-8"><title>' + E(L.title) + '</title><style>' + css + '</style></head><body>'
    + head + kp + ppl + det + dl + '<div class="note">' + E(L.note) + '</div></body></html>';
}
function daArPrint(){
  var st = daArState();
  var go = function(){
    var html = daArPrintHTML(), phone = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    window._arLastHTML = html;
    if(phone){
      var w = window.open('', '_blank'); if(!w){ toast('⚠️ المتصفح منع فتح صفحة الطباعة — اسمح بالنوافذ المنبثقة'); return; }
      w.document.open(); w.document.write(html.replace('</body>', '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body>')); w.document.close(); return;
    }
    var old = document.getElementById('ar-frame'); if(old) old.remove();
    var f = document.createElement('iframe'); f.id = 'ar-frame'; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(f);
    var d = f.contentWindow.document; d.open(); d.write(html); d.close();
    var pr = function(){ try{ f.contentWindow.focus(); f.contentWindow.print(); }catch(e){ toast('⚠️ الطباعة ما اشتغلتش — جرّب تاني'); } };
    if(d.readyState === 'complete') setTimeout(pr, 300); else f.onload = function(){ setTimeout(pr, 300); };
  };
  if(st.delKey !== [st.from, st.to].join('|')) daArLoadDels(st).then(go); else go();
}

// ── Excel ──
async function daArXlsx(){
  var st = daArState(), en = st.lang === 'en', L = DA_AR_T[en ? 'en' : 'ar'], names = daArNames();
  if(st.delKey !== [st.from, st.to].join('|')) await daArLoadDels(st);
  var X; try{ X = await daPpLib('xlsx'); }catch(e){ toast('⚠️ محتاج نت أول مرة عشان ينزّل ملف Excel'); return; }
  var rows = daArRows(st), dels = daArDels(st), s = daArSummary(st, rows, dels);
  var wb = new X.Workbook(); wb.creator = 'Farm Manager';
  var hd = {type:'pattern', pattern:'solid', fgColor:{argb:'FF215E99'}};
  var sheet = function(name, heads, body, widths){
    var ws = wb.addWorksheet(name, {views:[{rightToLeft:!en, state:'frozen', ySplit:1}]});
    ws.addRow(heads); ws.getRow(1).eachCell(function(c){ c.font = {bold:true, color:{argb:'FFFFFFFF'}}; c.fill = hd; });
    body.forEach(function(r){ ws.addRow(r); });
    (widths || []).forEach(function(w, i){ ws.getColumn(i + 1).width = w; });
    ws.eachRow(function(r){ r.alignment = {vertical:'top', wrapText:true}; });
    return ws;
  };
  var sm = sheet(en ? 'Summary' : 'الملخص', [L.title, ''], [
    [typeof daPpCompany === 'function' ? daPpCompany() : daFarmName(), ''], [L.farm, st.farm === 'all' ? L.all : st.farm], [L.period, en ? st.from + ' → ' + st.to : 'من ' + st.from + ' لحد ' + st.to],
    [L.printed, daArWhen(new Date().toISOString()) + ' ' + L.by + ' ' + ((getSession() || {}).name || '')], ['', ''],
    [L.total, s.total], [L.same, s.same + ' / ' + s.timed + ' (' + daArPct(s.same, s.timed) + ')'], [L.d1, s.d1], [L.late, s.late], [L.edited, s.edited], [L.noname, s.noname], [L.imp, s.imp], [L.dels, s.dels], ['', ''], [L.note, '']], [34, 40]);
  sm.addRow([]); sm.addRow([L.person, L.role, L.recs, L.sameP, L.late, L.editsBy, L.delsBy, L.first, L.last]).eachCell(function(c){ c.font = {bold:true, color:{argb:'FFFFFFFF'}}; c.fill = hd; });
  s.people.forEach(function(p){ sm.addRow([p.name, daArRole(p.role, en), p.recs, daArPct(p.same, p.timed), p.late, p.edits, p.dels, p.first ? daArWhen(p.first) : '', p.last ? daArWhen(p.last) : '']); });
  sheet(en ? 'Records' : 'السجلات', [L.date, L.tank, L.type, L.value, L.who, L.role, L.when, L.delay, L.src, L.appr, L.hist], rows.map(function(r){
    return [r.date, r.t.unit || '', daArTypeName(r.t.type, en), daArValue(r.t, en), r.noname ? '' : r.who, r.noname ? '' : daArRole(r.role, en), r.e ? r.e.day + ' ' + r.e.hm : '',
      daArDelayTxt(r, L), daArSrc(r.t, en), r.appr || '', daArHistTxt(r, en, names).join('\n')]; }), [11, 12, 13, 26, 16, 10, 16, 11, 16, 14, 50]);
  sheet(en ? 'Deleted' : 'المحذوف', [L.date, L.tank, L.type, L.value, L.who, L.delWhen, L.delBy], dels.map(function(x){
    return [String(x.t.date || '').slice(0, 10), x.t.unit || '', daArTypeName(x.t.type, en), daArValue(x.t, en), x.t.byName || daArWho(x.t.by, names) || '', daArWhen(x.at), (daArWho(x.by, names) || '') + (x.local ? ' (' + L.localDel + ')' : '')]; }), [11, 12, 13, 26, 16, 16, 18]);
  var buf = await wb.xlsx.writeBuffer();
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download = 'audit-trail_' + (st.farm === 'all' ? 'all' : st.farm) + '_' + st.from + '_' + st.to + '.xlsx';
  document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('✅ اتنزّل ملف Excel');
}

if(!window._daArWrapped){
  window._daArWrapped = true;
  VIEWS['audit-report'] = renderAuditReport; VIEW_PERMS['audit-report'] = 'view_reports';
  var _cavAr = canAccessView;   // admin, engineer and manager only (like the paper logs)
  canAccessView = function(v){ if(v === 'audit-report') return !!currentUser && ['admin', 'engineer', 'manager'].indexOf(currentUserRole) >= 0; return _cavAr.apply(this, arguments); };
  var gAr = DA_NAV.filter(function(g){ return g.id === 'reports'; })[0];
  if(gAr && !gAr.items.some(function(i){ return i[0] === 'audit-report'; })){
    var iAr = gAr.items.map(function(i){ return i[0]; }).indexOf('paper-print');
    gAr.items.splice(iAr + 1, 0, ['audit-report', '🧾', 'مين سجّل إيه وإمتى', 'Audit Trail Report']);
  }
  var _alView = VIEWS['audit-log'];   // a link from the existing audit log page
  if(_alView) VIEWS['audit-log'] = function(){ var h = _alView.apply(this, arguments);
    var btn = '<div style="margin:0 0 10px"><button id="al-to-report" class="savebtn" style="width:auto;padding:8px 16px" onclick="show(&quot;audit-report&quot;)">🖨️ تقرير للطباعة لأي فترة</button></div>';
    var cut = String(h).indexOf('</p></div></div>');
    return !canAccessView('audit-report') ? h : (cut >= 0 ? h.slice(0, cut + 16) + btn + h.slice(cut + 16) : btn + h); };
}
