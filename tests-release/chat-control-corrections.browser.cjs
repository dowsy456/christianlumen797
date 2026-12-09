'use strict';
// Chat control regressions in desktop Chrome and a touch-enabled phone viewport.
// From the source root, run node tests-release/chat-control-corrections.browser.cjs.
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const fixture=require('../tests/room-loading-fixture.cjs');
// Hold one write at the local database boundary. The app still handles the
// actual click, disabled state, error, listener cleanup and successful retry.
async function holdUnsave(page) {
  await page.evaluate(()=>{
    const records=ChatApp.pinnedMessagePanelState.ref;
    const original=records.child;
    records.child=function(id) {
      const record=original.call(this,id);
      records.child=original;
      const remove=record.remove.bind(record);
      record.remove=()=>new Promise((resolve,reject)=>{
        window.finishUnsave=async allowed=>{
          delete window.finishUnsave;
          if (allowed) resolve(await remove());
          else reject(new Error('PERMISSION_DENIED'));
        };
      });
      return record;
    };
  });
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    for (const mobile of [false,true]) {
      const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1260,height:840},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
      await context.addInitScript(fixture,{count:180,latencyMs:3});
      await context.route(/^https?:\/\//,r=>r.fulfill({status:200,contentType:'application/json',body:'null'}));
      const page=await context.newPage(), errors=[];
      page.on('pageerror',err=>errors.push(err.message));page.setDefaultTimeout(6500);
      await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
      await page.waitForFunction(()=>document.documentElement.dataset.appReady==='true');
      await page.fill('#login-email','vincenzo.brogna@students.pittstonarea.com');
      await page.click('#btn-go-login');await page.fill('#login-code','TEST-USER');await page.click('#btn-login');
      await page.waitForFunction(()=>ChatApp.currentUser && ChatApp.membershipMap.has('test'));
      await page.evaluate(()=>ChatApp.openRoom('test',{quiet:true}));
      await page.waitForFunction(()=>!ChatApp.msgInitialTailPending && !ChatApp.bulkLoading && !ChatApp.roomLoadingActive);
      await page.evaluate(()=>{ChatApp.closeToast();ChatApp.cancelRoomEntryScroll();ChatApp.stopChatBottomFollowing();});
      // No context menu has ever been opened. Exercise a jump from a middle row,
      // a wheel/scrollbar return to the exact same offset, and an end-of-room return.
      await page.waitForTimeout(700);
      await page.evaluate(()=>{const el=ChatApp.messagesEl;el.scrollTo({top:el.scrollHeight*.49,behavior:'instant'});});
      await page.waitForFunction(()=>ChatApp.messagesEl.scrollTop<ChatApp.messagesEl.scrollHeight*.6);
      const saved=await page.evaluate(()=>{const a=ChatApp.getMessageWindowAnchor();return {key:a.row.dataset.msgkey,offset:a.offset};});
      await page.evaluate(()=>ChatApp.jumpToRoomMessage('k00000178'));
      await page.waitForSelector('#back-to-reading-place');
      await page.waitForFunction(()=>ChatApp.jumpOrigin?.departed);
      await page.evaluate(saved=>{const el=ChatApp.messagesEl,row=ChatApp.msgElByKey.get(saved.key);el.scrollTop+=row.getBoundingClientRect().top-el.getBoundingClientRect().top-saved.offset;},saved);
      await page.waitForSelector('#back-to-reading-place',{state:'detached'});
      await page.evaluate(()=>{ChatApp.messagesEl.scrollTop=ChatApp.messagesEl.scrollHeight;});
      await page.waitForFunction(()=>ChatApp.isNearBottom(2));
      const far=await page.evaluate(()=>[...ChatApp.msgElByKey.keys()].sort().at(4));
      await page.evaluate(key=>ChatApp.jumpToRoomMessage(key),far);
      await page.waitForSelector('#back-to-reading-place');
      await page.waitForFunction(()=>ChatApp.jumpOrigin?.departed);
      await page.evaluate(()=>{ChatApp.messagesEl.scrollTop=ChatApp.messagesEl.scrollHeight;});
      await page.waitForSelector('#back-to-reading-place',{state:'detached'});
      console.log(mobile?'Phone':'Desktop','fresh jump, exact reading offset and live-tail return passed');
      await page.evaluate(async()=>{
        await ChatApp.db.ref('users/PEER').set({username:'actualpeer',displayName:'mIxEd Friend',createdAt:1});
        await ChatApp.db.ref('messages/test/k00000179/reactions').set({heart:{'TEST-USER':true},like:{PEER:true}});
      });
      const row='#messages-inner [data-msgkey="k00000179"]',heart=page.locator(row+' .msg-reactions button').filter({hasText:'❤️'});
      await heart.scrollIntoViewIfNeeded();
      const cdp=await context.newCDPSession(page);
      if(mobile){
        const rect=await heart.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
        await page.waitForSelector('.reaction-people-tooltip.is-visible [role=listitem]');
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      } else await heart.hover();
      const tip=page.locator('.reaction-people-tooltip.is-visible');
      assert.equal(await tip.locator('.call-viewers-label').innerText(),'Reacted');
      assert.deepEqual(await tip.getByRole('listitem').allInnerTexts(),['Tester']);
      assert.equal(await heart.getAttribute('aria-pressed'),'true');
      await page.evaluate(()=>ChatApp.db.ref('messages/test/k00000179/reactions/heart/PEER').set(true));
      await page.waitForFunction(()=>document.querySelector('.reaction-people-tooltip.is-visible')?.textContent.includes('mIxEd Friend'));
      assert.equal(await tip.getByRole('listitem').count(),2);
      await page.evaluate(()=>ChatApp.db.ref('users/PEER/displayName').set('reNamed Friend'));
      await page.waitForFunction(()=>document.querySelector('.reaction-people-tooltip.is-visible')?.textContent.includes('reNamed Friend'));
      await page.evaluate(()=>ChatApp.db.ref('messages/test/k00000179/reactions/heart/PEER').remove());
      await page.waitForFunction(()=>document.querySelectorAll('.reaction-people-tooltip.is-visible [role=listitem]').length===1);
      await page.keyboard.press('Escape');await tip.waitFor({state:'hidden'});
      await page.evaluate(()=>ChatApp.db.ref('messages/test/k00000179/text').set('Updated While Tooltip Closed'));
      await page.locator(row).getByText('Updated While Tooltip Closed',{exact:true}).waitFor();
      // Replacing a hovered row generates a fresh pointerenter even if the
      // mouse has not moved. Escape keeps that reaction dismissed.
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      assert.equal(await tip.count(),0,'a live edit must not reopen a dismissed reaction');
      if(!mobile) {
        await page.mouse.move(2,2);
        await heart.hover();
        await tip.waitFor();
        await page.keyboard.press('Escape');
        await tip.waitFor({state:'hidden'});
      }
      if(mobile) await heart.tap();else await heart.click();
      await heart.waitFor({state:'detached'});
      console.log(mobile?'Phone':'Desktop','self-only tooltip, live respondents and names, normal toggle passed');
      await page.evaluate(async()=>{
        const a=ChatApp,user=a.currentUser,vault=await a.openSavedVault(user,true);
        for(const room of ['test','second']){
          const key='k00000177';
          await vault.records.child(await vault.id(room,key)).set(await vault.seal({room,key,at:room==='test'?2:1}));
        }
        await a.toggleMessagePin({roomId:'test',key:'k00000177'},true);
        a.openPinnedMessages();
      });
      const panel=page.locator('#pinned-messages-panel'), pinned=panel.locator('article').first();
      await pinned.waitFor();const pinClass=await pinned.getByRole('button',{name:'Jump',exact:true}).getAttribute('class');
      await panel.getByRole('button',{name:'Saved',exact:true}).click();
      await page.waitForFunction(()=>document.querySelectorAll('#pinned-messages-panel .saved-message-room').length===2);
      const savedRow=panel.locator('article').filter({hasText:'Large Test Room'});
      assert.equal(await savedRow.getByRole('button',{name:'Jump',exact:true}).getAttribute('class'),pinClass);
      const geom=await savedRow.evaluate(a=>{
        const b=s=>a.querySelector(s).getBoundingClientRect();
        const title=b('.saved-message-room'), body=b('.msg-row'),jump=b('.pinned-message-jump'),unsave=b('.pinned-message-actions button:last-child');
        return {below:body.top>=title.bottom-1,aligned:Math.abs(body.left-title.left)<2,actions:jump.left>=body.right-1 && unsave.top>=jump.bottom && Math.abs(jump.left-unsave.left)<1};
      });
      assert.deepEqual(geom,{below:true,aligned:true,actions:true});
      await page.evaluate(()=>ChatApp.db.ref('messages/test/k00000177/text').set('Updated Saved Preview'));
      await savedRow.getByText('Updated Saved Preview').waitFor();
      const unsave=savedRow.getByRole('button',{name:'Unsave'});
      await page.evaluate(()=>{
        window.unsaveErrors=0;
        const show=ChatApp.showToast;
        ChatApp.showToast=function(options){
          if(options?.title==='Could Not Update Saved Messages')window.unsaveErrors++;
          return show.call(this,options);
        };
      });
      await holdUnsave(page);
      await unsave.click();
      assert.equal(await unsave.isDisabled(),true);
      await page.evaluate(()=>window.finishUnsave(false));
      await page.locator('#toast-title').getByText('Could Not Update Saved Messages',{exact:true}).waitFor();
      assert.equal(await unsave.isEnabled(),true);
      assert.equal(await panel.locator('article').count(),2);
      await page.evaluate(()=>ChatApp.closeToast());
      // A late failure must leave the private entry available and must not put
      // an error over the user's new screen. A late success still commits once.
      for (const allowed of [false,true]) {
        await holdUnsave(page);
        await unsave.click();
        assert.equal(await unsave.isDisabled(),true);
        await panel.getByRole('button',{name:'Close Pinned and Saved Messages'}).click();
        await page.evaluate(allowed=>window.finishUnsave(allowed),allowed);
        assert.equal(await panel.isVisible(),false);
        assert.equal(await page.evaluate(()=>window.unsaveErrors),1);
        await page.evaluate(()=>ChatApp.openPinnedMessages(null,[],'saved'));
        await panel.getByRole('button',{name:'Jump',exact:true}).first().waitFor();
        if(!allowed)await unsave.waitFor();else await savedRow.waitFor({state:'detached'});
      }
      assert.equal(await panel.locator('article').count(),1);
      await panel.getByRole('button',{name:'Jump',exact:true}).click();
      await page.waitForFunction(()=>ChatApp.currentRoomId==='second' && ChatApp.msgElByKey.get('k00000177')?.isConnected);
      await page.evaluate(()=>ChatApp.openRoom('test',{quiet:true}));
      await page.waitForFunction(()=>!ChatApp.bulkLoading && !ChatApp.msgInitialTailPending);
      await page.evaluate(()=>ChatApp.openPinnedMessages());await panel.getByRole('button',{name:'Unpin'}).waitFor();
      assert.deepEqual(errors,[]);
      console.log(mobile?'Phone':'Desktop','Saved geometry, source updates, denied Unsave, retry after dismissal, preserved Pin and cross-room Jump passed');
      await context.close();
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
