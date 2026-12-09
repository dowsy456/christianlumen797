'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const fixture = require('../tests/room-loading-fixture.cjs');

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  try {
    const context = await browser.newContext({viewport:{width:1280,height:840},reducedMotion:'reduce'});
    await context.addInitScript(fixture,{count:110,latencyMs:3});
    await context.route(/^https?:\/\//,r=>r.fulfill({status:200,contentType:'application/json',body:'null'}));
    const page=await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(7000);
    await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
    await page.waitForFunction(()=>document.documentElement.dataset.appReady==='true');
    await page.fill('#login-email','vincenzo.brogna@students.pittstonarea.com');
    await page.click('#btn-go-login'); await page.fill('#login-code','TEST-USER'); await page.click('#btn-login');
    await page.waitForFunction(()=>ChatApp.currentUser && ChatApp.membershipMap.has('test'));
    const open=async room=>{
      await page.evaluate(id=>ChatApp.openRoom(id,{quiet:true}),room);
      await page.waitForFunction(id=>ChatApp.currentRoomId===id && !ChatApp.msgInitialTailPending && !ChatApp.bulkLoading && !ChatApp.roomLoadingActive,room);
      await page.evaluate(()=>ChatApp.closeToast());
    };
    await open('test');
    await page.evaluate(async()=>{
      ChatApp.$('msg-input').value='Room draft';
      ChatApp.setReplyState({key:'k00000109',userCode:'TEST-USER',username:'Tester'});
      for(const name of ['A.png','B.png']) await ChatApp.addPendingFile(new File([new Uint8Array([1,2,3])],name,{type:'image/png'}));
    });
    await open('second');
    assert.equal(await page.locator('[data-room-row="test"] .room-draft-tag').textContent(),'Draft');
    await page.evaluate(()=>ChatApp.prepareCalendarPage());
    await open('test');
    assert.deepEqual(await page.evaluate(()=>[ChatApp.$('msg-input').value,ChatApp.replyState?.key,...ChatApp.pendingFiles.map(f=>f.fileName)]),['Room draft','k00000109','A.png','B.png']);
    await page.evaluate(()=>{ChatApp.clearPendingFiles({quiet:true});ChatApp.clearReplyState({quiet:true});});
    await page.click('#btn-send');
    await page.waitForFunction(()=>!ChatApp.pendingSendCount && !ChatApp.$('msg-input').value);
    await open('second');
    assert.equal(await page.locator('[data-room-row="test"] .room-draft-tag').count(),0);
    await open('test');
    await page.fill('#msg-input','Another draft');
    const target='#messages-inner .msg-row[data-msgkey="k00000109"]';
    const menu=async()=>page.locator(target+' .bubble-time').click({button:'right'});
    await menu(); await page.click('[data-act="react"]');
    await page.locator('#emoji-popover .emoji-search').fill('red heart');
    await page.locator('#emoji-popover [data-emoji="❤️"]').click();
    await page.waitForSelector(target+' .msg-reactions button[aria-pressed="true"]');
    await page.evaluate(async()=>{
      const ref=ChatApp.db.ref('messages/test/k00000109');
      await ref.child('reactions/heart/PEER').set(true);
      await ref.child('text').set('Edited with two reactions');
    });
    await page.waitForFunction(()=>document.querySelector('[data-msgkey="k00000109"] .msg-reactions button')?.textContent.includes('2'));
    await page.click(target+' .msg-reactions button');
    await page.waitForSelector(target+' .msg-reactions button[aria-pressed="false"]');
    assert.equal(await page.locator('#msg-input').inputValue(),'Another draft');
    await menu();await page.click('[data-act="pinMessage"]');
    await menu();await page.click('[data-act="saveForMe"]');
    await page.click('#btn-pinned-messages');await page.click('[data-tab="saved"]');
    await page.waitForSelector('.pinned-message-results .room-search-result');
    assert.match(await page.locator('.pinned-message-results').textContent(),/Edited with two reactions/);
    await page.click('.pinned-message-results .room-search-jump');
    await page.waitForFunction(()=>!ChatApp.pinnedMessagePanelState);
    await menu();await page.waitForFunction(()=>document.querySelector('[data-act="saveForMe"]')?.textContent.includes('Remove from Saved'));
    await page.click('[data-act="saveForMe"]');
    assert.equal(await page.evaluate(async()=>(await ChatApp.db.ref('pinnedMessages/test/k00000109').once('value')).exists()),true);
    await page.evaluate(async()=>{
      const ref=ChatApp.db.ref('messages/test/k00000108');
      await ref.update({files:[{kind:'image',fileName:'Board.PNG',dataURL:'data:image/png;base64,YQ=='},{kind:'image',fileName:'Board.PNG',dataURL:'data:image/png;base64,Yg=='}]});
    });
    const pair='.msg-row[data-msgkey="k00000108"]';
    await page.locator(pair+' .att-item').nth(1).click({button:'right'});
    await page.click('[data-act="reply"]');
    await page.waitForFunction(()=>!!ChatApp.replyState?.attachmentId);
    const id=await page.evaluate(()=>ChatApp.replyState.attachmentId);
    await page.fill('#msg-input','This One'); await page.click('#btn-send');
    await page.waitForFunction(id=>Array.from(ChatApp.msgDataByKey.values()).some(m=>m.replyTo?.attachmentId===id && !m.__stub),id);
    await page.evaluate(async()=>{
      const ref=ChatApp.db.ref('messages/test/k00000108/files'); const files=(await ref.once('value')).val(); await ref.set([files[1]]);
    });
    await page.waitForFunction(()=>[...document.querySelectorAll('.reply-preview-snippet')].some(el=>el.textContent==='Board.PNG'));
    await page.evaluate(()=>ChatApp.db.ref('messages/test/k00000108/files').remove());
    await page.waitForFunction(()=>[...document.querySelectorAll('.reply-preview-snippet')].some(el=>el.textContent==='Attachment Unavailable'));
    await page.evaluate(()=>ChatApp.jumpToRoomMessage('k00000004',{roomId:'test'}));
    await page.waitForSelector('#back-to-reading-place');
    await page.click('#back-to-reading-place');
    await page.waitForFunction(()=>!ChatApp.jumpOrigin);
    await page.evaluate(()=>{ChatApp.closeToast();ChatApp.openVoicePopover();});
    await page.evaluate(async()=>{
      const bytes=new ArrayBuffer(44+48000*4), v=new DataView(bytes);
      const str=(i,s)=>[...s].forEach((c,j)=>v.setUint8(i+j,c.charCodeAt(0)));
      str(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,48000,true);v.setUint32(28,96000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,bytes.byteLength-44,true);
      await ChatApp.importVoiceAudio(new File([bytes],'Example.wav',{type:'audio/wav'}));
    });
    await page.click('#voice-trim');
    await page.evaluate(()=>{for (const [which,value] of [['start','.25'],['end','1.25']]){const el=ChatApp.$('voice-trim-'+which);el.value=value;el.dispatchEvent(new Event('input'));}});
    await page.click('#voice-trim'); await page.click('#voice-trim');
    await page.click('#btn-voice-stop'); await page.waitForFunction(()=>ChatApp.pendingFiles.some(f=>f.isVoiceMessage));
    const duration=await page.evaluate(async()=>{
      const ctx=new AudioContext();try {return (await ctx.decodeAudioData(await ChatApp.pendingFiles.find(f=>f.isVoiceMessage).fileObject.arrayBuffer())).duration;}finally{await ctx.close();}
    });
    assert(Math.abs(duration-1)<.002);
    await page.setViewportSize({width:390,height:840});
    await page.evaluate(async()=>{
      ChatApp.clearPendingFiles({quiet:true});
      ChatApp.$("msg-input").value="Keep after restart";
      ChatApp.setReplyState({key:"k00000109",username:"Tester",userCode:"TEST-USER"});
      for(const name of ["One.png","Two.png"]) await ChatApp.addPendingFile(new File([name],name,{type:"image/png"}));
    });
    await open("second");
    await page.waitForFunction(async()=>{
      const db=await new Promise(resolve=>{const q=indexedDB.open("chat-room-drafts"); q.onsuccess=()=>resolve(q.result);});
      const record=await new Promise(resolve=>{const q=db.transaction("attachments").objectStore("attachments").get("chat.roomDraft.TEST-USER.test");q.onsuccess=()=>resolve(q.result);});
      db.close();return record && Object.keys(record.files||{}).length===2;
    });
    const reload=async()=>{
      await page.reload();
      await page.waitForFunction(()=>document.documentElement.dataset.appReady==="true" && ChatApp.currentUser?.code==="TEST-USER" && ChatApp.membershipMap.has("test"));
      await open("test");
    };
    await reload();
    await page.waitForFunction(()=>ChatApp.pendingFiles.length===2 && ChatApp.pendingFiles.every(f=>f.fileObject instanceof Blob));
    assert.deepEqual(await page.evaluate(async()=>Promise.all(ChatApp.pendingFiles.map(f=>f.fileObject.text()))),["One.png","Two.png"]);
    assert.equal(await page.locator("#msg-input").inputValue(),"Keep after restart");
    assert.equal(await page.evaluate(()=>ChatApp.replyState.key),"k00000109");
    await open("second");
    await page.evaluate(async()=>{
      const db=await new Promise(resolve=>{const q=indexedDB.open("chat-room-drafts");q.onsuccess=()=>resolve(q.result);});
      await new Promise(resolve=>{const tx=db.transaction("attachments","readwrite");tx.objectStore("attachments").delete("chat.roomDraft.TEST-USER.test");tx.oncomplete=resolve;});
      db.close();
    });
    await reload();
    await page.waitForFunction(()=>ChatApp.pendingFiles.length===2 && ChatApp.pendingFiles.every(f=>f.needsFile&&!f.loadingDraft));
    await page.evaluate(()=>ChatApp.sendTextMessage());
    assert.equal(await page.locator("#msg-input").inputValue(),"Keep after restart");
    assert.equal(await page.getByRole("button",{name:"Reselect File",exact:true}).count(),2);
    const picker=page.waitForEvent("filechooser");
    await page.getByRole("button",{name:"Reselect File",exact:true}).first().click();
    await (await picker).setFiles({name:"One.png",mimeType:"image/png",buffer:Buffer.from("One.png")});
    assert.deepEqual(await page.evaluate(()=>ChatApp.pendingFiles.map(f=>!!f.needsFile)),[false,true]);
    assert.deepEqual(errors,[]);
    console.log('PASS Room/Calendar drafts, reactions and edits, private saves versus pins, same-name attachment reply removal, return to reading place and exported trimmed PCM');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
