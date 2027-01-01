(function(root,factory){
  const api=factory();
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.WorklogProfile=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
  'use strict';
  const obj=v=>v!==null && typeof v==='object' && !Array.isArray(v);
  const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
  const num=(v,max=1e7)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
  const integer=(v,max)=>num(v,max)&&Number.isInteger(v);
  const day=v=>typeof v==='string'&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
  const month=v=>typeof v==='string'&&/^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/.test(v);
  const money=n=>Math.round((n+Number.EPSILON)*100);
  function validRates(rates){
    if(!obj(rates)) return false;
    const keys=Object.keys(rates).sort((a,b)=>Number(a)-Number(b));
    if(keys.length<3||keys.length>1000||keys.some((key,index)=>key!==String(index+1))) return false;
    return keys.every(key=>num(rates[key]));
  }
  function defaults(settings){
    return {mode:'route',schedule:'legacy',workDays:6,offDays:3,anchor:settings.anchor,
      hourlyRate:settings.rates[1],shiftRate:3000,rates:{...settings.rates},
      tripPricingMode:'fixed',tripRate:250,
      overtimeEnabled:false,overtimeRate:0,waitingEnabled:true,waitingRate:0,waitingMode:'departure',th1:Number(settings.th1),th2:Number(settings.th2),
      salaryDay:13,advanceDay:28,balanceMethod:'cash',onboarded:true};
  }
  function validProfile(p){
    const keys=['mode','schedule','workDays','offDays','anchor','hourlyRate','shiftRate','rates','tripPricingMode','tripRate','overtimeEnabled','overtimeRate','waitingEnabled','waitingRate','waitingMode','th1','th2','salaryDay','advanceDay','balanceMethod','onboarded'];
    return obj(p)&&Object.keys(p).every(k=>keys.includes(k))&&keys.filter(k=>!['tripPricingMode','tripRate'].includes(k)).every(k=>Object.hasOwn(p,k)) &&
      ['route','hourly','shift','trip'].includes(p.mode)&&['legacy','cycle','manual'].includes(p.schedule)&&
      integer(p.workDays,366)&&p.workDays>0&&integer(p.offDays,366)&&day(p.anchor)&&
      ['hourlyRate','shiftRate','overtimeRate','waitingRate'].every(k=>num(p[k]))&&
      validRates(p.rates)&&
      (!Object.hasOwn(p,'tripPricingMode')||['fixed','individual'].includes(p.tripPricingMode))&&(!Object.hasOwn(p,'tripRate')||num(p.tripRate))&&
      ['overtimeEnabled','waitingEnabled','onboarded'].every(k=>typeof p[k]==='boolean')&&
      ['departure','hours'].includes(p.waitingMode)&&num(p.th1,24)&&num(p.th2,24)&&
      integer(p.salaryDay,31)&&p.salaryDay>0&&integer(p.advanceDay,31)&&p.advanceDay>0&&['cash','card'].includes(p.balanceMethod);
  }
  function tariff(p){
    return {mode:p.mode,hourlyRate:p.hourlyRate,shiftRate:p.shiftRate,rates:{...p.rates},
      tripPricingMode:p.tripPricingMode||'fixed',tripRate:num(p.tripRate)?p.tripRate:250,
      overtimeRate:p.overtimeEnabled?p.overtimeRate:0,waitingRate:p.waitingEnabled?p.waitingRate:0,
      waitingMode:p.waitingEnabled?p.waitingMode:'none',th1:p.th1,th2:p.th2};
  }
  function validTariff(t){
    const keys=['mode','hourlyRate','shiftRate','rates','tripPricingMode','tripRate','overtimeRate','waitingRate','waitingMode','th1','th2'];
    return obj(t)&&Object.keys(t).every(k=>keys.includes(k))&&keys.filter(k=>!['tripPricingMode','tripRate'].includes(k)).every(k=>Object.hasOwn(t,k))&&
      ['none','hours','departure'].includes(t.waitingMode)&&num(t.th1,24)&&num(t.th2,24)&&
      ['route','hourly','shift','trip'].includes(t.mode)&&['hourlyRate','shiftRate','overtimeRate','waitingRate'].every(k=>num(t[k]))&&
      validRates(t.rates)&&
      (!Object.hasOwn(t,'tripPricingMode')||['fixed','individual'].includes(t.tripPricingMode))&&(!Object.hasOwn(t,'tripRate')||num(t.tripRate));
  }
  function validEntry(e){
    const keys=['done','hours','overtimeHours','waitingHours','route','tripAmounts','tariff','departure','shift','after'];
    return obj(e)&&Object.keys(e).every(k=>keys.includes(k))&&keys.filter(k=>k!=='tripAmounts').every(k=>Object.hasOwn(e,k))&&typeof e.done==='boolean'&&typeof e.after==='boolean'&&
      [1,2].includes(e.shift)&&typeof e.departure==='string'&&(e.departure===''||/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(e.departure))&&
      ['hours','overtimeHours','waitingHours'].every(k=>num(e[k],24))&&e.hours+e.overtimeHours+e.waitingHours<=24&&
      Number.isInteger(e.route)&&e.route>=1&&e.route<=1000&&validTariff(e.tariff)&&
      (!Object.hasOwn(e,'tripAmounts')||Array.isArray(e.tripAmounts)&&e.tripAmounts.length===e.route&&e.tripAmounts.every(v=>num(v)))&&
      (e.done || (e.hours===0&&e.overtimeHours===0&&e.waitingHours===0));
  }
  function validPayments(payments){
    return obj(payments)&&Object.entries(payments).every(([id,p])=>
      /^[a-zA-Z0-9-]{8,80}$/.test(id)&&exact(p,['date','month','kind','method','amountCents'])&&day(p.date)&&month(p.month)&&
      ['advance','salary','other'].includes(p.kind)&&['cash','card'].includes(p.method)&&integer(p.amountCents,1e12)&&p.amountCents>0);
  }
  function legacyBase(data){
    if(!exact(data,['version','settings','days','profile','payments'])||data.version!==2||!validProfile(data.profile)||!validPayments(data.payments)||!obj(data.days)) return null;
    const days={};
    for(const [date,rec] of Object.entries(data.days)){
      if(obj(rec)&&Object.hasOwn(rec,'entry')){
        if(!exact(rec,['date','entry'])||rec.date!==date||!validEntry(rec.entry)) return null;
        days[date]={date};
      }else if(obj(rec)&&Object.hasOwn(rec,'tariffSettings')){days[date]={...rec};delete days[date].tariffSettings;}
      else days[date]=rec;
    }
    return {version:1,settings:data.settings,days};
  }
  function calculate(e){
    if(!validEntry(e)) throw new Error('Проверьте часы: сумма за сутки не должна превышать 24.');
    if(!e.done) return {baseCents:0,overtimeCents:0,waitingCents:0,totalCents:0,hours:0,rate:0};
    const t=e.tariff,rate=t.mode==='route'?t.rates[e.route]:t.hourlyRate;
    if(t.mode==='route' && !num(rate)) throw new Error('Для такого количества рейсов нет ставки. Добавьте её в настройках.');
    let baseCents;
    if(t.mode==='shift') baseCents=money(t.shiftRate);
    else if(t.mode==='trip'){
      const count=Number(e.route);
      const individual=Array.isArray(e.tripAmounts)&&e.tripAmounts.length===count&&e.tripAmounts.every(v=>num(v));
      baseCents=individual?e.tripAmounts.reduce((sum,v)=>sum+money(v),0):Math.round(count*money(t.tripRate||0));
    } else baseCents=Math.round(e.hours*money(rate));
    const overtimeCents=Math.round(e.overtimeHours*money(t.overtimeRate));
    let waitingHours=t.waitingMode==='none'?0:e.waitingHours;
    if(t.waitingMode==='departure'){
      const [h,m]=(e.departure||'00:00').split(':').map(Number);
      waitingHours=Math.max(0,h+m/60-(e.shift===1?t.th1:t.th2));
    }
    const waitingCents=Math.round(waitingHours*(t.waitingMode==='departure'?money(rate)/2:money(t.waitingRate)));
    return {baseCents,overtimeCents,waitingCents,waitingHours,totalCents:baseCents+overtimeCents+waitingCents,hours:e.hours+e.overtimeHours,rate:t.mode==='trip'?(t.tripRate||0):rate,trips:t.mode==='trip'?Number(e.route):undefined};
  }
  function settlement(earnedCents,payments,period){
    if(!Number.isSafeInteger(earnedCents)||!validPayments(payments)||!month(period)) throw new Error('Некорректный расчёт');
    const result={earnedCents,paidCents:0,cardCents:0,cashCents:0,advanceCents:0,salaryCents:0};
    for(const p of Object.values(payments)) if(p.month===period){
      result.paidCents+=p.amountCents; result[p.method+'Cents']+=p.amountCents;
      if(p.kind==='advance'||p.kind==='salary') result[p.kind+'Cents']+=p.amountCents;
    }
    result.balanceCents=earnedCents-result.paidCents;
    return result;
  }
  function scheduled(date,p){
    if(p.schedule==='manual') return 'manual';
    if(p.schedule==='legacy') return null;
    const days=Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(p.anchor+'T00:00:00Z'))/86400000);
    const cycle=p.workDays+p.offDays;
    return ((days%cycle)+cycle)%cycle<p.workDays?1:'off';
  }
  function dueDate(period,which,p){
    if(!month(period)||!['salary','advance'].includes(which)) throw new Error('Некорректная дата');
    const [y,m]=period.split('-').map(Number);
    const last=new Date(Date.UTC(y,m,0)).getUTCDate();
    return period+'-'+String(Math.min(last,p[which+'Day'])).padStart(2,'0');
  }
  return {defaults,validProfile,validEntry,validPayments,legacyBase,tariff,calculate,settlement,scheduled,dueDate,money};
});
