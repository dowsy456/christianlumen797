'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { createSharedFirebaseBackend } = require('../tests/shared-firebase-backend.cjs');

(async()=>{
  const backend=createSharedFirebaseBackend(2);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  try {
    const states=[];
    for (const width of [1280,390]) {
      const context=await browser.newContext({viewport:{width,height:900}});
      await backend.bind(context);
      await context.route(/^https?:\/\//,r=>r.fulfill({status:200,contentType:'application/json',body:'null'}));
      const p=await context.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
      await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
      await p.waitForFunction(()=>document.documentElement.dataset.appReady==='true');
      await p.fill('#login-email','vincenzo.brogna@students.pittstonarea.com');await p.click('#btn-go-login');await p.fill('#login-code','P1');await p.click('#btn-login');
      await p.waitForFunction(()=>ChatApp.membershipMap.has('test') && ChatApp.calendarState?.ready && ChatApp.calendarState?.connected);
      states.push(p);
    }
    const [a,b]=states;
    await a.evaluate(async()=>{
      await ChatApp.db.ref('rooms/test/private').set(true);
      await ChatApp.db.ref('messages/test/game-night').set({userCode:'P1',username:'Author',createdAt:Date.now(),t:'text',poll:{
        question:'Which Game?',options:[{id:'o1',text:'Race Night'},{id:'o2',text:'Cards'}],votes:{P2:{options:['o1']}},endsAt:Date.now()-1000,endedAt:Date.now()-999
      }});
    });
    const form=p=>p.locator('.calendar-editor-new');
    const poll=p=>p.locator('[data-msgkey="game-night"] [data-calendar-source-poll]');
    const openRoom=async p=>{
      await p.evaluate(async()=>{await ChatApp.openRoom('test',{quiet:true});ChatApp.closeToast();ChatApp.closeMobileDrawers();});
      await p.waitForFunction(()=>!ChatApp.msgInitialTailPending && !ChatApp.roomLoadingActive);
    };
    const day=await a.evaluate(()=>ChatApp.calendarState.today);
    const choose=async p=>{
      await poll(p).click();
      await p.locator('.calendar-date-picker-pop [data-date="'+day+'"]').click();
    };
    await Promise.all(states.map(openRoom));
    const footer = a.locator('[data-msgkey="game-night"] .poll-footer');
    const hoveredInk = async button => {
      await button.hover();
      await button.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
      return button.evaluate(el => {
        const style = getComputedStyle(el);
        return [style.color, style.textShadow, style.textDecorationLine, style.backgroundColor];
      });
    };
    const votesInk = await hoveredInk(footer.locator('.poll-view-votes'));
    assert.notEqual(votesInk[1], 'none');
    assert.equal(votesInk[2], 'none');
    assert.deepEqual(await hoveredInk(poll(a)), votesInk);
    await a.fill('#msg-input','Park my room draft');
    await poll(a).click();await a.locator('.calendar-date-picker-pop [data-action="close"]').click();
    assert.equal(await a.locator('#msg-input').inputValue(),'Park my room draft');
    await a.evaluate(date=>ChatApp.showCalendarPage(date),day);await form(a).locator('textarea').fill('Keep this first');
    await openRoom(a);await choose(a);await form(a).locator('textarea').waitFor();
    assert.equal(await form(a).locator('textarea').inputValue(),'Keep this first');
    await form(a).locator('textarea').fill('');
    await openRoom(a);await Promise.all(states.map(choose));
    for(const p of states) {
      await p.waitForFunction(()=>document.querySelector('.calendar-editor-new textarea')?.value==='Race Night');
      assert.equal(await form(p).locator('.calendar-poll-scope').isVisible(),true);
    }
    assert.equal(backend.get('calendar/pollNotes'),null);
    await form(a).locator('textarea').fill('Edited Desktop Plan');await form(b).locator('textarea').fill('Edited Phone Plan');
    await Promise.all(states.map(p=>form(p).locator('.calendar-editor-save').click()));
    await a.waitForFunction(()=>Object.keys(ChatApp.calendarState.notes[ChatApp.calendarState.today] || {}).length===1);
    const publications=Object.values(backend.get('calendar/years/'+day.slice(0,4)+'/'+day));
    assert.equal(publications.length,1);
    assert(['Edited Desktop Plan','Edited Phone Plan'].includes(publications[0].text));
    assert.equal(Object.keys(backend.get('calendar/pollNotes')).length,1);
    await Promise.all(states.map(openRoom));
    assert.equal(await a.locator('#msg-input').inputValue(),'Park my room draft');
    for(const p of states) await p.waitForFunction(()=>document.querySelector('[data-msgkey="game-night"] [data-calendar-source-poll]')?.textContent==='View Note');
    await poll(b).click();
    await b.waitForFunction(()=>ChatApp.getStoredPlace()==='calendar:'+ChatApp.calendarState.today);
    assert.equal(await b.locator('.calendar-note-bubble').first().textContent(),publications[0].text);
    // A saved reference follows the account across independent local profiles.
    await Promise.all(states.map(openRoom));
    const menu=async p=>p.locator('[data-msgkey="game-night"] .bubble-time').click({button:'right'});
    await menu(a);await a.click('[data-act="saveForMe"]');
    await a.waitForFunction(async()=>!!(await ChatApp.db.ref('savedMessages/P1').once('value')).val());
    const stored=JSON.stringify(backend.get('savedMessages/P1'));
    assert(!stored.includes('game-night') && !stored.includes('test'));
    await b.click('#btn-pinned-messages');await b.click('[data-tab="saved"]');
    await b.waitForSelector('.pinned-message-results .room-search-result');
    assert.match(await b.locator('.pinned-message-results').textContent(),/Which Game/);
    await b.evaluate(()=>ChatApp.closePinnedMessages());
    // Concurrent votes use separate accounts and a shared transactional database.
    const third=await browser.newContext({viewport:{width:390,height:840}});
    await backend.bind(third);
    await third.route(/^https?:\/\//,r=>r.fulfill({status:200,contentType:'application/json',body:'null'}));
    const c=await third.newPage();c.on('pageerror',e=>errors.push(e.message));
    await c.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
    await c.fill('#login-email','vincenzo.brogna@students.pittstonarea.com');await c.click('#btn-go-login');await c.fill('#login-code','P2');await c.click('#btn-login');
    await c.waitForFunction(()=>ChatApp.membershipMap.has('test'));await openRoom(c);
    assert.equal(await c.locator('[data-calendar-source-poll]').count(),0);
    await Promise.all([a,c].map(p=>p.evaluate(()=>ChatApp.toggleReaction('test','game-night','like'))));
    await Promise.all([a,c].map(p=>p.waitForFunction(()=>document.querySelector('[data-msgkey="game-night"] .msg-reactions button')?.textContent.includes('2'))));
    await c.click('#btn-pinned-messages');await c.click('[data-tab="saved"]');
    await c.getByText('No Saved Messages',{exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS Private poll date selection, cancel, prior note and room drafts, audience label, edited publication, atomic race between two browser sessions and View Note');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
