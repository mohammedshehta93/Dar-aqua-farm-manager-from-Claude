// ══════════════════════════════════════════════════════════
//  HATCHERY (owner, 2026-12-07) — phase 1: the hatchery site, its tanks, broodstock rounds, the collection plan
// ══════════════════════════════════════════════════════════
// An add-on (🧩, off until the admin turns it on). The hatchery is its own site (registered in the farms registry so it
// shows in "📍 the site" of the permissions), but its tanks live in this module's synced setting — NOT in farm_units —
// so broodstock never enters the feed sheet, FCR, density or the AquaManager comparison.
// Records (transactions, synced, history kept, never deleted):
//   hatch_round   one per tank and round: mothers / fathers in (sizes, source resting tank, rest start, condition check,
//                 done by) and, when the round ends, the fish out (date, females, males, moved to).
//   hatch_collect one per collection: plan (date, who planned) → approval (who, when) → actual (date, time, eggs / fry /
//                 both). An actual without a plan approved before it is saved anyway, flagged noPlan ("no prior plan").
// Corrections are edits with a reason (fixReason, kept in the record's history); a wrong record is voided with a
// reason, never deleted (deleteTX refuses hatch_* records). Statuses are computed like the farm's Plan sheet:
// Done / No plan / OVERDUE / No approval / DUE SOON (≤ soon days) / Planned; per tank Not stocked / CHANGE BROODSTOCK
// (after `collects` collections in the round) / the next collection's status.
// Permissions (ticked per account by the admin): hatch_view · hatch_input · hatch_approve · hatch_manage.
// Pages: 'hatch' (office: plan sheet + timeline + tank card + setup) and 'hatch-w' (worker phone: big buttons, one
// step per screen, Arabic / English — own choice per device; Urdu / Bengali texts of phase 1 are kept for later, owner 2026-12-07).
// PHASE 2 — the LOT. A collection gives one lot per product (eggs → -1, fry → -2 …, code <tank>-<date>-<seq>): the
// quantity (ESTIMATED: every quantity carries <field>Cnt = false until "counted" is used), the method (volume / weight /
// count). An eggs lot goes jar in → jar out → hapa in → hapa out → moved; a fry lot skips the jar. Each stage is its OWN
// record (hatch_stage {lot, stage, at, q, qCnt, dead, why, place; moved: unit, farm, size, sizeU, code}) — so an entry is
// an add and a correction is an edit with a reason. Rules: a stage never before the one before it, never in the future;
// what goes in ≤ what came out of the stage before; out + dead ≤ in; dead needs a reason; the destination is a REAL farm
// tank (RAW / farm_units). A loss nobody recorded is shown as a gap (estimates), not refused.
var DA_HT_KEY = 'daracqua_settings_v2_hatch';   // synced
var DA_HT_LANG = 'da_hatch_lang';               // per device
function daHtCfg(){ var c = {}; try{ c = JSON.parse(localStorage.getItem(DA_HT_KEY) || '{}') || {}; }catch(e){}
  if(!c.site) c.site = 'HT'; if(!c.siteName) c.siteName = 'المفرخ'; if(!Array.isArray(c.tanks)) c.tanks = [];
  var d = {collects:2, soon:2, firstMin:19, firstMax:24, gap:15, minRest:0, days:42};
  Object.keys(d).forEach(function(k){ if(c[k] === undefined || c[k] === '' || isNaN(+c[k])) c[k] = d[k]; else c[k] = +c[k]; });
  c.forms = c.forms || {}; ['collect', 'brood'].forEach(function(k){ c.forms[k] = c.forms[k] || {code:'', rev:''}; });
  if(c.start === undefined) c.start = '';
  return c; }
function daHtSaveCfg(c){ localStorage.setItem(DA_HT_KEY, JSON.stringify(c)); daHtRegSite(c); if(typeof _dataVer !== 'undefined') _dataVer++; }
function daHtRegSite(c){ try{ var reg = getFarmsRegistry() || {}; if(reg[c.site] !== c.siteName){ reg[c.site] = c.siteName; saveFarmsRegistry(reg); } }catch(e){} }
function daHtMate(){ return daHtCfg().tanks.filter(function(t){ return !t.kind || t.kind === 'mate'; }); }
function daHtPlaces(kind){ return daHtCfg().tanks.filter(function(t){ return t.kind === kind; }); }   // jar | hapa | nurse
var DA_HT_TKIND = {mate:['تزاوج', 'Mating'], rest:['ترييح', 'Resting'], jar:['جار', 'Jar'], nurse:['تحضين', 'Nursing'], hapa:['هابا (برا المفرخ)', 'Hapa (outside)']};
function daHtKindSel(cur, attrs){ return '<select ' + attrs + '>' + Object.keys(DA_HT_TKIND).map(function(k){ return '<option value="' + k + '"' + ((cur || 'mate') === k ? ' selected' : '') + '>' + (isAr ? DA_HT_TKIND[k][0] : DA_HT_TKIND[k][1]) + '</option>'; }).join('') + '</select>'; }
function daHtRest(){ return daHtCfg().tanks.filter(function(t){ return t.kind === 'rest'; }); }
function daHtUid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }   // two saves in the same millisecond must not share an id (the cloud keeps one)
function daHtIdPart(s){ return String(s || '').replace(/[^A-Za-z0-9؀-ۿ_-]/g, '_'); }
// ── permissions ──
function daHtCan(p){ if(!currentUser) return false; if(currentUserRole === 'admin') return true; return typeof hasPerm === 'function' && hasPerm(p); }
function daHtSiteOk(){ var a = typeof daUserFarms === 'function' ? daUserFarms() : null; return !a || a.indexOf(daHtCfg().site) >= 0; }
function daHtOn(){ return typeof daFeat === 'function' && daFeat('hatch'); }
function daHtCanView(){ return daHtOn() && daHtSiteOk() && (daHtCan('hatch_view') || daHtCan('hatch_approve') || daHtCan('hatch_manage')); }
function daHtCanInput(){ return daHtOn() && daHtSiteOk() && daHtCan('hatch_input'); }
function daHtCanApprove(){ return daHtOn() && daHtSiteOk() && daHtCan('hatch_approve'); }
function daHtCanManage(){ return daHtOn() && daHtSiteOk() && daHtCan('hatch_manage'); }
function daHtCanPlan(){ return daHtCanManage() || daHtCanApprove(); }
// ── records ──
var _htMemo = {k:'', m:{}};
function daHtAll(type){   // one scan of all records per data version (pages call this per tank)
  var tx = getTX(), k = (typeof _dataVer !== 'undefined' ? _dataVer : 0) + '|' + tx.length;
  if(_htMemo.k !== k){ _htMemo = {k:k, m:{}}; tx.forEach(function(t){ if(t && /^hatch_/.test(t.type || '') && !t.deleted) (_htMemo.m[t.type] = _htMemo.m[t.type] || []).push(t); }); }
  return (_htMemo.m[type] || []).slice(); }
function daHtRounds(tank){ return daHtAll('hatch_round').filter(function(r){ return r.tank === tank && !r.void; }).sort(function(a, b){ return (+a.round || 0) - (+b.round || 0); }); }
function daHtCur(tank){ var R = daHtRounds(tank), r = R[R.length - 1]; return r && !r.outDate ? r : null; }
function daHtCollects(tank, round, withVoid){ return daHtAll('hatch_collect').filter(function(c){ return c.tank === tank && +c.round === +round && (withVoid || !c.void); })
  .sort(function(a, b){ return (+a.no || 0) - (+b.no || 0) || (a.actual || a.plan || '').localeCompare(b.actual || b.plan || ''); }); }
function daHtDays(a, b){ return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }
function daHtCStatus(c){   // the farm's Plan-sheet rule for one collection
  if(c.actual) return 'done'; if(!c.plan) return 'noplan'; var t = daToday();
  if(c.plan < t) return 'overdue'; if(!c.apBy) return 'noapproval'; if(daHtDays(t, c.plan) <= daHtCfg().soon) return 'soon'; return 'planned'; }
function daHtTank(tank){
  var cfg = daHtCfg(), r = daHtCur(tank), o = {tank:tank, round:r};
  if(!r){ o.status = 'empty'; o.days = null; o.done = 0; return o; }
  var C = daHtCollects(tank, r.round), done = C.filter(function(c){ return c.actual; }), next = C.filter(function(c){ return !c.actual; })[0] || null;
  o.done = done.length; o.first = done.length ? done.map(function(c){ return c.actual; }).sort()[0] : ''; o.next = next; o.noPlanN = done.filter(function(c){ return c.noPlan; }).length;
  o.lastDone = done.length ? done.map(function(c){ return c.actual; }).sort().pop() : '';
  o.suggest = done.length ? daAddDays(o.lastDone, cfg.gap) : daAddDays(r.date, cfg.firstMin);
  o.status = o.done >= cfg.collects ? 'change' : next ? daHtCStatus(next) : 'noplan';
  o.days = next && next.plan ? daHtDays(daToday(), next.plan) : null;
  o.restDays = r.restStart ? daHtDays(r.restStart, r.date) : null; o.shortRest = o.restDays !== null && cfg.minRest > 0 && o.restDays < cfg.minRest;
  return o; }
// ── texts ──
var DA_HT_ST = {   // status → [ar, en, background, colour]
  done:['خلصت', 'Done', '#dcfce7', '#15803d'], noplan:['مفيش خطة', 'No plan', '#f1f5f9', '#475569'], overdue:['متأخر', 'OVERDUE', '#fee2e2', '#b91c1c'],
  noapproval:['مفيش موافقة', 'No approval', '#fef3c7', '#b45309'], soon:['قرّب', 'DUE SOON', '#fef3c7', '#b45309'], planned:['مخطط', 'Planned', '#e0f2fe', '#0369a1'],
  empty:['مش متخزّن', 'Not stocked', '#f1f5f9', '#64748b'], change:['غيّر الأمهات', 'CHANGE BROODSTOCK', '#ffedd5', '#c2410c']};
function daHtStChip(s, lang){ var x = DA_HT_ST[s] || DA_HT_ST.noplan, w = lang && lang !== 'ar' && lang !== 'en' ? (DA_HT_W[lang] || {})['st_' + s] : null;
  return '<span class="ht-st" data-st="' + s + '" style="display:inline-block;padding:3px 9px;border-radius:99px;font-weight:800;font-size:12px;white-space:nowrap;background:' + x[2] + ';color:' + x[3] + '">' + (w || (lang === 'en' || (!lang && !isAr) ? x[1] : x[0])) + '</span>'; }
var DA_HT_KIND = {eggs:['بيض', 'Eggs'], fry:['زريعة', 'Fry'], both:['بيض + زريعة', 'Eggs + fry']};
function daHtKind(k){ var x = DA_HT_KIND[k]; return x ? (isAr ? x[0] : x[1]) : '—'; }
function daHtD(d){ if(!d) return '—'; var p = String(d).split('-'); return p.length === 3 ? +p[2] + '/' + +p[1] + '/' + p[0].slice(2) : d; }
var DA_HT_W = {   // the worker screen — 4 languages
  ar:{title:'🐣 المفرخ', pick:'اختار التانك', collected:'✅ جمعت', change:'🔄 غيّرت الأمهات', stock:'🐟 حطيت أمهات', back:'→ رجوع', day:'اليوم', today:'النهارده', yesterday:'امبارح',
    what:'جمعت إيه؟', eggs:'بيض', fry:'زريعة', both:'الاتنين', note:'ملاحظة (لو فيه)', save:'💾 حفظ', saved:'✅ اتسجل', time:'الساعة',
    noplan:'⚠️ مفيش خطة متوافق عليها للجمعة دي — هتتسجل وعليها علامة "بدون خطة مسبقة"', needKind:'⚠️ اختار بيض أو زريعة', females:'إناث', males:'ذكور',
    inT:'الأمهات الجديدة (داخلة)', outT:'الأمهات القديمة (خارجة)', from:'جاية منين؟', to:'راحت فين؟', initial:'تخزين أول مرة', sold:'اتباعت', other:'تاني',
    check:'الأمهات سليمة؟', yes:'✅ أيوه', no:'⚠️ لأ', needN:'⚠️ اكتب عدد الإناث والذكور', round:'دورة', next:'الجمعة الجاية', done:'جمعات', empty:'فاضي',
    changeNow:'⚠️ خلصت الجمعات — لازم تتغير الأمهات', over:'التانك ده خلص جمعاته — تسجل جمعة زيادة؟', future:'⚠️ التاريخ ده لسه مجاش', beforeStart:'⚠️ التاريخ قبل بداية الدورة',
    noTanks:'مفيش تانكات لسه — المدير يضيفها من الإعداد', plan:'📋 الخطة', restStart:'بدأت الراحة يوم', viewOnly:'👁️ عرض بس',
    st_done:'خلصت', st_noplan:'مفيش خطة', st_overdue:'متأخر', st_noapproval:'مفيش موافقة', st_soon:'قرّب', st_planned:'مخطط', st_empty:'فاضي', st_change:'غيّر الأمهات'},
  en:{title:'🐣 Hatchery', pick:'Choose the tank', collected:'✅ Collected', change:'🔄 Changed broodstock', stock:'🐟 Stocked broodstock', back:'← Back', day:'Day', today:'Today', yesterday:'Yesterday',
    what:'What did you collect?', eggs:'Eggs', fry:'Fry', both:'Both', note:'Note (optional)', save:'💾 Save', saved:'✅ Saved', time:'Time',
    noplan:'⚠️ No approved plan for this collection — it will be saved marked "no prior plan"', needKind:'⚠️ Choose eggs or fry', females:'Females', males:'Males',
    inT:'New broodstock (in)', outT:'Old broodstock (out)', from:'From where?', to:'Moved to', initial:'First stocking', sold:'Sold', other:'Other',
    check:'Fish in good condition?', yes:'✅ Yes', no:'⚠️ No', needN:'⚠️ Write the number of females and males', round:'Round', next:'Next collection', done:'collections', empty:'Empty',
    changeNow:'⚠️ Collections finished — the broodstock must be changed', over:'This tank has finished its collections — record one more?', future:'⚠️ That date has not come yet', beforeStart:'⚠️ The date is before the round started',
    noTanks:'No tanks yet — the manager adds them in setup', plan:'📋 Plan', restStart:'Rest started on', viewOnly:'👁️ View only',
    st_done:'Done', st_noplan:'No plan', st_overdue:'Late', st_noapproval:'No approval', st_soon:'Soon', st_planned:'Planned', st_empty:'Empty', st_change:'Change fish'},
  ur:{title:'🐣 ہیچری', pick:'ٹینک چنیں', collected:'✅ جمع کیا', change:'🔄 بروڈ اسٹاک بدلا', stock:'🐟 بروڈ اسٹاک ڈالا', back:'→ واپس', day:'دن', today:'آج', yesterday:'کل',
    what:'کیا جمع کیا؟', eggs:'انڈے', fry:'بچے', both:'دونوں', note:'نوٹ (اگر ہو)', save:'💾 محفوظ کریں', saved:'✅ محفوظ ہو گیا', time:'وقت',
    noplan:'⚠️ اس جمع کا کوئی منظور شدہ پلان نہیں — "پہلے سے پلان نہیں" کے نشان کے ساتھ محفوظ ہوگا', needKind:'⚠️ انڈے یا بچے چنیں', females:'مادہ', males:'نر',
    inT:'نیا بروڈ اسٹاک (اندر)', outT:'پرانا بروڈ اسٹاک (باہر)', from:'کہاں سے آئے؟', to:'کہاں گئے؟', initial:'پہلی بار ڈالا', sold:'بیچ دیا', other:'دوسرا',
    check:'مچھلی ٹھیک ہے؟', yes:'✅ ہاں', no:'⚠️ نہیں', needN:'⚠️ مادہ اور نر کی تعداد لکھیں', round:'راؤنڈ', next:'اگلی جمع', done:'جمع', empty:'خالی',
    changeNow:'⚠️ جمع پوری ہو گئی — بروڈ اسٹاک بدلنا ہے', over:'اس ٹینک کی جمع پوری ہے — ایک اور لکھیں؟', future:'⚠️ یہ تاریخ ابھی نہیں آئی', beforeStart:'⚠️ تاریخ راؤنڈ شروع ہونے سے پہلے ہے',
    noTanks:'ابھی کوئی ٹینک نہیں — مینیجر سیٹ اپ میں ڈالے گا', plan:'📋 پلان', restStart:'آرام شروع ہوا', viewOnly:'👁️ صرف دیکھیں',
    st_done:'ہو گیا', st_noplan:'پلان نہیں', st_overdue:'دیر', st_noapproval:'منظوری نہیں', st_soon:'قریب', st_planned:'پلان ہے', st_empty:'خالی', st_change:'مچھلی بدلیں'},
  bn:{title:'🐣 হ্যাচারি', pick:'ট্যাংক বাছুন', collected:'✅ সংগ্রহ করেছি', change:'🔄 মা-মাছ বদলেছি', stock:'🐟 মা-মাছ ছেড়েছি', back:'← ফিরে যান', day:'দিন', today:'আজ', yesterday:'গতকাল',
    what:'কী সংগ্রহ করেছেন?', eggs:'ডিম', fry:'পোনা', both:'দুটোই', note:'মন্তব্য (ঐচ্ছিক)', save:'💾 সংরক্ষণ', saved:'✅ সংরক্ষিত হয়েছে', time:'সময়',
    noplan:'⚠️ এই সংগ্রহের কোনো অনুমোদিত পরিকল্পনা নেই — "আগাম পরিকল্পনা নেই" চিহ্ন দিয়ে সংরক্ষিত হবে', needKind:'⚠️ ডিম না পোনা বাছুন', females:'স্ত্রী মাছ', males:'পুরুষ মাছ',
    inT:'নতুন মা-মাছ (ঢুকছে)', outT:'পুরোনো মা-মাছ (বের হচ্ছে)', from:'কোথা থেকে?', to:'কোথায় গেল?', initial:'প্রথম মজুদ', sold:'বিক্রি', other:'অন্যান্য',
    check:'মাছ ভালো অবস্থায় আছে?', yes:'✅ হ্যাঁ', no:'⚠️ না', needN:'⚠️ স্ত্রী ও পুরুষ মাছের সংখ্যা লিখুন', round:'রাউন্ড', next:'পরবর্তী সংগ্রহ', done:'সংগ্রহ', empty:'খালি',
    changeNow:'⚠️ সংগ্রহ শেষ — মা-মাছ বদলাতে হবে', over:'এই ট্যাংকের সংগ্রহ শেষ — আরও একটি লিখবেন?', future:'⚠️ এই তারিখ এখনো আসেনি', beforeStart:'⚠️ তারিখটি রাউন্ড শুরুর আগে',
    noTanks:'এখনো কোনো ট্যাংক নেই — ম্যানেজার সেটআপে যোগ করবেন', plan:'📋 পরিকল্পনা', restStart:'বিশ্রাম শুরু', viewOnly:'👁️ শুধু দেখা',
    st_done:'শেষ', st_noplan:'পরিকল্পনা নেই', st_overdue:'দেরি', st_noapproval:'অনুমোদন নেই', st_soon:'শীঘ্রই', st_planned:'পরিকল্পিত', st_empty:'খালি', st_change:'মাছ বদলান'}};
var DA_HT_LANGS = ['ar', 'en'];   // owner 2026-12-07: Urdu / Bengali later, for the phone workers only (their phase-1 texts stay above)
var DA_HT_W2 = {   // phase 2 (lot) texts
  ar:{eggsQ:'🥚 كام بيضة تقريبًا؟', fryQ:'🐟 كام زريعة تقريبًا؟', est:'تقديري', cnt:'معدود', method:'اتقدّرت إزاي؟', m_volume:'بالحجم', m_weight:'بالوزن', m_count:'بالعدّ',
    needQ:'⚠️ اكتب الكمية', needMethod:'⚠️ اختار اتقدّرت إزاي', needTime:'⚠️ اكتب اليوم والساعة', lots:'🥚 الدفعات الشغالة', noLots:'مفيش دفعات شغالة',
    s_col:'🥚 اتجمعت', s_jarIn:'🫙 دخل الجار', s_jarOut:'🫙 طلع من الجار', s_netIn:'🕸️ دخل الهابا', s_netOut:'🕸️ طلع من الهابا', s_nurseIn:'🏠 دخل التحضين', s_nurseOut:'🏠 طلع من التحضين', s_move:'🚚 اتنقل', s_choose:'🏠 التحضين أو 🚚 التربية', goNurse:'🏠 يدخل تانكات التحضين', goMove:'🚚 يدخل تانكات التربية على طول', whereNow:'هيروح فين؟',
    qIn:'العدد اللي دخل', qOut:'العدد اللي طلع', qMove:'العدد اللي اتنقل', dead:'النافق', why:'سبب النافق', place_jar:'الجار', place_hapa:'الهابا', place_nurse:'تانك التحضين',
    unit:'التانك اللي راح له', size:'متوسط الحجم', code:'كود الأكوامانجر (لو موجود)', moreThan:'⚠️ الكمية أكتر من اللي كان موجود:', beforePrev:'⚠️ الوقت قبل المرحلة اللي قبلها',
    order:'⚠️ المرحلة دي مش دورها', needWhy:'⚠️ اكتب سبب النافق', needUnit:'⚠️ اختار التانك اللي راح له', now:'دلوقتي', lotDone:'✅ الدفعة اتنقلت', from:'كان فيه',
    mTitle:'♀ الأمهات اللي اتفحصت', mEggs:'🥚 حاملة بيض مخصب', mFry:'🐟 حاملة زريعة', mWhite:'⚪ حاملة بيض أبيض (مش مخصب)', mEmpty:'⭕ مش حاملة حاجة', needM:'⚠️ اكتب عدد الأمهات في الأربع خانات (حتى لو صفر)', moreM:'⚠️ مجموع الأمهات أكتر من الإناث اللي في التانك:'},
  en:{eggsQ:'🥚 About how many eggs?', fryQ:'🐟 About how many fry?', est:'estimate', cnt:'counted', method:'How was it estimated?', m_volume:'By volume', m_weight:'By weight', m_count:'By count',
    needQ:'⚠️ Write the quantity', needMethod:'⚠️ Choose how it was estimated', needTime:'⚠️ Write the day and time', lots:'🥚 Open lots', noLots:'No open lots',
    s_col:'🥚 Collected', s_jarIn:'🫙 Jar in', s_jarOut:'🫙 Jar out', s_netIn:'🕸️ Hapa in', s_netOut:'🕸️ Hapa out', s_nurseIn:'🏠 Nursing in', s_nurseOut:'🏠 Nursing out', s_move:'🚚 Moved', s_choose:'🏠 Nursing or 🚚 grow-out', goNurse:'🏠 Into the nursing tanks', goMove:'🚚 Straight to the grow-out tanks', whereNow:'Where does it go?',
    qIn:'Quantity in', qOut:'Quantity out', qMove:'Quantity moved', dead:'Dead', why:'Cause of death', place_jar:'Jar', place_hapa:'Hapa', place_nurse:'Nursing tank',
    unit:'Destination tank', size:'Average size', code:'AquaManager batch code (if any)', moreThan:'⚠️ More than there was:', beforePrev:'⚠️ The time is before the previous stage',
    order:'⚠️ This stage is not next', needWhy:'⚠️ Write the cause of death', needUnit:'⚠️ Choose the destination tank', now:'Now', lotDone:'✅ Lot moved', from:'There were',
    mTitle:'♀ Females checked', mEggs:'🥚 With fertilised eggs', mFry:'🐟 With fry', mWhite:'⚪ With white (unfertilised) eggs', mEmpty:'⭕ Carrying nothing', needM:'⚠️ Write the number of females in all four boxes (0 is fine)', moreM:'⚠️ More females than the tank has:'}};
function daHtLang(){ var l = ''; try{ l = localStorage.getItem(DA_HT_LANG) || ''; }catch(e){} if(DA_HT_LANGS.indexOf(l) < 0) l = typeof daLangNow === 'function' ? daLangNow() : (isAr ? 'ar' : 'en'); return DA_HT_LANGS.indexOf(l) >= 0 ? l : (l === 'ar' ? 'ar' : 'en'); }
function daHtW(){ var l = daHtLang(); return Object.assign({}, DA_HT_W.en, DA_HT_W2.en, DA_HT_W[l] || {}, DA_HT_W2[l] || {}); }
// ── checks shared by both screens (return a message or '') ──
function daHtCheckCollect(tank, f){ var W = daHtW(), r = daHtCur(tank), date = f.date;
  if(!date || !f.time) return W.needTime; if(date > daToday() || date + 'T' + f.time > daHtNow()) return W.future; if(r && date < r.date) return W.beforeStart;
  if(!DA_HT_KIND[f.kind]) return W.needKind;
  var need = f.kind === 'both' ? ['eggs', 'fry'] : [f.kind]; for(var i = 0; i < need.length; i++){ var v = f[need[i]]; if(String(v === undefined ? '' : v).trim() === '' || !(+v > 0)) return W.needQ; }
  if(!DA_HT_METH[f.method]) return W.needMethod;
  var M = daHtMom().map(function(k){ return String(f[k] === undefined || f[k] === null ? '' : f[k]).trim(); });   // owner 2026-12-08: what every female carried
  if(M.some(function(v){ return v === '' || !/^\d+$/.test(v); }) || !M.some(function(v){ return +v > 0; })) return W.needM;
  var sum = M.reduce(function(a, v){ return a + +v; }, 0); if(r && sum > (+r.females || 0)) return W.moreM + ' ' + r.females;
  return ''; }
function daHtMom(){ return ['mEggs', 'mFry', 'mWhite', 'mEmpty']; }
function daHtMomTxt(c){ if(c.mEggs === undefined) return ''; return '🥚' + c.mEggs + ' 🐟' + c.mFry + ' ⚪' + c.mWhite + ' ⭕' + c.mEmpty; }
var DA_HT_METH = {volume:1, weight:1, count:1};
function daHtNow(){ var d = new Date(); return daToday() + 'T' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
function daHtHM(){ return daHtNow().slice(11); }
function daHtCheckRound(tank, f){ var W = daHtW(), r = daHtCur(tank);
  if(!f.date) return W.day; if(f.date > daToday()) return W.future;
  if(!(parseInt(f.females) > 0) || !(parseInt(f.males) >= 0) || String(f.males).trim() === '') return W.needN;
  if(r){ if(f.date < r.date) return W.beforeStart; var C = daHtCollects(tank, r.round).filter(function(c){ return c.actual && c.actual > f.date; }); if(C.length) return (isAr ? '⚠️ فيه جمعة بعد اليوم ده (' : '⚠️ A collection is recorded after that day (') + daHtD(C[0].actual) + ')'; }
  if(f.restStart && f.restStart > f.date) return isAr ? '⚠️ بداية الراحة بعد يوم الدخول' : '⚠️ Rest start is after the day the fish went in';
  return ''; }
// ── saving ──
function daHtStamp(){ return {by:currentUser ? currentUser.email : '', byName:(getSession() || {}).name || '', byRole:currentUserRole}; }
function daHtSaveCollect(tank, f){   // f: {date, time, kind, note}; fills the planned record of the next collection, else a new one (no prior plan)
  var r = daHtCur(tank); if(!r) return null; var cfg = daHtCfg(), C = daHtCollects(tank, r.round), next = C.filter(function(c){ return !c.actual; })[0];
  var no = next ? next.no : (C.reduce(function(m, c){ return Math.max(m, +c.no || 0); }, 0) + 1);
  var noPlan = !next || !next.plan || !next.apBy || (next.apAt && next.apAt > f.date) || (next.planAt && next.planAt > f.date);
  var ch = {actual:f.date, time:f.time || '', kind:f.kind, note:f.note || '', date:f.date, mEggs:parseInt(f.mEggs) || 0, mFry:parseInt(f.mFry) || 0, mWhite:parseInt(f.mWhite) || 0, mEmpty:parseInt(f.mEmpty) || 0, noPlan:!!noPlan, doneBy:(getSession() || {}).name || '', doneAt:new Date().toISOString()};
  var id = next ? next.id : 'hc-' + daHtIdPart(tank) + '-' + r.round + '-' + daHtUid();
  if(next) updateTX(next.id, ch);
  else addTX(Object.assign({id:id, type:'hatch_collect', unit:'', farm:cfg.site, tank:tank, round:r.round, no:no, plan:'', status:'ok', _skipValidation:true}, ch));
  // one lot per product: <tank>-<date>-<seq>
  var seq = daHtAll('hatch_lot').filter(function(l){ return l.tank === tank && l.date === f.date; }).length;
  (f.kind === 'both' ? ['eggs', 'fry'] : [f.kind]).forEach(function(k){ if(!(+f[k] > 0)) return; seq++;
    addTX({id:'hl-' + daHtIdPart(tank) + '-' + daHtUid(), type:'hatch_lot', unit:'', farm:cfg.site, code:tank + '-' + f.date + '-' + seq, tank:tank, round:r.round, collect:id, kind:k,
      date:f.date, time:f.time || '', qty:+f[k], qtyCnt:false, method:f.method || '', status:'ok', _skipValidation:true}); });
  return id; }
function daHtSaveRound(tank, f){   // f: {date, females, males, fSize, mSize, source, restStart, check, checkNote, doneBy, note, outF, outM, outTo, outNote}
  var cfg = daHtCfg(), r = daHtCur(tank), R = daHtAll('hatch_round').filter(function(x){ return x.tank === tank; }), n = R.reduce(function(m, x){ return Math.max(m, +x.round || 0); }, 0) + 1;
  if(r) updateTX(r.id, {outDate:f.date, outF:String(f.outF === undefined ? '' : f.outF).trim() === '' ? r.females : parseInt(f.outF) || 0, outM:String(f.outM === undefined ? '' : f.outM).trim() === '' ? r.males : parseInt(f.outM) || 0, outTo:f.outTo || '', outNote:f.outNote || ''});   // blank = all of them (the placeholder)
  var id = 'hr-' + daHtIdPart(tank) + '-' + n + (R.some(function(x){ return x.id === 'hr-' + daHtIdPart(tank) + '-' + n; }) ? '-' + daHtUid() : '');
  addTX({id:id, type:'hatch_round', unit:'', farm:cfg.site, tank:tank, round:n, date:f.date, females:parseInt(f.females) || 0, males:parseInt(f.males) || 0, fSize:f.fSize || '', mSize:f.mSize || '',
    source:f.source || '', restStart:f.restStart || '', check:f.check || '', checkNote:f.checkNote || '', doneBy:f.doneBy || (getSession() || {}).name || '', note:f.note || '', status:'ok', _skipValidation:true});
  return id; }
function daHtFix(id, changes, reason){   // a correction: never silent — the reason goes into the record (and its history)
  if(!String(reason || '').trim()) return false; changes.fixReason = String(reason).trim(); changes.fixAt = new Date().toISOString(); updateTX(id, changes); _dataVer++; return true; }
// ══ phase 2: the lot ══
var DA_HT_STG = {jarIn:{isIn:true, place:'jar'}, jarOut:{}, netIn:{isIn:true, place:'hapa'}, netOut:{}, nurseIn:{isIn:true, place:'nurse'}, nurseOut:{}, move:{}};
// owner 2026-12-08: jar → hapa (outside, to 1–2 g) → the hatchery's nursing tanks (1–2 months) → grow-out; or hapa → grow-out straight when nursing is full / per plan.
// Nursing is a CHOICE after the hapa: the lot skips it once it is moved without a nursing-in.
function daHtLots(withVoid){ return daHtAll('hatch_lot').filter(function(l){ return withVoid || !l.void; }).sort(function(a, b){ return (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')) || (b.code || '').localeCompare(a.code || ''); }); }
function daHtLotSteps(l, St){ var S = (l.kind === 'eggs' ? ['jarIn', 'jarOut'] : []).concat(['netIn', 'netOut', 'nurseIn', 'nurseOut', 'move']); St = St || daHtLotSt(l);
  return St.move && !St.nurseIn ? S.filter(function(k){ return k.indexOf('nurse') < 0; }) : S; }
function daHtLotCan(l, stage, St){ var n = daHtLotNext(l, St); return stage === n || (n === 'nurseIn' && stage === 'move'); }   // after the hapa: nursing or straight to grow-out
function daHtLotSt(l, withVoid){ var m = {}; daHtAll('hatch_stage').forEach(function(x){ if(x.lot === l.id && (withVoid || !x.void)) m[x.stage] = x; }); return m; }
function daHtLotNext(l, St){ St = St || daHtLotSt(l); var S = daHtLotSteps(l, St); for(var i = 0; i < S.length; i++) if(!St[S[i]]) return S[i]; return ''; }
function daHtLotStart(l){ return l.date + 'T' + (l.time || '00:00'); }
function daHtLotPrev(l, stage, St){   // where this stage starts from: the stage before it, or the collection
  St = St || daHtLotSt(l); var S = daHtLotSteps(l, St), i = S.indexOf(stage), p = null; for(var j = i - 1; j >= 0 && !p; j--) p = St[S[j]] || null;   // a skipped nursing → the hapa
  var nd = stage === 'nurseOut' ? daHtNDSum(l) : 0;   // the daily nursing deaths come off what went in
  return p ? {at:p.at, q:(+p.q || 0) - nd, stage:S[i - 1]} : {at:daHtLotStart(l), q:+l.qty || 0, stage:'col'}; }
function daHtLotNow(l, St){ St = St || daHtLotSt(l); var q = +l.qty || 0, last = 'col', dead = 0;
  daHtLotSteps(l, St).forEach(function(k){ var x = St[k]; if(x){ q = +x.q || 0; last = k; dead += +x.dead || 0; } });
  var nd = St.nurseIn ? daHtNDSum(l) : 0; dead += nd; if(last === 'nurseIn') q = Math.max(0, q - nd);   // daily deaths while in nursing
  return {q:q, stage:last, dead:dead, next:daHtLotNext(l, St)}; }
function daHtLotProblems(l, St){   // hard rules (used before saving a correction) — [] when the chain is right
  St = St || daHtLotSt(l); var W = daHtW(), out = [], S = daHtLotSteps(l, St), now = daHtNow(), seen = true;
  S.forEach(function(k){ var x = St[k]; if(!x){ seen = false; return; } if(!seen){ out.push(W.order + ': ' + W['s_' + k]); return; }
    var p = daHtLotPrev(l, k, St), q = +x.q || 0, d = +x.dead || 0;
    if(x.at > now) out.push(W.future + ' — ' + W['s_' + k]); if(x.at < p.at) out.push(W.beforePrev + ' — ' + W['s_' + k]);
    if(DA_HT_STG[k].isIn ? q > p.q : q + d > p.q) out.push(W.moreThan + ' ' + p.q + ' — ' + W['s_' + k]);
    if(d > 0 && !String(x.why || '').trim()) out.push(W.needWhy + ' — ' + W['s_' + k]); });
  return out; }
function daHtLotGaps(l, St){   // losses nobody recorded (estimates: shown, never refused)
  St = St || daHtLotSt(l); var G = []; daHtLotSteps(l, St).forEach(function(k){ var x = St[k]; if(!x) return; var p = daHtLotPrev(l, k, St), d = p.q - (+x.q || 0) - (+x.dead || 0); if(d > 0) G.push({stage:k, n:d}); }); return G; }
function daHtCheckStage(l, stage, f){
  var W = daHtW(), St = daHtLotSt(l), p = daHtLotPrev(l, stage, St), q = +f.q, d = +f.dead || 0, at = (f.date || '') + 'T' + (f.time || '');
  if(l.void) return W.order; if(!daHtLotCan(l, stage, St)) return W.order;
  if(!f.date || !f.time) return W.needTime; if(at > daHtNow()) return W.future; if(at < p.at) return W.beforePrev + ' (' + daHtDT(p.at) + ')';
  if(String(f.q === undefined ? '' : f.q).trim() === '' || !(q >= 0)) return W.needQ; if(d < 0) return W.needQ;
  if(DA_HT_STG[stage].isIn ? q > p.q : q + d > p.q) return W.moreThan + ' ' + p.q;
  if(d > 0 && !String(f.why || '').trim()) return W.needWhy;
  if(stage === 'move' && !f.unit) return W.needUnit;
  return ''; }
function daHtStageSave(l, stage, f){
  var rec = {id:'hs-' + l.id.replace(/^hl-/, '') + '-' + stage + (daHtLotSt(l, true)[stage] ? '-' + daHtUid() : ''), type:'hatch_stage', unit:'', farm:daHtCfg().site, lot:l.id, code:l.code, tank:l.tank, stage:stage,
    at:f.date + 'T' + f.time, date:f.date, q:+f.q, qCnt:false, status:'ok', _skipValidation:true};
  if(!DA_HT_STG[stage].isIn){ rec.dead = +f.dead || 0; rec.why = String(f.why || '').trim(); }
  if(DA_HT_STG[stage].place) rec.place = f.place || '';
  if(stage === 'move'){ var u = daHtDest().filter(function(x){ return x.unit === f.unit; })[0]; rec.unitTo = f.unit; rec.farmTo = u ? u.farm : ''; rec.size = String(f.size || '').trim() === '' ? '' : +f.size; rec.sizeU = f.sizeU === 'mm' ? 'mm' : 'g'; rec.code = String(f.code || '').trim(); }
  if(f.note) rec.note = String(f.note).trim();
  addTX(rec); _dataVer++; return rec.id; }
function daHtDest(){   // REAL farm tanks (the app's units) — never the hatchery's own tanks
  var seen = {}, L = [], push = function(u, f){ if(!u || seen[u]) return; seen[u] = 1; L.push({unit:u, farm:f || String(u).split('.')[0]}); };
  (typeof RAW !== 'undefined' ? RAW : []).forEach(function(r){ push(r.unit, r.farm); });
  (typeof getFarmUnits === 'function' ? getFarmUnits() : []).forEach(function(u){ push(u.name || u.unit, u.farm); });
  var nur = function(f){ return typeof daCmpIsNursery === 'function' && daCmpIsNursery(f) ? 0 : 1; }, site = daHtCfg().site;
  return L.filter(function(x){ return x.farm !== site; }).sort(function(a, b){ return nur(a.farm) - nur(b.farm) || String(a.farm).localeCompare(String(b.farm)) || String(a.unit).localeCompare(String(b.unit), undefined, {numeric:true}); }); }
// ── NURSING: deaths recorded EVERY DAY while the lot is in the nursing tanks (owner 2026-12-28) ──
// record hatch_ndead {lot, date, dead, note}, one per lot per day (id hn-<lot>-<date>; saving the same day again updates it,
// with its history). They come off what went into nursing (daHtLotPrev of nurseOut, daHtLotNow); "nursing out" then
// asks only for what is left. 0 is a real entry ("checked, none dead"): days with no entry are shown as missing.
function daHtNDW(){ var ar = daHtLang() === 'ar'; return ar ? {title:'💀 نفوق التحضين اليومي', btn:'💀 نفوق التحضين — النهارده', date:'اليوم', lot:'الدفعة', tank:'تانك التحضين', since:'من', inQ:'دخل', deadSoFar:'نفق لحد دلوقتي', now:'الموجود', today:'نافق اليوم', note:'ملاحظة', save:'💾 حفظ', none:'مفيش دفعات في التحضين دلوقتي', miss:'يوم من غير تسجيل', notYet:'دفعة لسه متسجلش النهارده', allDone:'كله متسجل النهارده', needInt:'⚠️ النافق رقم صحيح', tooMany:'⚠️ النافق أكتر من الموجود', badDate:'⚠️ اليوم لازم يكون من يوم دخول التحضين لحد النهارده', notIn:'⚠️ الدفعة مش في التحضين', saved:'✅ اتسجل نفوق ', empty:'اكتب نافق اليوم (0 لو مفيش)', total:'الإجمالي', by:'مين', hint:'سجّل كل يوم حتى لو 0 — الأيام الناقصة بتبان ⚠️. لو سجلت نفس اليوم تاني بيتعدّل (والتعديل بيتحفظ في السجل).'}
  : {title:'💀 Daily nursing deaths', btn:'💀 Nursing deaths — today', date:'Day', lot:'Lot', tank:'Nursing tank', since:'Since', inQ:'In', deadSoFar:'Dead so far', now:'Now', today:'Dead today', note:'Note', save:'💾 Save', none:'No lot in nursing now', miss:'day(s) with no entry', notYet:'lot(s) not recorded today', allDone:'all recorded today', needInt:'⚠️ Dead must be a whole number', tooMany:'⚠️ More dead than there are', badDate:'⚠️ The day must be between nursing-in and today', notIn:'⚠️ The lot is not in nursing', saved:'✅ Deaths saved: ', empty:'Write today\'s dead (0 if none)', total:'Total', by:'By', hint:'Record every day, even 0 — missing days show ⚠️. Saving the same day again corrects it (kept in the history).'}; }
function daHtND(l){ return daHtAll('hatch_ndead').filter(function(x){ return x.lot === l.id && !x.void; }).sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); }
function daHtNDSum(l, skipDate){ var n = 0; daHtND(l).forEach(function(x){ if(x.date !== skipDate) n += +x.dead || 0; }); return n; }
function daHtNursing(){ return daHtLots().filter(function(l){ var St = daHtLotSt(l); return St.nurseIn && !St.nurseOut; }); }
function daHtNDMiss(l, St){   // nursing days before today with no entry
  St = St || daHtLotSt(l); if(!St.nurseIn) return 0; var have = {}, n = 0, end = St.nurseOut ? St.nurseOut.date : daToday();
  daHtND(l).forEach(function(x){ have[x.date] = 1; });
  for(var d = St.nurseIn.date; d < end; d = daAddDays(d, 1)){ if(!have[d]) n++; if(n > 400) break; }
  return n; }
function daHtNDCheck(l, date, dead){
  var T = daHtNDW(), St = daHtLotSt(l);
  if(!St.nurseIn || St.nurseOut || l.void) return T.notIn;
  if(!/^\d{4}-\d\d-\d\d$/.test(String(date || '')) || date < St.nurseIn.date || date > daToday()) return T.badDate;
  var v = String(dead === undefined || dead === null ? '' : dead).trim(); if(!/^\d+$/.test(v)) return T.needInt;
  if(+v > (+St.nurseIn.q || 0) - daHtNDSum(l, date)) return T.tooMany;
  return ''; }
function daHtNDSave(l, date, dead, note){
  var id = 'hn-' + l.id.replace(/^hl-/, '') + '-' + date, old = daHtAll('hatch_ndead').filter(function(x){ return x.id === id; })[0];
  var ch = {dead:+dead, note:String(note || '').trim()};
  if(old){ if(+old.dead !== ch.dead || (old.note || '') !== ch.note) updateTX(id, Object.assign(ch, daHtStamp(), {void:false})); }
  else addTX(Object.assign({id:id, type:'hatch_ndead', unit:'', farm:daHtCfg().site, lot:l.id, code:l.code, tank:l.tank, place:(daHtLotSt(l).nurseIn || {}).place || '', date:date, status:'ok', _skipValidation:true}, ch, daHtStamp()));
  _dataVer++; return id; }
function daHtNDOpenBtn(){ if(!daHtNursing().length) return '';
  return '<button id="ht-nd-open" onclick="window._ht.form=&quot;ndead&quot;;window._ht.nd=null;show(&quot;hatch&quot;,true)" style="margin-bottom:10px;padding:9px 16px;border-radius:10px;border:2px solid #b91c1c;background:#fef2f2;color:#7f1d1d;font:inherit;font-weight:800;cursor:pointer">' + daHtNDW().btn + '</button>'; }
function daHtNDState(){ var s = daHtState(); if(!s.nd) s.nd = {date:daToday(), v:{}, n:{}, bad:{}}; return s.nd; }
function daHtNDHtml(phone){
  var T = daHtNDW(), st = daHtNDState(), d = st.date, L = daHtNursing(), can = daHtCanInput(), ar = daHtLang() === 'ar';
  var h = '<div class="card" id="ht-nd"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px"><div class="card-title" style="margin:0">' + T.title + '</div>'
    + (phone ? '' : '<button onclick="window._ht.form=null;show(&quot;hatch&quot;,true)" style="padding:8px 14px;border-radius:10px;border:2px solid var(--line);background:#fff;font:inherit;font-weight:800;cursor:pointer">' + (ar ? '→ رجوع' : '← Back') + '</button>') + '</div>'
    + '<div style="font-size:12px;color:var(--muted);margin-bottom:10px">' + T.hint + '</div>'
    + '<label style="display:flex;align-items:center;gap:8px;font-weight:800;margin-bottom:10px">' + T.date + ' <input id="ht-nd-date" type="date" data-nodirty="1" max="' + daToday() + '" value="' + daEsc(d) + '" onchange="var s=daHtNDState();s.date=this.value;s.v={};s.n={};s.bad={};show(currentView,true)" style="padding:8px;border:2px solid var(--line);border-radius:10px;font:inherit;font-size:16px"/></label>';
  if(!L.length) return h + '<div style="color:var(--muted);text-align:center;padding:16px">' + T.none + '</div></div>';
  var rows = L.map(function(l){ var St = daHtLotSt(l), ni = St.nurseIn, ex = daHtND(l).filter(function(x){ return x.date === d; })[0], miss = daHtNDMiss(l, St);
    var v = st.v[l.id] !== undefined ? st.v[l.id] : ex ? String(ex.dead) : '', nt = st.n[l.id] !== undefined ? st.n[l.id] : ex ? ex.note || '' : '', bad = st.bad[l.id];
    var so = daHtNDSum(l), nowQ = Math.max(0, (+ni.q || 0) - so), inp = 'padding:8px;border:2px solid ' + (bad ? '#dc2626' : 'var(--line)') + ';border-radius:10px;font:inherit;font-size:' + (phone ? '20px' : '15px');
    if(phone) return '<div class="ht-nd-row" data-id="' + daEsc(l.id) + '" style="border:2px solid ' + (bad ? '#dc2626' : 'var(--line)') + ';border-radius:14px;padding:12px;margin-bottom:10px;background:' + (bad ? '#fef2f2' : '#fff') + '">'
      + '<div style="display:flex;justify-content:space-between;gap:8px"><b dir="ltr" style="font-size:18px">' + daEsc(l.code) + '</b><span>🏠 ' + daEsc(ni.place || '') + '</span></div>'
      + '<div style="font-size:14px;color:var(--muted);margin:4px 0 8px">' + T.inQ + ' ' + (+ni.q).toLocaleString('en-US') + ' · ' + T.deadSoFar + ' ' + so.toLocaleString('en-US') + ' · ' + T.now + ' <b>' + nowQ.toLocaleString('en-US') + '</b>' + (miss ? ' · <span style="color:#b45309;font-weight:800">⚠️ ' + miss + ' ' + T.miss + '</span>' : '') + '</div>'
      + '<label style="display:block;font-weight:800">' + T.today + '<input class="ht-nd-dead" inputmode="numeric" data-id="' + daEsc(l.id) + '" value="' + daEsc(v) + '" placeholder="0" ' + (can ? '' : 'disabled ') + 'oninput="daHtNDState().v[this.dataset.id]=this.value" style="display:block;width:100%;margin-top:4px;min-height:56px;' + inp + '"/></label>'
      + '<input class="ht-nd-note" data-id="' + daEsc(l.id) + '" value="' + daEsc(nt) + '" placeholder="' + T.note + '" ' + (can ? '' : 'disabled ') + 'oninput="daHtNDState().n[this.dataset.id]=this.value" style="display:block;width:100%;margin-top:8px;' + inp + ';font-size:15px"/>'
      + (bad ? '<div style="color:#b91c1c;font-weight:800;margin-top:6px">' + daEsc(bad) + '</div>' : '') + '</div>';
    return '<tr class="ht-nd-row" data-id="' + daEsc(l.id) + '" style="border-bottom:1px solid #f1f5f9;background:' + (bad ? '#fef2f2' : '') + '"><td style="padding:6px;font-weight:900;white-space:nowrap" dir="ltr">' + daEsc(l.code) + '</td><td style="text-align:center">' + daEsc(ni.place || '') + '</td>'
      + '<td style="text-align:center;white-space:nowrap">' + daHtD(ni.date) + ' (' + daHtDays(ni.date, daToday()) + (ar ? ' يوم' : ' d') + ')</td><td style="text-align:center">' + (+ni.q).toLocaleString('en-US') + '</td><td style="text-align:center">' + so.toLocaleString('en-US') + '</td><td style="text-align:center;font-weight:800">' + nowQ.toLocaleString('en-US') + '</td>'
      + '<td style="text-align:center;color:#b45309;font-weight:800">' + (miss ? '⚠️ ' + miss : '') + '</td>'
      + '<td><input class="ht-nd-dead" inputmode="numeric" data-id="' + daEsc(l.id) + '" value="' + daEsc(v) + '" placeholder="0" ' + (can ? '' : 'disabled ') + 'oninput="daHtNDState().v[this.dataset.id]=this.value" style="width:90px;' + inp + '"/></td>'
      + '<td><input class="ht-nd-note" data-id="' + daEsc(l.id) + '" value="' + daEsc(nt) + '" ' + (can ? '' : 'disabled ') + 'oninput="daHtNDState().n[this.dataset.id]=this.value" style="width:100%;min-width:120px;' + inp + '"/>' + (bad ? '<div style="color:#b91c1c;font-size:12px;font-weight:800">' + daEsc(bad) + '</div>' : '') + '</td></tr>'; }).join('');
  h += phone ? rows : '<div style="overflow-x:auto"><table id="ht-nd-t" style="border-collapse:collapse;width:100%;font-size:13px"><tr style="background:#f1f5f9">'
    + [T.lot, T.tank, T.since, T.inQ, T.deadSoFar, T.now, '⚠️', T.today, T.note].map(function(t){ return '<th style="padding:7px 6px;white-space:nowrap">' + t + '</th>'; }).join('') + '</tr>' + rows + '</table></div>';
  if(can) h += '<button id="ht-nd-save" onclick="daHtNDSaveAll()" style="margin-top:12px;width:100%;min-height:' + (phone ? '64px' : '48px') + ';border:0;border-radius:14px;background:var(--teal);color:#fff;font:inherit;font-size:' + (phone ? '22px' : '17px') + ';font-weight:900;cursor:pointer">' + T.save + '</button>';
  return h + '</div>'; }
function daHtNDSaveAll(){   // every filled row checked first: one wrong row → nothing saved, that row marked
  if(!daHtCanInput()) return; var T = daHtNDW(), st = daHtNDState(), d = st.date, L = daHtNursing(), todo = [], bad = {};
  document.querySelectorAll('#ht-nd .ht-nd-dead').forEach(function(x){ st.v[x.dataset.id] = x.value; });
  document.querySelectorAll('#ht-nd .ht-nd-note').forEach(function(x){ st.n[x.dataset.id] = x.value; });
  L.forEach(function(l){ var v = String(st.v[l.id] === undefined ? '' : st.v[l.id]).trim(); if(v === ''){ return; }
    var e = daHtNDCheck(l, d, v); if(e) bad[l.id] = e; else todo.push([l, v, st.n[l.id] || '']); });
  st.bad = bad;
  if(Object.keys(bad).length){ toast(bad[Object.keys(bad)[0]]); show(currentView, true); return; }
  if(!todo.length){ toast('⚠️ ' + T.empty); return; }
  var n = 0; todo.forEach(function(x){ daHtNDSave(x[0], d, x[1], x[2]); n += +x[1]; });
  st.v = {}; st.n = {}; toast(T.saved + n + ' (' + todo.length + ')'); show(currentView, true); }
function daHtNDLotHtml(l, St){   // the lot page: its daily nursing deaths
  St = St || daHtLotSt(l); if(!St.nurseIn) return ''; var T = daHtNDW(), D = daHtND(l), miss = daHtNDMiss(l, St), tot = daHtNDSum(l);
  var h = '<div class="card" id="ht-nd-lot" style="margin-top:14px"><div class="card-title">' + T.title + ' · ' + T.total + ': <b>' + tot.toLocaleString('en-US') + '</b>' + (miss ? ' · <span style="color:#b45309">⚠️ ' + miss + ' ' + T.miss + '</span>' : '') + '</div>';
  if(!D.length) return h + '<div style="color:var(--muted)">—</div></div>';
  return h + '<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:13px"><tr style="background:#f1f5f9">' + [T.date, T.today, T.note, T.by].map(function(t){ return '<th style="padding:6px 10px">' + t + '</th>'; }).join('') + '</tr>'
    + D.map(function(x){ return '<tr class="ht-nd-day" data-d="' + x.date + '" style="border-bottom:1px solid #f1f5f9"><td style="padding:5px 10px;white-space:nowrap">' + daHtD(x.date) + '</td><td style="text-align:center;font-weight:800">' + (+x.dead) + '</td><td style="font-size:12px">' + daEsc(x.note || '') + (x.history && x.history.length ? ' ✏️' : '') + '</td><td style="font-size:12px">' + daEsc(x.byName || x.by || '') + '</td></tr>'; }).join('') + '</table></div></div>'; }
function daHtNextLbl(k){ var W = daHtW(); return k === 'nurseIn' ? W.s_choose : W['s_' + k] || ''; }
function daHtDT(t){ if(!t) return '—'; var d = String(t).slice(0, 10), h = String(t).slice(11, 16); return daHtD(d) + (h ? ' ' + h : ''); }
function daHtDur(a, b){ if(!a || !b) return ''; var m = Math.round((new Date(b) - new Date(a)) / 6e4); if(isNaN(m)) return ''; var dd = Math.floor(m / 1440), hh = Math.floor((m % 1440) / 60), mm = m % 60;
  return (dd ? dd + (isAr ? ' يوم ' : 'd ') : '') + (hh || !dd ? hh + (isAr ? ' س' : 'h') : '') + (!dd && mm ? ' ' + mm + (isAr ? ' د' : 'm') : ''); }
function daHtQ(n, cnt){ var W = daHtW(); return '<b>' + (+n || 0).toLocaleString('en-US') + '</b> <span class="ht-est" style="font-size:11px;padding:1px 6px;border-radius:99px;background:' + (cnt ? '#dcfce7;color:#15803d' : '#f1f5f9;color:#64748b') + '">' + (cnt ? W.cnt : W.est) + '</span>'; }
// ══ office page ══
function daHtState(){ var s = window._ht = window._ht || {}; if(!s.tab) s.tab = 'plan'; s.f = s.f || {}; return s; }
function daHtKeepScroll(key){   // owner 2026-12-08: editing / deleting on the same page must not jump to the top
  var c = document.getElementById('content'), y = window.scrollY || 0, cy = c ? c.scrollTop : 0, same = window._htLastKey === key; window._htLastKey = key;
  if(same && (y || cy)) setTimeout(function(){ try{ if(c) c.scrollTop = cy; window.scrollTo(0, y); }catch(e){} }, 0); }
function renderHatch(){
  var s = daHtState(), cfg = daHtCfg(), ar = isAr; daHtKeepScroll([s.tab, s.tank || '', s.lot || ''].join('|'));
  var tb = function(k, t){ return '<button class="ht-tab" data-t="' + k + '" onclick="window._ht.tab=&quot;' + k + '&quot;;window._ht.tank=null;window._ht.lot=null;window._ht.form=null;show(&quot;hatch&quot;,true)" style="padding:9px 16px;border-radius:10px;border:2px solid ' + (s.tab === k ? 'var(--teal)' : 'var(--line)') + ';background:' + (s.tab === k ? 'var(--teal);color:#fff' : '#fff') + ';font:inherit;font-weight:800;cursor:pointer">' + t + '</button>'; };
  var h = '<div class="ph"><div><h2>🐣 ' + (ar ? 'المفرخ' : 'Hatchery') + ' <span style="font-size:14px;color:var(--muted)">' + daEsc(cfg.siteName) + ' (' + daEsc(cfg.site) + ')</span></h2></div></div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' + tb('plan', ar ? '📋 الخطة' : '📋 Plan') + tb('lots', ar ? '🥚 الدفعات' : '🥚 Lots') + tb('map', ar ? '🗓️ الخريطة' : '🗓️ Map') + (daHtCanManage() ? tb('setup', ar ? '⚙️ الإعداد' : '⚙️ Setup') : '')
    + (daHtCanInput() ? '<button onclick="show(&quot;hatch-w&quot;)" style="padding:9px 16px;border-radius:10px;border:2px solid var(--line);background:#fff;font:inherit;font-weight:800;cursor:pointer">📱 ' + (ar ? 'شاشة العامل' : 'Worker screen') + '</button>' : '') + '</div>';
  if(s.tab === 'setup' && daHtCanManage()) return h + daHtSetupHtml();
  if(!daHtMate().length) return h + '<div class="card" style="text-align:center;padding:24px;color:var(--muted)">' + (ar ? 'مفيش تانكات تزاوج لسه — ضيفها من ⚙️ الإعداد' : 'No mating tanks yet — add them in ⚙️ Setup') + '</div>';
  if(s.form === 'ndead') return h + daHtNDHtml(false);
  if(s.lot) return h + daHtLotHtml(s.lot);
  if(s.tab === 'lots') return h + daHtLotsHtml();
  if(s.tab === 'map') return h + daHtTimelineHtml() + daHtLotMapHtml();
  if(s.tank) return h + daHtTankHtml(s.tank);
  if(s.form === 'bulk' && (daHtCanInput() || daHtCanManage())) return h + daHtBulkHtml();
  if(s.form === 'csheet') return h + daHtCsHtml();
  return h + daHtPlanHtml() + daHtTimelineHtml();
}
function daHtPlanHtml(){
  var ar = isAr, cfg = daHtCfg(), T = daHtMate().map(function(t){ return daHtTank(t.name); }), cnt = {};
  T.forEach(function(o){ cnt[o.status] = (cnt[o.status] || 0) + 1; });
  var chips = ['overdue', 'soon', 'noapproval', 'change', 'noplan', 'planned', 'empty'].filter(function(k){ return cnt[k]; }).map(function(k){ return '<span style="margin-inline-end:6px">' + daHtStChip(k) + ' <b>' + cnt[k] + '</b></span>'; }).join('');
  var th = function(t){ return '<th style="padding:7px 6px;white-space:nowrap">' + t + '</th>'; };
  var nEmpty = T.filter(function(o){ return !o.round; }).length, nOpen = T.length - nEmpty;
  var h = '<div class="card" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px"><div class="card-title" style="margin:0">' + (ar ? '📋 خطة الجمع — كل التانكات' : '📋 Collection plan — all tanks') + '</div>'
    + (nEmpty && (daHtCanInput() || daHtCanManage()) ? '<button id="ht-bulk-open" onclick="window._ht.form=&quot;bulk&quot;;window._ht.bulk=null;show(&quot;hatch&quot;,true)" style="padding:9px 16px;border-radius:10px;border:2px solid var(--teal);background:#fff;color:var(--teal);font:inherit;font-weight:800;cursor:pointer">🐟 ' + (ar ? 'خزّن كذا تانك مرة واحدة (' + nEmpty + ' فاضي)' : 'Stock several tanks at once (' + nEmpty + ' empty)') + '</button>' : '')
    + (nOpen ? '<button id="ht-cs-open" onclick="window._ht.form=&quot;csheet&quot;;window._ht.cs=null;show(&quot;hatch&quot;,true)" style="padding:9px 16px;border-radius:10px;border:2px solid #15803d;background:#fff;color:#15803d;font:inherit;font-weight:800;cursor:pointer">📝 ' + (ar ? 'شيت الجمع — كل التانكات في صفحة واحدة' : 'Collection sheet — every tank on one page') + '</button>' : '') + '</div>'
    + '<div id="ht-sum" style="margin-bottom:10px;line-height:2">' + (chips || '') + '</div><div style="overflow-x:auto"><table id="ht-plan" style="border-collapse:collapse;width:100%;font-size:14px"><tr style="background:#f1f5f9">'
    + [ar ? 'التانك' : 'Tank', ar ? 'الدورة' : 'Round', ar ? 'إناث' : 'Females', ar ? 'ذكور' : 'Males', ar ? 'بداية الدورة' : 'Round start', ar ? 'أول جمعة (فعلي)' : 'First collection', ar ? 'اتجمع' : 'Done', ar ? 'الجمعة الجاية' : 'Next planned', ar ? 'فاضل' : 'Days', ar ? 'وافق' : 'Approved by', ar ? 'الحالة' : 'Status', ar ? 'ملاحظات' : 'Notes'].map(th).join('') + '</tr>';
  T.forEach(function(o){ var r = o.round || {}, nx = o.next || {}, notes = [];
    if(o.noPlanN) notes.push((ar ? 'بدون خطة مسبقة: ' : 'No prior plan: ') + o.noPlanN); if(o.shortRest) notes.push(ar ? '⚠️ راحة قصيرة' : '⚠️ Short rest');
    if(o.round && !o.done && !nx.plan) notes.push((ar ? 'متوقع ' : 'Expected ') + daHtD(daAddDays(r.date, cfg.firstMin)) + '–' + daHtD(daAddDays(r.date, cfg.firstMax)));
    if(r.check === 'bad') notes.push(ar ? '⚠️ فحص الأمهات' : '⚠️ Condition check');
    h += '<tr class="ht-row" data-tank="' + daEsc(o.tank) + '" onclick="window._ht.tank=this.dataset.tank;window._ht.f={};show(&quot;hatch&quot;,true)" style="cursor:pointer;border-bottom:1px solid #f1f5f9">'
      + '<td style="padding:7px 6px;font-weight:900">' + daEsc(o.tank) + '</td><td style="text-align:center">' + (r.round || '') + '</td><td style="text-align:center">' + (o.round ? r.females : '') + '</td><td style="text-align:center">' + (o.round ? r.males : '') + '</td>'
      + '<td style="text-align:center;white-space:nowrap">' + (o.round ? daHtD(r.date) : '') + '</td><td style="text-align:center;white-space:nowrap">' + (o.first ? daHtD(o.first) : '') + '</td><td style="text-align:center">' + (o.round ? o.done : '') + '</td>'
      + '<td style="text-align:center;white-space:nowrap">' + (nx.plan ? daHtD(nx.plan) : '') + '</td><td style="text-align:center;font-weight:800;color:' + (o.days !== null && o.days < 0 ? '#b91c1c' : 'inherit') + '">' + (o.days !== null && o.status !== 'change' ? o.days : '') + '</td>'
      + '<td style="text-align:center">' + daEsc(nx.apBy || '') + '</td><td style="text-align:center">' + daHtStChip(o.status) + '</td><td style="font-size:12px;color:var(--muted)">' + daEsc(notes.join(' · ')) + '</td></tr>'; });
  return h + '</table></div><div style="font-size:12px;color:var(--muted);margin-top:8px">' + (ar ? 'دوس على أي تانك تفتح كارته: الدورات، الجمعات، الخطة والموافقة، وتغيير الأمهات. "قرّب" = ' + cfg.soon + ' يوم أو أقل. بعد ' + cfg.collects + ' جمعة: غيّر الأمهات.' : 'Tap a tank to open its card. DUE SOON = ' + cfg.soon + ' days or less. After ' + cfg.collects + ' collections: change broodstock.') + '</div></div>';
}
function daHtGridHead(days, today, first){   // the Excel Plan sheet look: a month row, a day row, today in red
  var MN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], th = 'background:#1f3b5c;color:#fff;font-weight:800;border:1px solid #94a3b8;padding:2px 3px;';
  var mo = [], cur = null; days.forEach(function(d){ var m = d.slice(0, 7); if(!cur || cur.m !== m){ cur = {m:m, n:0}; mo.push(cur); } cur.n++; });
  return '<tr><th style="' + th + 'position:sticky;inset-inline-start:0;z-index:1"></th>' + mo.map(function(x){ return '<th colspan="' + x.n + '" style="' + th + 'text-align:start">' + MN[+x.m.slice(5)] + '</th>'; }).join('') + '</tr>'
    + '<tr><th style="' + th + 'position:sticky;inset-inline-start:0;z-index:1;min-width:64px">' + first + '</th>' + days.map(function(d){ return '<th class="ht-day" data-d="' + d + '" style="' + th + 'min-width:22px;' + (d === today ? 'background:#dc2626' : '') + '">' + +d.slice(8) + '</th>'; }).join('') + '</tr>'; }
function daHtGridCell(d, today, bg, tx, col){ return '<td class="ht-c" data-d="' + d + '" style="border:1px solid #cbd5e1;text-align:center;font-weight:900;font-size:11px;height:22px;padding:0;line-height:20px;color:' + (col || '#14532d') + ';background:' + (bg || '#fff') + ';' + (d === today ? 'box-shadow:inset 0 0 0 2px #dc2626;' : '') + '">' + (tx || '') + '</td>'; }
function daHtTimelineHtml(){   // the Plan sheet's day grid: blue = growing to the first collection, green = after a collection, ✓ = collected, H = next planned, red = today
  var ar = isAr, cfg = daHtCfg(), M = daHtMate(), today = daToday(), starts = M.map(function(t){ var r = daHtCur(t.name); return r ? r.date : ''; }).filter(Boolean).sort();
  var start = cfg.start || starts[0] || daAddDays(today, -7), n = Math.max(7, Math.min(120, cfg.days)), days = [];
  for(var i = 0; i < n; i++) days.push(daAddDays(start, i));
  var h = '<div class="card" style="margin-bottom:14px"><div class="card-title">' + (ar ? '🗓️ خريطة الدورة الحالية — الأمهات والجمع' : '🗓️ Current round map — broodstock and collections') + '</div><div style="font-size:12px;color:var(--muted);margin-bottom:8px">'
    + (ar ? '<span style="background:#9dc3e6;padding:0 8px">&nbsp;</span> لحد أول جمعة · <span style="background:#c6e0b4;padding:0 8px">&nbsp;</span> بعد جمعة · <b style="background:#70ad47;color:#fff;padding:0 4px">✓</b> جمعة فعلية · <b style="background:#f4b183;padding:0 4px">H</b> الجمعة الجاية المخططة · العمود الأحمر = النهارده · دوس على التانك يفتح كارته'
      : '<span style="background:#9dc3e6;padding:0 8px">&nbsp;</span> to the first collection · <span style="background:#c6e0b4;padding:0 8px">&nbsp;</span> after a collection · <b style="background:#70ad47;color:#fff;padding:0 4px">✓</b> real collection · <b style="background:#f4b183;padding:0 4px">H</b> next planned · red = today · tap a tank to open it') + '</div>'
    + '<div style="overflow-x:auto"><table id="ht-tl" style="border-collapse:collapse;font-size:11px">' + daHtGridHead(days, today, ar ? 'التانك' : 'Tank');
  M.forEach(function(t){ var o = daHtTank(t.name), r = o.round, C = r ? daHtCollects(t.name, r.round) : [], acts = {}, plan = o.next && o.next.plan;
    C.forEach(function(c){ if(c.actual) acts[c.actual] = 1; });
    h += '<tr class="ht-tlrow" data-tank="' + daEsc(t.name) + '"><td onclick="window._ht.tab=&quot;plan&quot;;window._ht.tank=&quot;' + daEsc(t.name) + '&quot;;window._ht.f={};show(&quot;hatch&quot;,true)" style="padding:2px 6px;font-weight:900;white-space:nowrap;border:1px solid #cbd5e1;background:#f8fafc;cursor:pointer;position:sticky;inset-inline-start:0">' + daEsc(t.name) + '</td>' + days.map(function(d){ var bg = '', tx = '', col = '';
      if(r && d >= r.date){ var end = o.status === 'change' ? (o.lastDone || o.first) : plan ? daAddDays(plan, -1) : today;
        if(d <= end) bg = o.first && d >= o.first ? '#c6e0b4' : '#9dc3e6'; }
      if(acts[d]){ tx = '✓'; bg = '#70ad47'; col = '#fff'; } else if(plan && d === plan){ tx = 'H'; bg = '#f4b183'; col = '#7c2d12'; }
      return daHtGridCell(d, today, bg, tx, col); }).join('') + '</tr>'; });
  return h + '</table></div></div>';
}
function daHtLotMapHtml(){   // every lot on the same calendar: jar / hapa / nursing, ✓ collected, 🚚 moved
  var ar = isAr, W = daHtW(), today = daToday(), L = daHtLots().filter(function(l){ var St = daHtLotSt(l); return !St.move || St.move.date >= daAddDays(today, -30); }).reverse();
  var leg = '<span style="background:#e9d5ff;padding:0 8px">&nbsp;</span> ' + (ar ? 'جار' : 'jar') + ' · <span style="background:#bae6fd;padding:0 8px">&nbsp;</span> ' + (ar ? 'هابا (برا)' : 'hapa (outside)') + ' · <span style="background:#fde68a;padding:0 8px">&nbsp;</span> ' + (ar ? 'تحضين' : 'nursing') + ' · <span style="background:#f1f5f9;padding:0 8px">&nbsp;</span> ' + (ar ? 'مستني' : 'waiting') + ' · ✓ ' + (ar ? 'اتجمعت' : 'collected') + ' · 🚚 ' + (ar ? 'اتنقلت للتربية' : 'moved to grow-out');
  var h = '<div class="card"><div class="card-title">' + (ar ? '🥚 خريطة الدفعات — كل دفعة فين كل يوم' : '🥚 Lots map — where each lot was, day by day') + '</div><div style="font-size:12px;color:var(--muted);margin-bottom:8px">' + leg + ' · ' + (ar ? 'دوس على الدفعة يفتحها' : 'tap a lot to open it') + '</div>';
  if(!L.length) return h + '<div style="color:var(--muted);text-align:center;padding:16px">' + W.noLots + '</div></div>';
  var first = L.map(function(l){ return l.date; }).sort()[0], start = first < daAddDays(today, -100) ? daAddDays(today, -100) : first, days = [];
  for(var d = start; d <= daAddDays(today, 3) && days.length < 120; d = daAddDays(d, 1)) days.push(d);
  var COL = {jar:'#e9d5ff', net:'#bae6fd', nurse:'#fde68a', wait:'#f1f5f9'};
  h += '<div style="overflow-x:auto"><table id="ht-lmap" style="border-collapse:collapse;font-size:11px">' + daHtGridHead(days, today, ar ? 'الدفعة' : 'Lot');
  L.forEach(function(l){ var St = daHtLotSt(l), S = daHtLotSteps(l, St), seg = [], prev = {at:daHtLotStart(l), k:'wait'};
    S.forEach(function(k){ var x = St[k]; if(!x) return; seg.push({from:prev.at.slice(0, 10), to:x.at.slice(0, 10), k:prev.k}); prev = {at:x.at, k:/In$/.test(k) ? k.replace('In', '') : 'wait'}; });
    if(!St.move) seg.push({from:prev.at.slice(0, 10), to:daAddDays(today, 1), k:prev.k});
    h += '<tr class="ht-lmrow" data-id="' + daEsc(l.id) + '"><td onclick="window._ht.lot=&quot;' + daEsc(l.id) + '&quot;;window._ht.form=null;show(&quot;hatch&quot;,true)" title="' + daEsc(l.code) + '" style="padding:2px 6px;font-weight:900;white-space:nowrap;border:1px solid #cbd5e1;background:#f8fafc;cursor:pointer;position:sticky;inset-inline-start:0" dir="ltr">' + (l.kind === 'eggs' ? '🥚 ' : '🐟 ') + daEsc(l.code) + '</td>'
      + days.map(function(d){ var bg = '', tx = ''; seg.forEach(function(g){ if(d >= g.from && d < g.to) bg = COL[g.k] || ''; });
        if(d === l.date){ tx = '✓'; } if(St.move && d === St.move.date){ tx = '🚚'; bg = '#c6e0b4'; }
        return daHtGridCell(d, today, bg, tx, '#334155'); }).join('') + '</tr>'; });
  return h + '</table></div></div>';
}
function daHtIn(id, val, attrs, w){ return '<input id="' + id + '" value="' + daEsc(val === undefined || val === null ? '' : String(val)) + '" ' + (attrs || '') + ' style="padding:9px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:15px;width:' + (w || '130px') + '"/>'; }
function daHtFld(label, inner){ return '<div class="field" style="margin:0"><label>' + label + '</label>' + inner + '</div>'; }
function daHtTankHtml(tank){
  var ar = isAr, s = daHtState(), f = s.f, cfg = daHtCfg(), o = daHtTank(tank), r = o.round, R = daHtRounds(tank), on = function(k){ return 'oninput="window._ht.f.' + k + '=this.value"'; };
  var btn = function(id, t, js, col){ return '<button id="' + id + '" onclick="' + js + '" style="padding:9px 16px;border-radius:10px;border:2px solid ' + (col || 'var(--teal)') + ';background:#fff;color:' + (col || 'var(--teal)') + ';font:inherit;font-weight:800;cursor:pointer">' + t + '</button>'; };
  var h = '<div class="card" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div style="font-size:22px;font-weight:900">' + daEsc(tank) + ' ' + daHtStChip(o.status) + '</div>'
    + btn('ht-back', ar ? '→ كل التانكات' : '← All tanks', 'window._ht.tank=null;show(&quot;hatch&quot;,true)', 'var(--muted)') + '</div>'
    + (r ? '<div style="margin-top:8px;font-size:15px">' + (ar ? 'دورة ' : 'Round ') + '<b>' + r.round + '</b> · ' + (ar ? 'من ' : 'since ') + daHtD(r.date) + ' (' + daHtDays(r.date, daToday()) + (ar ? ' يوم' : ' days') + ') · ♀ <b>' + r.females + '</b> · ♂ <b>' + r.males + '</b>'
      + (r.fSize || r.mSize ? ' · ' + (ar ? 'الأحجام ' : 'sizes ') + daEsc(r.fSize || '—') + ' / ' + daEsc(r.mSize || '—') + ' g' : '') + (r.source ? ' · ' + (ar ? 'من ' : 'from ') + daEsc(r.source) : '') + (o.restDays !== null ? ' · ' + (ar ? 'راحة ' : 'rest ') + o.restDays + (ar ? ' يوم' : ' d') + (o.shortRest ? ' ⚠️' : '') : '') + '</div>'
      + '<div style="margin-top:4px;color:var(--muted);font-size:13px">' + (ar ? 'جمعات خلصت: ' : 'Collections done: ') + o.done + ' / ' + cfg.collects + (o.done ? '' : ' · ' + (ar ? 'أول جمعة متوقعة ' : 'first expected ') + daHtD(daAddDays(r.date, cfg.firstMin)) + '–' + daHtD(daAddDays(r.date, cfg.firstMax))) + '</div>' : '<div style="margin-top:8px;color:var(--muted)">' + (ar ? 'التانك فاضي — مفيش دورة شغالة' : 'Empty — no open round') + '</div>') + '</div>';
  // ── actions ──
  var acts = '';
  if(r && o.status !== 'change' && daHtCanPlan() && (!o.next || !o.next.plan)) acts += btn('ht-plan-open', ar ? '📅 خطة الجمعة الجاية' : '📅 Plan the next collection', 'window._ht.form=&quot;plan&quot;;window._ht.f={plan:&quot;' + o.suggest + '&quot;};show(&quot;hatch&quot;,true)');
  if(o.next && o.next.plan && !o.next.apBy && daHtCanApprove()) acts += btn('ht-approve', ar ? '✔️ وافق على الخطة (' + daHtD(o.next.plan) + ')' : '✔️ Approve the plan (' + daHtD(o.next.plan) + ')', 'daHtApprove(&quot;' + daEsc(o.next.id) + '&quot;)', '#15803d');
  if(r && daHtCanInput()) acts += btn('ht-col-open', ar ? '✅ سجّل جمعة' : '✅ Record a collection', 'window._ht.form=&quot;collect&quot;;window._ht.f={date:daToday(),time:daHtHM()};show(&quot;hatch&quot;,true)');
  if(daHtCanInput() || daHtCanManage()) acts += btn('ht-round-open', r ? (ar ? '🔄 غيّر الأمهات' : '🔄 Change broodstock') : (ar ? '🐟 خزّن التانك' : '🐟 Stock the tank'), 'window._ht.form=&quot;round&quot;;window._ht.f={date:daToday(),check:&quot;ok&quot;};show(&quot;hatch&quot;,true)', o.status === 'change' ? '#c2410c' : null);
  if(acts) h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">' + acts + '</div>';
  // ── forms ──
  if(s.form === 'plan') h += '<div class="card" id="ht-form" style="margin-bottom:14px;border:2px solid var(--teal)"><div class="card-title">' + (ar ? '📅 خطة الجمعة رقم ' : '📅 Plan collection no. ') + ((o.done || 0) + 1) + '</div><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">'
    + daHtFld(ar ? 'الميعاد المخطط' : 'Planned date', daHtIn('ht-f-plan', f.plan, 'type="date" ' + on('plan'), '160px')) + (daHtCanApprove() ? '<label style="display:flex;gap:6px;align-items:center;font-weight:700"><input type="checkbox" id="ht-f-ap" ' + (f.ap ? 'checked' : '') + ' onchange="window._ht.f.ap=this.checked"/> ' + (ar ? 'وأنا موافق عليها' : 'and I approve it') + '</label>' : '')
    + '<button id="ht-f-save" class="savebtn" style="width:auto;padding:10px 22px" onclick="daHtPlanSave(&quot;' + daEsc(tank) + '&quot;)">💾 ' + (ar ? 'حفظ' : 'Save') + '</button><button onclick="window._ht.form=null;show(&quot;hatch&quot;,true)" style="padding:10px 16px;border:1px solid var(--line);background:#fff;border-radius:8px;cursor:pointer;font:inherit">' + (ar ? 'إلغاء' : 'Cancel') + '</button></div>'
    + '<div style="font-size:12px;color:var(--muted);margin-top:6px">' + (ar ? 'المقترح: ' : 'Suggested: ') + daHtD(o.suggest) + (o.done ? (ar ? ' (آخر جمعة + ' + cfg.gap + ' يوم)' : ' (last collection + ' + cfg.gap + ' days)') : (ar ? ' (البداية + ' + cfg.firstMin + ' يوم)' : ' (start + ' + cfg.firstMin + ' days)')) + '</div></div>';
  if(s.form === 'collect'){ var nx = o.next, warn = !nx || !nx.plan || !nx.apBy;
    h += '<div class="card" id="ht-form" style="margin-bottom:14px;border:2px solid var(--teal)"><div class="card-title">' + (ar ? '✅ جمعة رقم ' : '✅ Collection no. ') + (nx ? nx.no : (o.done || 0) + 1) + '</div>' + (o.status === 'change' ? '<div style="color:#c2410c;font-weight:800;margin-bottom:8px">' + daEsc(daHtW().changeNow) + '</div>' : '')
      + (warn ? '<div id="ht-noplan" style="background:#fef3c7;border-radius:8px;padding:8px 10px;font-weight:700;margin-bottom:8px">' + (ar ? '⚠️ مفيش خطة متوافق عليها — هتتسجل "بدون خطة مسبقة"' : '⚠️ No approved plan — it will be saved as "no prior plan"') + '</div>' : '')
      + '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' + daHtFld(ar ? 'التاريخ الفعلي' : 'Actual date', daHtIn('ht-f-date', f.date, 'type="date" max="' + daToday() + '" ' + on('date'), '160px')) + daHtFld(ar ? 'الساعة' : 'Time', daHtIn('ht-f-time', f.time, 'type="time" ' + on('time'), '110px'))
      + daHtFld(ar ? 'اتجمع إيه' : 'Collected', '<select id="ht-f-kind" onchange="window._ht.f.kind=this.value" style="padding:9px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:15px"><option value="">—</option>' + ['eggs', 'fry', 'both'].map(function(k){ return '<option value="' + k + '"' + (f.kind === k ? ' selected' : '') + '>' + daHtKind(k) + '</option>'; }).join('') + '</select>')
      + daHtFld(ar ? 'بيض (عدد تقديري)' : 'Eggs (estimated no.)', daHtIn('ht-f-eggs', f.eggs, 'type="number" min="0" inputmode="numeric" ' + on('eggs'), '130px'))
      + daHtFld(ar ? 'زريعة (عدد تقديري)' : 'Fry (estimated no.)', daHtIn('ht-f-fry', f.fry, 'type="number" min="0" inputmode="numeric" ' + on('fry'), '130px'))
      + daHtFld(ar ? 'اتقدّرت إزاي' : 'Estimated by', '<select id="ht-f-method" onchange="window._ht.f.method=this.value" style="padding:9px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:15px"><option value="">—</option>' + ['volume', 'weight', 'count'].map(function(k){ return '<option value="' + k + '"' + (f.method === k ? ' selected' : '') + '>' + daHtW()['m_' + k] + '</option>'; }).join('') + '</select>')
      + '</div><div style="font-weight:800;margin:10px 0 4px">' + daHtW().mTitle + (r ? ' <span style="font-weight:400;color:var(--muted)">(' + (ar ? 'في التانك ' : 'in the tank ') + r.females + ')</span>' : '') + '</div><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">'
      + daHtMom().map(function(k){ return daHtFld(daHtW()[k], daHtIn('ht-f-' + k, f[k], 'type="number" min="0" inputmode="numeric" ' + on(k), '110px')); }).join('')
      + daHtFld(ar ? 'ملاحظات' : 'Notes', daHtIn('ht-f-note', f.note, on('note'), '220px')) + '<button id="ht-f-save" class="savebtn" style="width:auto;padding:10px 22px" onclick="daHtCollectSave(&quot;' + daEsc(tank) + '&quot;)">💾 ' + (ar ? 'حفظ' : 'Save') + '</button>'
      + '<button onclick="window._ht.form=null;show(&quot;hatch&quot;,true)" style="padding:10px 16px;border:1px solid var(--line);background:#fff;border-radius:8px;cursor:pointer;font:inherit">' + (ar ? 'إلغاء' : 'Cancel') + '</button></div></div>'; }
  if(s.form === 'round') h += daHtRoundForm(tank, r);
  if(s.form === 'fix') h += daHtFixForm();
  // ── collections of the current round ──
  if(r){ var C = daHtCollects(tank, r.round, true);
    h += '<div class="card" style="margin-bottom:14px"><div class="card-title">' + (ar ? '🥚 جمعات الدورة ' : '🥚 Collections of round ') + r.round + '</div>' + (C.length ? '<div style="overflow-x:auto"><table id="ht-cols" style="border-collapse:collapse;width:100%;font-size:14px"><tr style="background:#f1f5f9">'
      + [ar ? 'رقم' : 'No.', ar ? 'مخطط' : 'Planned', ar ? 'وافق' : 'Approved by', ar ? 'يوم الموافقة' : 'Approval date', ar ? 'فعلي' : 'Actual', ar ? 'اتجمع' : 'Collected', ar ? 'الدفعات' : 'Lots', ar ? 'الحالة' : 'Status', ar ? 'ملاحظات' : 'Notes', ''].map(function(t){ return '<th style="padding:6px">' + t + '</th>'; }).join('') + '</tr>'
      + C.map(function(c){ var st = c.void ? '' : daHtCStatus(c), notes = [];
        if(c.mEggs !== undefined) notes.push('♀ ' + daHtMomTxt(c));
        if(c.noPlan) notes.push(ar ? 'بدون خطة مسبقة (اتسجل بعد الحدث)' : 'No prior plan (recorded after the event)'); if(c.note) notes.push(c.note); if(c.fixReason) notes.push((ar ? '✏️ تصحيح: ' : '✏️ Corrected: ') + c.fixReason); if(c.void) notes.push((ar ? '🚫 ملغية: ' : '🚫 Voided: ') + (c.voidReason || ''));
        return '<tr class="ht-col" data-id="' + daEsc(c.id) + '" style="border-bottom:1px solid #f1f5f9;' + (c.void ? 'text-decoration:line-through;color:var(--muted)' : '') + '"><td style="padding:6px;text-align:center;font-weight:800">' + (c.no || '') + '</td><td style="text-align:center">' + daHtD(c.plan) + '</td><td style="text-align:center">' + daEsc(c.apBy || '') + '</td><td style="text-align:center">' + (c.apAt ? daHtD(c.apAt) : '') + '</td>'
          + '<td style="text-align:center;white-space:nowrap">' + (c.actual ? daHtD(c.actual) + (c.time ? ' ' + daEsc(c.time) : '') : '') + '</td><td style="text-align:center">' + (c.kind ? daHtKind(c.kind) : '') + '</td><td style="text-align:center;white-space:nowrap">' + daHtLots(true).filter(function(l){ return l.collect === c.id; }).map(function(l){ return '<a class="ht-lotlink" href="#" onclick="window._ht.lot=&quot;' + daEsc(l.id) + '&quot;;show(&quot;hatch&quot;,true);return false" style="font-weight:800;' + (l.void ? 'text-decoration:line-through' : '') + '">' + daEsc(l.code) + '</a>'; }).join('<br>') + '</td><td style="text-align:center">' + (st ? daHtStChip(st) : '') + '</td><td style="font-size:12px;color:var(--muted)">' + daEsc(notes.join(' · ')) + '</td>'
          + '<td style="white-space:nowrap">' + (!c.void && (daHtCanManage() || daHtCanApprove()) ? '<button class="ht-fix" title="' + (ar ? 'تصحيح' : 'Correct') + '" onclick="daHtFixOpen(&quot;' + daEsc(c.id) + '&quot;)" style="border:1px solid var(--line);background:#fff;border-radius:7px;cursor:pointer;padding:4px 8px">✏️</button> <button class="ht-void" title="' + (ar ? 'إلغاء' : 'Void') + '" onclick="daHtFixOpen(&quot;' + daEsc(c.id) + '&quot;,1)" style="border:1px solid var(--line);background:#fff;border-radius:7px;cursor:pointer;padding:4px 8px">🚫</button>' : '') + '</td></tr>'; }).join('') + '</table></div>'
      : '<div style="color:var(--muted)">' + (ar ? 'لسه مفيش جمعات' : 'No collections yet') + '</div>') + '</div>'; }
  // ── rounds ──
  h += '<div class="card"><div class="card-title">' + (ar ? '🐟 سجل الأمهات (كل الدورات)' : '🐟 Broodstock record (all rounds)') + '</div>' + (R.length ? '<div style="overflow-x:auto"><table id="ht-rounds" style="border-collapse:collapse;width:100%;font-size:13px"><tr style="background:#f1f5f9">'
    + [ar ? 'دورة' : 'Round', ar ? 'دخول' : 'In', '♀', '♂', ar ? 'الأحجام g' : 'Sizes g', ar ? 'المصدر' : 'Source', ar ? 'راحة' : 'Rest', ar ? 'الفحص' : 'Check', ar ? 'نفّذ' : 'Done by', ar ? 'خروج' : 'Out', '♀', '♂', ar ? 'راحت' : 'Moved to', ar ? 'جمعات' : 'Collections', ''].map(function(t){ return '<th style="padding:5px">' + t + '</th>'; }).join('') + '</tr>'
    + R.slice().reverse().map(function(x){ var rd = x.restStart ? daHtDays(x.restStart, x.date) : null, n = daHtCollects(tank, x.round).filter(function(c){ return c.actual; }).length;
      return '<tr class="ht-round" data-id="' + daEsc(x.id) + '" style="border-bottom:1px solid #f1f5f9"><td style="padding:5px;text-align:center;font-weight:800">' + x.round + '</td><td style="text-align:center;white-space:nowrap">' + daHtD(x.date) + '</td><td style="text-align:center">' + x.females + '</td><td style="text-align:center">' + x.males + '</td><td style="text-align:center">' + daEsc((x.fSize || '—') + ' / ' + (x.mSize || '—')) + '</td>'
        + '<td>' + daEsc(x.source || '') + '</td><td style="text-align:center">' + (rd !== null ? rd + (cfg.minRest > 0 && rd < cfg.minRest ? ' ⚠️' : '') : '') + '</td><td style="text-align:center">' + (x.check === 'ok' ? '✅' : x.check === 'bad' ? '⚠️' : '') + daEsc(x.checkNote ? ' ' + x.checkNote : '') + '</td><td>' + daEsc(x.doneBy || '') + '</td>'
        + '<td style="text-align:center;white-space:nowrap">' + (x.outDate ? daHtD(x.outDate) : '') + '</td><td style="text-align:center">' + (x.outF !== undefined ? x.outF : '') + '</td><td style="text-align:center">' + (x.outM !== undefined ? x.outM : '') + '</td><td>' + daEsc(x.outTo || '') + '</td><td style="text-align:center">' + n + '</td>'
        + '<td>' + (daHtCanManage() ? '<button class="ht-rfix" title="' + (ar ? 'تصحيح' : 'Correct') + '" onclick="daHtFixOpen(&quot;' + daEsc(x.id) + '&quot;)" style="border:1px solid var(--line);background:#fff;border-radius:7px;cursor:pointer;padding:4px 8px">✏️</button>' : '') + (x.fixReason ? '<div style="font-size:11px;color:var(--muted)">✏️ ' + daEsc(x.fixReason) + '</div>' : '') + '</td></tr>'; }).join('') + '</table></div>'
    : '<div style="color:var(--muted)">' + (ar ? 'لسه مفيش دورات' : 'No rounds yet') + '</div>') + '</div>';
  return h;
}
function daHtLotsHtml(){
  var ar = isAr, s = daHtState(), W = daHtW(), all = s.lotAll, L = daHtLots(true).filter(function(l){ return all || (!l.void && daHtLotNext(l)); });
  var th = function(t){ return '<th style="padding:7px 6px;white-space:nowrap">' + t + '</th>'; };
  var h = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px"><div class="card-title" style="margin:0">' + (ar ? '🥚 الدفعات' : '🥚 Lots') + '</div>'
    + '<label style="font-weight:700"><input type="checkbox" id="ht-lotall" ' + (all ? 'checked' : '') + ' onchange="window._ht.lotAll=this.checked;show(&quot;hatch&quot;,true)"/> ' + (ar ? 'كل الدفعات (مش الشغالة بس)' : 'All lots (not only open)') + '</label></div>' + daHtNDOpenBtn();
  if(!L.length) return h + '<div style="color:var(--muted);text-align:center;padding:16px">' + W.noLots + '</div></div>';
  h += '<div style="overflow-x:auto"><table id="ht-lots" style="border-collapse:collapse;width:100%;font-size:13px"><tr style="background:#f1f5f9">'
    + [ar ? 'الدفعة' : 'Lot', ar ? 'النوع' : 'Kind', ar ? 'اتجمعت' : 'Collected', ar ? 'الكمية' : 'Quantity', ar ? 'الجار' : 'Jar', ar ? 'الهابا' : 'Hapa', ar ? 'التحضين' : 'Nursing', ar ? 'راحت' : 'Moved to', ar ? 'دلوقتي' : 'Now', ar ? 'نافق' : 'Dead', ar ? 'المرحلة الجاية' : 'Next', ''].map(th).join('') + '</tr>';
  L.forEach(function(l){ var St = daHtLotSt(l), n = daHtLotNow(l, St), G = daHtLotGaps(l, St), mv = St.move;
    h += '<tr class="ht-lot" data-id="' + daEsc(l.id) + '" onclick="window._ht.lot=this.dataset.id;window._ht.form=null;show(&quot;hatch&quot;,true)" style="cursor:pointer;border-bottom:1px solid #f1f5f9;' + (l.void ? 'text-decoration:line-through;color:var(--muted)' : '') + '">'
      + '<td style="padding:6px;font-weight:900;white-space:nowrap">' + daEsc(l.code) + '</td><td style="text-align:center">' + daHtKind(l.kind) + '</td><td style="text-align:center;white-space:nowrap">' + daHtDT(daHtLotStart(l)) + '</td><td style="text-align:center;white-space:nowrap">' + daHtQ(l.qty, l.qtyCnt) + '</td>'
      + '<td style="text-align:center;white-space:nowrap">' + (l.kind !== 'eggs' ? '—' : St.jarIn ? daHtDur(St.jarIn.at, St.jarOut ? St.jarOut.at : daHtNow()) + (St.jarOut ? '' : ' ⏳') : '') + '</td>'
      + '<td style="text-align:center;white-space:nowrap">' + (St.netIn ? daHtDur(St.netIn.at, St.netOut ? St.netOut.at : daHtNow()) + (St.netOut ? '' : ' ⏳') : '') + '</td>'
      + '<td style="text-align:center;white-space:nowrap">' + (St.nurseIn ? daHtDur(St.nurseIn.at, St.nurseOut ? St.nurseOut.at : daHtNow()) + (St.nurseOut ? '' : ' ⏳') : St.move && St.netOut ? '—' : '') + '</td>'
      + '<td style="text-align:center;white-space:nowrap">' + (mv ? daEsc(mv.unitTo) + (mv.code ? '<div style="font-size:11px;color:var(--muted)">' + daEsc(mv.code) + '</div>' : '') : '') + '</td>'
      + '<td style="text-align:center;white-space:nowrap">' + (+n.q).toLocaleString('en-US') + '</td><td style="text-align:center">' + (n.dead || '') + '</td>'
      + '<td style="text-align:center;white-space:nowrap">' + (l.void ? '🚫' : n.next ? daHtNextLbl(n.next) : '✅') + '</td><td>' + (G.length ? '<span title="' + daEsc(ar ? 'فرق مش متسجل' : 'Unrecorded loss') + '">⚠️</span>' : '') + '</td></tr>'; });
  return h + '</table></div><div style="font-size:12px;color:var(--muted);margin-top:8px">' + (ar ? 'كل الكميات تقديرية لحد ما تتعلّم "معدود". ⚠️ = فرق بين مرحلتين محدش سجّله كنافق. ⏳ = لسه جوه.' : 'Every quantity is an estimate until marked "counted". ⚠️ = a loss between two stages nobody recorded as dead. ⏳ = still in.') + '</div></div>';
}
function daHtLotHtml(id){
  var ar = isAr, s = daHtState(), W = daHtW(), l = daHtLots(true).filter(function(x){ return x.id === id; })[0];
  if(!l) return '<div class="card">' + (ar ? 'الدفعة مش موجودة' : 'Lot not found') + '</div>';
  var St = daHtLotSt(l), Sv = daHtLotSt(l, true), n = daHtLotNow(l, St), G = daHtLotGaps(l, St), col = getTX().filter(function(x){ return x.id === l.collect; })[0] || {}, canFix = !l.void && (daHtCanManage() || daHtCanApprove());
  var btn = function(cls, t, js){ return '<button class="' + cls + '" onclick="' + js + '" style="border:1px solid var(--line);background:#fff;border-radius:7px;cursor:pointer;padding:4px 8px">' + t + '</button>'; };
  var h = '<div class="card" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><div style="font-size:22px;font-weight:900" id="ht-lot-code">' + daEsc(l.code) + (l.void ? ' 🚫' : '') + '</div>'
    + '<div style="color:var(--muted)">' + daHtKind(l.kind) + ' · ' + (ar ? 'تانك ' : 'tank ') + '<a href="#" onclick="window._ht.lot=null;window._ht.tab=&quot;plan&quot;;window._ht.tank=&quot;' + daEsc(l.tank) + '&quot;;show(&quot;hatch&quot;,true);return false"><b>' + daEsc(l.tank) + '</b></a> · ' + (ar ? 'دورة ' : 'round ') + l.round + (col.no ? ' · ' + (ar ? 'جمعة رقم ' : 'collection no. ') + col.no : '') + (col.noPlan ? ' · <span style="color:#b45309">' + (ar ? 'بدون خطة مسبقة' : 'no prior plan') + '</span>' : '') + '</div></div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap">' + (!l.void && n.next && daHtCanInput() ? '<button id="ht-lot-next" onclick="window._htw={step:&quot;lot&quot;,lot:&quot;' + daEsc(l.id) + '&quot;,f:daHtWStageInit(&quot;' + daEsc(l.id) + '&quot;)};show(&quot;hatch-w&quot;)" style="padding:9px 16px;border-radius:10px;border:2px solid var(--teal);background:#fff;color:var(--teal);font:inherit;font-weight:800;cursor:pointer">➡️ ' + daHtNextLbl(n.next) + '</button>' : '')
    + '<button id="ht-lot-back" onclick="window._ht.lot=null;window._ht.form=null;show(&quot;hatch&quot;,true)" style="padding:9px 16px;border-radius:10px;border:2px solid var(--line);background:#fff;font:inherit;font-weight:800;cursor:pointer">' + (ar ? '→ رجوع' : '← Back') + '</button></div></div>'
    + (l.void ? '<div style="margin-top:8px;color:#b91c1c;font-weight:700">🚫 ' + daEsc(l.voidReason || '') + '</div>' : '')
    + (G.length ? '<div id="ht-gaps" style="margin-top:8px;background:#fef3c7;border-radius:8px;padding:8px 10px;font-weight:700">⚠️ ' + (ar ? 'فرق مش متسجل كنافق: ' : 'Loss not recorded as dead: ') + G.map(function(g){ return W['s_' + g.stage] + ' ' + g.n.toLocaleString('en-US'); }).join(' · ') + '</div>' : '') + '</div>';
  if(s.form === 'fix') h += daHtFixForm();
  var th = function(t){ return '<th style="padding:7px 6px;white-space:nowrap">' + t + '</th>'; };
  h += '<div class="card"><div class="card-title">' + (ar ? '🔗 السلسلة' : '🔗 The chain') + (St.move ? ' · ' + (ar ? 'من الجمع للنقل: ' : 'collection to move: ') + daHtDur(daHtLotStart(l), St.move.at) : '') + '</div><div style="overflow-x:auto"><table id="ht-chain" style="border-collapse:collapse;width:100%;font-size:14px"><tr style="background:#f1f5f9">'
    + [ar ? 'المرحلة' : 'Stage', ar ? 'إمتى' : 'When', ar ? 'المدة' : 'Duration', ar ? 'الكمية' : 'Quantity', ar ? 'نافق' : 'Dead', ar ? 'تفاصيل' : 'Details', ar ? 'مين' : 'By', ''].map(th).join('') + '</tr>'
    + '<tr class="ht-stg" data-stage="col" style="border-bottom:1px solid #f1f5f9"><td style="padding:7px 6px;font-weight:800">' + W.s_col + '</td><td style="text-align:center;white-space:nowrap">' + daHtDT(daHtLotStart(l)) + '</td><td></td><td style="text-align:center;white-space:nowrap">' + daHtQ(l.qty, l.qtyCnt) + '</td><td></td>'
    + '<td style="font-size:12px">' + (l.method ? W['m_' + l.method] : '') + (l.note ? ' · ' + daEsc(l.note) : '') + (l.fixReason ? ' · ✏️ ' + daEsc(l.fixReason) : '') + '</td><td style="font-size:12px">' + daEsc(col.doneBy || l.byName || '') + '</td><td style="white-space:nowrap">' + (canFix ? btn('ht-sfix', '✏️', 'daHtFixOpen(&quot;' + daEsc(l.id) + '&quot;)') + ' ' + btn('ht-svoid', '🚫', 'daHtFixOpen(&quot;' + daEsc(l.id) + '&quot;,1)') : '') + '</td></tr>';
  var S = daHtLotSteps(l, St);
  S.forEach(function(k){ var x = St[k], vd = Object.keys(Sv).map(function(z){ return Sv[z]; }).filter(function(y){ return y.stage === k && y.void; }), i = S.indexOf(k);
    var dur = x && /Out$/.test(k) && St[S[i - 1]] ? daHtDur(St[S[i - 1]].at, x.at) : !x && /Out$/.test(k) && St[S[i - 1]] ? daHtDur(St[S[i - 1]].at, daHtNow()) + ' ⏳' : '', det = [];
    if(!x && k.indexOf('nurse') === 0 && n.next === 'nurseIn') det.push('<span style="color:var(--muted)">' + (ar ? 'اختياري — ممكن يتنقل من الهابا على طول' : 'optional — may move straight from the hapa') + '</span>');
    if(x){ if(x.place) det.push((W['place_' + (DA_HT_STG[k].place || '')] || '') + ' ' + daEsc(x.place)); if(x.why) det.push(daEsc(x.why));
      if(k === 'move'){ det.push('→ <b>' + daEsc(x.unitTo) + '</b>' + (x.farmTo ? ' (' + daEsc(x.farmTo) + ')' : '')); if(x.size !== '' && x.size !== undefined) det.push(x.size + ' ' + (x.sizeU || 'g'));
        det.push(x.code ? 'AquaManager: <b class="ht-code">' + daEsc(x.code) + '</b>' : (daHtCanInput() || daHtCanManage()) && !l.void ? '<span style="white-space:nowrap"><input id="ht-code-in" placeholder="AquaManager" value="' + daEsc((s.f || {}).code || '') + '" oninput="window._ht.f.code=this.value" style="padding:4px 6px;border:1px solid var(--line);border-radius:6px;width:150px"/> <button id="ht-code-save" onclick="daHtCodeSave(&quot;' + daEsc(x.id) + '&quot;)" style="padding:4px 8px;border:1px solid var(--teal);color:var(--teal);background:#fff;border-radius:6px;cursor:pointer">💾</button></span>' : 'AquaManager: —'); }
      if(x.note) det.push(daEsc(x.note)); if(x.fixReason) det.push('✏️ ' + daEsc(x.fixReason)); }
    h += '<tr class="ht-stg" data-stage="' + k + '" style="border-bottom:1px solid #f1f5f9;' + (x ? '' : 'color:var(--muted)') + '"><td style="padding:7px 6px;font-weight:800;white-space:nowrap">' + W['s_' + k] + '</td><td style="text-align:center;white-space:nowrap">' + (x ? daHtDT(x.at) : '—') + '</td><td style="text-align:center;white-space:nowrap" class="ht-dur">' + dur + '</td>'
      + '<td style="text-align:center;white-space:nowrap">' + (x ? daHtQ(x.q, x.qCnt) : '') + '</td><td style="text-align:center">' + (x && x.dead ? x.dead : '') + '</td><td style="font-size:12px">' + det.join(' · ') + (vd.length ? '<div style="text-decoration:line-through;color:var(--muted)">🚫 ' + vd.map(function(v){ return daHtDT(v.at) + ' ' + (+v.q || 0) + ' — ' + daEsc(v.voidReason || ''); }).join('<br>') + '</div>' : '') + '</td>'
      + '<td style="font-size:12px">' + (x ? daEsc(x.byName || '') : '') + '</td><td style="white-space:nowrap">' + (x && canFix ? btn('ht-sfix', '✏️', 'daHtFixOpen(&quot;' + daEsc(x.id) + '&quot;)') + ' ' + btn('ht-svoid', '🚫', 'daHtFixOpen(&quot;' + daEsc(x.id) + '&quot;,1)') : '') + '</td></tr>'; });
  return h + '</table></div></div>' + daHtNDLotHtml(l, St);
}
function daHtRoundForm(tank, r){
  var ar = isAr, f = daHtState().f, on = function(k){ return 'oninput="window._ht.f.' + k + '=this.value"'; }, rest = daHtRest().map(function(t){ return t.name; });
  var opts = function(list, cur){ return '<option value="">—</option>' + list.map(function(x){ return '<option' + (cur === x ? ' selected' : '') + '>' + daEsc(x) + '</option>'; }).join(''); };
  var srcL = rest.concat([ar ? 'تخزين أولي' : 'Initial stocking', ar ? 'تاني' : 'Other']), toL = rest.concat([ar ? 'اتباعت' : 'Sold', ar ? 'تاني' : 'Other']);
  var sel = function(id, k, list){ return '<select id="' + id + '" onchange="window._ht.f.' + k + '=this.value" style="padding:9px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:15px">' + opts(list, f[k]) + '</select>'; };
  return '<div class="card" id="ht-form" style="margin-bottom:14px;border:2px solid var(--teal)"><div class="card-title">' + (r ? (ar ? '🔄 تغيير الأمهات — دورة ' : '🔄 Change broodstock — round ') + (r.round + 1) : (ar ? '🐟 تخزين التانك — دورة جديدة' : '🐟 Stock the tank — new round')) + '</div>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px">' + daHtFld(ar ? 'اليوم' : 'Date', daHtIn('ht-f-date', f.date, 'type="date" max="' + daToday() + '" ' + on('date'), '160px')) + daHtFld(ar ? 'نفّذ' : 'Done by', daHtIn('ht-f-by', f.doneBy, on('doneBy'), '160px')) + '</div>'
    + (r ? '<div style="font-weight:800;margin:6px 0">' + (ar ? 'الأمهات القديمة (خارجة)' : 'Old broodstock (out)') + '</div><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px">'
      + daHtFld(ar ? 'إناث خارجة' : 'Females out', daHtIn('ht-f-outF', f.outF, 'type="number" min="0" inputmode="numeric" placeholder="' + r.females + '" ' + on('outF'), '100px')) + daHtFld(ar ? 'ذكور خارجة' : 'Males out', daHtIn('ht-f-outM', f.outM, 'type="number" min="0" inputmode="numeric" placeholder="' + r.males + '" ' + on('outM'), '100px'))
      + daHtFld(ar ? 'راحت فين' : 'Moved to', sel('ht-f-outTo', 'outTo', toL)) + daHtFld(ar ? 'ملاحظة' : 'Note', daHtIn('ht-f-outNote', f.outNote, on('outNote'), '200px')) + '</div>' : '')
    + '<div style="font-weight:800;margin:6px 0">' + (ar ? 'الأمهات الجديدة (داخلة)' : 'New broodstock (in)') + '</div><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">'
    + daHtFld(ar ? 'إناث' : 'Females', daHtIn('ht-f-females', f.females, 'type="number" min="1" inputmode="numeric" ' + on('females'), '90px')) + daHtFld(ar ? 'ذكور' : 'Males', daHtIn('ht-f-males', f.males, 'type="number" min="0" inputmode="numeric" ' + on('males'), '90px'))
    + daHtFld(ar ? 'حجم الإناث g' : 'Female size g', daHtIn('ht-f-fSize', f.fSize, 'placeholder="250-400" ' + on('fSize'), '110px')) + daHtFld(ar ? 'حجم الذكور g' : 'Male size g', daHtIn('ht-f-mSize', f.mSize, 'placeholder="350-450" ' + on('mSize'), '110px'))
    + daHtFld(ar ? 'المصدر' : 'Source', sel('ht-f-source', 'source', srcL)) + daHtFld(ar ? 'بدأت راحتها يوم' : 'Rest started', daHtIn('ht-f-rest', f.restStart, 'type="date" ' + on('restStart'), '160px'))
    + daHtFld(ar ? 'فحص الحالة' : 'Condition check', '<select id="ht-f-check" onchange="window._ht.f.check=this.value" style="padding:9px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:15px"><option value="ok"' + (f.check === 'ok' ? ' selected' : '') + '>✅ ' + (ar ? 'سليمة' : 'Good') + '</option><option value="bad"' + (f.check === 'bad' ? ' selected' : '') + '>⚠️ ' + (ar ? 'فيها ملاحظة' : 'Issue') + '</option></select>')
    + daHtFld(ar ? 'ملاحظة الفحص' : 'Check note', daHtIn('ht-f-checkNote', f.checkNote, on('checkNote'), '200px')) + '</div>'
    + '<div style="display:flex;gap:8px;margin-top:12px"><button id="ht-f-save" class="savebtn" style="width:auto;padding:10px 22px" onclick="daHtRoundSave(&quot;' + daEsc(tank) + '&quot;)">💾 ' + (ar ? 'حفظ' : 'Save') + '</button><button onclick="window._ht.form=null;show(&quot;hatch&quot;,true)" style="padding:10px 16px;border:1px solid var(--line);background:#fff;border-radius:8px;cursor:pointer;font:inherit">' + (ar ? 'إلغاء' : 'Cancel') + '</button></div></div>';
}
var DA_HT_FIXF = {hatch_collect:['plan', 'actual', 'time', 'kind', 'mEggs', 'mFry', 'mWhite', 'mEmpty', 'note'], hatch_round:['date', 'females', 'males', 'fSize', 'mSize', 'source', 'restStart', 'check', 'checkNote', 'doneBy', 'outDate', 'outF', 'outM', 'outTo', 'outNote'],
  hatch_lot:['qty', 'qtyCnt', 'method', 'note'], hatch_stage:['at', 'q', 'qCnt', 'dead', 'why', 'place', 'unitTo', 'size', 'sizeU', 'code', 'note']};
var DA_HT_FIXNUM = {mEggs:'i', mFry:'i', mWhite:'i', mEmpty:'i', females:'i', males:'i', outF:'i', outM:'i', qty:'n', q:'n', dead:'n', size:'n'}, DA_HT_FIXBOOL = {qtyCnt:1, qCnt:1};
function daHtFixFields(t){ var F = DA_HT_FIXF[t.type] || []; if(t.type !== 'hatch_stage') return F;
  return F.filter(function(k){ if(['dead', 'why'].indexOf(k) >= 0) return !DA_HT_STG[t.stage].isIn; if(k === 'place') return !!DA_HT_STG[t.stage].place; if(['unitTo', 'size', 'sizeU', 'code'].indexOf(k) >= 0) return t.stage === 'move'; return true; }); }
function daHtFixOpen(id, isVoid){ var s = daHtState(), t = getTX().filter(function(x){ return x.id === id; })[0]; if(!t) return;
  if(isVoid && t.type === 'hatch_stage'){ var l = getTX().filter(function(x){ return x.id === t.lot; })[0], S = l ? daHtLotSteps(l) : [], St = l ? daHtLotSt(l) : {};
    if(S.slice(S.indexOf(t.stage) + 1).some(function(k){ return St[k]; })){ toast(isAr ? '⚠️ الغي المرحلة اللي بعدها الأول' : '⚠️ Void the later stage first'); return; } }
  if(t.type === 'hatch_lot' || t.type === 'hatch_stage'){ s.lot = t.type === 'hatch_lot' ? t.id : t.lot; } else { s.lot = null; s.tank = t.tank; if(s.tab === 'lots') s.tab = 'plan'; }
  s.form = 'fix'; s.fixId = id; s.fixVoid = !!isVoid; s.f = {reason:''}; daHtFixFields(t).forEach(function(k){ s.f[k] = t[k] === undefined ? '' : DA_HT_FIXBOOL[k] ? String(!!t[k]) : t[k]; }); show('hatch', true); }
function daHtFixForm(){
  var ar = isAr, s = daHtState(), f = s.f, t = getTX().filter(function(x){ return x.id === s.fixId; })[0]; if(!t) return ''; var W = daHtW();
  var L = {plan:ar ? 'مخطط' : 'Planned', actual:ar ? 'فعلي' : 'Actual', time:ar ? 'الساعة' : 'Time', kind:ar ? 'اتجمع (eggs/fry/both)' : 'Collected (eggs/fry/both)', note:ar ? 'ملاحظات' : 'Notes', date:ar ? 'دخول' : 'In', females:'♀', males:'♂', fSize:ar ? 'حجم ♀' : '♀ size', mSize:ar ? 'حجم ♂' : '♂ size', source:ar ? 'المصدر' : 'Source', restStart:ar ? 'بداية الراحة' : 'Rest start', check:ar ? 'الفحص (ok/bad)' : 'Check (ok/bad)', checkNote:ar ? 'ملاحظة الفحص' : 'Check note', doneBy:ar ? 'نفّذ' : 'Done by', outDate:ar ? 'خروج' : 'Out', outF:ar ? '♀ خارجة' : '♀ out', outM:ar ? '♂ خارجة' : '♂ out', outTo:ar ? 'راحت' : 'Moved to', outNote:ar ? 'ملاحظة الخروج' : 'Out note',
    qty:ar ? 'الكمية' : 'Quantity', q:ar ? 'الكمية' : 'Quantity', qtyCnt:ar ? 'تقديري / معدود' : 'Estimate / counted', qCnt:ar ? 'تقديري / معدود' : 'Estimate / counted', method:W.method, at:ar ? 'اليوم والساعة' : 'Day and time', dead:W.dead, why:W.why, place:ar ? 'المكان' : 'Place', unitTo:W.unit, size:W.size, sizeU:'g / mm', code:W.code};
  var dates = {plan:1, actual:1, date:1, restStart:1, outDate:1}, sty = 'padding:9px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:15px';
  var sel = function(k, opts){ return '<select id="ht-x-' + k + '" onchange="window._ht.f.' + k + '=this.value" style="' + sty + '">' + opts.map(function(o){ return '<option value="' + daEsc(o[0]) + '"' + (String(f[k]) === String(o[0]) ? ' selected' : '') + '>' + daEsc(o[1]) + '</option>'; }).join('') + '</select>'; };
  var inp = function(k){ if(DA_HT_FIXBOOL[k]) return sel(k, [['false', W.est], ['true', W.cnt]]); if(k === 'method') return sel(k, [['', '—'], ['volume', W.m_volume], ['weight', W.m_weight], ['count', W.m_count]]);
    if(k === 'sizeU') return sel(k, [['g', 'g'], ['mm', 'mm']]); if(k === 'unitTo') return sel(k, daHtDest().map(function(u){ return [u.unit, u.unit]; }));
    if(k === 'at') return daHtIn('ht-x-at', f.at, 'type="datetime-local" oninput="window._ht.f.at=this.value"', '210px');
    return daHtIn('ht-x-' + k, f[k], (dates[k] ? 'type="date" ' : DA_HT_FIXNUM[k] ? 'type="number" min="0" ' : '') + 'oninput="window._ht.f.' + k + '=this.value"', dates[k] ? '160px' : '120px'); };
  return '<div class="card" id="ht-form" style="margin-bottom:14px;border:2px solid #f59e0b"><div class="card-title">' + (s.fixVoid ? (ar ? '🚫 إلغاء السجل (مش بيتمسح — بيفضل ظاهر ومشطوب)' : '🚫 Void the record (not deleted — stays visible, struck through)') : (ar ? '✏️ تصحيح — السبب لازم' : '✏️ Correction — a reason is required')) + '</div>'
    + (s.fixVoid ? '' : '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">' + daHtFixFields(t).map(function(k){ return daHtFld(L[k] || k, inp(k)); }).join('') + '</div>')
    + daHtFld(ar ? 'السبب' : 'Reason', daHtIn('ht-x-reason', f.reason, 'oninput="window._ht.f.reason=this.value"', '320px'))
    + '<div style="display:flex;gap:8px;margin-top:12px"><button id="ht-x-save" class="savebtn" style="width:auto;padding:10px 22px" onclick="daHtFixSave()">💾 ' + (ar ? 'حفظ' : 'Save') + '</button><button onclick="window._ht.form=null;show(&quot;hatch&quot;,true)" style="padding:10px 16px;border:1px solid var(--line);background:#fff;border-radius:8px;cursor:pointer;font:inherit">' + (ar ? 'إلغاء' : 'Cancel') + '</button></div></div>';
}
function daHtLotCheckWith(l, stageOver){   // the lot's hard problems if a change were applied (a copy — nothing saved)
  var St = daHtLotSt(l); if(stageOver){ if(stageOver.void) delete St[stageOver.stage]; else St[stageOver.stage] = stageOver; } return daHtLotProblems(l, St); }
function daHtFixSave(){
  var ar = isAr, s = daHtState(), f = s.f, t = getTX().filter(function(x){ return x.id === s.fixId; })[0]; if(!t) return;
  if(!String(f.reason || '').trim()){ toast(ar ? '⚠️ اكتب سبب التصحيح' : '⚠️ Write the reason'); return; }
  var ch = {}, reason = String(f.reason).trim(), after = [];
  if(s.fixVoid){ ch = {void:true, voidReason:reason, voidBy:(getSession() || {}).name || ''};
    if(t.type === 'hatch_collect') daHtLots().filter(function(l){ return l.collect === t.id; }).forEach(function(l){ after.push([l.id, {void:true, voidReason:reason, voidBy:ch.voidBy}]); }); }
  else { daHtFixFields(t).forEach(function(k){ var v = f[k]; if(DA_HT_FIXNUM[k] && String(v).trim() !== '') v = DA_HT_FIXNUM[k] === 'i' ? parseInt(v) || 0 : +v; if(DA_HT_FIXBOOL[k]) v = String(v) === 'true';
      if(String(v) !== String(t[k] === undefined ? (DA_HT_FIXBOOL[k] ? false : '') : t[k])) ch[k] = v; });
    if(!Object.keys(ch).length){ toast(ar ? 'مفيش حاجة اتغيرت' : 'Nothing changed'); return; }
    if(t.type === 'hatch_collect'){ if(ch.actual !== undefined) ch.date = ch.actual || t.plan || ''; if(ch.plan !== undefined && !t.actual) ch.date = ch.plan; if(ch.kind !== undefined && ch.kind && !DA_HT_KIND[ch.kind]){ toast('⚠️ eggs / fry / both'); return; }
      var a = ch.actual !== undefined ? ch.actual : t.actual; if(a && a > daToday()){ toast(daHtW().future); return; }
      if(ch.actual !== undefined || ch.time !== undefined){ var bad = '';   // the lots start at the collection: move them too, if their stages still fit
        daHtLots().filter(function(l){ return l.collect === t.id; }).forEach(function(l){ var c = Object.assign({}, l, {date:a, time:ch.time !== undefined ? ch.time : t.time}), P = daHtLotProblems(c, daHtLotSt(l)); if(P.length && !bad) bad = l.code + ': ' + P[0]; after.push([l.id, {date:c.date, time:c.time}]); });
        if(bad){ toast(bad); return; } } }
    if(t.type === 'hatch_round' && ch.date && ch.date > daToday()){ toast(daHtW().future); return; }
    if(t.type === 'hatch_lot'){ var P1 = daHtLotProblems(Object.assign({}, t, ch)); if(P1.length){ toast(P1[0]); return; } }
    if(t.type === 'hatch_stage'){ if(ch.at !== undefined) ch.date = String(ch.at).slice(0, 10); if(ch.unitTo !== undefined){ var u = daHtDest().filter(function(x){ return x.unit === ch.unitTo; })[0]; ch.farmTo = u ? u.farm : ''; }
      var lot = getTX().filter(function(x){ return x.id === t.lot; })[0]; if(lot){ var P2 = daHtLotCheckWith(lot, Object.assign({}, t, ch)); if(P2.length){ toast(P2[0]); return; } } } }
  daHtFix(t.id, ch, reason); after.forEach(function(x){ daHtFix(x[0], x[1], reason); });
  s.form = null; s.f = {}; toast(ar ? '✅ اتسجل التصحيح' : '✅ Correction saved'); show('hatch', true);
}
function daHtCodeSave(id){   // the AquaManager batch code is written after the move, once the batch exists there: filling an EMPTY code is an entry, changing one is a correction (✏️)
  var t = getTX().filter(function(x){ return x.id === id; })[0], v = String((daHtState().f || {}).code || '').trim(); if(!t || t.code || !v) return;
  updateTX(id, {code:v, codeBy:(getSession() || {}).name || '', codeAt:new Date().toISOString()}); _dataVer++; daHtState().f = {}; toast(isAr ? '✅ اتسجل الكود' : '✅ Code saved'); show('hatch', true); }
function daHtPlanSave(tank){
  var ar = isAr, s = daHtState(), f = s.f, r = daHtCur(tank); if(!r) return;
  if(!f.plan){ toast(ar ? '⚠️ اختار الميعاد' : '⚠️ Choose the date'); return; } if(f.plan < r.date){ toast(daHtW().beforeStart); return; }
  var C = daHtCollects(tank, r.round), next = C.filter(function(c){ return !c.actual; })[0], me = (getSession() || {}).name || (currentUser && currentUser.email) || '';
  var ap = f.ap && daHtCanApprove() ? {apBy:me, apAt:daToday()} : {};
  if(next) updateTX(next.id, Object.assign({plan:f.plan, date:f.plan, planBy:me, planAt:daToday()}, ap));
  else addTX(Object.assign({id:'hc-' + daHtIdPart(tank) + '-' + r.round + '-' + daHtUid(), type:'hatch_collect', unit:'', farm:daHtCfg().site, tank:tank, round:r.round, no:C.length + 1, plan:f.plan, date:f.plan, planBy:me, planAt:daToday(), status:'ok', _skipValidation:true}, ap));
  _dataVer++; s.form = null; s.f = {}; toast(ar ? '✅ اتحفظت الخطة' : '✅ Plan saved'); show('hatch', true);
}
function daHtApprove(id){ if(!daHtCanApprove()) return; var me = (getSession() || {}).name || (currentUser && currentUser.email) || '';
  updateTX(id, {apBy:me, apAt:daToday()}); _dataVer++; toast(isAr ? '✅ اتوافق على الخطة' : '✅ Plan approved'); show(currentView, true); }
function daHtCollectSave(tank){
  var ar = isAr, s = daHtState(), f = s.f, msg = daHtCheckCollect(tank, f); if(msg){ toast(msg); return; }
  if(daHtTank(tank).status === 'change' && !confirm(daHtW().over)) return;
  daHtSaveCollect(tank, f); _dataVer++; s.form = null; s.f = {}; toast(ar ? '✅ اتسجلت الجمعة' : '✅ Collection saved'); show('hatch', true);
}
// ── stock several empty tanks on one page (owner 2026-12-08: "not one tank at a time") ──
function daHtBulkState(){ var s = daHtState(); if(!s.bulk) s.bulk = {all:{date:daToday(), check:'ok'}, rows:{}, on:{}}; return s.bulk; }
function daHtBulkRow(tank){ var b = daHtBulkState(), r = b.rows[tank] || {}, f = {}; ['date', 'females', 'males', 'fSize', 'mSize', 'source', 'restStart', 'check', 'doneBy', 'note'].forEach(function(k){ var v = r[k]; f[k] = v === undefined || String(v).trim() === '' ? (b.all[k] === undefined ? '' : b.all[k]) : v; }); return f; }   // an empty cell = the "all tanks" row
function daHtBulkHtml(){
  var ar = isAr, b = daHtBulkState(), E = daHtMate().filter(function(t){ return !daHtCur(t.name); }).map(function(t){ return t.name; }), inp = 'padding:6px 7px;border:1.5px solid var(--line);border-radius:7px;font:inherit;font-size:14px';
  var src = daHtRest().map(function(t){ return t.name; }).concat([ar ? 'تخزين أولي' : 'Initial stocking', ar ? 'تاني' : 'Other']);
  var cell = function(tank, k, type, w){ var all = tank === null, v = all ? b.all[k] : (b.rows[tank] || {})[k], ph = all ? '' : b.all[k];
    var js = all ? 'window._ht.bulk.all.' + k + '=this.value' : '(window._ht.bulk.rows[&quot;' + daEsc(tank) + '&quot;]=window._ht.bulk.rows[&quot;' + daEsc(tank) + '&quot;]||{}).' + k + '=this.value';
    if(k === 'source') return '<select class="ht-b-' + k + '" onchange="' + js + '" style="' + inp + '"><option value="">' + (all ? '—' : ph ? '(' + daEsc(ph) + ')' : '—') + '</option>' + src.map(function(x){ return '<option' + (v === x ? ' selected' : '') + '>' + daEsc(x) + '</option>'; }).join('') + '</select>';
    if(k === 'check') return '<select class="ht-b-' + k + '" onchange="' + js + '" style="' + inp + '">' + (all ? '' : '<option value="">(' + (b.all.check === 'bad' ? '⚠️' : '✅') + ')</option>') + '<option value="ok"' + (v === 'ok' ? ' selected' : '') + '>✅ ' + (ar ? 'سليمة' : 'Good') + '</option><option value="bad"' + (v === 'bad' ? ' selected' : '') + '>⚠️ ' + (ar ? 'ملاحظة' : 'Issue') + '</option></select>';
    if(type === 'date'){ if(all) js += ';show(&quot;hatch&quot;,true)'; if(!all && (v === undefined || v === '')) v = ph; }   // a date box can't show a placeholder: it shows the "all tanks" date
    return '<input class="ht-b-' + k + '" ' + (type ? 'type="' + type + '"' + (type === 'date' ? ' max="' + daToday() + '"' : ' min="0" inputmode="numeric"') : '') + ' value="' + daEsc(v === undefined ? '' : String(v)) + '" placeholder="' + daEsc(ph === undefined ? '' : String(ph)) + '" ' + (type === 'date' ? 'onchange' : 'oninput') + '="' + js + '" style="' + inp + ';width:' + w + '"/>'; };
  var cols = function(tank){ return '<td>' + cell(tank, 'date', 'date', '140px') + '</td><td>' + cell(tank, 'females', 'number', '70px') + '</td><td>' + cell(tank, 'males', 'number', '70px') + '</td><td>' + cell(tank, 'fSize', '', '80px') + '</td><td>' + cell(tank, 'mSize', '', '80px') + '</td><td>' + cell(tank, 'source') + '</td><td>' + cell(tank, 'restStart', 'date', '140px') + '</td><td>' + cell(tank, 'check') + '</td><td>' + cell(tank, 'note', '', '140px') + '</td>'; };
  var th = function(t){ return '<th style="padding:6px 4px;white-space:nowrap;font-size:13px">' + t + '</th>'; }, allOn = E.length && E.every(function(t){ return b.on[t]; });
  var h = '<div class="card" id="ht-bulk" style="margin-bottom:14px;border:2px solid var(--teal)"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div class="card-title" style="margin:0">🐟 ' + (ar ? 'تخزين كذا تانك مرة واحدة' : 'Stock several tanks at once') + '</div>'
    + '<button id="ht-bulk-back" onclick="window._ht.form=null;window._ht.bulk=null;show(&quot;hatch&quot;,true)" style="padding:8px 14px;border-radius:10px;border:2px solid var(--line);background:#fff;font:inherit;font-weight:800;cursor:pointer">' + (ar ? '→ رجوع للخطة' : '← Back to the plan') + '</button></div>'
    + '<div style="font-size:13px;color:var(--muted);margin:8px 0">' + (ar ? 'اكتب في سطر "لكل التانكات" اللي متكرر (اليوم، العدد، الأحجام، المصدر…)، وفي سطر أي تانك اكتب بس اللي مختلف — الخانة الفاضية بتاخد من سطر "لكل التانكات". علّم ☑ على التانكات اللي اتخزنت ودوس حفظ. هنا التانكات الفاضية بس؛ تغيير الأمهات من كارت التانك.' : 'Type what repeats in the "all tanks" row; in a tank\'s row type only what differs — an empty cell takes the "all tanks" value. Tick ☑ the tanks stocked and save. Only empty tanks here; broodstock changes stay on the tank card.') + '</div>';
  if(!E.length) return h + '<div style="color:var(--muted);text-align:center;padding:16px">' + (ar ? 'مفيش تانكات فاضية' : 'No empty tanks') + '</div></div>';
  h += '<div style="overflow-x:auto"><table id="ht-bulk-t" style="border-collapse:collapse;width:100%"><tr style="background:#f1f5f9">' + th('<input type="checkbox" id="ht-b-allon" ' + (allOn ? 'checked' : '') + ' onchange="var v=this.checked;daHtMate().forEach(function(t){ if(!daHtCur(t.name)) window._ht.bulk.on[t.name]=v; });show(&quot;hatch&quot;,true)"/>')
    + [ar ? 'التانك' : 'Tank', ar ? 'يوم الدخول' : 'Date in', ar ? 'إناث' : 'Females', ar ? 'ذكور' : 'Males', ar ? 'حجم الإناث g' : 'Female size g', ar ? 'حجم الذكور g' : 'Male size g', ar ? 'المصدر' : 'Source', ar ? 'بدأت راحتها' : 'Rest started', ar ? 'الفحص' : 'Check', ar ? 'ملاحظة' : 'Note'].map(th).join('') + '</tr>'
    + '<tr id="ht-b-all" style="background:#ecfeff"><td></td><td style="padding:4px;font-weight:900;white-space:nowrap">' + (ar ? 'لكل التانكات' : 'All tanks') + '</td>' + cols(null) + '</tr>'
    + E.map(function(t){ return '<tr class="ht-b-row" data-tank="' + daEsc(t) + '" style="border-bottom:1px solid #f1f5f9"><td style="text-align:center"><input type="checkbox" class="ht-b-on" ' + (b.on[t] ? 'checked' : '') + ' onchange="window._ht.bulk.on[this.closest(&quot;tr&quot;).dataset.tank]=this.checked"/></td><td style="padding:4px;font-weight:900;white-space:nowrap">' + daEsc(t) + '</td>' + cols(t) + '</tr>'; }).join('')
    + '</table></div><div style="display:flex;gap:8px;align-items:center;margin-top:12px;flex-wrap:wrap">' + daHtFld(ar ? 'نفّذ' : 'Done by', '<input id="ht-b-by" value="' + daEsc(b.all.doneBy || '') + '" oninput="window._ht.bulk.all.doneBy=this.value" style="' + inp + ';width:160px"/>')
    + '<button id="ht-bulk-save" class="savebtn" style="width:auto;padding:12px 26px;margin-top:18px" onclick="daHtBulkSave()">💾 ' + (ar ? 'حفظ التانكات المعلّمة' : 'Save the ticked tanks') + '</button></div></div>';
  return h; }
function daHtBulkSave(){   // everything is checked first: one wrong row → nothing saved, that row marked
  var ar = isAr, b = daHtBulkState(), T = daHtMate().filter(function(t){ return b.on[t.name] && !daHtCur(t.name); }).map(function(t){ return t.name; });
  document.querySelectorAll('.ht-b-row').forEach(function(tr){ tr.style.background = ''; });
  if(!T.length){ toast(ar ? '⚠️ علّم ☑ على التانكات اللي اتخزنت' : '⚠️ Tick the tanks that were stocked'); return; }
  for(var i = 0; i < T.length; i++){ var msg = daHtCheckRound(T[i], daHtBulkRow(T[i])); if(msg){ var tr = document.querySelector('.ht-b-row[data-tank="' + T[i] + '"]'); if(tr){ tr.style.background = '#fee2e2'; tr.scrollIntoView({block:'center'}); } toast(T[i] + ': ' + msg + (ar ? ' — متحفظش حاجة' : ' — nothing saved')); return; } }
  T.forEach(function(t){ daHtSaveRound(t, daHtBulkRow(t)); }); _dataVer++;
  var s = daHtState(); s.form = null; s.bulk = null; toast((ar ? '✅ اتخزّن ' : '✅ Stocked ') + T.length + (ar ? ' تانك' : ' tanks')); show('hatch', true); }
// ── the collection sheet: every tank's collections (dates + quantities) on one page; plan, approve and record many at once (owner 2026-12-08) ──
function daHtCsState(){ var s = daHtState(); if(!s.cs) s.cs = {all:{date:daToday(), time:'', method:''}, rows:{}, ap:{}}; return s.cs; }
function daHtCsRow(tank){ var c = daHtCsState(), r = c.rows[tank] || {}, f = {}; ['date', 'time', 'method'].forEach(function(k){ f[k] = r[k] === undefined || r[k] === '' ? c.all[k] || '' : r[k]; });
  f.eggs = r.eggs === undefined ? '' : String(r.eggs).trim(); f.fry = r.fry === undefined ? '' : String(r.fry).trim(); f.note = r.note || ''; f.plan = r.plan;
  daHtMom().forEach(function(k){ f[k] = r[k] === undefined ? '' : String(r[k]).trim(); });
  f.kind = f.eggs !== '' && f.fry !== '' ? 'both' : f.eggs !== '' ? 'eggs' : f.fry !== '' ? 'fry' : ''; return f; }
function daHtCsLotQ(c){ var q = {eggs:0, fry:0}; daHtLots().forEach(function(l){ if(l.collect === c.id) q[l.kind] += +l.qty || 0; }); return q; }
function daHtCsHtml(){
  var ar = isAr, c = daHtCsState(), cfg = daHtCfg(), T = daHtMate().filter(function(t){ return daHtCur(t.name); }).map(function(t){ return daHtTank(t.name); }), W = daHtW();
  var inp = 'padding:6px 7px;border:1.5px solid var(--line);border-radius:7px;font:inherit;font-size:14px', canP = daHtCanPlan(), canA = daHtCanApprove(), canI = daHtCanInput() || daHtCanManage();
  var nCol = T.reduce(function(m, o){ return Math.max(m, daHtCollects(o.tank, o.round.round).filter(function(x){ return x.actual; }).length); }, cfg.collects);
  var th = function(t, x){ return '<th style="padding:6px 4px;white-space:nowrap;font-size:12px;' + (x || '') + '">' + t + '</th>'; };
  var set = function(tank, k){ return '(window._ht.cs.rows[&quot;' + daEsc(tank) + '&quot;]=window._ht.cs.rows[&quot;' + daEsc(tank) + '&quot;]||{}).' + k + '=this.value'; };
  var h = '<div class="card" id="ht-cs" style="margin-bottom:14px;border:2px solid #15803d"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div class="card-title" style="margin:0">📝 ' + (ar ? 'شيت الجمع — كل التانكات' : 'Collection sheet — all tanks') + '</div>'
    + '<button id="ht-cs-back" onclick="window._ht.form=null;window._ht.cs=null;show(&quot;hatch&quot;,true)" style="padding:8px 14px;border-radius:10px;border:2px solid var(--line);background:#fff;font:inherit;font-weight:800;cursor:pointer">' + (ar ? '→ رجوع للخطة' : '← Back to the plan') + '</button></div>'
    + '<div style="font-size:13px;color:var(--muted);margin:8px 0">' + (ar ? 'كل سطر = تانك: الجمعات اللي اتسجلت بتاريخها وكميتها، والجمعة الجاية. تقدر تكتب خطة الجمعة الجاية' + (canA ? ' وتوافق عليها' : '') + '، وتسجّل جمعة: اكتب كمية البيض و/أو الزريعة (تقديري) — اليوم والساعة والطريقة بتاخد من السطر الأخضر لو سبتها فاضية. اللي متكتبش فيه حاجة مش بيتغير. كل حاجة بتتراجع قبل الحفظ: لو فيه سطر غلط مفيش حاجة بتتحفظ.'
      : 'One row per tank: the collections recorded (date, quantity) and the next one. Write the next plan' + (canA ? ', approve it' : '') + ', or record a collection: type the eggs and / or fry (estimate) — day, time and method come from the green row when left empty. Rows left blank do not change. Everything is checked first: one wrong row → nothing saved.') + '</div>';
  if(!T.length) return h + '<div style="color:var(--muted);text-align:center;padding:16px">' + (ar ? 'مفيش تانكات متخزنة' : 'No stocked tanks') + '</div></div>';
  var meth = function(v, js, cls, ph){ return '<select class="' + cls + '" onchange="' + js + '" style="' + inp + '"><option value="">' + (ph ? '(' + daEsc(ph) + ')' : '—') + '</option>' + ['volume', 'weight', 'count'].map(function(m){ return '<option value="' + m + '"' + (v === m ? ' selected' : '') + '>' + W['m_' + m] + '</option>'; }).join('') + '</select>'; };
  h += '<div style="overflow-x:auto"><table id="ht-cs-t" style="border-collapse:collapse;width:100%;font-size:13px"><tr style="background:#f1f5f9">' + th(ar ? 'التانك' : 'Tank') + th(ar ? 'الدورة' : 'Round');
  for(var i = 1; i <= nCol; i++) h += th((ar ? 'جمعة ' : 'Collection ') + i, 'background:#dcfce7');
  h += th(ar ? 'الحالة' : 'Status') + (canP ? th(ar ? 'خطة الجمعة الجاية' : 'Next plan') : '') + (canA ? th(ar ? 'وافق' : 'Approve') : '')
    + (canI ? th(ar ? 'اتجمعت يوم' : 'Collected on', 'background:#fef9c3') + th(ar ? 'الساعة' : 'Time', 'background:#fef9c3') + th('🥚 ' + (ar ? 'بيض' : 'Eggs'), 'background:#fef9c3') + th('🐟 ' + (ar ? 'زريعة' : 'Fry'), 'background:#fef9c3') + th(ar ? 'الطريقة' : 'Method', 'background:#fef9c3') + daHtMom().map(function(k){ return th('♀ ' + W[k], 'background:#fce7f3;white-space:normal;min-width:70px'); }).join('') + th(ar ? 'ملاحظة' : 'Note', 'background:#fef9c3') : '') + '</tr>';
  if(canI) h += '<tr id="ht-cs-all" style="background:#ecfdf5"><td colspan="' + (2 + nCol + 1 + (canP ? 1 : 0) + (canA ? 1 : 0)) + '" style="padding:4px 6px;font-weight:900;text-align:end">' + (ar ? 'لكل التانكات ←' : 'All tanks →') + '</td>'
    + '<td><input class="ht-cs-date" type="date" max="' + daToday() + '" value="' + daEsc(c.all.date || '') + '" onchange="window._ht.cs.all.date=this.value;show(&quot;hatch&quot;,true)" style="' + inp + ';width:140px"/></td>'
    + '<td><input class="ht-cs-time" type="time" value="' + daEsc(c.all.time || '') + '" onchange="window._ht.cs.all.time=this.value;show(&quot;hatch&quot;,true)" style="' + inp + ';width:100px"/></td><td></td><td></td><td>' + meth(c.all.method, 'window._ht.cs.all.method=this.value;show(&quot;hatch&quot;,true)', 'ht-cs-method') + '</td><td colspan="4"></td><td></td></tr>';
  T.forEach(function(o){ var r = o.round, C = daHtCollects(o.tank, r.round), done = C.filter(function(x){ return x.actual; }), nx = o.next || {}, row = c.rows[o.tank] || {};
    h += '<tr class="ht-cs-row" data-tank="' + daEsc(o.tank) + '" style="border-bottom:1px solid #f1f5f9"><td style="padding:5px 6px;font-weight:900;white-space:nowrap">' + daEsc(o.tank) + '</td><td style="text-align:center;white-space:nowrap;font-size:12px">' + r.round + ' · ' + daHtD(r.date) + '<div style="color:var(--muted)">♀' + r.females + ' ♂' + r.males + '</div></td>';
    for(var i = 0; i < nCol; i++){ var x = done[i], q = x ? daHtCsLotQ(x) : null;
      h += '<td class="ht-cs-c" data-n="' + (i + 1) + '" style="text-align:center;white-space:nowrap;font-size:12px;background:' + (x ? '#f0fdf4' : '') + '">' + (x ? '<b>' + daHtD(x.actual) + '</b>' + (x.time ? ' ' + x.time : '') + (x.noPlan ? ' ⚠️' : '') + '<div>' + (q.eggs ? '🥚 ' + q.eggs.toLocaleString('en-US') : '') + (q.eggs && q.fry ? ' · ' : '') + (q.fry ? '🐟 ' + q.fry.toLocaleString('en-US') : '') + '</div>' + (x.mEggs !== undefined ? '<div class="ht-cs-mom" style="color:#9d174d">♀ ' + daHtMomTxt(x) + '</div>' : '')
        : i === done.length && nx.plan ? '<span style="color:var(--muted)">' + (ar ? 'خطة ' : 'plan ') + daHtD(nx.plan) + (nx.apBy ? ' ✔️' : '') + '</span>' : '') + '</td>'; }
    h += '<td style="text-align:center">' + daHtStChip(o.status) + (o.days !== null && o.status !== 'change' ? '<div style="font-size:11px;font-weight:800;color:' + (o.days < 0 ? '#b91c1c' : 'var(--muted)') + '">' + o.days + (ar ? ' يوم' : ' d') + '</div>' : '') + '</td>';
    if(canP) h += '<td>' + (o.status === 'change' ? '' : '<input class="ht-cs-plan" type="date" value="' + daEsc(row.plan !== undefined ? row.plan : nx.plan || '') + '" placeholder="' + daEsc(o.suggest || '') + '" onchange="' + set(o.tank, 'plan') + '" style="' + inp + ';width:140px"/>' + (!nx.plan ? '<div style="font-size:11px;color:var(--muted)">' + (ar ? 'مقترح ' : 'suggested ') + daHtD(o.suggest) + '</div>' : '')) + '</td>';
    if(canA) h += '<td style="text-align:center">' + (nx.plan && !nx.apBy ? '<input type="checkbox" class="ht-cs-ap" ' + (c.ap[o.tank] ? 'checked' : '') + ' onchange="window._ht.cs.ap[this.closest(&quot;tr&quot;).dataset.tank]=this.checked"/>' : nx.apBy ? '✔️' : '') + '</td>';
    if(canI){ var dv = row.date || c.all.date || '';
      h += '<td style="background:#fefce8"><input class="ht-cs-date" type="date" max="' + daToday() + '" value="' + daEsc(dv) + '" onchange="' + set(o.tank, 'date') + '" style="' + inp + ';width:140px"/></td>'
        + '<td style="background:#fefce8"><input class="ht-cs-time" type="time" value="' + daEsc(row.time || c.all.time || '') + '" onchange="' + set(o.tank, 'time') + '" style="' + inp + ';width:100px"/></td>'
        + '<td style="background:#fefce8"><input class="ht-cs-eggs" type="number" min="0" inputmode="numeric" value="' + daEsc(row.eggs || '') + '" oninput="' + set(o.tank, 'eggs') + '" style="' + inp + ';width:90px"/></td>'
        + '<td style="background:#fefce8"><input class="ht-cs-fry" type="number" min="0" inputmode="numeric" value="' + daEsc(row.fry || '') + '" oninput="' + set(o.tank, 'fry') + '" style="' + inp + ';width:90px"/></td>'
        + '<td style="background:#fefce8">' + meth(row.method, set(o.tank, 'method'), 'ht-cs-method', c.all.method ? W['m_' + c.all.method] : '') + '</td>'
        + daHtMom().map(function(k){ return '<td style="background:#fdf2f8"><input class="ht-cs-' + k + '" type="number" min="0" inputmode="numeric" value="' + daEsc(row[k] || '') + '" oninput="' + set(o.tank, k) + '" style="' + inp + ';width:64px"/></td>'; }).join('')
        + '<td style="background:#fefce8"><input class="ht-cs-note" value="' + daEsc(row.note || '') + '" oninput="' + set(o.tank, 'note') + '" style="' + inp + ';width:120px"/></td>'; }
    h += '</tr>'; });
  return h + '</table></div><div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap"><button id="ht-cs-save" class="savebtn" style="width:auto;padding:12px 26px" onclick="daHtCsSave()">💾 ' + (ar ? 'حفظ الشيت' : 'Save the sheet') + '</button>'
    + '<span style="font-size:12px;color:var(--muted)">⚠️ = ' + (ar ? 'اتسجلت من غير خطة متوافق عليها قبلها' : 'recorded without an approved plan before it') + '</span></div></div>';
}
function daHtCsSave(){   // plans, approvals, collections — all checked first; one wrong row → nothing saved
  var ar = isAr, c = daHtCsState(), W = daHtW(), canP = daHtCanPlan(), canA = daHtCanApprove(), canI = daHtCanInput() || daHtCanManage(), me = (getSession() || {}).name || (currentUser && currentUser.email) || '';
  var T = daHtMate().filter(function(t){ return daHtCur(t.name); }).map(function(t){ return t.name; }), jobs = [], over = [];
  document.querySelectorAll('.ht-cs-row').forEach(function(tr){ tr.style.background = ''; });
  var bad = function(t, msg){ var tr = document.querySelector('.ht-cs-row[data-tank="' + t + '"]'); if(tr){ tr.style.background = '#fee2e2'; tr.scrollIntoView({block:'center'}); } toast(t + ': ' + msg + (ar ? ' — متحفظش حاجة' : ' — nothing saved')); };
  for(var i = 0; i < T.length; i++){ var t = T[i], o = daHtTank(t), r = o.round, nx = o.next || {}, f = daHtCsRow(t), job = {tank:t};
    if(canP && f.plan !== undefined && f.plan !== (nx.plan || '') && o.status !== 'change'){ if(!f.plan){ bad(t, ar ? '⚠️ اختار الميعاد' : '⚠️ Choose the date'); return; } if(f.plan < r.date){ bad(t, W.beforeStart); return; } job.plan = f.plan; }
    if(canA && c.ap[t] && nx.plan && !nx.apBy) job.ap = true;
    if(canI && (f.kind || daHtMom().some(function(k){ return f[k] !== ''; }))){ var msg = daHtCheckCollect(t, f); if(msg){ bad(t, msg); return; } job.col = f; if(o.status === 'change') over.push(t); }
    if(job.plan || job.ap || job.col) jobs.push(job); }
  if(!jobs.length){ toast(ar ? '⚠️ مفيش حاجة اتكتبت' : '⚠️ Nothing was entered'); return; }
  if(over.length && !confirm(W.over + '\n' + over.join(', '))) return;
  var n = {plan:0, ap:0, col:0};
  jobs.forEach(function(j){ var r = daHtCur(j.tank), C = daHtCollects(j.tank, r.round), next = C.filter(function(x){ return !x.actual; })[0];
    if(j.plan){ if(next) updateTX(next.id, {plan:j.plan, date:j.plan, planBy:me, planAt:daToday()});
      else { addTX({id:'hc-' + daHtIdPart(j.tank) + '-' + r.round + '-' + daHtUid(), type:'hatch_collect', unit:'', farm:daHtCfg().site, tank:j.tank, round:r.round, no:C.length + 1, plan:j.plan, date:j.plan, planBy:me, planAt:daToday(), status:'ok', _skipValidation:true}); }
      _dataVer++; n.plan++; next = daHtCollects(j.tank, r.round).filter(function(x){ return !x.actual; })[0]; }
    if(j.ap && next && next.plan && !next.apBy){ updateTX(next.id, {apBy:me, apAt:daToday()}); _dataVer++; n.ap++; }
    if(j.col){ daHtSaveCollect(j.tank, j.col); _dataVer++; n.col++; } });
  var s = daHtState(); s.cs = null;
  toast('✅ ' + [n.col ? n.col + (ar ? ' جمعة' : ' collections') : '', n.plan ? n.plan + (ar ? ' خطة' : ' plans') : '', n.ap ? n.ap + (ar ? ' موافقة' : ' approvals') : ''].filter(Boolean).join(' · ')); show('hatch', true); }
function daHtRoundSave(tank){
  var s = daHtState(), f = s.f, msg = daHtCheckRound(tank, f); if(msg){ toast(msg); return; }
  daHtSaveRound(tank, f); _dataVer++; s.form = null; s.f = {}; toast(isAr ? '✅ اتسجلت الدورة' : '✅ Round saved'); show('hatch', true);
}
// ── setup ──
function daHtSetupHtml(){
  var ar = isAr, E = window._htEdit = window._htEdit || JSON.parse(JSON.stringify(daHtCfg())), inp = 'padding:9px 10px;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:15px';
  var num = function(k, label, note){ return daHtFld(label, '<input id="ht-c-' + k + '" type="number" min="0" value="' + E[k] + '" style="' + inp + ';width:90px" oninput="window._htEdit.' + k + '=+this.value||0"/>' + (note ? '<div style="font-size:11px;color:var(--muted)">' + note + '</div>' : '')); };
  var used = {}; getTX().forEach(function(t){ if(/^hatch_/.test(t.type)){ if(t.tank) used[t.tank] = 1; if(t.place) used[t.place] = 1; } });
  var a = window._htAdd = window._htAdd || {prefix:'', from:1, to:1, kind:'mate'};
  var tbl = function(id, keep){ var rows = E.tanks.map(function(t, i){ if(!keep(t)) return ''; return '<tr><td style="padding:4px"><input class="ht-tname" value="' + daEsc(t.name) + '" ' + (used[t.name] ? 'disabled title="' + (ar ? 'عليه سجلات — الاسم ثابت' : 'Has records — name fixed') + '"' : '') + ' style="' + inp + ';width:110px" oninput="window._htEdit.tanks[' + i + '].name=this.value.trim()"/></td>'
      + '<td style="padding:4px">' + daHtKindSel(t.kind, 'style="' + inp + '" onchange="window._htEdit.tanks[' + i + '].kind=this.value;show(&quot;hatch&quot;,true)"') + '</td>'
      + '<td style="padding:4px">' + (used[t.name] ? '' : '<button onclick="window._htEdit.tanks.splice(' + i + ',1);show(&quot;hatch&quot;,true)" style="border:1px solid var(--line);background:#fff;border-radius:7px;cursor:pointer;padding:4px 8px">🗑</button>') + '</td></tr>'; }).join('');
    return rows ? '<table id="' + id + '" style="border-collapse:collapse;font-size:14px;margin-bottom:10px"><tr style="background:#f1f5f9"><th style="padding:6px">' + (ar ? 'التانك' : 'Tank') + '</th><th style="padding:6px">' + (ar ? 'النوع' : 'Kind') + '</th><th></th></tr>' + rows + '</table>' : ''; };
  return '<div class="card" style="margin-bottom:14px"><div class="card-title">' + (ar ? '📍 الموقع' : '📍 Site') + '</div><div style="display:flex;gap:10px;flex-wrap:wrap">'
    + daHtFld(ar ? 'كود الموقع' : 'Site code', '<input id="ht-c-site" value="' + daEsc(E.site) + '" style="' + inp + ';width:90px" oninput="window._htEdit.site=this.value.trim()"/>') + daHtFld(ar ? 'اسم الموقع' : 'Site name', '<input id="ht-c-name" value="' + daEsc(E.siteName) + '" style="' + inp + '" oninput="window._htEdit.siteName=this.value"/>') + '</div>'
    + '<div style="font-size:12px;color:var(--muted);margin-top:6px">' + (ar ? 'الموقع بيظهر في "📍 المكان" في صلاحيات المستخدمين. تانكات المفرخ مش بتدخل شيت العلف ولا الـ FCR.' : 'The site shows in "📍 Site" of the user permissions. Hatchery tanks never enter the feed sheet or FCR.') + '</div></div>'
    + '<div class="card" style="margin-bottom:14px"><div class="card-title">' + (ar ? '🪣 تانكات المفرخ' : '🪣 Hatchery tanks') + '</div>' + tbl('ht-tanks', function(t){ return t.kind !== 'hapa'; })
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;background:#f8fafc;padding:10px;border-radius:10px">' + daHtFld(ar ? 'بادئة الاسم' : 'Name prefix', '<input id="ht-a-prefix" value="' + daEsc(a.prefix) + '" style="' + inp + ';width:80px" oninput="window._htAdd.prefix=this.value.trim()"/>')
    + daHtFld(ar ? 'من رقم' : 'From', '<input id="ht-a-from" type="number" min="0" value="' + a.from + '" style="' + inp + ';width:70px" oninput="window._htAdd.from=+this.value"/>') + daHtFld(ar ? 'لحد رقم' : 'To', '<input id="ht-a-to" type="number" min="0" value="' + a.to + '" style="' + inp + ';width:70px" oninput="window._htAdd.to=+this.value"/>')
    + daHtFld(ar ? 'النوع' : 'Kind', daHtKindSel(a.kind, 'id="ht-a-kind" style="' + inp + '" onchange="window._htAdd.kind=this.value"'))
    + '<button id="ht-a-add" onclick="daHtAddSeries()" style="' + inp + ';background:#fff;cursor:pointer;font-weight:800">➕ ' + (ar ? 'ضيف' : 'Add') + '</button></div>'
    + '<div style="font-size:12px;color:var(--muted);margin-top:6px">' + (ar ? 'مثال: بادئة "B" من 1 لحد 15 = B1 … B15. الجارات وتانكات التحضين والهابات العامل بيختار منها. تانك عليه سجلات مينفعش يتمسح أو يتغير اسمه.' : 'Example: prefix "B" from 1 to 15 = B1 … B15. The worker picks from the jars, nursing tanks and hapas. A tank with records cannot be removed or renamed.') + '</div></div>'
    + '<div class="card" style="margin-bottom:14px"><div class="card-title">' + (ar ? '🌊 الهابات — برا المفرخ (في الأحواض)' : '🌊 Hapas — outside the hatchery (in the ponds)') + '</div>' + (tbl('ht-hapas', function(t){ return t.kind === 'hapa'; }) || '<div style="color:var(--muted)">' + (ar ? 'مفيش هابات — ضيفها من فوق بالنوع "هابا"' : 'No hapas — add them above with the kind "Hapa"') + '</div>') + '</div>'
    + '<div class="card" style="margin-bottom:14px"><div class="card-title">' + (ar ? '📏 قواعد الجمع' : '📏 Collection rules') + '</div><div style="display:flex;gap:12px;flex-wrap:wrap">'
    + num('collects', ar ? 'جمعات قبل تغيير الأمهات' : 'Collections before change') + num('soon', ar ? '"قرّب" قبلها بكام يوم' : 'DUE SOON days') + num('firstMin', ar ? 'أول جمعة من يوم' : 'First collection from day') + num('firstMax', ar ? 'لحد يوم' : 'to day')
    + num('gap', ar ? 'بين الجمعات (يوم)' : 'Days between collections', ar ? 'للاقتراح بس' : 'suggestion only') + num('minRest', ar ? 'أقل راحة للأمهات (يوم)' : 'Minimum rest (days)', ar ? '0 = من غير فحص' : '0 = no check') + num('days', ar ? 'أيام الخط الزمني' : 'Timeline days')
    + daHtFld(ar ? 'الخط الزمني يبدأ' : 'Timeline starts', '<input id="ht-c-start" type="date" value="' + daEsc(E.start) + '" style="' + inp + '" oninput="window._htEdit.start=this.value"/><div style="font-size:11px;color:var(--muted)">' + (ar ? 'فاضي = أقدم دورة شغالة' : 'empty = oldest open round') + '</div>') + '</div></div>'
    + '<div class="card" style="margin-bottom:14px"><div class="card-title">' + (ar ? '🧾 أكواد الفورمات (للطباعة — تتملى بعدين)' : '🧾 Form codes (for printing — fill later)') + '</div><div style="display:flex;gap:12px;flex-wrap:wrap">'
    + [['collect', 'Collection Log'], ['brood', 'Broodstock Log']].map(function(x){ return daHtFld(x[1] + (ar ? ' — الكود' : ' — code'), '<input id="ht-c-code-' + x[0] + '" value="' + daEsc(E.forms[x[0]].code) + '" style="' + inp + ';width:170px" oninput="window._htEdit.forms.' + x[0] + '.code=this.value"/>')
      + daHtFld('Rev', '<input id="ht-c-rev-' + x[0] + '" value="' + daEsc(E.forms[x[0]].rev) + '" style="' + inp + ';width:60px" oninput="window._htEdit.forms.' + x[0] + '.rev=this.value"/>'); }).join('') + '</div></div>'
    + '<button id="ht-c-save" class="savebtn" style="width:auto;padding:12px 26px" onclick="daHtSetupSave()">💾 ' + (ar ? 'حفظ الإعداد' : 'Save setup') + '</button>';
}
function daHtAddSeries(){ var a = window._htAdd, E = window._htEdit; if(!E) return; var lo = Math.min(a.from, a.to), hi = Math.max(a.from, a.to), have = {};
  if(hi - lo > 200){ toast('⚠️ max 200'); return; } E.tanks.forEach(function(t){ have[t.name] = 1; });
  var n = 0; for(var i = lo; i <= hi; i++){ var nm = (a.prefix || '') + i; if(!have[nm]){ E.tanks.push({name:nm, kind:a.kind}); n++; } }
  toast('➕ ' + n); show('hatch', true); }
function daHtSetupSave(){
  var ar = isAr, E = window._htEdit; if(!E) return; E.tanks = E.tanks.filter(function(t){ return String(t.name || '').trim(); });
  var seen = {}, dup = E.tanks.filter(function(t){ var d = seen[t.name]; seen[t.name] = 1; return d; }); if(dup.length){ toast((ar ? '⚠️ اسم متكرر: ' : '⚠️ Duplicate name: ') + dup[0].name); return; }
  if(!/^[A-Za-z0-9_-]{1,12}$/.test(E.site || '')){ toast(ar ? '⚠️ كود الموقع حروف إنجليزي وأرقام بس' : '⚠️ Site code: letters and digits only'); return; }
  if(E.firstMax < E.firstMin) E.firstMax = E.firstMin; if(E.collects < 1) E.collects = 1;
  daHtSaveCfg(E); window._htEdit = null; toast(ar ? '✅ اتحفظ إعداد المفرخ' : '✅ Hatchery setup saved'); show('hatch', true);
}
// ══ worker screen ══
function daHtWState(){ var s = window._htw = window._htw || {}; s.f = s.f || {}; if(!s.step) s.step = 'tanks'; return s; }
function renderHatchW(){
  var s = daHtWState(), L = daHtLang(), W = daHtW(), rtl = L === 'ar' || L === 'ur', can = daHtCanInput(), f = s.f;
  var big = 'display:block;width:100%;min-height:64px;padding:14px;margin-bottom:12px;border-radius:16px;font:inherit;font-size:20px;font-weight:900;cursor:pointer;';
  var LN = {ar:'ع', en:'EN', ur:'اردو', bn:'বাংলা'};
  var langs = '<div style="display:flex;gap:6px;justify-content:flex-end;margin-bottom:10px">' + DA_HT_LANGS.map(function(k){ return '<button class="ht-lang" data-l="' + k + '" onclick="localStorage.setItem(DA_HT_LANG,&quot;' + k + '&quot;);show(&quot;hatch-w&quot;,true)" style="padding:6px 12px;border-radius:99px;border:2px solid ' + (L === k ? 'var(--teal)' : 'var(--line)') + ';background:' + (L === k ? 'var(--teal);color:#fff' : '#fff') + ';font:inherit;font-weight:800;cursor:pointer">' + LN[k] + '</button>'; }).join('') + '</div>';
  var h = '<div id="htw" dir="' + (rtl ? 'rtl' : 'ltr') + '" lang="' + L + '" style="max-width:560px;margin:0 auto">' + langs + '<h2 style="margin:0 0 12px">' + W.title + (daHtCanView() ? ' <button id="htw-plan" onclick="show(&quot;hatch&quot;)" style="font-size:14px;padding:6px 12px;border-radius:10px;border:2px solid var(--line);background:#fff;font:inherit;font-weight:700;cursor:pointer;vertical-align:middle">' + W.plan + '</button>' : '') + '</h2>';
  if(!can) h += '<div style="color:var(--muted);margin-bottom:8px">' + W.viewOnly + '</div>';
  var M = daHtMate(); if(!M.length) return h + '<div class="card" style="text-align:center;padding:24px;color:var(--muted)">' + W.noTanks + '</div></div>';
  var back = function(to){ return '<button id="htw-back" onclick="window._htw.step=&quot;' + to + '&quot;;window._htw.f={};show(&quot;hatch-w&quot;,true)" style="padding:10px 16px;border-radius:12px;border:2px solid var(--line);background:#fff;font:inherit;font-size:16px;font-weight:800;cursor:pointer">' + W.back + '</button>'; };
  var dayBtns = function(){ var y = daAddDays(daToday(), -1); return '<div style="font-weight:800;margin-bottom:6px">' + W.day + '</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">'
    + [[daToday(), W.today], [y, W.yesterday]].map(function(x){ return '<button class="htw-day" data-d="' + x[0] + '" onclick="window._htw.f.date=&quot;' + x[0] + '&quot;;window._htw.f.time=' + (x[0] === daToday() ? 'daHtHM()' : '&quot;&quot;') + ';show(&quot;hatch-w&quot;,true)" style="flex:1;min-height:56px;border-radius:12px;font:inherit;font-size:17px;font-weight:900;cursor:pointer;border:3px solid ' + (f.date === x[0] ? 'var(--teal)' : 'var(--line)') + ';background:' + (f.date === x[0] ? '#ccfbf1' : '#fff') + '">' + x[1] + '</button>'; }).join('')
    + '<input id="htw-date" type="date" data-nodirty="1" max="' + daToday() + '" value="' + daEsc(f.date || '') + '" onchange="window._htw.f.date=this.value;show(&quot;hatch-w&quot;,true)" style="flex:1;min-height:56px;padding:8px;border:2px solid var(--line);border-radius:12px;font:inherit;font-size:16px"/></div>'; };
  var timeIn = function(){ return '<label style="display:block;font-weight:800;margin-bottom:14px">' + W.time + '<input id="htw-time" type="time" value="' + daEsc(f.time || '') + '" oninput="window._htw.f.time=this.value" style="display:block;width:100%;margin-top:4px;min-height:56px;padding:8px;border:2px solid var(--line);border-radius:12px;font:inherit;font-size:20px;text-align:center"/></label>'; };
  var num = function(id, k, label, ph, note){ return '<label style="flex:1;display:block;font-weight:800;font-size:16px;margin-bottom:10px">' + label + (note ? ' <span class="ht-est" style="font-size:12px;padding:1px 8px;border-radius:99px;background:#f1f5f9;color:#64748b">' + note + '</span>' : '') + '<input id="' + id + '" type="number" min="0" inputmode="numeric" value="' + daEsc(f[k] === undefined ? '' : String(f[k])) + '" placeholder="' + (ph === undefined ? '' : ph) + '" oninput="window._htw.f.' + k + '=this.value" style="display:block;width:100%;margin-top:4px;min-height:56px;padding:8px;border:2px solid var(--line);border-radius:12px;font:inherit;font-size:22px;text-align:center"/></label>'; };
  var txt = function(id, k, label){ return '<label style="display:block;font-weight:800;margin-bottom:14px">' + label + '<input id="' + id + '" value="' + daEsc(f[k] || '') + '" oninput="window._htw.f.' + k + '=this.value" style="display:block;width:100%;margin-top:4px;min-height:48px;padding:8px;border:2px solid var(--line);border-radius:12px;font:inherit;font-size:16px"/></label>'; };
  var choice = function(cls, k, list){ return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">' + list.map(function(x){ return '<button class="' + cls + '" data-v="' + daEsc(x[0]) + '" onclick="window._htw.f.' + k + '=this.dataset.v;show(&quot;hatch-w&quot;,true)" style="flex:1 1 30%;min-height:60px;border-radius:12px;font:inherit;font-size:18px;font-weight:900;cursor:pointer;border:3px solid ' + (f[k] === x[0] ? 'var(--teal)' : 'var(--line)') + ';background:' + (f[k] === x[0] ? '#ccfbf1' : '#fff') + '">' + x[1] + '</button>'; }).join('') + '</div>'; };
  var saveBtn = function(fn){ return '<button id="htw-save" onclick="' + fn + '()" style="' + big + 'border:0;background:var(--teal);color:#fff;font-size:22px">' + W.save + '</button>'; };
  // ── one lot stage per screen ──
  if(s.step === 'lot' && can){ var l = daHtLots().filter(function(x){ return x.id === s.lot; })[0], k = l ? daHtLotNext(l) : '';
    if(l && k === 'nurseIn' && !f.stg){   // after the hapa: the nursing tanks, or straight to grow-out
      var pn = daHtLotPrev(l, 'nurseIn');
      h += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><div><div style="font-size:22px;font-weight:900" dir="ltr">' + daEsc(l.code) + '</div><div style="font-size:20px;font-weight:900;color:var(--teal)" id="htw-stage" data-stage="choose">' + W.whereNow + '</div></div>' + back('tanks') + '</div>'
        + '<div class="card" style="margin-bottom:12px;font-size:15px">' + W.from + ': <b>' + pn.q.toLocaleString('en-US') + '</b> <span style="font-size:12px;color:var(--muted)">(' + W.est + ')</span></div>'
        + '<button class="htw-go" data-v="nurseIn" onclick="window._htw.f.stg=&quot;nurseIn&quot;;window._htw.f.q=' + pn.q + ';show(&quot;hatch-w&quot;,true)" style="' + big + 'border:3px solid var(--teal);background:#ccfbf1">' + W.goNurse + '</button>'
        + '<button class="htw-go" data-v="move" onclick="window._htw.f.stg=&quot;move&quot;;window._htw.f.q=' + pn.q + ';show(&quot;hatch-w&quot;,true)" style="' + big + 'border:3px solid #c2410c;background:#fff7ed">' + W.goMove + '</button>';
      return h + '</div>'; }
    if(l && f.stg && daHtLotCan(l, f.stg)) k = f.stg;
    if(!l || !k){ s.step = 'tanks'; } else { var g = DA_HT_STG[k], p = daHtLotPrev(l, k), pl = g.place ? daHtPlaces(g.place) : [];
      h += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><div><div style="font-size:22px;font-weight:900" dir="ltr">' + daEsc(l.code) + '</div><div style="font-size:20px;font-weight:900;color:var(--teal)" id="htw-stage" data-stage="' + k + '">' + W['s_' + k] + '</div></div>' + back('tanks') + '</div>'
        + '<div class="card" style="margin-bottom:12px;font-size:15px">' + (l.kind === 'eggs' ? '🥚 ' + W.eggs : '🐟 ' + W.fry) + ' · ' + W.from + ': <b>' + p.q.toLocaleString('en-US') + '</b> <span style="font-size:12px;color:var(--muted)">(' + W.est + ')</span> · <span dir="ltr">' + daHtDT(p.at) + '</span></div>'
        + dayBtns() + timeIn() + num('htw-q', 'q', g.isIn ? W.qIn : k === 'move' ? W.qMove : W.qOut, p.q, W.est);
      if(!g.isIn) h += '<div style="display:flex;gap:10px">' + num('htw-dead', 'dead', W.dead, '0') + '</div>' + txt('htw-why', 'why', W.why);
      if(pl.length) h += '<div style="font-weight:800;margin-bottom:6px">' + W['place_' + g.place] + '</div>' + choice('htw-place', 'place', pl.map(function(t){ return [t.name, t.name]; }));
      if(k === 'move'){ var D = daHtDest(), farms = []; D.forEach(function(u){ if(farms.indexOf(u.farm) < 0) farms.push(u.farm); });
        h += '<label style="display:block;font-weight:800;margin-bottom:14px">' + W.unit + '<select id="htw-unit" onchange="window._htw.f.unit=this.value" style="display:block;width:100%;margin-top:4px;min-height:56px;padding:8px;border:2px solid var(--line);border-radius:12px;font:inherit;font-size:18px"><option value="">—</option>'
          + farms.map(function(fm){ return '<optgroup label="' + daEsc(fm) + '">' + D.filter(function(u){ return u.farm === fm; }).map(function(u){ return '<option value="' + daEsc(u.unit) + '"' + (f.unit === u.unit ? ' selected' : '') + '>' + daEsc(u.unit) + '</option>'; }).join('') + '</optgroup>'; }).join('') + '</select></label>'
          + '<div style="display:flex;gap:10px;align-items:flex-end">' + num('htw-size', 'size', W.size, '') + '<div style="flex:1">' + choice('htw-sizeu', 'sizeU', [['g', 'g'], ['mm', 'mm']]) + '</div></div>' + txt('htw-code', 'code', W.code); }
      h += saveBtn('daHtWStage'); return h + '</div>'; } }
  if(s.step === 'ndead') return h + '<div style="display:flex;justify-content:flex-end;margin-bottom:8px">' + back('tanks') + '</div>' + daHtNDHtml(true) + '</div>';
  if(s.tank && M.every(function(t){ return t.name !== s.tank; })) s.tank = null;
  if(!s.tank || !can || s.step === 'lot') s.step = 'tanks';
  if(s.step === 'tanks'){
    h += '<div style="font-weight:800;margin-bottom:8px">' + W.pick + '</div><div id="htw-tanks" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:10px">'
      + M.map(function(t){ var o = daHtTank(t.name), x = DA_HT_ST[o.status] || DA_HT_ST.noplan, nx = o.next && o.next.plan ? o.next.plan : '';
        return '<button class="htw-tank" data-tank="' + daEsc(t.name) + '" ' + (can ? 'onclick="window._htw.tank=this.dataset.tank;window._htw.step=&quot;act&quot;;window._htw.f={};show(&quot;hatch-w&quot;,true)"' : '') + ' style="min-height:86px;border-radius:14px;border:2px solid ' + x[3] + ';background:' + x[2] + ';color:' + x[3] + ';font:inherit;cursor:pointer;padding:8px">'
          + '<div style="font-size:22px;font-weight:900;color:#0f172a">' + daEsc(t.name) + '</div><div style="font-size:12px;font-weight:800">' + (W['st_' + o.status] || '') + '</div><div style="font-size:12px" dir="ltr">' + (nx ? daHtD(nx) : '') + '</div></button>'; }).join('') + '</div>';
    var open = daHtLots().filter(function(l){ return daHtLotNext(l); }), NL = daHtNursing();
    if(NL.length && can){ var miss = NL.filter(function(l){ return !daHtND(l).some(function(x){ return x.date === daToday(); }); }).length;
      h += '<button id="htw-ndead" onclick="window._htw.step=&quot;ndead&quot;;window._htw.f={};window._ht=window._ht||{};window._ht.nd=null;show(&quot;hatch-w&quot;,true)" style="' + big + 'margin-top:16px;border:3px solid #b91c1c;background:#fef2f2;color:#7f1d1d">' + daHtNDW().btn
        + '<div style="font-size:14px;font-weight:700">' + (miss ? '⚠️ ' + miss + ' ' + daHtNDW().notYet : '✅ ' + daHtNDW().allDone) + '</div></button>'; }
    h += '<div style="font-weight:800;margin:18px 0 8px">' + W.lots + '</div><div id="htw-lots">' + (open.length ? open.map(function(l){ var n = daHtLotNow(l);
      return '<button class="htw-lot" data-id="' + daEsc(l.id) + '" ' + (can ? 'onclick="window._htw.step=&quot;lot&quot;;window._htw.lot=this.dataset.id;window._htw.f=daHtWStageInit(this.dataset.id);show(&quot;hatch-w&quot;,true)"' : '') + ' style="' + big + 'text-align:start;font-size:16px;border:2px solid var(--line);background:#fff;min-height:56px;padding:10px 14px">'
        + '<span dir="ltr" style="font-weight:900">' + daEsc(l.code) + '</span> · ' + (l.kind === 'eggs' ? '🥚' : '🐟') + ' ' + n.q.toLocaleString('en-US') + '<div style="color:var(--teal);font-size:18px">➡️ ' + daHtNextLbl(n.next) + '</div></button>'; }).join('') : '<div style="color:var(--muted)">' + W.noLots + '</div>') + '</div>';
    return h + '</div>';
  }
  var tank = s.tank, o = daHtTank(tank), r = o.round;
  h += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><div style="font-size:28px;font-weight:900">' + daEsc(tank) + '</div>' + back(s.step === 'act' ? 'tanks' : 'act') + '</div>';
  if(s.step === 'act'){
    h += '<div class="card" style="margin-bottom:12px;font-size:16px">' + (r ? W.round + ' <b>' + r.round + '</b> · ♀ <b>' + r.females + '</b> · ♂ <b>' + r.males + '</b><br>' + o.done + ' ' + W.done + (o.next && o.next.plan ? ' · ' + W.next + ': <b dir="ltr">' + daHtD(o.next.plan) + '</b>' : '') : W.empty) + '</div>';
    if(o.status === 'change') h += '<div style="background:#ffedd5;color:#c2410c;border-radius:12px;padding:12px;font-weight:900;margin-bottom:12px">' + W.changeNow + '</div>';
    if(r) h += '<button id="htw-collect" onclick="window._htw.step=&quot;collect&quot;;window._htw.f={date:daToday(),time:daHtHM()};show(&quot;hatch-w&quot;,true)" style="' + big + 'border:3px solid #15803d;background:#dcfce7;color:#14532d">' + W.collected + '</button>';
    h += '<button id="htw-round" onclick="window._htw.step=&quot;round&quot;;window._htw.f={date:daToday(),check:&quot;ok&quot;};show(&quot;hatch-w&quot;,true)" style="' + big + 'border:3px solid #c2410c;background:#fff7ed;color:#7c2d12">' + (r ? W.change : W.stock) + '</button>';
    return h + '</div>';
  }
  if(s.step === 'collect'){
    var nx = o.next, warn = !nx || !nx.plan || !nx.apBy;
    h += dayBtns() + timeIn() + '<div style="font-weight:800;margin-bottom:6px">' + W.what + '</div>' + choice('htw-kind', 'kind', [['eggs', '🥚 ' + W.eggs], ['fry', '🐟 ' + W.fry], ['both', '🥚🐟 ' + W.both]]);
    if(f.kind === 'eggs' || f.kind === 'both') h += num('htw-eggs', 'eggs', W.eggsQ, '', W.est);
    if(f.kind === 'fry' || f.kind === 'both') h += num('htw-fry', 'fry', W.fryQ, '', W.est);
    if(f.kind) h += '<div style="font-weight:800;margin-bottom:6px">' + W.method + '</div>' + choice('htw-method', 'method', [['volume', W.m_volume], ['weight', W.m_weight], ['count', W.m_count]]);
    h += '<div style="font-weight:900;font-size:17px;margin:6px 0">' + W.mTitle + (r ? ' <span style="font-weight:400;font-size:14px;color:var(--muted)">(' + r.females + ')</span>' : '') + '</div>'
      + '<div style="display:flex;gap:10px;align-items:flex-end">' + num('htw-mEggs', 'mEggs', W.mEggs, '0') + num('htw-mFry', 'mFry', W.mFry, '0') + '</div><div style="display:flex;gap:10px;align-items:flex-end">' + num('htw-mWhite', 'mWhite', W.mWhite, '0') + num('htw-mEmpty', 'mEmpty', W.mEmpty, '0') + '</div>';
    h += txt('htw-note', 'note', W.note) + (warn ? '<div id="htw-noplan" style="background:#fef3c7;border-radius:12px;padding:10px;font-weight:800;margin-bottom:12px">' + W.noplan + '</div>' : '') + saveBtn('daHtWCollect');
    return h + '</div>';
  }
  if(s.step === 'round'){
    var rest = daHtRest().map(function(t){ return [t.name, t.name]; });
    h += dayBtns();
    if(r) h += '<div style="font-weight:900;font-size:17px;margin-bottom:6px">' + W.outT + '</div><div style="display:flex;gap:10px;margin-bottom:10px">' + num('htw-outF', 'outF', W.females, r.females) + num('htw-outM', 'outM', W.males, r.males) + '</div>'
      + '<div style="font-weight:800;margin-bottom:6px">' + W.to + '</div>' + choice('htw-to', 'outTo', rest.concat([[W.sold, W.sold], [W.other, W.other]]));
    h += '<div style="font-weight:900;font-size:17px;margin-bottom:6px">' + W.inT + '</div><div style="display:flex;gap:10px;margin-bottom:10px">' + num('htw-females', 'females', W.females) + num('htw-males', 'males', W.males) + '</div>'
      + '<div style="font-weight:800;margin-bottom:6px">' + W.from + '</div>' + choice('htw-src', 'source', rest.concat([[W.initial, W.initial], [W.other, W.other]]))
      + '<div style="font-weight:800;margin-bottom:6px">' + W.check + '</div>' + choice('htw-check', 'check', [['ok', W.yes], ['bad', W.no]])
      + (f.check === 'bad' ? txt('htw-checkNote', 'checkNote', W.note) : '') + saveBtn('daHtWRound');
    return h + '</div>';
  }
  return h + '</div>';
}
function daHtWStageInit(id){   // "in" stages start with what came out of the stage before (the same fish moving); "out" stages are typed
  var l = daHtLots().filter(function(x){ return x.id === id; })[0], k = l ? daHtLotNext(l) : '', f = {date:daToday(), time:daHtHM(), sizeU:'g'};
  if(k && DA_HT_STG[k].isIn) f.q = daHtLotPrev(l, k).q; return f; }
function daHtWCollect(){
  var s = daHtWState(), W = daHtW(), f = s.f, msg = daHtCheckCollect(s.tank, f); if(msg){ toast(msg); return; }
  if(daHtTank(s.tank).status === 'change' && !confirm(W.over)) return;
  daHtSaveCollect(s.tank, f); _dataVer++; s.step = 'tanks'; s.f = {}; toast(W.saved); show('hatch-w', true);
}
function daHtWRound(){
  var s = daHtWState(), W = daHtW(), f = s.f, msg = daHtCheckRound(s.tank, f); if(msg){ toast(msg); return; }
  daHtSaveRound(s.tank, f); _dataVer++; s.step = 'tanks'; s.f = {}; toast(W.saved); show('hatch-w', true);
}
function daHtWStage(){
  var s = daHtWState(), W = daHtW(), f = s.f, l = daHtLots().filter(function(x){ return x.id === s.lot; })[0]; if(!l) return;
  var k = f.stg && daHtLotCan(l, f.stg) ? f.stg : daHtLotNext(l), msg = daHtCheckStage(l, k, f); if(msg){ toast(msg); return; }
  daHtStageSave(l, k, f); s.step = 'tanks'; s.f = {}; toast(k === 'move' ? W.lotDone : W.saved); show('hatch-w', true);
}
function daHtSiteView(){ return daHtCanView() ? 'hatch' : daHtCanInput() ? 'hatch-w' : ''; }
function daHtRoute(v){   // owner 2026-12-09: the hatchery site chosen on top → its home is the hatchery, not an empty farm dashboard
  try{ if(v === 'dashboard' && daHtOn() && farmFilter === daHtCfg().site && daHtSiteView()) return daHtSiteView(); }catch(e){} return v; }
function daHtFarmGo(f){   // after the farm picker changed: into the hatchery when it is picked; back home when another farm is picked from it
  if(!daHtOn() || farmFilter !== f) return; var site = daHtCfg().site, hv = currentView === 'hatch' || currentView === 'hatch-w';
  if(f === site){ if(!hv && daHtSiteView()) show(daHtSiteView()); } else if(hv) show(homeView()); }
if(!window._daHtWrapped){
  window._daHtWrapped = true;
  VIEWS['hatch'] = renderHatch; VIEWS['hatch-w'] = renderHatchW;
  DA_TYPE.hatch_round = '🐣 دورة أمهات'; DA_TYPE.hatch_collect = '🥚 جمعة مفرخ'; DA_TYPE.hatch_lot = '🥚 دفعة مفرخ'; DA_TYPE.hatch_stage = '🫙 مرحلة دفعة'; DA_TYPE.hatch_ndead = '💀 نفوق تحضين';
  var _permsPreHt = getPermsList;
  getPermsList = function(){ var L = _permsPreHt.apply(this, arguments);
    [['hatch_view', '🐣', 'المفرخ: يشوف الخطة'], ['hatch_input', '🥚', 'المفرخ: يسجل الجمع والأمهات'], ['hatch_approve', '✔️', 'المفرخ: يخطط ويوافق على الجمع'], ['hatch_manage', '🛠️', 'المفرخ: الإعداد والتصحيح']].forEach(function(p){
      if(!L.some(function(x){ return x.id === p[0]; })){ var i = L.findIndex(function(x){ return String(x.id).indexOf('farm:') === 0; }), it = {id:p[0], icon:p[1], label:p[2]}; if(i < 0) L.push(it); else L.splice(i, 0, it); } });
    return L; };
  var _cavPreHt = canAccessView;
  canAccessView = function(v){ if(v === 'hatch') return daHtCanView(); if(v === 'hatch-w') return daHtCanInput() || (currentUserRole === 'worker' && daHtCanView()); return _cavPreHt.apply(this, arguments); };
  var gHt = DA_NAV.filter(function(x){ return x.id === 'home'; })[0]; if(gHt && !gHt.items.some(function(i){ return i[0] === 'hatch'; })) gHt.items.push(['hatch', '🐣', 'المفرخ', 'Hatchery']);
  if(typeof DA_WBAR !== 'undefined' && !DA_WBAR.some(function(x){ return x[0] === 'hatch-w'; })){ var iRev = DA_WBAR.findIndex(function(x){ return x[0] === 'review-queue'; }); DA_WBAR.splice(iRev < 0 ? DA_WBAR.length : iRev, 0, ['hatch-w', '🐣', 'المفرخ', 'Hatchery']); }
  var _homePreHt = homeView;
  homeView = function(){ var v = _homePreHt.apply(this, arguments);
    try{ if(currentUser && currentUserRole === 'worker' && (v === 'help' || !canAccessView(v)) && canAccessView('hatch-w')) return 'hatch-w'; }catch(e){} return v; };
  var _sfPreHt = setFarm;
  setFarm = function(f){ var r = _sfPreHt.apply(this, arguments); try{ daHtFarmGo(f); }catch(e){} return r; };
  var _showPreHt = show;
  show = function(v){ var a = Array.prototype.slice.call(arguments); a[0] = daHtRoute(v); return _showPreHt.apply(this, a); };
  var _delPreHt = deleteTX;
  deleteTX = function(id){ var t = getTX().filter(function(x){ return x.id === id; })[0];
    if(t && /^hatch_/.test(t.type || '') && !window._daHtAllowDelete){ toast(isAr ? '⛔ سجلات المفرخ مش بتتمسح — صحّحها أو الغيها بسبب من صفحة المفرخ' : '⛔ Hatchery records are never deleted — correct or void them with a reason'); return; }
    return _delPreHt.apply(this, arguments); };
  if(typeof daFeatCard === 'function'){ var _fcPreHt = daFeatCard; daFeatCard = function(){ var h = _fcPreHt.apply(this, arguments), on = daFeat('hatch');
    var row = '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #f1f5f9"><div><b style="font-size:15px">🐣 المفرخ</b><div style="font-size:12px;color:var(--muted)">الأمهات وخطة الجمع والموافقة — بيظهر للي معاهم صلاحيات "المفرخ"</div></div>'
      + '<button id="feat-hatch" onclick="daFeatSet(&quot;hatch&quot;,' + (!on) + ');if(' + (!on) + ')daHtRegSite(daHtCfg());toast(&quot;' + (on ? '⏸ اتقفلت' : '✅ اتفعلت') + ' — المفرخ&quot;);show(&quot;settings&quot;,true)" style="min-width:90px;padding:9px 16px;border-radius:99px;border:2px solid ' + (on ? 'var(--teal)' : 'var(--line)') + ';background:' + (on ? 'var(--teal);color:#fff' : '#fff;color:var(--muted)') + ';font:inherit;font-weight:800;cursor:pointer">' + (on ? '✅ شغّالة' : '⏸ مقفولة') + '</button></div>';
    return h.replace('<div style="font-size:12px;color:var(--muted);margin-top:8px">الصلاحيات', row + '<div style="font-size:12px;color:var(--muted);margin-top:8px">الصلاحيات'); }; }
  if(typeof daTodayEvents === 'function'){ var _tePreHt = daTodayEvents; daTodayEvents = function(date){ var ev = _tePreHt.apply(this, arguments);
    try{ if(daHtOn()){ var site = daHtCfg().site;
      daHtAll('hatch_collect').forEach(function(c){ if(c.actual === date && !c.void) ev.push({time:c.time || '', icon:'🥚', text:'جمعة ' + c.tank + ' — ' + (DA_HT_KIND[c.kind] || ['', ''])[0] + (c.noPlan ? ' (بدون خطة مسبقة)' : ''), farm:site, who:c.doneBy || c.byName || ''}); });
      var SN = DA_HT_W2.ar; daHtAll('hatch_stage').forEach(function(x){ if(x.date === date && !x.void) ev.push({time:String(x.at || '').slice(11, 16), icon:x.stage === 'move' ? '🚚' : x.stage.indexOf('jar') === 0 ? '🫙' : '🕸️', text:SN['s_' + x.stage].replace(/^\S+\s/, '') + ' ' + (x.code || '') + ' — ' + (+x.q || 0).toLocaleString('en-US') + (x.stage === 'move' ? ' → ' + (x.unitTo || '') : '') + (x.dead ? ' · نافق ' + x.dead : ''), farm:site, who:x.byName || ''}); });
      daHtAll('hatch_round').forEach(function(r){ if(r.date === date && !r.void) ev.push({time:'', icon:'🐟', text:'أمهات ' + r.tank + ' — دورة ' + r.round + ' (♀' + r.females + ' ♂' + r.males + ')', farm:site, who:r.doneBy || r.byName || ''}); }); } }catch(e){}
    return ev; }; }
}
