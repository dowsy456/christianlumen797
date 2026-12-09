'use strict';
const crypto = require('node:crypto');
const { getDatabase } = require('firebase-admin/database');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { onRequest } = require('firebase-functions/v2/https');
const { onValueWritten } = require('firebase-functions/v2/database');
const webpush = require('web-push');

const db = () => getDatabase();
const store = () => getFirestore('chat-alerts');
const devices = () => store().collection('deliveryDevices');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const { authenticate, safe } = require('./account-auth');
const value = async path => (await db().ref(path).get()).val();
const member = entry => entry === true || !!(entry && typeof entry==='object' && !Array.isArray(entry));
const qualifiedDevice = s => typeof s==='string' && /^[a-f\d-]{36}$/.test(s);
const qualifiedSecret = s => typeof s==='string' && /^[\da-f]{64}$/.test(s);
const publicAndroidId = () => /^1:355141406495:android:[a-f\d]+$/i.test(process.env.ANDROID_ALERTS_APP_ID || '') ? process.env.ANDROID_ALERTS_APP_ID : '';
async function vapid() {
  const ref=store().doc('deliveryConfig/webPush');
  return store().runTransaction(async tx=>{
    const snap=await tx.get(ref);
    if(snap.exists) return snap.data();
    const keys=webpush.generateVAPIDKeys();tx.create(ref,keys);return keys;
  });
}
function validWebSubscription(sub) {
  try {
    const url=new URL(sub.endpoint);
    const allowed=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','notify.windows.com'];
    return url.protocol==='https:' && !url.port && !url.username && !url.password &&
      allowed.some(host=>url.hostname===host || url.hostname.endsWith('.'+host)) &&
      /^[\w-]{87}$/.test(sub.keys.p256dh) && /^[\w-]{22}$/.test(sub.keys.auth);
  } catch {return false;}
}
function live(entry,now) {
  const t=Number(entry?.updatedAt || entry?.joinedAt || 0);
  return !!entry?.sessionId && t>now-90000;
}
async function resolveNotice(code,signal) {
  const {roomId,eventId,kind}=signal;
  if(!safe(code)||!safe(roomId)||!safe(eventId)||!['ring','mention'].includes(kind))return null;
  const now=Date.now();
  const [joined,room,user]=await Promise.all([value('memberships/'+code+'/'+roomId),value('rooms/'+roomId),value('users/'+code)]);
  if(!member(joined) || !room || !user || user.settings?.pushNotifications===false ||
     user.notificationStatus==='dnd' && (!Number(user.notificationStatusExpiresAt) || user.notificationStatusExpiresAt>now))return null;
  const roomName=String(room.name || room.roomName || roomId);
  if(kind==='ring') {
    const call=await value('calls/'+roomId), ring=call?.rings?.[code];
    const expiresAt=Number(ring?.createdAt||0)+30000;
    if(!ring || ring.id!==eventId || ring.to!==code || !safe(ring.from) || ring.instanceId!==call.instanceId ||
       expiresAt<=now || expiresAt>now+30000 || live(call.members?.[code],now) || !live(call.members?.[ring.from],now) ||
       !member(await value('memberships/'+ring.from+'/'+roomId)))return null;
    const caller=await value('users/'+ring.from);
    return {kind,eventId,roomId,roomName,title:String(caller?.displayName || caller?.username || 'Incoming Call'),expiresAt};
  }
  const message=await value('messages/'+roomId+'/'+eventId);
  const expiresAt=Number(message?.createdAt || 0)+300000;
  if(!message || message.deleted || !safe(message.userCode) || message.userCode===code || expiresAt<=now || expiresAt>now+300000 ||
      Number(message.createdAt)<=Number(room.messagesClearedAt||0) || !member(await value('memberships/'+message.userCode+'/'+roomId)))return null;
  const mentions=Array.from(String(message.text||'').matchAll(/(^|\s)@([A-Za-z0-9_]{1,32})\b/g),match=>match[2].toLowerCase());
  if(!mentions.includes(String(user.username||'').toLowerCase()))return null;
  return {kind,eventId,roomId,roomName,title:String(message.displayName || message.username || roomName),body:String(message.text||'').slice(0,200),expiresAt};
}

exports.closedAlerts = onRequest({region:'us-central1',cors:true,maxInstances:6},async(req,res)=>{
  res.set('Cache-Control','no-store');
  if(req.method!=='POST' || !req.is('application/json'))return res.sendStatus(400);
  const {action,deviceId,secret,code,subscription,token}=req.body||{};
  try {
    if(action==='capability') {const keys=await vapid();return res.json({publicKey:keys.publicKey,androidAppId:publicAndroidId(),androidApiKey:process.env.ANDROID_ALERTS_API_KEY||''});}
    if(!qualifiedDevice(deviceId) || !qualifiedSecret(secret))return res.sendStatus(400);
    const ref=devices().doc(deviceId);
    if(action==='register') {
      if(!await authenticate(code,req.body.password,value))return res.sendStatus(403);
      const native=typeof token==='string' && /^[A-Za-z0-9_:\-]{40,4096}$/.test(token) && !!publicAndroidId();
      if(!native && !validWebSubscription(subscription))return res.sendStatus(400);
      const ok=await store().runTransaction(async tx=>{
        const previous=await tx.get(ref);
        if(previous.exists && previous.get('secretHash')!==hash(secret))return false;
        tx.set(ref,{code,secretHash:hash(secret),...(native?{token}:{subscription}),updatedAt:Date.now()});return true;
      });
      return res.sendStatus(ok?204:403);
    }
    const snap=await ref.get(),record=snap.data();
    if(!record || record.secretHash!==hash(secret))return res.sendStatus(403);
    if(action==='revoke'){await ref.delete();return res.sendStatus(204);}
    if(action==='rotate' && record.token && typeof token==='string' && /^[A-Za-z0-9_:\-]{40,4096}$/.test(token)){
      await ref.update({token,updatedAt:Date.now()});return res.sendStatus(204);
    }
    if(action==='resolve')return res.json({notice:await resolveNotice(record.code,req.body.signal||{})});
    return res.sendStatus(400);
  } catch {return res.sendStatus(503);}
});
async function deliver(code,signal) {
  if(!safe(code)||!safe(signal.eventId))return;
  const clients=await devices().where('code','==',code).get();
  if(clients.empty)return;
  if(signal.kind!=='cancel' && !await resolveNotice(code,signal))return;
  const keys=await vapid();
  await Promise.all(clients.docs.map(async client=>{
    const {token,subscription}=client.data(), data={...signal,deviceId:client.id};
    try {
      if(token)await getMessaging().send({token,data,android:{priority:'high',ttl:signal.kind==='mention'?300000:30000}});
      else await webpush.sendNotification(subscription,JSON.stringify(data),{TTL:signal.kind==='mention'?300:30,urgency:'high',vapidDetails:{subject:'https://github.com/dowsy456',...keys}});
    }catch(error){
      if([404,410].includes(error.statusCode)||error.code==='messaging/registration-token-not-registered') {
        await client.ref.delete({lastUpdateTime:client.updateTime}).catch(()=>{});return;
      }
      throw new Error('Notification Delivery Unavailable');
    }
  }));
}
const trigger = ref => ({ref,region:'us-central1',retry:true});
exports.closedRing = onValueWritten(trigger('/calls/{roomId}/rings/{code}'),async event=>{
  const {roomId,code}=event.params,before=event.data.before.val(),after=event.data.after.val();
  if(before?.id && before.id!==after?.id)await deliver(code,{kind:'cancel',roomId,eventId:before.id});
  if(after?.id && before?.id!==after.id)await deliver(code,{kind:'ring',roomId,eventId:after.id});
});
exports.closedRingAnswered = onValueWritten(trigger('/calls/{roomId}/members/{code}'),async event=>{
  if(event.data.before.val()?.sessionId===event.data.after.val()?.sessionId || !event.data.after.val()?.sessionId)return;
  const {roomId,code}=event.params,ring=await value('calls/'+roomId+'/rings/'+code);
  if(ring?.id)await deliver(code,{kind:'cancel',roomId,eventId:ring.id});
});
exports.closedMention = onValueWritten(trigger('/pings/{code}/{roomId}/{pingId}'),async event=>{
  const rec=event.data.after.val();
  if(rec && !event.data.before.exists() && safe(rec.msgKey))await deliver(event.params.code,{kind:'mention',roomId:event.params.roomId,eventId:rec.msgKey});
});
