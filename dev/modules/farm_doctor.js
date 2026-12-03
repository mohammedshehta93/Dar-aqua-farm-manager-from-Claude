// ══════════════════════════════════════════════════════════
//  FARM DOCTOR (owner, 2026-12-02) — rule-based diagnosis, no AI service, works offline
// ══════════════════════════════════════════════════════════
// Water first, then disease: (1) water chemistry from the section's own readings (free NH₃ from TAN/pH/°C, DO %
// saturation, CO₂ from alkalinity/pH, Cl⁻:NO₂-N and the salt to fix it, bicarbonate to restore alkalinity),
// (2) fixed rules for Nile tilapia (water problems, the common diseases, feeding, density), each giving a severity,
// the reasons it fired, first steps, how to confirm and how to prevent it. NEVER a drug dose — medicines go through
// a vet (withdrawal periods, antibiotic rules). Reads the farm's records (latest section readings, mortality + causes,
// feed trend, density, recent stocking / transfers); every value can be typed by hand. View 'doctor' (المستشار group) —
// admin, engineer and manager only (owner 2026-12-02), never workers.
// Pure functions (daDocNH3 … daDocDiagnose) are tested against Python in dev/tests/e2e_doctor.py.
var DA_DOC_SP = {tilapia:{name:'بلطي',
  nh3Warn:0.05, nh3Crit:0.2,      // free NH₃-N mg/L
  no2Warn:0.5, no2Crit:1.0,       // NO₂-N mg/L (when chloride does not protect)
  clRatio:6, clTarget:10,         // Cl⁻ : NO₂-N by mass — minimum that protects / target when adding salt
  co2Warn:20, co2Crit:30,         // mg/L
  alkWarn:80, alkCrit:50, alkTarget:120,   // mg/L as CaCO₃ (RAS nitrification uses it up)
  no3Warn:150, no3Crit:300,       // NO₃-N mg/L
  tempOptLo:26, tempOptHi:30, strepTemp:28, coldTemp:22}};

// ── chemistry ──
// fraction of TAN that is free NH₃ (Emerson et al. 1975): pKa = 0.09018 + 2729.92 / T(K)
function daDocNH3(tan, ph, temp){
  if(tan == null || ph == null || temp == null) return null;
  var pKa = 0.09018 + 2729.92 / (temp + 273.15), f = 1 / (1 + Math.pow(10, pKa - ph));
  return {frac:f, nh3:tan * f};
}
// oxygen saturation in fresh water at sea level, mg/L (Benson & Krause, APHA 4500-O)
function daDocO2Sat(temp){
  if(temp == null) return null;
  var T = temp + 273.15;
  return Math.exp(-139.34411 + 1.575701e5 / T - 6.642308e7 / (T * T) + 1.2438e10 / (T * T * T) - 8.621949e11 / (T * T * T * T));
}
// free CO₂ mg/L from alkalinity (mg/L CaCO₃ ≈ HCO₃⁻) and pH; pK1 of carbonic acid by temperature (Plummer & Busenberg 1982)
function daDocCO2(alk, ph, temp){
  if(alk == null || ph == null) return null;
  var T = (temp == null ? 25 : temp) + 273.15;
  var logK1 = -356.3094 - 0.06091964 * T + 21834.37 / T + 126.8339 * Math.log(T) / Math.LN10 - 1684915 / (T * T);
  return alk / 50 * Math.pow(10, -logK1 - ph) * 44;
}
// salt (NaCl, kg) to bring chloride up to clTarget × NO₂-N in vol m³ (NaCl is 60.66 % chloride; mg/L = g/m³)
function daDocSaltKg(no2, cl, vol, target){
  if(no2 == null || !vol) return null;
  var need = (target || DA_DOC_SP.tilapia.clTarget) * no2 - (cl || 0);
  return need > 0 ? need / 0.6066 * vol / 1000 : 0;
}
// sodium bicarbonate (kg) to raise alkalinity to target in vol m³: 1 mg/L as CaCO₃ needs 84/50 = 1.68 mg/L NaHCO₃
function daDocBicarbKg(alk, vol, target){
  if(alk == null || !vol) return null;
  var need = (target || DA_DOC_SP.tilapia.alkTarget) - alk;
  return need > 0 ? need * 1.68 * vol / 1000 : 0;
}

// ── symptoms the user can tick ──
var DA_DOC_SYM = [
  ['سلوك', [['gasp', 'على السطح / بيشهق أو متجمع عند المية الداخلة'], ['lethargy', 'خامل / تقيل في الحركة'], ['offfeed', 'قلة أكل / رافض العلف'],
    ['flash', 'بيحك في الجدران / بيقفز'], ['spiral', 'عوم لولبي أو دوران / فاقد توازنه']]],
  ['الجلد والزعانف', [['hemor', 'نزيف أو احمرار (جلد، زعانف، حوالين الفتحة)'], ['ulcer', 'تقرحات / جروح مفتوحة'], ['finrot', 'تآكل الزعانف أو الديل'],
    ['saddle', 'بقع بيضا أو صفرا على الضهر أو الراس'], ['cotton', 'نمو أبيض زي القطن'], ['whitespots', 'نقط بيضا صغيرة زي حبات الملح'],
    ['mucus', 'مخاط زيادة / جلد باهت'], ['dark', 'لون غامق']]],
  ['العين', [['popeye', 'عيون بارزة'], ['eyeop', 'عتامة أو بياض في العين'], ['bubbles', 'فقاعات في العين أو الزعانف']]],
  ['الخياشيم', [['palegill', 'خياشيم باهتة'], ['browngill', 'خياشيم بني (لون شوكولاتة)'], ['gillrot', 'خياشيم متآكلة أو فيها بقع']]],
  ['من التشريح', [['belly', 'بطن منفوخة / سوايل جوه'], ['nodules', 'عُقد بيضا في الطحال أو الكلى']]],
  ['الظروف', [['recent', 'نقل / فرز / تخزين جديد آخر 14 يوم'], ['bigfish', 'النفوق أكتر في الكبير'], ['smallfish', 'النفوق أكتر في الصغير']]]
];
var DA_DOC_MORT = {none:'مفيش نفوق ملحوظ', chronic:'قليل ومستمر', sudden:'مفاجئ وكبير'};
var DA_DOC_SEV = {critical:{icon:'🔴', label:'طوارئ — اتصرف دلوقتي', bg:'#fee2e2', fg:'#991b1b', rank:3},
  urgent:{icon:'🟠', label:'خلال 24 ساعة', bg:'#ffedd5', fg:'#9a3412', rank:2}, watch:{icon:'🟢', label:'راقب', bg:'#dcfce7', fg:'#166534', rank:1}};

var DA_DOC_NEED = [['do', 'الأكسجين'], ['temp', 'الحرارة'], ['ph', 'pH'], ['tan', 'الأمونيا الكلية TAN'], ['no2', 'النيتريت']];
// ── water evaluation: numbers + which limits they break ──
// w = {temp, ph, do, tan, no2, no3, alk, cl, vol}; lim = farm limits (daWqLimits + daFarmLIM)
function daDocWater(w, lim){
  var sp = DA_DOC_SP.tilapia, o = {calc:{}, issues:[]}, n = function(v){ return v === '' || v == null || isNaN(v) ? null : +v; };
  var t = n(w.temp), ph = n(w.ph), dO = n(w['do']), tan = n(w.tan), no2 = n(w.no2), no3 = n(w.no3), alk = n(w.alk), cl = n(w.cl), vol = n(w.vol);
  lim = lim || {};
  var am = daDocNH3(tan, ph, t), sat = daDocO2Sat(t), co2 = daDocCO2(alk, ph, t);
  if(am) o.calc.nh3 = am.nh3, o.calc.nh3frac = am.frac;
  if(sat != null){ o.calc.o2sat = sat; if(dO != null) o.calc.o2pct = dO / sat * 100; }
  if(co2 != null) o.calc.co2 = co2;
  if(no2 != null && cl != null) o.calc.clRatio = no2 > 0 ? cl / no2 : Infinity;
  var add = function(id, sev, txt){ o.issues.push({id:id, sev:sev, txt:txt}); };
  var doCrit = lim.doCrit != null ? lim.doCrit : 4, doWarn = lim.doWarn != null ? lim.doWarn : 5;
  if(dO != null){ if(dO <= doCrit) add('do', 'critical', 'الأكسجين ' + dO + ' mg/L (الحد ' + doCrit + ')'); else if(dO < doWarn) add('do', 'urgent', 'الأكسجين ' + dO + ' mg/L أقل من ' + doWarn); }
  if(am){ if(am.nh3 >= sp.nh3Crit) add('nh3', 'critical', 'أمونيا حرة NH₃ ' + am.nh3.toFixed(3) + ' mg/L (خطر فوق ' + sp.nh3Crit + ')');
    else if(am.nh3 >= sp.nh3Warn) add('nh3', 'urgent', 'أمونيا حرة NH₃ ' + am.nh3.toFixed(3) + ' mg/L (فوق ' + sp.nh3Warn + ')'); }
  if(no2 != null && no2 >= sp.no2Warn){
    var prot = cl != null && no2 > 0 && cl / no2 >= sp.clRatio;
    if(!prot) add('no2', no2 >= sp.no2Crit ? 'critical' : 'urgent', 'نيتريت NO₂ ' + no2 + ' mg/L' + (cl == null ? ' والكلوريد مش متقاس' : ' والكلوريد ' + cl + ' (النسبة ' + (cl / no2).toFixed(1) + ' أقل من ' + sp.clRatio + ')'));
  }
  if(co2 != null){ if(co2 >= sp.co2Crit) add('co2', 'urgent', 'CO₂ محسوب ' + co2.toFixed(0) + ' mg/L (فوق ' + sp.co2Crit + ')'); else if(co2 >= sp.co2Warn) add('co2', 'watch', 'CO₂ محسوب ' + co2.toFixed(0) + ' mg/L (فوق ' + sp.co2Warn + ')'); }
  if(alk != null){ if(alk < sp.alkCrit) add('alk', 'urgent', 'القلوية ' + alk + ' (أقل من ' + sp.alkCrit + ') — الفلتر الحيوي هيقف'); else if(alk < sp.alkWarn) add('alk', 'watch', 'القلوية ' + alk + ' (أقل من ' + sp.alkWarn + ')'); }
  if(ph != null){ var lo = lim.phMin != null ? lim.phMin : 6.5, hi = lim.phMax != null ? lim.phMax : 9;
    if(ph < lo) add('ph', ph < lo - 0.5 ? 'urgent' : 'watch', 'pH ' + ph + ' أقل من ' + lo); else if(ph > hi) add('ph', 'urgent', 'pH ' + ph + ' أعلى من ' + hi); }
  if(no3 != null){ if(no3 >= sp.no3Crit) add('no3', 'urgent', 'نترات NO₃ ' + no3 + ' mg/L (فوق ' + sp.no3Crit + ')'); else if(no3 >= sp.no3Warn) add('no3', 'watch', 'نترات NO₃ ' + no3 + ' mg/L (فوق ' + sp.no3Warn + ')'); }
  if(t != null){ var tHi = lim.tempHi != null ? lim.tempHi : 32, tLo = lim.tempLo != null ? lim.tempLo : 21;
    if(t > tHi) add('temp', 'urgent', 'الحرارة ' + t + '° أعلى من ' + tHi); else if(t < tLo) add('temp', 'urgent', 'الحرارة ' + t + '° أقل من ' + tLo);
    else if(t < sp.tempOptLo || t > sp.tempOptHi) add('temp', 'watch', 'الحرارة ' + t + '° برا المثالي للبلطي (' + sp.tempOptLo + '–' + sp.tempOptHi + ')'); }
  if(vol){ var s = daDocSaltKg(no2, cl, vol), b = daDocBicarbKg(alk, vol); if(s) o.calc.saltKg = s; if(b) o.calc.bicarbKg = b; }
  o.v = {temp:t, ph:ph, 'do':dO, tan:tan, no2:no2, no3:no3, alk:alk, cl:cl, vol:vol};
  // what was not measured (owner 2026-12-03: say so instead of staying silent) — the ones that can kill fast first
  o.missing = DA_DOC_NEED.filter(function(x){ return o.v[x[0]] == null; }).map(function(x){ return x[1]; });
  return o;
}

// ── disease rules (Nile tilapia). w = symptom weight; extra(c) adds context points; key = symptoms one of which must be there ──
var DA_DOC_DIS = [
  {id:'strep', title:'اشتباه ستربتوكوكس (Streptococcus)', key:['spiral', 'popeye', 'eyeop'], w:{spiral:3, popeye:3, eyeop:2, dark:1, belly:1, hemor:1, lethargy:1},
    extra:function(c){ var o = []; if(c.v.temp != null && c.v.temp >= DA_DOC_SP.tilapia.strepTemp) o.push([2, 'الحرارة ' + c.v.temp + '° (الستربتو بيزيد فوق ' + DA_DOC_SP.tilapia.strepTemp + ')']); if(c.s.bigfish) o.push([1, 'النفوق في الكبير أكتر']); return o; },
    first:['قلّل العلف للنص ٣–٥ أيام', 'شيل النافق كل يوم (واعزل الضعيف لو ينفع)', 'لو ينفع نزّل الحرارة شوية وقلّل الكثافة', 'وقّف النقل والفرز'],
    confirm:['ابعت ٣–٥ سمكات عليها الأعراض (مش ميتة) لمعمل: زرع بكتيري من المخ والكلى', 'العلاج بمضاد حيوي بس بقرار طبيب بيطري بعد اختبار الحساسية'],
    prevent:['تطعيم الزريعة ضد الستربتو', 'متزودش الكثافة في الصيف', 'علف بجودة كويسة ومتخزن صح']},
  {id:'columnaris', title:'اشتباه كولمناريس (Flavobacterium columnare)', key:['saddle', 'gillrot', 'finrot'], w:{saddle:3, gillrot:2, finrot:2, ulcer:1, mucus:1},
    extra:function(c){ var o = []; if(c.s.recent) o.push([2, 'فيه نقل أو تداول قريب']); if(c.v.temp != null && c.v.temp >= 25) o.push([1, 'المية دافية']); return o; },
    first:['وقّف التداول والنقل', 'حسّن المية: أكسجين وتقليل المواد العضوية', 'حمّام ملح (بعد ما تتأكد إن السمك يستحمله) — اسأل الطبيب على التركيز'],
    confirm:['مسحة من البقعة أو الخياشيم تحت الميكروسكوب: بكتيريا طويلة زي العمدان أو "كومة قش"'],
    prevent:['تداول بالراحة وبشبك ناعم', 'ملح خفيف في مية النقل', 'متخزنش سمك مجروح']},
  {id:'aeromonas', title:'اشتباه إيروموناس (تسمم دموي بكتيري)', key:['hemor', 'ulcer', 'belly'], w:{hemor:3, ulcer:2, belly:2, popeye:1, finrot:1},
    extra:function(c){ var o = [], bad = c.water.issues.filter(function(i){ return ['nh3', 'no2', 'do'].indexOf(i.id) >= 0; }); if(bad.length) o.push([1, 'المية فيها مشكلة (إجهاد بيفتح الباب للبكتيريا)']); if(c.s.recent) o.push([1, 'فيه نقل أو تداول قريب']); return o; },
    first:['صلّح المية الأول (الأمونيا والنيتريت والأكسجين)', 'قلّل العلف', 'شيل النافق والضعيف'],
    confirm:['زرع بكتيري من الكلى أو الدم في معمل', 'المضاد الحيوي بس بقرار طبيب بيطري'],
    prevent:['المية النضيفة والكثافة المناسبة أهم وقاية', 'متجرحش السمك في التداول']},
  {id:'parasites', title:'اشتباه طفيليات خارجية (ترايكودينا / جيروداكتيلس / داكتيلوجيرس)', key:['flash', 'mucus'], w:{flash:3, mucus:2, palegill:2, lethargy:1, offfeed:1},
    extra:function(c){ var o = []; if(c.s.gasp && !c.water.issues.some(function(i){ return i.id === 'do'; })) o.push([1, 'بيشهق والأكسجين مش واطي (الخياشيم ممكن تكون متأثرة)']); if(c.s.smallfish) o.push([1, 'الصغير متأثر أكتر']); return o; },
    first:['اعمل فحص كشط جلد وخياشيم تحت الميكروسكوب قبل أي علاج', 'حمّام ملح هو الأول عادة — التركيز والمدة حسب الطبيب وحجم السمك'],
    confirm:['كشط من الجلد والخياشيم: عدّ الطفيليات في كل مجال'],
    prevent:['حجر صحي لأي زريعة جديدة', 'متخليش المواد العضوية تتراكم']},
  {id:'ich', title:'اشتباه مرض النقط البيضا (Ich)', key:['whitespots'], w:{whitespots:4, flash:1, mucus:1},
    extra:function(){ return []; },
    first:['اتأكد بالميكروسكوب قبل العلاج', 'اسأل الطبيب على حمّام الملح أو العلاج المناسب'],
    confirm:['كشط جلد: طفيل كبير مدوّر وجواه نواة شكل حدوة حصان'],
    prevent:['حجر صحي للسمك الجديد']},
  {id:'sapro', title:'اشتباه فطريات (سابرولجنيا)', key:['cotton'], w:{cotton:4, ulcer:1},
    extra:function(c){ return c.v.temp != null && c.v.temp < DA_DOC_SP.tilapia.coldTemp ? [[1, 'المية باردة ' + c.v.temp + '°']] : []; },
    first:['دوّر على السبب الأصلي: جروح أو برد أو مية وحشة', 'شيل السمك الميت والبيض المتعفن'],
    confirm:['شعيرات فطرية تحت الميكروسكوب'],
    prevent:['تداول بالراحة', 'متسيبش الحرارة تنزل']},
  {id:'tilv', title:'اشتباه فيروس البلطي (TiLV)', key:['_sudden'], w:{eyeop:2, dark:1, ulcer:1, lethargy:1, offfeed:1},
    extra:function(c){ var o = []; if(c.mort === 'sudden' && !daDocHandled(c)) o.push([3, 'نفوق مفاجئ وكبير']); if(c.s.recent) o.push([2, 'بعد نقل أو تخزين جديد']); if(c.s.smallfish) o.push([1, 'في الصغير أكتر']); return o; },
    need:function(c){ return c.mort === 'sudden' && (c.s.eyeop || c.s.dark || (c.s.recent && !daDocHandled(c))); },
    first:['أمن حيوي فوراً: أدوات وشباك لكل وحدة لوحدها، ووقّف النقل بين الأقسام', 'متطلّعش سمك حي من المزرعة', 'شيل النافق وتخلّص منه صح (دفن بالجير أو حرق)'],
    confirm:['عينات لمعمل PCR للفيروس', 'بلّغ الطبيب البيطري والجهة المختصة'],
    prevent:['زريعة من مفرخ معروف ونضيف', 'حجر صحي قبل ما الزريعة تدخل الأحواض']},
  {id:'francisella', title:'اشتباه فرانسيسيلا (Francisella)', key:['nodules', '_coldchronic'], w:{nodules:4, lethargy:1, offfeed:1},
    extra:function(c){ var o = []; if(c.v.temp != null && c.v.temp < 25) o.push([2, 'الحرارة ' + c.v.temp + '° (بتظهر في المية الأبرد)']); if(c.mort === 'chronic') o.push([1, 'نفوق قليل ومستمر']); return o; },
    need:function(c){ return c.s.nodules || (c.v.temp != null && c.v.temp < 25 && c.mort === 'chronic'); },
    first:['شرّح كام سمكة ودوّر على عُقد بيضا في الطحال والكلى', 'قلّل الإجهاد والتداول'],
    confirm:['عينات لمعمل (PCR أو زرع خاص)', 'العلاج بقرار طبيب بيطري'],
    prevent:['متسيبش الحرارة تنزل كتير', 'زريعة من مصدر معروف']},
  {id:'gasbubble', title:'فقاعات الغاز (تشبع زيادة بالغاز)', key:['bubbles'], w:{bubbles:4, popeye:1},
    extra:function(){ return []; },
    first:['دوّر على تسريب هوا في خط الطلمبة (ناحية السحب)', 'هوّي المية بالتقليب عشان الغاز الزيادة يطلع'],
    confirm:['قياس الغاز الكلي الذائب (TGP) لو متاح'],
    prevent:['افحص الوصلات والطلمبات دورياً']}
];

// most of the last 3 days' deaths were recorded as handling / injury (owner 2026-12-03: use the recorded causes)
function daDocHandled(c){ return (c.ctx && c.ctx.handlingShare || 0) >= 0.6; }
// ── water problems as cards (from daDocWater issues + symptoms) ──
function daDocWaterCards(c){
  var sp = DA_DOC_SP.tilapia, w = c.water, cards = [], has = function(id){ return w.issues.filter(function(i){ return i.id === id; })[0]; };
  var cardOf = function(id, title, first, confirm, prevent, extraWhy){
    var i = has(id); if(!i) return;
    cards.push({id:'w-' + id, kind:'water', sev:i.sev, title:title, why:[i.txt].concat(extraWhy || []), first:first, confirm:confirm, prevent:prevent, score:10});
  };
  cardOf('do', 'نقص أكسجين', ['شغّل كل البلاورز والتهوية الاحتياطية دلوقتي', 'وقّف العلف لحد ما الأكسجين يرجع', 'لو فيه أكسجين نقي استخدمه'],
    ['قيس الأكسجين تاني الفجر (أوطى وقت)'], ['التهوية على أساس أقصى علف مش المتوسط', 'مولد احتياطي وإنذار'], c.s.gasp ? ['السمك بيشهق على السطح'] : []);
  cardOf('nh3', 'أمونيا حرة عالية (NH₃)', ['قلّل العلف ٥٠٪ أو وقّفه يوم', 'غيّر مية', 'لو الـpH عالي متعليهوش (الأمونيا بتبقى أسوأ مع pH أعلى)'],
    ['قيس TAN وpH تاني بعد ٦ ساعات'], ['علف على قد قدرة الفلتر الحيوي (صفحة حمل الفلتر)'], []);
  cardOf('no2', 'تسمم نيتريت (الدم البني)', ['ضيف ملح (NaCl) عشان الكلوريد يحمي السمك' + (c.water.calc.saltKg ? ': حوالي ' + c.water.calc.saltKg.toFixed(0) + ' كجم للحجم ده' : ' — قيس الكلوريد وحط حجم المية عشان أحسب الكمية'), 'قلّل العلف'],
    ['قيس النيتريت والكلوريد بكرة'], ['النيتريت العالي معناه إن الفلتر الحيوي مش ملاحق أو بيتعب — راجع الأكسجين والقلوية فيه'], c.s.browngill ? ['الخياشيم بني'] : []);
  cardOf('co2', 'ثاني أكسيد كربون عالي (CO₂)', ['زوّد التقليب / الـdegassing', 'زوّد تهوية الهوا (مش أكسجين نقي بس)'],
    ['الرقم محسوب من القلوية والـpH — قيسه مباشرة لو ينفع'], ['تصميم كافي لطرد الـCO₂ في النظام'], c.s.lethargy ? ['السمك خامل'] : []);
  cardOf('alk', 'قلوية واطية', ['ضيف بيكربونات صوديوم' + (c.water.calc.bicarbKg ? ': حوالي ' + c.water.calc.bicarbKg.toFixed(0) + ' كجم عشان توصل ' + sp.alkTarget : ' — حط حجم المية عشان أحسب الكمية') + '، على دفعات'],
    ['قيس القلوية بعد ٢٤ ساعة'], ['إضافة بيكربونات منتظمة على قد العلف (حوالي ٠٫٢٥ كجم لكل كجم علف)'], []);
  cardOf('ph', 'pH برا الحدود', ['لو واطي: بيكربونات. لو عالي: قلّل العلف وراجع الأمونيا الحرة'], ['قيس الـpH الصبح وبالليل'], [], []);
  cardOf('no3', 'نترات عالية', ['زوّد تغيير المية اليومي'], [], ['نسبة تغيير مية ثابتة كل يوم'], []);
  cardOf('temp', 'الحرارة', [c.v.temp != null && c.v.temp > sp.tempOptHi ? 'قلّل العلف وزوّد التهوية (الأكسجين بيقل في المية الدافية)' : 'قلّل العلف (البلطي بياكل أقل في البرد) وراجع التدفئة'], [], [], []);
  return cards;
}

// ── the whole diagnosis. input = {w:{…water}, s:{symptom:true}, mort:'none|chronic|sudden', lim:{}, ctx:{…from the farm}} ──
function daDocDiagnose(input){
  var water = daDocWater(input.w || {}, input.lim || {}), s = input.s || {}, mort = input.mort || 'none', ctx = input.ctx || {};
  var c = {water:water, v:water.v, s:s, mort:mort, ctx:ctx}, out = daDocWaterCards(c);
  DA_DOC_DIS.forEach(function(d){
    var keyHit = d.key.some(function(k){ return s[k]; }) || (d.need && d.need(c));
    if(!keyHit) return;
    var score = 0, why = [], signs = 0;
    Object.keys(d.w).forEach(function(k){ if(s[k]){ score += d.w[k]; signs++; why.push(daDocSymLabel(k)); } });
    d.extra(c).forEach(function(e){ score += e[0]; why.push(e[1]); });
    if(score < 3) return;
    var sev = score >= 6 || (d.id === 'tilv') ? (mort === 'sudden' ? 'critical' : 'urgent') : (mort === 'none' ? 'watch' : 'urgent');
    var conf = score >= 6 ? 'احتمال قوي' : score >= 4 ? 'محتمل' : 'احتمال ضعيف';
    // owner 2026-12-03 "realistic": a disease is never "likely" from the records alone — it needs a sign seen on the fish
    if(!signs){ conf = 'احتمال ضعيف'; if(sev === 'critical') sev = 'urgent'; why.push('مفيش عرض متعلّم على السمك — افحص كام سمكة وعلّم اللي تشوفه'); }
    out.push({id:d.id, kind:'disease', sev:sev, title:d.title, conf:conf, score:score, why:why, first:d.first, confirm:d.confirm, prevent:d.prevent});
  });
  // feeding / management from the farm's records
  if(ctx.feedDrop != null && ctx.feedDrop >= 30) out.push({id:'appetite', kind:'feed', sev:'urgent', title:'الأكل قلّ', score:5,
    why:['متوسط العلف اليومي آخر أيام كاملة متسجلة أقل بـ ' + Math.round(ctx.feedDrop) + '٪ من الأسبوع اللي قبلها (نفس التانكات، من غير النهارده)'], first:['قلة الأكل أول علامة — راجع المية والأعراض اللي فوق', 'متعلفش أكتر من اللي بياكله (العلف الزيادة بيبوّظ المية)'], confirm:['راقب الأكل في كل وجبة يومين'], prevent:[]});
  if(s.offfeed && !out.some(function(x){ return x.sev !== 'watch'; })) out.push({id:'offfeed', kind:'feed', sev:'watch', title:'قلة أكل من غير سبب واضح', score:3,
    why:['قلة أكل والمية في الحدود ومفيش أعراض مرض واضحة'], first:['قلّل العلف للي بياكله فعلاً', 'اتأكد من جودة العلف وتاريخه وطريقة تخزينه', 'راجع الحرارة وحجم الحبيبة على وزن السمك'], confirm:['جرّب شيكارة علف تانية في تانك واحد'], prevent:[]});
  if(ctx.densMax != null && ctx.densAlarm && ctx.densMax >= ctx.densAlarm) out.push({id:'density', kind:'mgmt', sev:'watch', title:'كثافة عالية', score:2,
    why:['أعلى كثافة في السكشن ' + ctx.densMax.toFixed(1) + ' كجم/م³ (الحد ' + ctx.densAlarm + ')'], first:['خطط لفرز أو نقل لما المشكلة تهدى (مش وقت المرض)'], confirm:[], prevent:['خطة المزرعة: سعة كل مرحلة']});
  var cz = ctx.causes3 ? Object.keys(ctx.causes3).map(function(k){ return k + ' ' + ctx.causes3[k]; }).join('، ') : '';
  if(mort !== 'none' && daDocHandled(c)) out.push({id:'handling', kind:'mgmt', sev:'urgent', title:'نفوق بعد تداول أو نقل', score:4,
    why:['أغلب نفوق آخر ٣ أيام متسجل تداول / إصابة' + (cz ? ' (' + cz + ')' : '')],
    first:['وقّف الفرز والنقل في السكشن ده لحد ما النفوق يهدى', 'شيل النافق والمجروح كل يوم', 'راقب الجروح: لو ظهرت بقع بيضا أو احمرار خلال ٣–١٠ أيام علّمها هنا وشخّص تاني'],
    confirm:['لو النفوق مكمل بعد ٣ أيام من غير تداول جديد: مش من التداول — افحص السمك'], prevent:['تداول بالراحة، شبك ناعم، ملح خفيف في مية النقل', 'متفرزش والمية مش مظبوطة أو في الحر']});
  if(ctx.o2dead3 > 0){ var wdo = out.filter(function(x){ return x.id === 'w-do'; })[0];
    if(wdo) wdo.why.push('فيه ' + ctx.o2dead3 + ' نافق متسجل نقص أكسجين آخر ٣ أيام');
    else out.push({id:'o2cause', kind:'water', sev:'urgent', title:'نفوق متسجل نقص أكسجين', score:5,
      why:[ctx.o2dead3 + ' نافق آخر ٣ أيام سببه متسجل نقص أكسجين' + (water.v['do'] != null ? '، والأكسجين المقاس ' + water.v['do'] + ' — غالباً الوقعة كانت في وقت تاني (الفجر)' : '، ومفيش قراءة أكسجين')],
      first:['قيس الأكسجين الفجر (قبل الشمس) — أوطى وقت', 'راجع البلاورز والتهوية والكهربا بالليل', 'قلّل العلف لحد ما تتأكد'], confirm:['قراءات أكسجين كل كام ساعة يومين'], prevent:['إنذار أكسجين ومولد احتياطي']}); }
  if(mort !== 'none' && !out.some(function(x){ return x.kind === 'disease' || x.kind === 'water' || x.id === 'handling'; })) out.push({id:'unknown', kind:'mgmt', sev:mort === 'sudden' ? 'critical' : 'urgent', title:'نفوق من غير سبب واضح من البيانات', score:1,
    why:['النفوق ' + DA_DOC_MORT[mort] + ' والقراءات اللي اتدخلت مش بتفسّره'], first:['قيس الأكسجين دلوقتي (وكمان الفجر)', 'قيس TAN والنيتريت', 'افحص كام سمكة: جلد وخياشيم وعيون، وشرّح واحدة', 'علّم الأعراض اللي شايفها هنا وشخّص تاني'], confirm:['لو النفوق مستمر: عينات لمعمل وطبيب بيطري'], prevent:[]});
  out.sort(function(a, b){ return DA_DOC_SEV[b.sev].rank - DA_DOC_SEV[a.sev].rank || b.score - a.score; });
  var top = out.length ? out[0].sev : null;
  return {cards:out, water:water, sev:top, missing:water.missing};
}
function daDocSymLabel(k){ var o = ''; DA_DOC_SYM.forEach(function(g){ g[1].forEach(function(x){ if(x[0] === k) o = x[1]; }); }); return o || k; }

// ── what the farm's records say about one section ──
function daDocSecOfTx(t){ var r = typeof daRawUnit === 'function' ? daRawUnit(t.unit) : null; return t.scope === 'section' ? t.unit : (r && r.section) || daSecOf(t.unit); }
// owner 2026-12-03 "reliable data, realistic results": workers record at the end of the day or the next morning, so the
// feed trend uses whole past days only (today is never counted, a day nobody recorded yet is skipped, not read as 0) and
// only the tanks that are in the section now and were fed in both windows (a harvested / moved tank is not "less
// appetite"). Water: per field the LATEST day, and on that day the WORST tank (lowest DO, highest TAN / NO₂ …); free NH₃
// is worked out per tank with that tank's own pH / temperature of the same day when it has them. Mortality: the 3 days
// end today only if deaths were already recorded today; causes of those days are kept (handling vs oxygen vs other).
var DA_DOC_HANDLING = /تداول|إصابة|اصابة|نقل|فرز|حصاد|handling|injur|transfer|grading/i, DA_DOC_O2CAUSE = /أكسجين|اكسجين|oxygen/i;
var DA_DOC_WORST = {temp:['ext', 28], ph:['ext', 7.5], 'do':['min'], tan:['max'], no2:['max'], no3:['max'], alk:['min'], cl:['min']};
function daDocContext(farm, sec, date){
  date = date || daToday();
  var o = {farm:farm, sec:sec, date:date, w:{}, src:{}, srcInfo:{}, fish:0, bio:0, vol:0, densMax:null, tanks:0, dead3:0, dead14:0, causes:{}, causes3:{}, recent:false, handling3:0, o2dead3:0};
  var units = {};
  _txLiveRows().forEach(function(r){
    if((r.section || daSecOf(r.unit)) !== sec || !(r.fishNo > 0)) return;
    units[r.unit] = 1; o.tanks++; o.fish += r.fishNo || 0; o.bio += r.biomass || 0; o.vol += parseFloat(r.volume) || (r.biomass && r.density > 0 ? r.biomass / r.density : 0);   // same volume rule as _txLiveRows
    if(r.density != null && (o.densMax == null || r.density > o.densMax)) o.densMax = r.density;
  });
  var dDaily = daAddDays(date, -3), dWeekly = daAddDays(date, -10), dRecent = daAddDays(date, -14), map = {temp:'temp', ph:'ph', 'do':'do', ammonia:'tan', nitrite:'no2', nitrate:'no3', alkalinity:'alk', chloride:'cl'};
  var wq = [], feeds = [], morts = [], mortToday = false;
  getTX().forEach(function(t){
    if(t.deleted || !t.date || t.date > date) return;
    if(t.type === 'water_quality'){ if(t.date >= dWeekly && daDocSecOfTx(t) === sec) wq.push(t); return; }
    if(!units[t.unit] && daDocSecOfTx(t) !== sec) return;
    if(t.type === 'mortality'){ morts.push(t); if(t.date === date && (parseInt(t.count) || 0) > 0) mortToday = true; }
    else if(t.type === 'feeding'){ if(units[t.unit]) feeds.push(t); }
    else if((t.type === 'stocking' || t.type === 'transfer_in' || t.type === 'transfer_out') && t.date >= dRecent) o.recent = true;
  });
  // ── water: values per (unit, day), then per field the latest day and its worst tank
  var cell = {};
  wq.forEach(function(t){ var k = t.unit + '|' + t.date, c = cell[k] = cell[k] || {unit:t.unit, date:t.date, v:{}};
    Object.keys(map).forEach(function(f){ var v = t[f]; if(v === undefined || v === null || v === '' || isNaN(v)) return; c.v[map[f]] = +v; }); });
  var cells = Object.keys(cell).map(function(k){ return cell[k]; });
  var pick = function(f, from){
    var have = cells.filter(function(c){ return c.v[f] != null && c.date >= from; }); if(!have.length) return null;
    var day = have.reduce(function(m, c){ return c.date > m ? c.date : m; }, ''), same = have.filter(function(c){ return c.date === day; }), rule = DA_DOC_WORST[f];
    var best = same[0];
    same.forEach(function(c){ var v = c.v[f], b = best.v[f];
      if(rule[0] === 'min' ? v < b : rule[0] === 'max' ? v > b : Math.abs(v - rule[1]) > Math.abs(b - rule[1])) best = c; });
    return {c:best, n:same.length, day:day};
  };
  var set = function(f, r, note){ if(!r) return; o.w[f] = r.c.v[f]; o.src[f] = r.day; o.srcInfo[f] = {unit:r.c.unit, n:r.n, note:note || ''}; };
  ['do', 'no2', 'no3', 'alk', 'cl'].forEach(function(f){ set(f, pick(f, f === 'do' ? dDaily : dWeekly)); });
  var pT = pick('temp', dDaily), pP = pick('ph', dDaily);
  // free NH₃: the tank with the most of it on the latest TAN day, with its own pH / °C of that day when it has them
  var tanDay = pick('tan', dWeekly);
  if(tanDay){
    var cand = cells.filter(function(c){ return c.v.tan != null && c.date === tanDay.day; }), top = null;
    cand.forEach(function(c){
      var ph = c.v.ph != null ? c.v.ph : (pP ? pP.c.v.ph : null), tp = c.v.temp != null ? c.v.temp : (pT ? pT.c.v.temp : null), am = daDocNH3(c.v.tan, ph, tp);
      var score = am ? am.nh3 : c.v.tan / 1000;
      if(!top || score > top.score) top = {c:c, score:score, own:c.v.ph != null && c.v.temp != null};
    });
    set('tan', {c:top.c, n:cand.length, day:tanDay.day});
    if(top.own && (!pP || tanDay.day >= pP.day) && (!pT || tanDay.day >= pT.day)){ set('ph', {c:top.c, n:1, day:tanDay.day}, 'pair'); set('temp', {c:top.c, n:1, day:tanDay.day}, 'pair'); }
  }
  if(o.w.ph == null) set('ph', pP); if(o.w.temp == null) set('temp', pT);
  // ── feed: whole past days, tanks fed in both windows, fasting days left out
  var e3 = daAddDays(date, -1), s3 = daAddDays(date, -3), s7 = daAddDays(date, -10), byU = {}, fastDay = {}, days3 = {}, days7 = {};
  feeds.forEach(function(t){ if(t.date > e3 || t.date < s7) return; if(t.fasted){ fastDay[t.date] = 1; return; }
    var u = byU[t.unit] = byU[t.unit] || {a:0, b:0}, kg = parseFloat(t.kg) || 0;
    if(t.date >= s3){ u.a += kg; days3[t.date] = 1; } else { u.b += kg; days7[t.date] = 1; } });
  Object.keys(fastDay).forEach(function(d){ delete days3[d]; delete days7[d]; });
  var feed3 = 0, feed7 = 0; Object.keys(byU).forEach(function(k){ if(byU[k].a > 0 && byU[k].b > 0){ feed3 += byU[k].a; feed7 += byU[k].b; } });
  var n3 = Object.keys(days3).length, n7 = Object.keys(days7).length;
  o.feed3 = feed3; o.feed7 = feed7; o.feedDays3 = n3; o.feedDays7 = n7;
  o.feedDrop = n3 >= 2 && n7 >= 3 && feed7 > 0 ? Math.max(0, (1 - (feed3 / n3) / (feed7 / n7)) * 100) : null;
  // ── mortality: the last 3 days (ending today only when today's deaths are already in), the 14 before
  var mEnd = mortToday ? date : daAddDays(date, -1), m3 = daAddDays(mEnd, -2), m14 = daAddDays(mEnd, -16);
  o.mortEnd = mEnd;
  morts.forEach(function(t){ var n = parseInt(t.count) || 0; if(!n || t.date > mEnd || t.date < m14) return;
    var cl = t.cause && typeof daCauseLabel === 'function' ? daCauseLabel(t.cause) : '';
    if(t.date >= m3){ o.dead3 += n; if(cl){ o.causes3[cl] = (o.causes3[cl] || 0) + n; if(DA_DOC_HANDLING.test(cl)) o.handling3 += n; if(DA_DOC_O2CAUSE.test(cl)) o.o2dead3 += n; } }
    else o.dead14 += n;
    if(cl) o.causes[cl] = (o.causes[cl] || 0) + n; });
  if(o.vol) o.w.vol = Math.round(o.vol * 10) / 10;
  o.tankVol = o.w.vol || 0;   // the tanks only; the system's saved volume (tanks + sump + filters) wins (owner 2026-12-03)
  var sv = daDocSysVol(farm, sec); if(sv){ o.w.vol = sv; o.volSrc = 'sys'; } else o.volSrc = o.vol ? 'tanks' : '';
  // mortality pattern: % of the fish per day, last 3 days vs the 14 before
  var base = o.fish + o.dead3 + o.dead14, r3 = base ? o.dead3 / 3 / base * 100 : 0, r14 = base ? o.dead14 / 14 / base * 100 : 0;
  o.mortRate3 = r3; o.mortRate14 = r14;
  o.mort = r3 >= 0.1 && r3 >= 3 * Math.max(r14, 0.01) ? 'sudden' : (r3 >= 0.02 || r14 >= 0.02) ? 'chronic' : 'none';
  o.handlingShare = o.dead3 ? o.handling3 / o.dead3 : 0;
  var lim = typeof daFarmLIM === 'function' ? daFarmLIM(farm) : {}; o.densAlarm = lim.densAlarm;
  return o;
}
// the whole water volume of a section's system (tanks + sump + filters), saved per farm / section, synced
function daDocSysVolAll(){ try{ return JSON.parse(localStorage.getItem('daracqua_plan_v1_docvol') || '{}') || {}; }catch(e){ return {}; } }
function daDocSysVol(farm, sec){ var v = parseFloat(((daDocSysVolAll()[farm] || {})[sec])); return v > 0 ? v : 0; }
function daDocSaveVol(){
  var st = daDocState(), v = parseFloat(st.w.vol); if(!st.farm || !st.sec) return;
  if(!(v > 0)){ toast('⚠️ اكتب حجم النظام بالمتر المكعب الأول'); return; }
  var all = daDocSysVolAll(); all[st.farm] = Object.assign({}, all[st.farm] || {}); all[st.farm][st.sec] = v;
  localStorage.setItem('daracqua_plan_v1_docvol', JSON.stringify(all)); st.volSrc = 'sys';
  toast('✅ اتحفظ حجم النظام لـ ' + st.sec + ': ' + v + ' م³'); show('doctor', true);
}
function daDocLimits(farm){
  var a = typeof daWqLimits === 'function' ? daWqLimits(farm) : {}, b = typeof daFarmLIM === 'function' ? daFarmLIM(farm) : {};
  return {doCrit:a.doCrit != null ? a.doCrit : b.doCrit, doWarn:b.doWarn, phMin:a.phMin, phMax:a.phMax, tempLo:a.tempLo, tempHi:a.tempHi};
}

// ── page ──
var DA_DOC_FIELDS = [['temp', 'الحرارة', '°C'], ['ph', 'pH', ''], ['do', 'الأكسجين DO', 'mg/L'], ['tan', 'أمونيا كلية TAN', 'mg/L N'], ['no2', 'نيتريت NO₂', 'mg/L N'],
  ['no3', 'نترات NO₃', 'mg/L N'], ['alk', 'القلوية', 'mg/L CaCO₃'], ['cl', 'الكلوريد Cl⁻', 'mg/L'], ['vol', 'حجم المية في النظام', 'م³']];
function daDocState(){ var st = window._doc = window._doc || {}; if(!st.w) st.w = {}; if(!st.s) st.s = {}; if(!st.src) st.src = {}; if(!st.date) st.date = daToday(); return st; }
function daDocLoad(farm, sec){
  var st = daDocState(); st.farm = farm; st.sec = sec; st.w = {}; st.src = {}; st.srcInfo = {}; st.ctx = null; st.out = null; st.s = {};
  if(farm && sec){ var c = daDocContext(farm, sec, st.date); st.ctx = c; st.w = JSON.parse(JSON.stringify(c.w)); st.src = c.src; st.srcInfo = c.srcInfo; st.mort = c.mort; st.volSrc = c.volSrc; if(c.recent) st.s.recent = true; }
  else { st.mort = 'none'; st.volSrc = ''; }
}
function daDocSet(k, v){ var st = daDocState(); st.w[k] = v === '' ? '' : parseFloat(v); delete st.src[k]; if(st.srcInfo) delete st.srcInfo[k]; if(k === 'vol') st.volSrc = 'typed'; }
function daDocTog(k){ var st = daDocState(); st.s[k] = !st.s[k]; var el = document.querySelector('.doc-sym[data-k="' + k + '"]'); if(el) el.classList.toggle('on', !!st.s[k]); }
function daDocRun(){
  var st = daDocState(), c = st.ctx || {};
  st.out = daDocDiagnose({w:st.w, s:st.s, mort:st.mort || 'none', lim:daDocLimits(st.farm), ctx:{feedDrop:c.feedDrop, densMax:c.densMax, densAlarm:c.densAlarm, handlingShare:c.handlingShare, o2dead3:c.o2dead3, causes3:c.causes3}});
  var el = document.getElementById('doc-out'); if(el){ el.innerHTML = daDocOutHTML(st); el.scrollIntoView({behavior:'smooth', block:'start'}); }
}
function daDocSrcNote(st, f){   // "worst of 6 tanks: F1.S01T03" / "same sample as the ammonia"
  var i = st.srcInfo && st.srcInfo[f]; if(!i) return '';
  var u = String(i.unit || ''), sec = u.indexOf('T') > 0 && u.split('.').length > 1 && /T\d/.test(u) ? u.split('.').slice(-1)[0] : '';
  if(i.note === 'pair') return ' · نفس عينة الأمونيا (' + daEsc(u) + ')';
  return i.n > 1 ? ' · أسوأ تانك ' + daEsc(sec || u) + ' من ' + i.n : (sec ? ' · ' + daEsc(sec) : '');
}
function daDocFmt(v, d){ return v == null || isNaN(v) ? '—' : (+v).toFixed(d); }
function daDocOutHTML(st){
  var r = st.out; if(!r) return '';
  var h = '', calc = r.water.calc, sev = r.sev ? DA_DOC_SEV[r.sev] : DA_DOC_SEV.watch;
  var tk = st.volSrc === 'tanks' ? ' — <b style="color:var(--amber)">⚠️ على حجم التانكات بس، الكمية الحقيقية أكبر</b>' : '';
  var miss = r.missing || [];
  h += '<div class="card" id="doc-sum" style="margin-bottom:12px;background:' + sev.bg + ';color:' + sev.fg + ';border:none;font-weight:800;font-size:16px">'
    + (r.cards.length ? sev.icon + ' ' + sev.label + ' — ' + r.cards.length + ' ' + (r.cards.length === 1 ? 'مشكلة محتملة' : 'مشاكل محتملة') : (miss.length ? '✅ مفيش مشكلة في اللي اتقاس — بس فيه قراءات ناقصة' : '✅ مفيش مشكلة واضحة من القراءات والأعراض دي')) + '</div>';
  if(miss.length) h += '<div class="card" id="doc-missing" style="margin-bottom:12px;background:#fffbeb;color:#92400e;border:1.5px solid #fcd34d;font-size:13px">⚠️ <b>النتيجة ناقصة:</b> مفيش قراءة '
    + miss.join('، ') + '. ' + (miss.indexOf('الأكسجين') >= 0 ? 'الأكسجين أهم واحدة — قيسه قبل ما تعتمد على التشخيص.' : 'قيسها واكتبها فوق وشخّص تاني.') + '</div>';
  var rows = [['أمونيا حرة NH₃', daDocFmt(calc.nh3, 3) + ' mg/L', calc.nh3frac != null ? (calc.nh3frac * 100).toFixed(1) + '٪ من TAN' : 'محتاج TAN و pH وحرارة'],
    ['تشبع الأكسجين', calc.o2pct != null ? calc.o2pct.toFixed(0) + '٪' : '—', calc.o2sat != null ? 'المية تشيل ' + calc.o2sat.toFixed(2) + ' mg/L عند الحرارة دي' : 'محتاج حرارة'],
    ['CO₂ (محسوب)', daDocFmt(calc.co2, 1) + ' mg/L', calc.co2 != null ? 'من القلوية والـpH' : 'محتاج قلوية و pH'],
    ['الكلوريد : النيتريت', calc.clRatio != null ? (calc.clRatio === Infinity ? '∞' : calc.clRatio.toFixed(1)) : '—', 'المطلوب ' + DA_DOC_SP.tilapia.clRatio + ' أو أكتر'],
    ['ملح للنيتريت', calc.saltKg ? calc.saltKg.toFixed(0) + ' كجم' : '—', 'عشان الكلوريد يوصل ' + DA_DOC_SP.tilapia.clTarget + '× النيتريت' + tk],
    ['بيكربونات للقلوية', calc.bicarbKg ? calc.bicarbKg.toFixed(0) + ' كجم' : '—', 'عشان القلوية توصل ' + DA_DOC_SP.tilapia.alkTarget + tk]];
  h += '<div class="card" style="margin-bottom:12px"><div style="font-weight:800;margin-bottom:8px">🧪 الحسابات</div><table class="doc-calc" style="width:100%;border-collapse:collapse;font-size:13px">'
    + rows.map(function(x){ return '<tr><td style="padding:5px;border-bottom:1px solid var(--line)">' + x[0] + '</td><td style="padding:5px;border-bottom:1px solid var(--line);font-weight:800;direction:ltr;text-align:right">' + x[1] + '</td><td style="padding:5px;border-bottom:1px solid var(--line);color:var(--muted);font-size:11px">' + x[2] + '</td></tr>'; }).join('') + '</table></div>';
  r.cards.forEach(function(cd){
    var sv = DA_DOC_SEV[cd.sev], list = function(t, a){ return a && a.length ? '<div style="margin-top:8px"><b>' + t + '</b><ul style="margin:4px 18px 0;padding:0">' + a.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ul></div>' : ''; };
    h += '<div class="card doc-card" data-id="' + cd.id + '" data-sev="' + cd.sev + '" style="margin-bottom:10px;border-right:5px solid ' + sv.fg + '">'
      + '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><b style="font-size:15px">' + sv.icon + ' ' + cd.title + '</b>'
      + '<span style="font-size:11px;padding:3px 9px;border-radius:99px;background:' + sv.bg + ';color:' + sv.fg + ';font-weight:800">' + sv.label + (cd.conf ? ' · ' + cd.conf : '') + '</span></div>'
      + list('ليه؟', cd.why) + list('اعمل إيه دلوقتي', cd.first) + list('اتأكد إزاي', cd.confirm) + list('عشان متتكررش', cd.prevent) + '</div>';
  });
  h += '<div class="card" style="margin-bottom:10px;font-size:12px;color:var(--muted)">⚕️ ده تشخيص مبدئي بالقواعد من القراءات والأعراض اللي اتدخلت — مش بديل عن الطبيب البيطري. أي دوا أو مضاد حيوي بقرار الطبيب (فترات السحب قبل البيع).</div>';
  h += '<button class="savebtn" id="doc-copy" style="width:auto;padding:9px 18px" onclick="daCopyText(daDocText(window._doc))">📋 انسخ التقرير</button>';
  return h;
}
function daDocText(st){
  var r = st.out; if(!r) return '';
  var L = ['🩺 طبيب المزرعة — ' + (st.sec || 'إدخال يدوي') + ' — ' + st.date];
  var v = r.water.v, parts = [];
  DA_DOC_FIELDS.forEach(function(f){ if(v[f[0]] != null) parts.push(f[1] + ' ' + v[f[0]]); });
  if(parts.length) L.push('القراءات: ' + parts.join(' · '));
  if(r.water.calc.nh3 != null) L.push('NH₃ حرة: ' + r.water.calc.nh3.toFixed(3) + ' mg/L');
  var sy = Object.keys(st.s || {}).filter(function(k){ return st.s[k]; }).map(daDocSymLabel); if(sy.length) L.push('الأعراض: ' + sy.join('، '));
  L.push('النفوق: ' + DA_DOC_MORT[st.mort || 'none']);
  if(!r.cards.length) L.push('✅ مفيش مشكلة واضحة');
  if(r.missing && r.missing.length) L.push('⚠️ النتيجة ناقصة — مفيش قراءة: ' + r.missing.join('، '));
  r.cards.forEach(function(cd){ L.push(''); L.push(DA_DOC_SEV[cd.sev].icon + ' ' + cd.title + (cd.conf ? ' (' + cd.conf + ')' : '')); cd.first.forEach(function(x){ L.push('- ' + x); }); });
  L.push(''); L.push('تشخيص مبدئي — مش بديل عن الطبيب البيطري.');
  return L.join('\n');
}
function renderDoctor(){
  var st = daDocState(), farms = daFarms();
  if(st.farm === undefined){ var f0 = farmFilter && farmFilter !== 'all' ? farmFilter : (farms[0] || ''); var s0 = f0 ? daWqSections(f0)[0] || '' : ''; daDocLoad(f0, s0); }
  var inp = 'padding:7px 9px;border:1.5px solid var(--line);border-radius:7px;font:inherit;font-size:13px', secs = st.farm ? daWqSections(st.farm) : [], c = st.ctx;
  var h = '<div class="ph"><div><h2>🩺 طبيب المزرعة</h2><p style="font-size:11px;color:var(--muted)">المية الأول، وبعدها الأعراض — تشخيص بالقواعد، بيشتغل من غير نت. مش بديل عن الطبيب البيطري.</p></div></div>';
  h += '<style>.doc-sym{display:inline-block;margin:3px;padding:6px 11px;border-radius:99px;border:1.5px solid var(--line);cursor:pointer;font-size:12px;user-select:none}.doc-sym.on{background:var(--deep,#0D3B38);color:#fff;border-color:transparent}</style>';
  h += '<div class="card" style="margin-bottom:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">'
    + '<div class="field" style="margin:0"><label>المزرعة</label><select id="doc-farm" data-nodirty="1" style="' + inp + '" onchange="var f=this.value;daDocLoad(f,(daWqSections(f)[0]||&quot;&quot;));show(&quot;doctor&quot;,true)">'
    + farms.map(function(f){ return '<option value="' + f + '"' + (f === st.farm ? ' selected' : '') + '>' + f + '</option>'; }).join('') + '<option value=""' + (!st.farm ? ' selected' : '') + '>إدخال يدوي</option></select></div>';
  if(st.farm) h += '<div class="field" style="margin:0"><label>السكشن</label><select id="doc-sec" data-nodirty="1" style="' + inp + '" onchange="daDocLoad(window._doc.farm,this.value);show(&quot;doctor&quot;,true)">'
    + secs.map(function(s){ return '<option value="' + s + '"' + (s === st.sec ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>';
  h += '</div>';
  if(c){
    var cz = Object.keys(c.causes).map(function(k){ return k + ' ' + c.causes[k]; }).join('، ');
    h += '<div class="card" id="doc-ctx" style="margin-bottom:12px;font-size:13px;line-height:1.8"><div style="font-weight:800;margin-bottom:4px">📋 من سجلات المزرعة</div>'
      + c.tanks + ' تانك · ' + Math.round(c.fish).toLocaleString('en') + ' سمكة · ' + (c.bio / 1000).toFixed(2) + ' طن'
      + (c.densMax != null ? ' · أعلى كثافة ' + c.densMax.toFixed(1) + ' كجم/م³' : '') + '<br>'
      + 'نفوق آخر ٣ أيام' + (c.mortEnd !== c.date ? ' (لحد امبارح — النهارده لسه متسجلش)' : '') + ': <b>' + c.dead3 + '</b> (' + c.mortRate3.toFixed(3) + '٪ في اليوم) · الـ١٤ يوم اللي قبلهم: ' + c.dead14 + ' (' + c.mortRate14.toFixed(3) + '٪ في اليوم)'
      + (cz ? '<br>أسباب النفوق المسجلة (آخر ١٧ يوم): ' + cz : '') + '<br>'
      + (c.feedDrop != null ? 'العلف في المتوسط آخر ' + c.feedDays3 + ' أيام (من غير النهارده): ' + (c.feed3 / c.feedDays3).toFixed(1) + ' كجم/يوم مقابل ' + (c.feed7 / c.feedDays7).toFixed(1) + ' قبلها (' + (c.feedDrop >= 1 ? 'أقل بـ ' + Math.round(c.feedDrop) + '٪' : 'زي العادي') + ')'
        : 'العلف: مفيش أيام متسجلة كفاية للمقارنة (محتاج يومين في آخر ٣ أيام و٣ أيام في الأسبوع اللي قبلهم)')
      + (c.recent ? '<br>🔄 فيه تخزين أو نقل آخر ١٤ يوم' : '') + '</div>';
  }
  h += '<div class="card" style="margin-bottom:12px"><div style="font-weight:800;margin-bottom:8px">💧 قراءات المية <span style="font-weight:400;font-size:11px;color:var(--muted)">(اتملت من آخر قراءات السكشن — غيّر أي رقم)</span></div>'
    + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">';
  DA_DOC_FIELDS.forEach(function(f){
    var v = st.w[f[0]], src = st.src[f[0]];
    h += '<div class="field" style="margin:0"><label>' + f[1] + ' <span style="color:var(--muted);font-size:10px">' + f[2] + '</span></label>'
      + '<input type="number" step="any" inputmode="decimal" id="doc-' + f[0] + '" data-nodirty="1" value="' + (v === undefined || v === '' || v == null || isNaN(v) ? '' : v) + '" style="' + inp + ';width:100%" oninput="daDocSet(&quot;' + f[0] + '&quot;,this.value)">'
      + (src ? '<div style="font-size:10px;color:' + (src < daAddDays(st.date, -2) ? 'var(--amber)' : 'var(--muted)') + '">قراءة ' + src + daDocSrcNote(st, f[0]) + '</div>' : '')
      + (f[0] === 'vol' ? '<div id="doc-volnote" style="font-size:10px;margin-top:2px;color:' + (st.volSrc === 'tanks' ? 'var(--amber)' : 'var(--muted)') + '">'
        + (st.volSrc === 'sys' ? '✓ حجم النظام المحفوظ للسكشن ده' : st.volSrc === 'tanks' ? '⚠️ ده حجم التانكات بس — اكتب حجم النظام كله (تانكات + سمب + فلاتر)' : 'حجم النظام كله (تانكات + سمب + فلاتر)')
        + (st.farm && st.sec ? ' <a href="#" id="doc-volsave" onclick="daDocSaveVol();return false">💾 احفظه للسكشن</a>' : '') + '</div>' : '')
      + '</div>';
  });
  h += '</div></div>';
  h += '<div class="card" style="margin-bottom:12px"><div style="font-weight:800;margin-bottom:6px">🐟 الأعراض اللي شايفها</div>';
  DA_DOC_SYM.forEach(function(g){
    h += '<div style="margin-top:6px"><div style="font-size:11px;color:var(--muted);font-weight:700">' + g[0] + '</div>'
      + g[1].map(function(x){ return '<span class="doc-sym' + (st.s[x[0]] ? ' on' : '') + '" data-k="' + x[0] + '" onclick="daDocTog(&quot;' + x[0] + '&quot;)">' + x[1] + '</span>'; }).join('') + '</div>';
  });
  h += '<div class="field" style="margin:10px 0 0"><label>النفوق</label><select id="doc-mort" data-nodirty="1" style="' + inp + '" onchange="window._doc.mort=this.value">'
    + Object.keys(DA_DOC_MORT).map(function(k){ return '<option value="' + k + '"' + ((st.mort || 'none') === k ? ' selected' : '') + '>' + DA_DOC_MORT[k] + (c && c.mort === k ? ' (من السجلات)' : '') + '</option>'; }).join('') + '</select></div></div>';
  h += '<button class="savebtn" id="doc-run" style="margin-bottom:14px" onclick="daDocRun()">🩺 شخّص</button>';
  h += '<div id="doc-out">' + daDocOutHTML(st) + '</div>';
  return h;
}
if(!window._daDocWrapped){
  window._daDocWrapped = true;
  VIEWS['doctor'] = renderDoctor; VIEW_PERMS['doctor'] = 'view_dashboard';
  // owner 2026-12-02: admin, engineer and manager only — never workers, even with view_dashboard
  var _cavDoc = canAccessView;
  canAccessView = function(v){ if(v === 'doctor') return !!currentUser && ['admin', 'engineer', 'manager'].indexOf(currentUserRole) >= 0; return _cavDoc.apply(this, arguments); };
  var gDoc = DA_NAV.filter(function(g){ return g.id === 'ai'; })[0];
  if(gDoc && !gDoc.items.some(function(i){ return i[0] === 'doctor'; })) gDoc.items.unshift(['doctor', '🩺', 'طبيب المزرعة', 'Farm Doctor']);
}
