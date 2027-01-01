'use strict';
// Functions are called after the application has bound an authenticated UID.
function profileInput(id,label,value,type='number',extra=''){
  return `<div class="input-group"><input id="${id}" type="${type}" value="${value}" placeholder=" " ${extra}><label>${label}</label></div>`;
}
function startWorkSetup(){state.setup={step:0,draft:structuredClone(DB.profile||WorklogProfile.defaults(DB.settings))};state.settingsDirty=true;render();}
function maybeStartWorkSetup(){
  if(document.visibilityState!=='visible'||!scope||api.isOffline()||disconnected||DB.profile||Object.keys(DB.days).length||syncState?.revision!==0||syncState.error||syncState.pending)return;
  try{if(localStorage.getItem('worklog.setup.skipped:'+scope.uid)==='1')return;}catch{return;}
  startWorkSetup();
}
function postponeWorkSetup(){
  try{localStorage.setItem('worklog.setup.skipped:'+scope.uid,'1');}catch{}
  state.setup=null;state.settingsDirty=false;render();
}
function setupSelect(id,label,options,value){
  return `<label style="display:block;margin-bottom:16px">${label}<select id="${id}" style="display:block;width:100%;padding:14px;margin-top:8px;font:inherit">${options.map(([v,t])=>`<option value="${v}" ${v===value?'selected':''}>${t}</option>`).join('')}</select></label>`;
}
function setupCheck(id,label,value){return `<label class="checkbox-row"><input type="checkbox" id="${id}" ${value?'checked':''}><span>${label}</span></label>`;}
function setupChoices(id,label,options,value){
  return `<fieldset class="choice-cards" style="border:0;padding:0"><legend>${label}</legend>${options.map(([v,title,hint])=>`<label class="choice-card"><input type="radio" name="${id}" value="${v}" ${v===value?'checked':''}><span><b>${title}</b>${hint?`<small>${hint}</small>`:''}</span></label>`).join('')}</fieldset>`;
}
function configuredRateCount(rates){
  return Math.max(3,...Object.keys(rates||{}).map(Number).filter(Number.isFinite));
}
function renderWorkSetup(app){
  const {step,draft:p}=state.setup;
  const pages=['Как вам платят','Ваш график','Доплаты','Когда приходят деньги'];
  document.getElementById('hTitle').textContent='Настроим Worklog';
  document.getElementById('hSub').textContent=`Шаг ${step+1} из 4`;
  let content='';
  if(step===0){
    content=setupChoices('guide_mode','Как начисляют заработок?',[['route','За часы по числу рейсов','Количество рейсов выбирает часовую ставку'],['hourly','За каждый час','Одна часовая ставка'],['shift','За смену','Фиксированная сумма за выход'],['trip','За рейсы','Число рейсов × цена']],p.mode);
    if(p.mode==='route') { const count=configuredRateCount(p.rates); content+='<p class="muted">Число рейсов за всю смену определяет цену каждого отработанного часа. Это не оплата за каждый рейс.</p>'+profileInput('guide_rate_count','Сколько вариантов количества рейсов',count,'number','min="3" max="1000" step="1"')+[...Array(count)].map((_,i)=>{const n=i+1;return profileInput('guide_rate'+n,n+' рейс(а) за смену — ₽/ч',p.rates[n]??0,'number','min="0" max="10000000" step="0.01"');}).join(''); }
    if(p.mode==='hourly') content+=profileInput('guide_hourly','Ставка, ₽ за час',p.hourlyRate,'number','min="0" max="10000000" step="0.01"');
    if(p.mode==='shift') content+=profileInput('guide_shift','Сумма за смену, ₽',p.shiftRate,'number','min="0" max="10000000" step="0.01"')+'<p class="muted">Для учёта достаточно отметить «Смена отработана». Часы необязательны.</p>';
    if(p.mode==='trip') content+=setupChoices('guide_trip_pricing','Все рейсы стоят одинаково?',[['fixed','Да, одна цена'],['individual','Нет, цены отличаются']],p.tripPricingMode||'fixed')+profileInput('guide_trip_rate','Цена одного рейса, ₽',p.tripRate??250,'number','min="0" max="10000000" step="0.01"')+'<p class="muted">Часы в этой модели не влияют на заработок.</p>';
  }
  if(step===1){
    content=setupSelect('guide_schedule','Как чередуется работа',[['legacy','Мой прежний график: смены 1 и 2, затем выходные'],['cycle','Рабочие дни / выходные, в том числе вахта'],['manual','Плавающий график — отмечаю выходы сам']],p.schedule);
    if(p.schedule==='cycle') { const presets=[['6/3','6 рабочих / 3 выходных'],['3/3','3 рабочих / 3 выходных'],['2/2','2 рабочих / 2 выходных'],['1/3','1 рабочий / 3 выходных'],['5/2','5 рабочих / 2 выходных'],['15/15','15 рабочих / 15 выходных'],['30/30','30 рабочих / 30 выходных'],['45/15','45 рабочих / 15 выходных'],['60/30','60 рабочих / 30 выходных']]; const current=presets.find(([v])=>v===`${p.workDays}/${p.offDays}`)?.[0]||'custom'; content+=setupSelect('guide_cycle_preset','Готовый график',presets.concat([['custom','Свой вариант']]),current); if(current==='custom') content+=profileInput('guide_work','Рабочих дней подряд',p.workDays,'number','min="1" max="366" step="1"')+profileInput('guide_off','Выходных подряд',p.offDays,'number','min="0" max="366" step="1"'); content+=profileInput('guide_anchor','Первый рабочий день цикла',p.anchor,'date')+'<p class="muted">Запланированный день не считается отработанным автоматически. Процент на главном экране считается от рабочих дней выбранного графика.</p>'; }
    if(p.schedule==='legacy') content+='<p class="muted">Сохраняется действующее чередование из прежних настроек. У Ивана это 3 первые + 3 вторые смены + 3 выходных.</p>';
  }
  if(step===2) content=setupCheck('guide_ot','Есть отдельно оплачиваемая переработка',p.overtimeEnabled)+profileInput('guide_otrate','Полная ставка переработки, ₽/ч',p.overtimeRate,'number','min="0" max="10000000" step="0.01"')+'<p class="muted">Основные часы вводятся без переработки. Например, 8 обычных и 2 сверхурочных.</p>'+setupCheck('guide_wait','Есть оплачиваемое ожидание',p.waitingEnabled)+profileInput('guide_waitrate','Ставка ожидания, ₽/ч',p.waitingRate,'number','min="0" max="10000000" step="0.01"')+'<p class="muted">В новых записях ожидание указывается в часах. Старые записи с поздним выездом рассчитываются по прежнему правилу. Чтобы перейти на новые правила, укажите свою ставку ожидания; автоматический поздний выезд пока остаётся в старой форме.</p>';
  if(step===2) content=content.replace(/<p class="muted">В новых записях[\s\S]*?<\/p>$/,'')+setupSelect('guide_waitmode','Правило ожидания',[['departure','Поздний выезд: половина часовой ставки после порога'],['hours','Ввожу часы ожидания по отдельной ставке']],p.waitingMode)+profileInput('guide_th1','Порог первой смены, час суток',p.th1,'number','min="0" max="24" step="0.01"')+profileInput('guide_th2','Порог второй смены, час суток',p.th2,'number','min="0" max="24" step="0.01"')+'<p class="muted">При позднем выезде ожидание считается как раньше: время после порога × половина ставки часа. Для оплаты за смену укажите также часовую базу.</p>'+profileInput('guide_waitbase','Часовая база для ожидания при оплате за смену',p.hourlyRate,'number','min="0" max="10000000" step="0.01"');
  if(step===3) content=profileInput('guide_salary','Зарплата — число месяца',p.salaryDay,'number','min="1" max="31" step="1"')+profileInput('guide_advance','Аванс — число месяца',p.advanceDay,'number','min="1" max="31" step="1"')+setupSelect('guide_balance','Как обычно получаете оставшуюся сумму',[['cash','Наличными на руки'],['card','На карту']],p.balanceMethod)+'<p class="muted">Даты служат ориентиром. Деньги считаются полученными только после вашей записи. Месяц работы для каждой выплаты выбираете отдельно.</p>';
  app.innerHTML=`<div class="card"><div class="muted">${step+1} / 4</div><h2>${pages[step]}</h2>${content}<p role="alert" id="guide_error"></p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="guide_back">${step?'Назад':'Позже'}</button><button class="btn primary" id="guide_next">${step===3?'Сохранить профиль':'Далее'}</button><button class="btn" id="guide_cancel">Отменить настройку</button></div></div>`;
  const get=id=>document.getElementById(id);
  function collect(){
    if(step===0){p.mode=app.querySelector('input[name="guide_mode"]:checked')?.value||p.mode;if(p.mode==='route'){const count=Math.max(3,Math.min(1000,Math.floor(Number(get('guide_rate_count')?.value||configuredRateCount(p.rates)))));for(const key of Object.keys(p.rates))if(Number(key)>count)delete p.rates[key];for(let n=1;n<=count;n++)p.rates[n]=Number(get('guide_rate'+n)?.value??p.rates[n]??0);}if(get('guide_hourly'))p.hourlyRate=Number(get('guide_hourly').value);if(get('guide_shift'))p.shiftRate=Number(get('guide_shift').value);p.tripPricingMode=app.querySelector('input[name="guide_trip_pricing"]:checked')?.value||p.tripPricingMode||'fixed';if(get('guide_trip_rate'))p.tripRate=Number(get('guide_trip_rate').value);}
    if(step===1){p.schedule=get('guide_schedule').value;if(p.schedule==='cycle'){const preset=get('guide_cycle_preset')?.value;if(preset&&preset!=='custom'){const [work,off]=preset.split('/').map(Number);p.workDays=work;p.offDays=off;}else if(get('guide_work')){p.workDays=Number(get('guide_work').value);p.offDays=Number(get('guide_off').value);}if(get('guide_anchor'))p.anchor=get('guide_anchor').value;}}
    if(step===2){p.overtimeEnabled=get('guide_ot').checked;p.overtimeRate=Number(get('guide_otrate').value);p.waitingEnabled=get('guide_wait').checked;p.waitingRate=Number(get('guide_waitrate').value);p.waitingMode=get('guide_waitmode').value;p.th1=Number(get('guide_th1').value);p.th2=Number(get('guide_th2').value);p.hourlyRate=Number(get('guide_waitbase').value);}
    if(step===3){p.salaryDay=Number(get('guide_salary').value);p.advanceDay=Number(get('guide_advance').value);p.balanceMethod=get('guide_balance').value;}
  }
  if(get('guide_schedule'))get('guide_schedule').onchange=()=>{collect();renderWorkSetup(app);};
  if(get('guide_cycle_preset'))get('guide_cycle_preset').onchange=()=>{collect();renderWorkSetup(app);};
  app.querySelectorAll('input[name="guide_mode"],input[name="guide_trip_pricing"]').forEach(input=>input.onchange=()=>{collect();renderWorkSetup(app);});
  get('guide_back').onclick=()=>{collect();if(step){state.setup.step--;render();}else postponeWorkSetup();};
  get('guide_cancel').onclick=postponeWorkSetup;
  get('guide_next').onclick=()=>{
    const inputs=[...app.querySelectorAll('input')];if(inputs.some(i=>!i.reportValidity()))return;
    collect();if(!WorklogProfile.validProfile(p)){get('guide_error').textContent='Проверьте даты, ставки и число дней.';return;}
    if(step<3){state.setup.step++;render();return;}
    if(saveDB({...DB,version:2,profile:p,payments:DB.payments||{}})){state.setup=null;state.settingsDirty=false;state.tab='home';render();toast('Профиль сохранён на устройстве');}
  };
}
function renderUniversalForm(date){
  const e=DB.days[date]?.entry,p=DB.profile;
  const t=e?.tariff||WorklogProfile.tariff(p);
  const tripOptions=[['1','1'],['2','2'],['3','3'],['4','4']];
  const routeField=t.mode==='route'||t.mode==='trip'?`<label class="field-label">Количество рейсов</label><div class="segmented" id="u_route">${tripOptions.map(([v,l])=>`<button type="button" data-v="${v}" class="${String(e?.route||1)===v?'on':''}">${l}</button>`).join('')}<button type="button" data-v="more" class="${Number(e?.route)>4?'on':''}">Ещё</button></div>${Number(e?.route)>4?profileInput('u_route_more','Своё количество рейсов',e.route,'number','min="1" max="1000" step="1"'):''}`:'';
  const hoursField=['shift','trip'].includes(t.mode)?'':profileInput('u_hours','Отработано часов',e?.hours??0,'number','min="0" max="24" step="0.01"');
  return `<div class="card"><button class="btn" id="u_back">Назад</button><h2>${t.mode==='shift'?'Отработанная смена':t.mode==='trip'?'Рейсы за смену':'Рабочий день'}</h2>${setupCheck('u_done','Смена отработана',e?.done??true)}
    ${hoursField}
    ${routeField}
    ${t.mode==='trip'&&t.tripPricingMode==='individual'&&Number(e?.route)>0?profileInput('u_trip_amounts','Сумма рейса (можно указать общую)',e?.tripAmounts?.[0]??t.tripRate,'number','min="0" max="10000000" step="0.01"'):''}
    ${t.overtimeRate>0?profileInput('u_ot','Часы переработки',e?.overtimeHours??0,'number','min="0" max="24" step="0.01"'):''}
    ${t.waitingMode==='hours'?profileInput('u_wait','Часы ожидания',e?.waitingHours??0,'number','min="0" max="24" step="0.01"'):''}
    ${setupSelect('u_shift','Смена',[['1','Первая'],['2','Вторая']],String(e?.shift||(shiftByDate(parseYmd(date))===2?2:1)))}
    ${t.waitingMode==='departure'?profileInput('u_dep','Фактическое время выезда',e?.departure||'','time'):''}
    ${sameDay(parseYmd(date),lastDayOfMonth(parseYmd(date)))?`<div id="u_after_wrap">${fieldAfter('u_after',e?.after)}</div>`:''}
    <p role="alert" id="u_error"></p></div><dialog class="earnings-dialog" id="earningsDialog" aria-labelledby="earningsTitle"><h2 id="earningsTitle">Расчёт за день</h2><div id="u_calcBox"></div><button class="btn" id="earningsClose" type="button">Закрыть</button></dialog><div class="day-savebar"><button class="earnings-trigger" id="u_earnings" type="button" aria-haspopup="dialog">Заработано · подробнее<strong><output id="u_total"></output></strong></button><button class="btn primary" id="u_save">Сохранить</button></div>`;
}
function usesUniversalForm(date){
  const p=DB.profile;
  const classic=p&&p.mode==='route'&&p.schedule==='legacy'&&!p.overtimeEnabled&&p.waitingEnabled&&p.waitingMode==='departure';
  return !!DB.days[date]?.entry || (!!p&&!DB.days[date]&&!classic);
}
function bindUniversalForm(){
  const g=id=>document.getElementById(id),date=state.editDate;
  const tariff=structuredClone(DB.days[date]?.entry?.tariff||WorklogProfile.tariff(DB.profile));
  const readRoute=()=>{const seg=g('u_route');const selected=seg?.querySelector('button.on')?.dataset.v;return selected==='more'?Number(g('u_route_more')?.value||5):Number(selected||1);};
  const entry=()=>{const done=g('u_done').checked,route=readRoute(),amount=g('u_trip_amounts'),shift=Number(g('u_shift')?.value||1),out={done,hours:done?Number(g('u_hours')?.value??DB.days[date]?.entry?.hours??0):0,route,overtimeHours:done?Number(g('u_ot')?.value||0):0,waitingHours:done?Number(g('u_wait')?.value||0):0,departure:done?(g('u_dep')?.value||''):'',shift,after:shift===2&&!!g('u_after')?.checked,tariff};if(amount)out.tripAmounts=[...Array(route)].map(()=>Number(amount.value||tariff.tripRate||0));return out;};
  const update=()=>{if(g('u_after_wrap'))g('u_after_wrap').hidden=Number(g('u_shift').value)!==2;try{const c=WorklogProfile.calculate(entry());g('u_total').textContent=fmt2(c.totalCents/100)+' ₽';g('u_calcBox').innerHTML=`<div class="calc-row"><span>Основная оплата</span><b>${fmt2(c.baseCents/100)} ₽</b></div>${tariff.overtimeRate>0?`<div class="calc-row"><span>Переработка</span><b>${fmt2(c.overtimeCents/100)} ₽</b></div>`:''}${tariff.waitingMode!=='none'?`<div class="calc-row"><span>Ожидание</span><b>${fmt2(c.waitingCents/100)} ₽</b></div>`:''}<div class="calc-row total"><span>Итого</span><b>${fmt2(c.totalCents/100)} ₽</b></div>`;g('u_error').textContent='';}catch(e){g('u_error').textContent=e.message;}};
  g('u_back').onclick=()=>{state.editDate=null;render();};
  ['u_hours','u_done','u_ot','u_route','u_route_more','u_trip_amounts','u_wait','u_dep','u_shift'].forEach(id=>{if(g(id))g(id).oninput=update;});
  g('u_route')?.addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(!b)return;g('u_route').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));if(b.dataset.v==='more'&&!g('u_route_more')){g('u_route').insertAdjacentHTML('afterend',profileInput('u_route_more','Своё количество рейсов',5,'number','min="1" max="1000" step="1"'));g('u_route_more').oninput=update;}update();});
  g('u_save').onclick=()=>{
    try{const e=entry();WorklogProfile.calculate(e);if(![...document.getElementById('app').querySelectorAll('input')].every(i=>i.reportValidity()))return;
      const days={...DB.days};if(e.done)days[date]={date,entry:e};else delete days[date];
      if(saveDB({...DB,days})){state.editDate=null;render();toast('Сохранено');}
    }catch(e){g('u_error').textContent=e.message;}
  };bindEarningsDialog('u_earnings');update();
}
function renderPayments(){
  const period=state.paymentMonth||`${state.viewYear}-${String(state.viewMonth+1).padStart(2,'0')}`;
  const [y,m]=period.split('-').map(Number);
  const earned=aggregate().find(r=>r.y===y&&r.m===m-1)?.total||0;
  const p=DB.profile||WorklogProfile.defaults(DB.settings),payments=DB.payments||{};
  const s=WorklogProfile.settlement(WorklogProfile.money(earned),payments,period);
  const kinds={advance:'Аванс',salary:'Зарплата',other:'Другая выплата'};
  const rows=Object.entries(payments).filter(([,r])=>r.month===period).sort((a,b)=>a[1].date.localeCompare(b[1].date)).map(([id,r])=>`<div class="calc-row"><span>${r.date} · ${kinds[r.kind]} · ${r.method==='card'?'карта':'наличные'}</span><b>${fmt2(r.amountCents/100)} ₽</b><button class="btn" data-payment-remove="${id}" aria-label="Удалить выплату">×</button></div>`).join('');
  return `<div class="card" id="paymentCard"><h2>Получено и осталось</h2>${profileInput('pay_period','За месяц работы',period,'month')}<div class="calc-row"><span>Начислено</span><b>${fmt2(earned)} ₽</b></div><div class="calc-row"><span>Получено всего</span><b>${fmt2(s.paidCents/100)} ₽</b></div><div class="calc-row"><span>Из них на карту / наличными</span><b>${fmt2(s.cardCents/100)} / ${fmt2(s.cashCents/100)} ₽</b></div><div class="calc-row total"><span>${s.balanceCents<0?'Переплата':p.balanceMethod==='cash'?'Осталось получить на руки':'Осталось получить на карту'}</span><b>${fmt2(Math.abs(s.balanceCents)/100)} ₽</b></div><p class="muted">Обычные даты в календаре: зарплата ${WorklogProfile.dueDate(period,'salary',p)}, аванс ${WorklogProfile.dueDate(period,'advance',p)}. К какому месяцу относится выплата, выбирайте вручную. Дата остатка не назначена.</p>${rows||'<p class="muted">Фактические выплаты ещё не записаны.</p>'}<details><summary>Записать полученные деньги</summary>${profileInput('pay_date','Фактическая дата получения',ymd(today()),'date')}${setupSelect('pay_kind','Что получили',[['advance','Аванс'],['salary','Зарплата'],['other','Другая выплата']],'advance')}${setupSelect('pay_method','Способ получения',[['card','На карту'],['cash','Наличными']],'card')}${profileInput('pay_amount','Сумма, ₽','','number','min="0.01" max="10000000000" step="0.01" required')}<p class="muted">Будет вычтено из месяца работы, выбранного выше.</p><p role="alert" id="pay_error"></p><button class="btn primary" id="pay_add">Добавить выплату</button></details></div>`;
}
function bindPayments(){
  const g=id=>document.getElementById(id);
  g('pay_period').onchange=()=>{if(g('pay_period').value){state.paymentMonth=g('pay_period').value;state.settingsDirty=false;render();}};
  for(const id of ['pay_amount','pay_date','pay_kind','pay_method'])g(id).oninput=()=>{state.settingsDirty=true;};
  g('pay_add').onclick=()=>{
    if(!g('pay_amount').reportValidity()||!g('pay_date').reportValidity())return;
    const id=crypto.randomUUID(),r={date:g('pay_date').value,month:g('pay_period').value,kind:g('pay_kind').value,method:g('pay_method').value,amountCents:WorklogProfile.money(Number(g('pay_amount').value))};
    const payments={...DB.payments,[id]:r};
    if(!WorklogProfile.validPayments(payments)){g('pay_error').textContent='Проверьте дату, месяц и сумму.';return;}
    if(saveDB({...DB,version:2,profile:DB.profile||WorklogProfile.defaults(DB.settings),payments})){state.settingsDirty=false;render();toast('Выплата учтена');}
  };
  document.querySelectorAll('[data-payment-remove]').forEach(button=>button.onclick=async()=>{
    if(await confirmModal('Удалить выплату?','Она перестанет вычитаться из остатка.','Удалить')){const payments={...DB.payments};delete payments[button.dataset.paymentRemove];if(saveDB({...DB,payments}))render();}
  });
}
