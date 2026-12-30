// ══════════════════════════════════════════════════════════
//  FEED COST + BATCH COMPARISON — FCR FROM THE PERIOD ENGINE (review 2026-12-30)
// ══════════════════════════════════════════════════════════
// Both pages used to divide ALL feed ever recorded on a tank by (biomass now − biomass at the first stocking): fish moved
// out or harvested were never credited and old cycles were mixed in, so FCR and cost per kg came out up to double.
// They now sum the same periods as the "FCR per stage" page (daUnitPeriods: between two weights of one tank, fish
// removed in between valued at their weight; untrusted periods dropped by daPeriodIssue) and show the ECONOMIC FCR:
// feed ÷ (biomass gained by the fish still there + fish moved out or harvested). Totals are Σfeed ÷ Σgain, not an
// average of tank FCRs. Cost per kg = the tank's average feed price × economic FCR.
function daPagePeriods(unit, st){
  return daAllPeriods().filter(function(p){ return p.unit === unit && !(daPeriodIssue(p, st) || {}).drop; });
}

function renderFeedCostCalc(){
  var allTX  = getTX();
  var inv    = getFeedInv();
  var st     = daFcrStages();
  var live   = _txLiveRows().filter(function(r){return(r.fishNo||0)>0&&(farmFilter==='all'||r.farm===farmFilter);});

  // Feed cost per type from inventory (last purchase price, BD per kg)
  var feedCost = {};
  inv.filter(function(e){return e.txType==='purchase'&&e.price;}).forEach(function(e){ feedCost[e.feedType] = e.price; });

  var h = '<div class="ph"><div><h2>💰 Feed Cost Calculator</h2>';
  h += '<p style="font-size:11px;color:var(--muted)">تكلفة العلف مقابل الكيلو المنتج — FCR اقتصادي من فترات العينات (نفس صفحة FCR حسب المرحلة)</p></div></div>';

  var rows = [];
  live.forEach(function(r){
    var ps = daPagePeriods(r.unit, st);
    var feedKg = ps.reduce(function(a,p){return a+p.feed;},0), gainE = ps.reduce(function(a,p){return a+p.gainE;},0);
    // average price of this tank's feed (by feed type, all its feeding records)
    var kgAll = 0, bdAll = 0;
    allTX.forEach(function(t){ if(t.type!=='feeding'||t.unit!==r.unit||t.deleted) return; var kg = parseFloat(t.kg)||0, pr = feedCost[t.feed||'']||0; if(kg>0&&pr>0){ kgAll += kg; bdAll += kg*pr; } });
    var price = kgAll > 0 ? bdAll/kgAll : 0;
    var fcr = daFcrSafe(feedKg, gainE, 0) || 0;
    rows.push({unit:r.unit, farm:r.farm||'', totalFeedKg:+feedKg.toFixed(1), totalFeedCost:+(feedKg*price).toFixed(2), bioGain:+gainE.toFixed(1),
      fcr:fcr>0?+fcr.toFixed(2):0, costPerKg:fcr>0&&price>0?+(fcr*price).toFixed(3):0, periods:ps.length});
  });

  var totFeed = rows.reduce(function(s,r){return s+r.totalFeedKg;},0);
  var totCost = rows.reduce(function(s,r){return s+r.totalFeedCost;},0);
  var totBioG = rows.reduce(function(s,r){return s+r.bioGain;},0);
  var avgFCR  = daFcrSafe(totFeed, totBioG, 0) || 0;   // weighted: Σfeed ÷ Σgain

  h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:16px">';
  [{icon:'🌾',lbl:'العلف (فترات العينات)',val:totFeed.toFixed(0)+' kg',c:'var(--deep)'},
   {icon:'💰',lbl:'تكلفة العلف',val:'BD '+totCost.toFixed(0),c:'var(--amber)'},
   {icon:'⚖️',lbl:'نمو Biomass',val:totBioG.toFixed(0)+' kg',c:'var(--teal)'},
   {icon:'📊',lbl:'FCR اقتصادي',val:avgFCR?avgFCR.toFixed(2):'—',c:!avgFCR?'var(--muted)':avgFCR<1.5?'var(--green)':avgFCR<2?'var(--amber)':'var(--red)'},
  ].forEach(function(k){
    h+='<div class="card" style="padding:12px;text-align:center"><div style="font-size:20px">'+k.icon+'</div>';
    h+='<div style="font-size:10px;color:var(--muted);margin:3px 0">'+k.lbl+'</div>';
    h+='<div style="font-size:16px;font-weight:800;color:'+k.c+'">'+k.val+'</div></div>';
  });
  h += '</div>';

  if(!inv.filter(function(e){return e.price;}).length){
    h += '<div style="background:#fef3c7;border:1px solid var(--amber);border-radius:8px;padding:12px;margin-bottom:12px;font-size:12px">⚠️ لم يتم إدخال أسعار العلف في المخزون — أضف السعر عند إدخال مشتريات العلف لحساب التكلفة</div>';
  }
  h += '<div style="font-size:11px;color:var(--muted);margin-bottom:8px">العلف والنمو بين العينات بس (السمك اللي اتنقل أو اتحصد بيتحسب بوزنه). تانك من غير عينتين مش هيظهر له FCR.</div>';

  h += '<div class="card"><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">';
  h += '<thead><tr style="background:var(--deep);color:#fff">';
  ['الوحدة','علف (kg)','تكلفة (BD)','نمو Bio (kg)','FCR','تكلفة/kg'].forEach(function(c){
    h+='<th style="padding:8px;text-align:right;white-space:nowrap">'+c+'</th>';
  });
  h += '</tr></thead><tbody>';
  rows.sort(function(a,b){return b.costPerKg-a.costPerKg;}).forEach(function(r,i){
    h += '<tr style="background:'+(i%2===0?'var(--light)':'#fff')+'">';
    h += '<td style="padding:7px 8px;font-weight:700;color:var(--teal)">'+r.unit+'</td>';
    h += '<td style="padding:7px 8px;text-align:right">'+r.totalFeedKg+'</td>';
    h += '<td style="padding:7px 8px;text-align:right;color:var(--amber);font-weight:700">'+(r.totalFeedCost||'—')+'</td>';
    h += '<td style="padding:7px 8px;text-align:right">'+r.bioGain+'</td>';
    h += '<td style="padding:7px 8px;text-align:right;color:'+(r.fcr>0&&r.fcr<1.5?'var(--green)':r.fcr>0&&r.fcr<2?'var(--amber)':r.fcr?'var(--red)':'var(--muted)')+';font-weight:700">'+(r.fcr||'—')+'</td>';
    h += '<td style="padding:7px 8px;text-align:right;font-weight:700;color:'+(r.costPerKg>0?'var(--deep)':'var(--muted)')+'">'+(r.costPerKg||'—')+'</td>';
    h += '</tr>';
  });
  h += '</tbody></table></div></div>';
  return h;
}

function renderBatchComparison(){
  var allTX = getTX();
  var st = daFcrStages();
  var batches = {};

  _txLiveRows().forEach(function(r){
    var raw = RAW.find(function(x){return x.unit===r.unit;});
    if(!raw||!raw.batch) return;
    var b = raw.batch;
    if(!batches[b]) batches[b]={batch:b,units:[],totalFish:0,totalBio:0,mortality:0,startFish:0,feed:0,samples:[],periods:[]};
    batches[b].units.push(r.unit);
    batches[b].totalFish += r.fishNo||0;
    batches[b].totalBio  += r.biomass||0;
    batches[b].startFish += raw.fishNo||0;
    allTX.filter(function(t){return t.type==='mortality'&&t.unit===r.unit&&!t.deleted;}).forEach(function(t){batches[b].mortality+=parseInt(t.count)||0;});
    allTX.filter(function(t){return t.type==='sampling'&&t.unit===r.unit&&!t.deleted;}).forEach(function(t){batches[b].samples.push(t);});
    batches[b].periods = batches[b].periods.concat(daPagePeriods(r.unit, st));
  });

  var rows = Object.values(batches).map(function(b){
    var survRate = b.startFish>0?((b.startFish-b.mortality)/b.startFish*100):100;
    var samps    = b.samples.sort(function(a,c){return a.date>c.date?1:-1;});
    var latestWt = samps.length?(samps[samps.length-1].avgWt||0):0;
    var startWt  = (RAW.find(function(x){return x.batch===b.batch;})||{}).startWt||0;
    var days     = startWt&&latestWt&&samps.length ? Math.floor((new Date(samps[samps.length-1].date)-new Date((RAW.find(function(x){return x.batch===b.batch;})||{}).startDate||samps[0].date))/864e5) : 0;
    var sgr      = startWt&&latestWt&&days>0 ? computeSGR(startWt, latestWt, days) : 0;
    var s        = daFcrSum(b.periods, st);   // economic FCR over the batch's sample periods
    var fcr      = s.efcr || 0;
    b.feed = s.feed;
    return Object.assign(b, {survRate:+survRate.toFixed(1), latestWt:latestWt, sgr:+sgr.toFixed(3), fcr:fcr>0?+fcr.toFixed(2):0, days:days});
  });

  var h = '<div class="ph"><div><h2>🔬 Batch Comparison</h2>';
  h += '<p style="font-size:11px;color:var(--muted)">مقارنة أداء الـ batches — FCR اقتصادي والعلف من فترات العينات</p></div></div>';

  if(!rows.length){
    return h+'<div class="card" style="text-align:center;padding:48px;color:var(--muted)">لا توجد batch data</div>';
  }

  h += '<div class="card"><div style="overflow-x:auto">';
  h += '<table style="width:100%;border-collapse:collapse;font-size:12px">';
  h += '<thead><tr style="background:var(--deep);color:#fff">';
  ['Batch','وحدات','أيام','Fish','Biomass (MT)','Mortality','Survival %','SGR','FCR','علف (kg)'].forEach(function(c){
    h+='<th style="padding:8px;text-align:right;white-space:nowrap">'+c+'</th>';
  });
  h += '</tr></thead><tbody>';
  rows.sort(function(a,b){return b.sgr-a.sgr;}).forEach(function(r,i){
    var survColor = r.survRate>=95?'var(--green)':r.survRate>=90?'var(--amber)':'var(--red)';
    var sgrColor  = r.sgr>=0.8?'var(--green)':r.sgr>=0.5?'var(--amber)':'var(--red)';
    var fcrColor  = r.fcr>0&&r.fcr<1.5?'var(--green)':r.fcr>0&&r.fcr<2?'var(--amber)':r.fcr?'var(--red)':'var(--muted)';
    h += '<tr style="background:'+(i%2===0?'var(--light)':'#fff')+'">';
    h += '<td style="padding:7px 8px;font-weight:700;color:var(--teal);font-size:11px">'+daEsc(String(r.batch).slice(0,18))+'</td>';
    h += '<td style="padding:7px 8px;text-align:right">'+r.units.length+'</td>';
    h += '<td style="padding:7px 8px;text-align:right">'+r.days+'</td>';
    h += '<td style="padding:7px 8px;text-align:right">'+r.totalFish.toLocaleString()+'</td>';
    h += '<td style="padding:7px 8px;text-align:right;font-weight:700">'+(r.totalBio/1000).toFixed(3)+'</td>';
    h += '<td style="padding:7px 8px;text-align:right;color:var(--red)">'+r.mortality+'</td>';
    h += '<td style="padding:7px 8px;text-align:right;font-weight:700;color:'+survColor+'">'+r.survRate+'%</td>';
    h += '<td style="padding:7px 8px;text-align:right;font-weight:700;color:'+sgrColor+'">'+(r.sgr||'—')+'</td>';
    h += '<td style="padding:7px 8px;text-align:right;font-weight:700;color:'+fcrColor+'">'+(r.fcr||'—')+'</td>';
    h += '<td style="padding:7px 8px;text-align:right">'+(+r.feed.toFixed(0)).toLocaleString()+'</td>';
    h += '</tr>';
  });
  h += '</tbody></table></div></div>';
  return h;
}
