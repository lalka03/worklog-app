const test=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const P=require('../work-profile.js');
const {validateWorklog}=require('../account.js');
const {create}=require('../sync.js');
const settings={anchor:'2026-11-13',p1:3,p2:3,p3:3,th1:3,th2:13,coef:1.5,rates:{1:280,2:322,3:350}};
const profile=()=>P.defaults(settings);
const entry=(p=profile(),extra={})=>({done:true,hours:8,overtimeHours:0,waitingHours:0,route:1,departure:'',shift:1,after:false,tariff:P.tariff(p),...extra});
const document=()=>({version:2,settings:structuredClone(settings),days:{'2026-12-31':{date:'2026-12-31',entry:entry()}},profile:profile(),payments:{}});

test('one/two/three trips select hourly rate for all hours, never multiply trip count',()=>{
  for(const [route,result] of [[1,224000],[2,257600],[3,280000]])assert.equal(P.calculate(entry(undefined,{route})).baseCents,result);
});
test('route model accepts a sequential tariff table larger than three options and rejects a missing step',()=>{
  const p={...profile(),rates:{1:280,2:322,3:350,4:380,5:410}};
  assert.equal(P.validProfile(p),true);
  assert.equal(P.calculate(entry(p,{route:5,hours:10})).baseCents,410000);
  assert.throws(()=>P.calculate(entry(p,{route:6,hours:10})),/нет ставки/);
  assert.equal(P.validProfile({...p,rates:{1:280,2:322,4:380}}),false);
});
test('per-trip mode ignores hours and supports fixed or individual trip prices',()=>{
  const fixed={...profile(),mode:'trip',tripPricingMode:'fixed',tripRate:250};
  assert.equal(P.calculate(entry(fixed,{hours:0,route:10})).baseCents,250000);
  const individual={...fixed,tripPricingMode:'individual'};
  assert.equal(P.calculate(entry(individual,{hours:0,route:3,tripAmounts:[200,250,300]})).baseCents,75000);
});
test('fixed hourly, paid overtime and waiting are separate amounts',()=>{
  const p={...profile(),mode:'hourly',hourlyRate:300,overtimeEnabled:true,overtimeRate:450,waitingMode:'hours',waitingRate:150};
  const c=P.calculate(entry(p,{overtimeHours:2,waitingHours:1}));
  assert.deepEqual([c.baseCents,c.overtimeCents,c.waitingCents,c.totalCents,c.hours],[240000,90000,15000,345000,10]);
});
test('flat shift can be recorded by checkbox without hours; unworked checkbox earns zero',()=>{
  const p={...profile(),mode:'shift',shiftRate:3200,waitingEnabled:false};
  assert.equal(P.calculate(entry(p,{hours:0})).totalCents,320000);
  assert.equal(P.calculate(entry(p,{hours:0,done:false})).totalCents,0);
});
test('late departure keeps first/second shift rule and selected hourly route rate',()=>{
  const first=P.calculate(entry(undefined,{departure:'04:30',route:2}));
  const second=P.calculate(entry(undefined,{departure:'14:30',shift:2,route:2}));
  assert.equal(first.waitingCents,24150);assert.equal(second.waitingCents,24150);
  assert.equal(P.calculate(entry(undefined,{departure:'12:00',shift:2})).waitingCents,0);
});
test('saved tariff survives later profile changes and includes a private copy of route rates',()=>{
  const p=profile(),e=entry(p);p.rates[1]=999;p.hourlyRate=999;
  assert.equal(P.calculate(e).baseCents,224000);
});
test('15/15 cycle spans months, leap day and dates before anchor; manual never assumes attendance',()=>{
  const p={...profile(),schedule:'cycle',workDays:15,offDays:15,anchor:'2028-02-20'};
  assert.equal(P.scheduled('2028-03-05',p),1);assert.equal(P.scheduled('2028-03-06',p),'off');assert.equal(P.scheduled('2028-03-21',p),1);
  assert.equal(P.scheduled('2028-02-19',p),'off');assert.equal(P.scheduled('2028-02-20',{...p,schedule:'manual'}),'manual');
});
test('payments subtract only once from explicitly selected work month regardless of receipt month',()=>{
  const payments={
    'advance-1':{date:'2027-01-28',month:'2027-01',kind:'advance',method:'card',amountCents:1000000},
    'salary-01':{date:'2027-02-13',month:'2027-01',kind:'salary',method:'card',amountCents:2000000},
    'cash-0001':{date:'2027-02-15',month:'2027-01',kind:'other',method:'cash',amountCents:500000},
    'salary-02':{date:'2027-02-28',month:'2027-02',kind:'advance',method:'card',amountCents:1000000}};
  const c=P.settlement(5000000,payments,'2027-01');assert.equal(c.balanceCents,1500000);assert.equal(c.paidCents,3500000);assert.equal(c.cardCents,3000000);assert.equal(c.cashCents,500000);
  assert.equal(P.settlement(100,payments,'2027-01').balanceCents,-3499900);
});
test('planned payday is clamped for short month and does not create received payment',()=>{
  assert.equal(P.dueDate('2028-02','salary',{...profile(),salaryDay:31}),'2028-02-29');assert.equal(P.settlement(100,{},'2028-02').paidCents,0);
});
test('both validators accept mixed historical v1 blocks and v2 entries and reject malformed amounts/types',()=>{
  const valid=document();valid.days['2026-12-30']={date:'2026-12-30',main:{hours:'7.5',route:'2'}};
  const cases=[valid];
  for(const mutate of [d=>d.profile.workDays=0,d=>d.profile.offDays=1.5,d=>d.days['2026-12-31'].entry.hours=25,d=>d.days['2026-12-31'].entry.tariff.hourlyRate=NaN,d=>d.days['2026-12-31'].entry.shift=true,d=>d.payments['bad-pay01']={date:'2027-02-30',month:'2027-01',kind:'salary',method:'card',amountCents:100},d=>d.payments['bad-pay02']={date:'2027-02-13',month:'2027-01',kind:'salary',method:'card',amountCents:-100},d=>d.secret='not allowed']){
    const changed=structuredClone(valid);mutate(changed);cases.push(changed);
  }
  const actual=cases.map(validateWorklog);assert.deepEqual(actual,[true,...Array(8).fill(false)]);
  const script="import json,sys; from backend.work_profile import legacy_base\nfor d in json.load(sys.stdin):\n try: legacy_base(d); print('true')\n except (ValueError,TypeError,KeyError): print('false')";
  const result=spawnSync('python3',['-B','-c',script],{input:JSON.stringify(cases),encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);assert.deepEqual(result.stdout.trim().split('\n').map(s=>s==='true'),actual);
});
test('v2 profile, tariff snapshots and payments survive UID cache, server sync and cold restart',async()=>{
  const uid='00000000-0000-4000-8000-000000000075',data=document(),items=new Map();let remote={data:null,revision:0};
  data.payments['paid-0001']={date:'2027-01-13',month:'2026-12',kind:'salary',method:'card',amountCents:12345};
  const storage={getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v)};
  const api={getWorklog:async()=>structuredClone(remote),putWorklog:async({data,expectedRevision})=>{assert.equal(expectedRevision,remote.revision);remote={data:structuredClone(data),revision:remote.revision+1};return {revision:remote.revision};}};
  const one=create({uid,storage,api});assert.equal(one.edit(data),true);await one.flush();assert.deepEqual(remote.data,data);one.close();
  const two=create({uid,storage,api});assert.equal(two.load().error,null);assert.deepEqual(two.load().data,data);await two.refresh();assert.deepEqual(two.load().data,data);
});
test('classic route tariff snapshots remain in v2 and reject invalid historical settings',()=>{
  const data=document();data.days['2026-12-30']={date:'2026-12-30',main:{hours:8,route:2},tariffSettings:structuredClone(settings)};
  assert.equal(validateWorklog(data),true);
  data.days['2026-12-30'].tariffSettings.rates[2]=-1;
  assert.equal(validateWorklog(data),false);
});
