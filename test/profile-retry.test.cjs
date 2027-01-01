const test=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../sync.js');
const P=require('../work-profile.js');
const settings={anchor:'2026-11-13',p1:3,p2:3,p3:3,th1:3,th2:13,coef:1.5,rates:{1:280,2:322,3:350}};

test('explicit retry uploads a preserved profile after backend upgrade; refresh never loops on rejection',async()=>{
  const data={version:2,settings,days:{},profile:P.defaults(settings),payments:{}};
  const memory=new Map(),storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
  let upgraded=false,remote={data:null,revision:0},calls=0;
  const api={getWorklog:async()=>structuredClone(remote),putWorklog:async body=>{
    calls++;
    if(!upgraded)throw Object.assign(new Error('legacy schema'),{status:422,code:'invalid_worklog'});
    if(body.expectedRevision!==remote.revision)throw Object.assign(new Error('stale'),{status:409,code:'stale_revision'});
    remote={data:body.data,revision:1};return {revision:1};
  }};
  const sync=create({uid:'00000000-0000-4000-8000-000000000075',storage,api});
  await sync.refresh();assert.equal(sync.edit(data),true);await sync.flush();
  assert.equal(sync.load().pending.blocked,'invalid_worklog');assert.deepEqual(sync.load().data,data);
  await sync.refresh();assert.equal(calls,1);
  upgraded=true;assert.equal(sync.retryRejected(),true);await sync.flush();
  assert.equal(calls,2);assert.equal(sync.load().pending,null);assert.deepEqual(remote.data,data);
  sync.close();
});

test('explicit rejected-profile retry preserves revision protection against another device edit',async()=>{
  const data={version:2,settings,days:{},profile:P.defaults(settings),payments:{}};
  const memory=new Map();let reject=true;
  const sync=create({uid:'00000000-0000-4000-8000-000000000076',storage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},api:{getWorklog:async()=>({data:null,revision:0}),putWorklog:async()=>{throw Object.assign(new Error(),{status:reject?422:409,code:reject?'invalid_worklog':'stale_revision'});}}});
  await sync.refresh();sync.edit(data);await sync.flush();reject=false;sync.retryRejected();await sync.flush();
  assert.equal(sync.load().conflict.reason,'stale_revision');assert.deepEqual(sync.load().conflict.local,data);sync.close();
});
