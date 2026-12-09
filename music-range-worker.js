/* Only the active page owns Firebase access. This worker translates the media
 * decoder's byte requests into reads of that page's verified immutable parts. */
'use strict';
const prefix = new URL('music/.play/', self.registration.scope).href;
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(prefix) || !event.clientId) return;
  event.respondWith(serve(event));
});

function readPart(client, token, part) {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => { channel.port1.close(); reject(new Error('Audio page unavailable.')); }, 20000);
    channel.port1.onmessage = ({ data }) => {
      clearTimeout(timer); channel.port1.close();
      if (data instanceof ArrayBuffer) resolve(new Uint8Array(data));
      else reject(new Error('Audio part unavailable.'));
    };
    client.postMessage({ type: 'music-part-v1', token, part }, [channel.port2]);
  });
}
async function serve(event) {
  const url = new URL(event.request.url), size = Number(url.searchParams.get('size'));
  const token = url.pathname.split('/').pop(), mime = url.searchParams.get('mime') || '';
  const chunk = 192 * 1024;
  if (!/^[a-f0-9-]{36}$/.test(token) || !/^audio\/[a-z0-9.+-]+$/i.test(mime) ||
      !Number.isSafeInteger(size) || size <= 0 || size > 100 * 1024 * 1024) return new Response(null, { status: 400 });
  const range = event.request.headers.get('Range'), match = range && /^bytes=(\d*)-(\d*)$/i.exec(range);
  let start = 0, end = size - 1;
  if (range) {
    if (!match || (!match[1] && !match[2])) start = size;
    else if (!match[1]) start = Math.max(0, size - Number(match[2]));
    else { start = Number(match[1]); if (match[2]) end = Math.min(end, Number(match[2])); }
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  }
  const client = await self.clients.get(event.clientId);
  if (!client) return new Response(null, { status: 410 });
  const headers = { 'Content-Type': mime, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
  let offset = start, canceled = false;
  const body = new ReadableStream({
    async pull(controller) {
      const index = Math.floor(offset / chunk), bytes = await readPart(client, token, index);
      if (canceled) return;
      const from = offset % chunk, length = Math.min(bytes.length - from, end - offset + 1);
      if (length <= 0) throw new Error('Invalid audio part.');
      controller.enqueue(bytes.subarray(from, from + length));
      offset += length;
      if (offset > end) controller.close();
    },
    cancel() { canceled = true; }
  });
  return new Response(body, { status: range ? 206 : 200, headers });
}
/* Notification subscriptions are opt-in and their delivery binding is revoked on sign-out. */
const bindingCache='chat-closed-alerts-v1';
const bindingURL=new URL('.chat-alert-binding',self.registration.scope).href;
async function currentBinding(){
  const data=await(await caches.open(bindingCache)).match(bindingURL);return data?data.json():null;
}
self.addEventListener('push',event=>{
  event.waitUntil((async()=>{
    let signal;try{signal=event.data?.json();}catch{return;}
    const binding=await currentBinding();if(!binding || signal?.deviceId!==binding.deviceId)return;
    const tag=signal.kind==='mention'?signal.roomId+'/'+signal.eventId:'ring:'+signal.eventId;
    const existing=await self.registration.getNotifications({tag});
    if(signal.kind==='cancel'){for(const n of existing)n.close();return;}
    const response=await fetch('https://us-central1-chatappv6-e9da9.cloudfunctions.net/closedAlerts',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',body:JSON.stringify({...binding,action:'resolve',signal})});
    if(!response.ok)return;
    const {notice}=await response.json();
    if(!notice || notice.expiresAt<=Date.now() || (await currentBinding())?.deviceId!==binding.deviceId){for(const n of existing)n.close();return;}
    if(existing.length)return;
    const pages=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    if(pages.some(page=>page.focused && page.visibilityState==='visible'))return;
    const ring=notice.kind==='ring';
    await self.registration.showNotification(notice.title,{tag,body:ring?notice.roomName:notice.body,renotify:false,
      data:{deviceId:binding.deviceId,code:binding.code,roomId:notice.roomId,ringId:ring?notice.eventId:'',messageKey:ring?'':notice.eventId,expiresAt:notice.expiresAt},
      ...(ring?{actions:[{action:'answer',title:'Answer'},{action:'decline',title:'Decline'}]}:{})});
  })());
});
self.addEventListener('notificationclick',event=>{
  const data=event.notification.data;
  if(!data?.deviceId)return;
  event.notification.close();
  event.waitUntil((async()=>{
    if((await currentBinding())?.deviceId!==data.deviceId || data.expiresAt<=Date.now())return;
    const action={...data,action:event.action || (data.ringId?'openRoom':'openMention')};
    const page=(await self.clients.matchAll({type:'window'}))[0];
    if(page){await page.focus();page.postMessage({type:'closed-alert-action',action});return;}
    const url=new URL('index.html',self.registration.scope);
    url.searchParams.set('closedAlert',JSON.stringify(action));await self.clients.openWindow(url);
  })());
});
self.addEventListener('fetch',event=>{
  const inboxURL=new URL('share-inbox',self.registration.scope).href;
  if(event.request.method==='POST' && event.request.url===inboxURL)event.respondWith((async()=>{
    const form=await event.request.formData();
    const files=form.getAll('photos').filter(file=>file instanceof File && file.type.startsWith('image/'));
    const text=[form.get('text'),form.get('url')].filter(value=>typeof value==='string' && value).filter((v,i,a)=>a.indexOf(v)===i).join('\n') || String(form.get('title')||'');
    const id=crypto.randomUUID();
    const target=new URL('index.html',self.registration.scope);
    const descriptor={id,text,overflow:files.length>12,files:[]};
    const cache=await caches.open('chat-share-inbox-v1');
    // Bound abandoned shares to one pending system import on this installation.
    for(const existing of await cache.keys())await cache.delete(existing);
    if(!descriptor.overflow)for(const [i,file] of files.entries()){
      const url=new URL('.share/'+id+'/'+i,self.registration.scope).href;
      await cache.put(url,new Response(file,{headers:{'Content-Type':file.type}}));
      descriptor.files.push({url,name:file.name,type:file.type,size:file.size});
    }
    await cache.put(new URL('.share/'+id,self.registration.scope).href,new Response(JSON.stringify(descriptor)));
    target.searchParams.set('incomingShare',id);
    return Response.redirect(target.href,303);
  })());
});
