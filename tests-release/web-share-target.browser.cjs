'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'), mock=require('../tests/firebase-mock.js');
(async()=>{
  const root=path.resolve(__dirname,'..');
  const server=http.createServer((req,res)=>{
    const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+u.pathname);
    if(!file.startsWith(root+path.sep) || !fs.existsSync(file)){res.writeHead(404);res.end();return;}
    const mime={'.js':'application/javascript','.html':'text/html','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png'};
    res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const context=await browser.newContext();await context.addInitScript(mock);
    const p=await context.newPage();await p.route(/^https:/,route=>route.fulfill({body:'null',contentType:'application/json'}));
    await p.goto(base+'/index.html');
    await p.waitForFunction(()=>document.documentElement.dataset.appReady==='true' && !!navigator.serviceWorker.controller);
    await p.fill('#login-email','vincenzo.brogna@students.pittstonarea.com');await p.click('#btn-go-login');
    await p.fill('#login-code','TEST-USER');await p.click('#btn-login');
    await p.waitForFunction(()=>ChatApp.membershipMap.has('test'));
    await p.evaluate(async()=>{await ChatApp.openRoom('test');const input=ChatApp.$('msg-input');input.value='Existing room draft';input.dispatchEvent(new Event('input',{bubbles:true}));ChatApp.suspendCalendarChatDraft();});
    const route=await p.evaluate(async()=>{
      const data=new FormData();data.append('text','Shared text');data.append('photos',new File(['photo A'],'a.png',{type:'image/png'}));data.append('photos',new File(['photo B'],'b.png',{type:'image/png'}));
      const result=await fetch('share-inbox',{method:'POST',body:data});return result.url;
    });
    assert.ok(route.includes('incomingShare='));
    await p.goto(route);
    await p.getByRole('dialog',{name:'Share to Room'}).getByRole('button',{name:'Test Room'}).click();
    await p.waitForFunction(()=>ChatApp.pendingFiles.length===2);
    assert.deepEqual(await p.evaluate(()=>ChatApp.pendingFiles.map(f=>f.fileName)),['a.png','b.png']);
    assert.equal(await p.locator('#msg-input').inputValue(),'Existing room draft\nShared text');
    await p.waitForFunction(()=>!location.search.includes('incomingShare'));
    console.log('Web App Manifest share target POST, service-worker storage, two photo files and preserved draft verified.');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
