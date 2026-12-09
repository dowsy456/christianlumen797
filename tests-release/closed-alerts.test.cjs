'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');

function fixture() {
  const now=Date.now(),hash=input=>crypto.createHash('sha256').update(input).digest('hex'),digest=hash('test-only-pass');
  const data={credentials:{[digest]:'recipient'},users:{recipient:{credentialHash:digest,username:'Friend',settings:{pushNotifications:true}},sender:{displayName:'Caller'}},
    rooms:{room:{name:'Room Name'}},memberships:{recipient:{room:true},sender:{room:true}},
    calls:{room:{instanceId:'session',members:{sender:{sessionId:'one',updatedAt:now}},rings:{recipient:{id:'r1',from:'sender',to:'recipient',createdAt:now,instanceId:'session'}}}},
    messages:{room:{m1:{userCode:'sender',username:'Caller',text:'Hi @Friend',createdAt:now}}}};
  const records=new Map(), sent=[];
  function doc(id) {
    const ref={id,async get(){const item=records.get(id);return {ref,id,data:()=>item,get:k=>item?.[k],exists:!!item};},
      delete:async()=>records.delete(id),update:async patch=>Object.assign(records.get(id),patch)};
    return ref;
  }
  const store={doc,collection:()=>({doc,where:(_f,_q,c)=>({get:async()=>{
    const docs=await Promise.all([...records].filter(([,r])=>r.code===c).map(([id])=>doc(id).get()));return {docs,empty:!docs.length};
  }})}),runTransaction:job=>job({get:ref=>ref.get(),create:(ref,item)=>records.set(ref.id,item),set:(ref,item)=>records.set(ref.id,item)})};
  const mocks={
    './account-auth': require('../backend/functions/account-auth'),
    'firebase-admin/database':{getDatabase:()=>({ref:p=>({get:async()=>({val:()=>p.split('/').reduce((v,k)=>v?.[k],data)})})})},
    'firebase-admin/firestore':{getFirestore:name=>{assert.equal(name,'chat-alerts');return store;}},
    'firebase-admin/messaging':{getMessaging:()=>({send:async p=>sent.push(p.data)})},
    'firebase-functions/v2/https':{onRequest:(_config,handler)=>handler},'firebase-functions/v2/database':{onValueWritten:(_config,handler)=>handler},
    'web-push':{generateVAPIDKeys:()=>({privateKey:'test',publicKey:'public-test'})}, 'node:crypto':crypto
  };
  const context={Date,URL,process:{env:{ANDROID_ALERTS_APP_ID:'1:355141406495:android:aaaa'}},exports:{},require:name=>mocks[name]};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../backend/functions/closed-alerts.js'),'utf8'),context);
  const binding={code:'recipient',deviceId:'11111111-2222-3333-4444-555555555555',secret:'ab'.repeat(32)};
  async function request(action,body={}) {
    const res={status:200,set(){},json(value){this.value=value;},sendStatus(code){this.status=code;}};
    await context.exports.closedAlerts({method:'POST',is:()=>true,body:{...binding,action,...body}},res);return res;
  }
  return {data,records,sent,binding,request,handlers:context.exports};
}
test('device binding requires account credentials and gates reads, rotation, revocation and registration takeover',async()=>{
  const f=fixture(),token='a'.repeat(160);
  assert.equal((await f.request('register',{password:'wrong',token})).status,403);
  assert.equal((await f.request('register',{password:'test-only-pass',token})).status,204);
  assert.equal((await f.request('register',{password:'test-only-pass',secret:'bc'.repeat(32),token})).status,403);
  assert.equal((await f.request('rotate',{token:'b'.repeat(160)})).status,204);
  assert.equal((await f.request('resolve',{secret:'ff'.repeat(32)})).status,403);
  assert.equal((await f.request('revoke')).status,204);
  assert.equal((await f.request('resolve')).status,403);
});
test('ring resolves only for its current call, live sender, account, membership, DND and expiry',async()=>{
  const f=fixture();await f.request('register',{password:'test-only-pass',token:'o'.repeat(70)});
  const resolve=async()=>(await f.request('resolve',{signal:{kind:'ring',roomId:'room',eventId:'r1'}})).value.notice;
  assert.equal((await resolve()).title,'Caller');
  f.data.users.recipient.notificationStatus='dnd';assert.equal(await resolve(),null);delete f.data.users.recipient.notificationStatus;
  delete f.data.memberships.recipient.room;assert.equal(await resolve(),null);f.data.memberships.recipient.room=true;
  f.data.calls.room.members.recipient={sessionId:'answered',updatedAt:Date.now()};assert.equal(await resolve(),null);
  delete f.data.calls.room.members.recipient;
  f.data.calls.room.instanceId='different';assert.equal(await resolve(),null);f.data.calls.room.instanceId='session';
  f.data.calls.room.rings.recipient.createdAt-=31000;assert.equal(await resolve(),null);
  await f.handlers.closedRing({params:{roomId:'room',code:'recipient'},data:{before:{val:()=>({id:'r1'})},after:{val:()=>null}}});
  assert.deepEqual({...f.sent[0]},{kind:'cancel',roomId:'room',eventId:'r1',deviceId:f.binding.deviceId});
});
test('mention uses the original live message and current direct addressee, with recipient-scoped delivery',async()=>{
  const f=fixture();await f.request('register',{password:'test-only-pass',token:'o'.repeat(70)});
  const resolve=async()=>(await f.request('resolve',{signal:{kind:'mention',roomId:'room',eventId:'m1'}})).value.notice;
  assert.equal((await resolve()).eventId,'m1');
  f.data.messages.room.m1.text='Hi @everyone';assert.equal(await resolve(),null);
  f.data.messages.room.m1.text='Hi @Friend';f.data.rooms.room.messagesClearedAt=Date.now()+1;assert.equal(await resolve(),null);
  delete f.data.rooms.room.messagesClearedAt;delete f.data.memberships.sender.room;assert.equal(await resolve(),null);
});
