// Exercise the owning screens against the isolated database at both viewport sizes.
const assert = require("node:assert/strict");
const {pathToFileURL} = require("node:url");
const path = require("node:path");
const {chromium} = require("playwright");
const firebase = require("../tests/firebase-mock.js");

async function check(browser,width) {
  const context = await browser.newContext({viewport:{width,height:850},hasTouch:width<600});
  await context.addInitScript(firebase);
  await context.route(/^https?:/,route => route.fulfill({status:200,contentType:"application/json",body:"null"}));
  const page = await context.newPage(), errors=[];
  try {
    page.on("pageerror",err => errors.push(err.message));
    await page.goto(pathToFileURL(path.resolve(__dirname,"../index.html")).href);
    await page.waitForFunction(() => document.documentElement.dataset.appReady === "true");
    await page.fill("#login-email","vincenzo.brogna@students.pittstonarea.com");
    await page.click("#btn-go-login"); await page.fill("#login-code","TEST-USER"); await page.click("#btn-login");
    await page.waitForFunction(() => ChatApp.currentUser?.code === "TEST-USER");
    await page.evaluate(async () => {
      await ChatApp.openRoom("test",{quiet:true}); ChatApp.closeToast();
      await __testDatabase.ref("htmlHub/meta/fixture").set({title:"My Orbit",fileName:"MixedCase.html",byteSize:4050,ownerCode:ChatApp.currentUser.code,ownerUsername:"MixedCase",schemaVersion:3});
      await ChatApp.openHtmlHubModal("list");
    });
    await page.fill("#html-hub-search-input","Orb");
    await page.click('[data-html-options-id="fixture"]'); await page.click('[data-html-hub-menu-act="rename"]');
    assert.equal(await page.inputValue("#html-title-edit"),"My Orbit");
    assert.equal(await page.locator("#btn-modal-close").isVisible(),false);
    await page.fill("#html-title-edit","My Orbit 2"); await page.keyboard.press("Enter");
    await page.waitForFunction(()=>document.querySelector(".html-hub-card-title")?.textContent==="My Orbit 2");
    assert.equal(await page.inputValue("#html-hub-search-input"),"Orb");
    await page.click('[data-html-options-id="fixture"]'); await page.click('[data-html-hub-menu-act="delete"]');
    assert(await page.getByRole("dialog",{name:"Delete HTML File"}).isVisible());
    await page.keyboard.press("Escape");
    assert.equal(await page.locator('[data-html-options-id="fixture"]').count(),1);
    await page.evaluate(()=>{ChatApp.closeModal(); ChatApp.openTimeDisplayModal();});
    await page.click("#time-display-modal-set");
    const zone = page.getByText("Eastern Time", {exact:true});
    await zone.dblclick();
    assert.equal(await page.evaluate(() => getSelection().toString()), "");
    assert.equal(await zone.evaluate(el => getComputedStyle(el).userSelect), "none");
    const zoneBox = await zone.boundingBox();
    await page.mouse.move(zoneBox.x + 2, zoneBox.y + zoneBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(zoneBox.x + 64, zoneBox.y + zoneBox.height / 2, {steps:8});
    await page.mouse.up();
    assert.equal(await page.evaluate(() => getSelection().toString()), "");
    await page.fill("#timer-hour", "3");
    assert.equal(await page.inputValue("#timer-hour"), "3");
    await page.click('[data-mode="duration"]'); await page.click('[data-minutes="15"]');
    await page.keyboard.press("Escape"); assert.equal(await page.evaluate(()=>!!ChatApp.timerTargetMs),false);
    await page.click("#time-display-modal-set"); await page.click('[data-mode="duration"]'); await page.click('[data-minutes="15"]');
    await page.getByRole("button",{name:"Start",exact:true}).click();
    assert.equal(await page.evaluate(()=>ChatApp.timerTargetMs-ChatApp.timerStartedAtMs),900000);
    assert(await page.locator("#time-display-modal-clear").isVisible());
    await page.click("#time-display-modal-clear");
    await page.evaluate(()=>{ChatApp.closeModal(); ChatApp.openNotepadModal();});
    await page.fill("#notepad-filename","InCase.txt"); await page.fill("#notepad-editor","my Selected text");
    await page.locator("#notepad-editor").evaluate(el=>el.setSelectionRange(3,11));
    await page.click("#btn-notepad-new");
    await page.reload(); await page.waitForFunction(()=>ChatApp.currentUser?.code === "TEST-USER");
    await page.evaluate(()=>ChatApp.openNotepadModal()); await page.click("#notepad-restore");
    assert.equal(await page.inputValue("#notepad-filename"),"InCase.txt");
    assert.deepEqual(await page.locator("#notepad-editor").evaluate(el=>[el.value,el.selectionStart,el.selectionEnd]),["my Selected text",3,11]);
    await page.click("#btn-notepad-new"); await page.fill("#notepad-editor","new"); assert.equal(await page.locator("#notepad-restore").isVisible(),false);
    await page.evaluate(()=>{ChatApp.closeModal(); ChatApp.openMusicPlaylistEditor();});
    assert.equal(await page.getAttribute("#music-playlist-name","placeholder"),"Playlist Name");
    await page.evaluate(()=>{ChatApp.closeModal(); const {avatar}=ChatApp.createPollUserIdentity("temp",{username:"MixedName",displayName:"iLikeCSS"}); avatar.id="guide-avatar"; document.body.append(avatar);});
    await page.locator('#guide-avatar[data-tooltip="iLikeCSS"]').waitFor({state:"attached"});
    assert.equal(await page.getAttribute("#guide-avatar","aria-label"),"Open Profile for iLikeCSS");
    await page.evaluate(async () => {
      ChatApp.closeModal(); await ChatApp.openRoom("test",{quiet:true});
      if (document.body.dataset.mobileUi === "1") ChatApp.setMobileDrawer("navigation");
      const id="test", code=ChatApp.currentUser.code;
      await __testDatabase.ref(`rooms/${id}`).update({private:true,password:"cAsE!",createdBy:code});
      ChatApp.roomsMetaCache.set(id,{...ChatApp.roomsMetaCache.get(id),private:true,password:"cAsE!",createdBy:code});
      ChatApp.openRoomPasswordModal(id);
    });
    assert.equal(await page.inputValue("#room-password-display"),"cAsE!");
    await page.keyboard.press("Escape");
    await page.evaluate(()=>{ if(document.body.dataset.mobileUi==="1") ChatApp.setMobileDrawer("navigation"); ChatApp.closeToast(); ChatApp.currentUser.username="Vinny"; ChatApp.confirmClearRoomMessages("test"); });
    assert.equal(await page.locator(".control-layer-confirm").count(),0);
    const anchored = await page.evaluate(() => {
      const r = document.querySelector('[data-room-row="test"]').getBoundingClientRect();
      const form = document.querySelector(".control-layer-card");
      return Math.abs(parseFloat(form.style.left) - Math.max(8,Math.min(r.left,innerWidth-form.offsetWidth-8))) < 2;
    });
    assert(anchored);
    for (const label of [".control-layer-card header strong", ".control-layer-fields span"]) {
      const node = page.locator(label).first();
      const box = await node.boundingBox();
      await page.mouse.move(box.x + 2, box.y + box.height / 2);
      await page.mouse.down(); await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2, {steps:6}); await page.mouse.up();
      assert.equal(await page.evaluate(() => getSelection().toString()), "");
      assert.equal(await node.evaluate(el => getComputedStyle(el).userSelect), "none");
    }
    await page.getByRole("button",{name:"Close Clear Messages"}).click();
    await page.evaluate(()=>{ChatApp.closeMobileDrawers();ChatApp.openPinnedMessages();});
    const empty = page.locator("#pinned-messages-panel .room-search-empty");
    const sizes = [];
    for (const tab of ["Pinned","Saved"]) {
      await page.locator("#pinned-messages-panel").getByRole("button",{name:tab,exact:true}).click();
      await empty.filter({hasText:"No "+tab+" Messages"}).waitFor();
      await empty.dblclick();
      assert.equal(await page.evaluate(()=>getSelection().toString()),"");
      sizes.push(await empty.evaluate(el=>[el.clientHeight,el.clientWidth,getComputedStyle(el).padding,getComputedStyle(el).fontSize,getComputedStyle(el).userSelect]));
    }
    assert.deepEqual(sizes[0],sizes[1]); assert.equal(sizes[0][4],"none");
    await page.evaluate(()=>ChatApp.closePinnedMessages());

    await page.evaluate(async () => {
      ChatApp.closeControlLayer?.(); ChatApp.closeModal();
      const me = ChatApp.currentUser.username, other = "Caden", names = new Set([me,other,"Tester","Vinny"]);
      ChatApp._findConfiguredScheduleUsername = value => names.has(value) ? value : null;
      ChatApp.schedulesPeopleByUsername.set(other,{username:other,displayName:"fRiEnD"});
      ChatApp.getScheduleRows = (type,person) => person===other ? [
        {key:"lunch",className:"Lunch",time:"11:00 AM – 11:30 AM",room:"B5"},
        {key:"empty",className:"",label:"Lunch",time:"11:30 AM – 12:00 PM"}
      ] : [{key:"free",className:"Free Period",time:type==="half" ? "11:25 AM – 11:50 AM" : "11:15 AM – 11:50 AM",room:"A6"}];
      ChatApp.showSchedulesPage(other); ChatApp.schedulesState.person=other; ChatApp.scheduleType="half"; ChatApp.renderSchedulesUI();
    });
    await page.click("[data-sched-compare]");
    const both=page.locator(".schedule-comparison .sched-grid-row").filter({hasText:"Both Free"});
    assert.equal(await both.count(),1,await page.locator(".sched-page").innerText()); assert.match(await both.innerText(),/11:25 AM – 11:30 AM/);
    await page.click("[data-sched-compare]"); assert.equal(await page.locator(".schedule-comparison").count(),0);
    assert.deepEqual(errors,[]);
    console.log("PASS",width,"HTML edit and delete cancellation, timer, Notepad recovery, playlist placeholder, poll avatar");
  } finally {await context.close();}
}
(async()=>{const browser=await chromium.launch({channel:"chrome",headless:true});try{for(const width of [1440,390]) await check(browser,width);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
