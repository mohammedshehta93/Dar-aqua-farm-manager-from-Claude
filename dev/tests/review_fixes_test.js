// Review fixes 2026-12-30: FCR with count shortages, FCR on transfers, offline queue race, ration moved check, sample feed window.
// Run: node dev/tests/review_fixes_test.js   (prints N/N passed; synthetic data only)
const fs=require('fs'), vm=require('vm');
const R=(process.env.APP_ROOT||require('path').join(__dirname,'..','..'))+'/';
const idx=fs.readFileSync(R+'index.html','utf8');
function grab(name){ // pull a top-level function declaration out of index.html
  const i=idx.indexOf('function '+name+'('); if(i<0) throw name;
  let d=0,j=idx.indexOf('{',i); for(let k=j;k<idx.length;k++){ if(idx[k]==='{')d++; else if(idx[k]==='}'){d--; if(!d) return idx.slice(i,k+1);} } }
let pass=0,fail=0; function ok(c,m){ if(c){pass++;} else {fail++; console.log('FAIL',m);} }
// ---- 1. economic FCR with a count shortage
const ctx={console, Math, parseInt, parseFloat, Object, String, JSON};
vm.createContext(ctx);
vm.runInContext(`var DA_SUB_FIELD={mortality:'count',harvesting:'fishNo',transfer_out:'fishNo',adjustment:'count'};
var DA_TX_PHASE={stocking:0,transfer_in:0,feeding:1,sampling:1,mortality:2,harvesting:3,transfer_out:3,adjustment:3};
var RAWU={}; function daRawUnit(u){return RAWU[u];}
function daDaysBetween(a,b){return Math.round((new Date(b)-new Date(a))/864e5);}
${grab('daTxOrder')}
${grab('daFcrSafe')}
${grab('daUnitPeriods')}`, ctx);
ctx.RAWU.T1={fishNo:10000,avgWt:100,startDate:'2027-01-01'};
let tx=[]; for(let d=2;d<=29;d++) tx.push({type:'feeding',date:'2027-01-'+String(d).padStart(2,'0'),kg:600/28});
tx.push({type:'adjustment',date:'2027-01-15',count:2000});
tx.push({type:'sampling',date:'2027-01-29',avgWt:150});
let p=ctx.daUnitPeriods('T1',tx)[0];
ok(Math.abs(p.efcr-3.0)<0.01,'efcr '+p.efcr); ok(p.fcr<p.efcr && p.fcr>1.2,'bio fcr '+p.fcr);
console.log('shortage case: economic FCR',p.efcr.toFixed(2),'biological',p.fcr.toFixed(2));
// transfer out with weight still credited in economic
ctx.RAWU.T2={fishNo:10000,avgWt:50,startDate:'2027-01-01'};
tx=[{type:'feeding',date:'2027-01-10',kg:1500},{type:'transfer_out',date:'2027-01-20',fishNo:5000,avgWt:200},{type:'feeding',date:'2027-02-10',kg:1500},{type:'sampling',date:'2027-02-20',avgWt:300}];
p=ctx.daUnitPeriods('T2',tx)[0];
ok(Math.abs(p.efcr-1.5)<0.01,'transfer efcr '+p.efcr); console.log('transfer case (page used to say 3.0): economic FCR',p.efcr.toFixed(2));
// ---- 2. offline queue: items added during upload are kept; a reset during upload is respected
const qsrc='async '+grab('syncOfflineQueue');
async function runQ(midAction){
  const c={console, Date, Math, JSON, encodeURIComponent, setTimeout, navigator:{onLine:true}, _offSyncing:false, _offLast:0, sbReady:true, SB_FARM_ID:'f', store:[]};
  vm.createContext(c);
  vm.runInContext(`function getOfflineQueue(){return JSON.parse(JSON.stringify(store));} function saveOfflineQueue(q){store=q;}
  function toast(){} function updateOfflineStatus(){} async function sbFetch(){}
  async function daUploadTxBatch(ups){ await new Promise(r=>setTimeout(r,5)); mid(); return []; }
  ${qsrc}`, c);
  c.mid=()=>midAction(c);
  c.store=[{op:'upsert_tx',data:{id:'a'},id:'1'}];
  await c.syncOfflineQueue(); return c.store;
}
(async()=>{
  let s=await runQ(c=>c.store.push({op:'upsert_tx',data:{id:'b'},id:'2'}));
  ok(s.length===1&&s[0].id==='2','new item kept '+JSON.stringify(s));
  s=await runQ(c=>{c.store=[];});
  ok(s.length===0,'reset respected');
  // ---- 3. ration moved check
  const c3={Math}; vm.createContext(c3); vm.runInContext(grab('daFdMoved'),c3);
  ok(c3.daFdMoved({fish:1000},850)===true,'15% drop flagged'); ok(c3.daFdMoved({fish:1000},950)===false,'5% ok'); ok(c3.daFdMoved({},500)===false,'no fish info -> fill as before');
  // ---- 4. sample feed window: >, not >=
  ok(/t\.date > L\.date && t\.date <= date/.test(idx) && !/t\.date >= L\.date && t\.date <= date/.test(idx),'sample window');
  ok(idx.includes("t.date>ls.date&&t.date<=date")&&!idx.includes("t.date>=ls.date&&t.date<=date"),'legacy window');
  // ---- 5. two separate FCR alerts: feeding (biological vs expected) and losses (share of growth lost)
  const c5={Math,Object,console}; vm.createContext(c5);
  vm.runInContext(`var farmFilter='all'; var PS=[]; function daToday(){return '2027-02-01';} function daAddDays(d,n){return d;}
  function daFcrStages(){return [{exp:1.5}];} function daPeriodIssue(){return null;} function daFcrFilter(){return PS;}
  ${grab('daFcrSafe')}
  ${grab('daFcrSum')}
  var DA_LOSS_ALERT = 0.15, DA_LOSS_WARN = 0.30;
  ${grab('daFcrAlerts')}`, c5);
  const P=(feed,gain,gainE)=>({section:'S1',unit:'T',stage:0,feed,gain,gainE});
  // the case from the laptop run: biological 1.75, economic 1.97, expected 1.51 -> no alert of either kind
  c5.PS=[P(87.5,50,44.4),P(87.5,50,44.4)];
  let al=c5.daFcrAlerts();
  ok(al.length===0,'1.75/1.97 vs 1.5: no alert '+JSON.stringify(al));
  // big losses, normal feeding: only the losses alert
  c5.PS=[P(150,100,60),P(150,100,60)];
  al=c5.daFcrAlerts();
  ok(al.length===1&&al[0].title.startsWith('فاقد عالي')&&al[0].level==='warn'&&al[0].msg.includes('40%'),'losses only '+JSON.stringify(al));
  // poor feeding, small losses: only the FCR alert
  c5.PS=[P(250,100,95),P(250,100,95)];
  al=c5.daFcrAlerts();
  ok(al.length===1&&al[0].title.startsWith('FCR أعلى من المتوقع'),'feeding only '+JSON.stringify(al));
  console.log(pass+'/'+(pass+fail)+' passed');
})();
