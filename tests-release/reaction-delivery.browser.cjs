'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const fixture = require('../tests/room-loading-fixture.cjs');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 840 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(fixture, { count: 8, latencyMs: 3 });
    await ctx.route(/^https?:\/\//, route => route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }));
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await page.waitForFunction(() => document.documentElement.dataset.appReady === 'true');
    await page.fill('#login-email', 'vincenzo.brogna@students.pittstonarea.com');
    await page.click('#btn-go-login'); await page.fill('#login-code', 'TEST-USER'); await page.click('#btn-login');
    await page.waitForFunction(() => ChatApp.membershipMap.has('test'));
    await page.evaluate(async video => {
      const app = ChatApp, key = 'k00000007', room = 'test';
      const film = { id: 'film', name: 'Film', kind: 'video', mimeType: 'video/webm' };
      await app.db.ref('stickers/meta/film').set({ ...film, state: 'ready' });
      await app.db.ref('stickers/assets/film').set({ dataChunkCount: 1, dataURL: 'data:video/webm;base64,' + video });
      // Two alternating one-pixel palette frames, 170 ms each.
      await app.db.ref('stickers/assets/flash').set({ dataChunkCount: 1,
        dataURL: 'data:image/gif;base64,R0lGODlhAQABAIAAAMwiAACqMyH/C05FVFNDQVBFMi4wAwEAAAAh+QQAEQAAACwAAAAAAQABAAACAkQBACH5BAARAAAALAAAAAABAAEAAAICTAEAOw==' });
      const messageRef = app.db.ref('messages/test/' + key);
      await messageRef.update({ text: 'Reaction Film', sticker: film, pinned: true, reactions: { like: { PEER: true } } });
      await app.db.ref('pinnedMessages/test/' + key).set((await messageRef.once('value')).val());
      await app.openRoom(room, { quiet: true });
      const row = '#messages-inner [data-msgkey="' + key + '"]';
      window.testReaction = {
        film, key, messageRef, row: () => document.querySelector(row),
        toggle: choice => app.toggleReaction(room, key, choice),
        chip: id => document.querySelector(row + ' [data-reaction-id="' + id + '"]'),
        hold() {
          const ref = app.db.ref;
          app.db.ref = function (path) {
            const record = ref.call(this, path);
            if (path === 'messages/test/' + key) {
              app.db.ref = ref;
              const write = record.transaction.bind(record);
              record.transaction = (...args) => new Promise((resolve, reject) => {
                window.testReaction.release = ok => {
                  delete window.testReaction.release;
                  if (ok) resolve(write(...args));
                  else reject(new Error('Permission Denied'));
                };
              });
            }
            return record;
          };
        }
      };
    }, fs.readFileSync(path.resolve(__dirname, 'fixtures/video-controls.webm')).toString('base64'));
    await page.waitForFunction(() => testReaction.row()?.querySelector('.sticker-message video')?.readyState >= 2);
    const immediate = await page.evaluate(() => {
      const t = testReaction;
      t.rowNode = t.row(); t.body = t.row().querySelector('.bubble-text'); t.video = t.row().querySelector('video');
      t.like = t.chip('like');
      t.hold();
      const start = performance.now();
      t.like.click();
      return { elapsed: performance.now() - start, pressed: t.like.getAttribute('aria-pressed'), count: t.like.textContent };
    });
    assert.equal(immediate.pressed, 'true');
    assert.match(immediate.count, /2$/);
    await page.waitForFunction(() => typeof testReaction.release === 'function');
    // A remote member's vote must merge while the local write is pending.
    await page.evaluate(() => testReaction.messageRef.child('reactions/like/SECOND').set(true));
    await page.waitForFunction(() => testReaction.like.textContent.endsWith('3'));
    assert.equal(await page.evaluate(() => {
      const t = testReaction;
      t.like.click();
      return t.like.getAttribute('aria-pressed');
    }), 'false');
    await page.evaluate(() => testReaction.release(true));
    await page.waitForFunction(() => testReaction.like.textContent.endsWith('2'));
    await page.evaluate(async () => {
      const t = testReaction;
      // Waiting for another transaction drains both serialized rapid toggles.
      await t.toggle({ sticker: t.film });
    });
    await page.waitForFunction(() => testReaction.chip('sticker_film')?.querySelector('video')?.readyState >= 2);
    assert.deepEqual(await page.evaluate(async () => {
      const t = testReaction, sticker = t.chip('sticker_film'), video = sticker.querySelector('video');
      const size = el => [el.offsetWidth, el.offsetHeight];
      return [(await t.messageRef.child('reactions/like').once('value')).val(), t.row() === t.rowNode,
        t.like === t.chip('like'), t.body === t.row().querySelector('.bubble-text'), t.video === t.row().querySelector('.sticker-message video'),
        size(sticker.firstElementChild), size(t.like.firstElementChild), video.muted, video.loop, video.playsInline];
    }), [{ PEER: true, SECOND: true }, true, true, true, true, [18, 18], [18, 18], true, true, true]);
    await page.locator('#messages-inner [data-reaction-id=sticker_film]').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const v = testReaction.chip('sticker_film').querySelector('video');
      return !v.paused && v.currentTime > 0;
    });
    await page.evaluate(() => testReaction.toggle({ sticker: { id: 'flash', name: 'Flash', kind: 'image' } }));
    const gif = page.locator('#messages-inner [data-reaction-id=sticker_flash] img');
    await gif.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => testReaction.chip('sticker_flash').querySelector('img')?.naturalWidth === 1);
    const firstFrame = await gif.screenshot();
    let changedFrame = false;
    for (let sample = 0; sample < 10 && !changedFrame; sample++) {
      await page.waitForTimeout(65);
      changedFrame = !firstFrame.equals(await gif.screenshot());
    }
    assert.ok(changedFrame, 'GIF visibly animates in the chip');
    assert.equal(await page.evaluate(() => {
      const t = testReaction;
      t.hold(); t.failure = t.toggle({ emoji: '🍕' });
      return !!t.chip('emoji_1f355');
    }), true);
    await page.evaluate(async () => { testReaction.release(false); await testReaction.failure; });
    assert.equal(await page.evaluate(() => !!testReaction.chip('emoji_1f355')), false);
    await page.evaluate(() => ChatApp.openPinnedMessages());
    await page.waitForSelector('#pinned-messages-panel .msg-reactions button');
    await page.evaluate(async () => {
      const t = testReaction;
      t.pin = document.querySelector('#pinned-messages-panel .msg-row');
      await t.messageRef.child('reactions/like/SECOND').remove();
    });
    await page.waitForFunction(() => testReaction.pin.querySelector('[data-reaction-id=like]').textContent.endsWith('1'));
    assert.equal(await page.evaluate(() => testReaction.pin.isConnected), true);
    await page.evaluate(() => { ChatApp.closePinnedMessages(); ChatApp.openRoomSearch(); });
    await page.fill('#room-search-input', 'Reaction Film');
    await page.waitForSelector('#room-search-results .msg-reactions button');
    await page.evaluate(async () => {
      const t = testReaction;
      t.search = document.querySelector('#room-search-results .msg-row');
      await t.messageRef.child('reactions/like/THIRD').set(true);
    });
    await page.waitForFunction(() => testReaction.search.querySelector('[data-reaction-id=like]').textContent.endsWith('2'));
    assert.equal(await page.evaluate(() => testReaction.search.isConnected), true);
    // A removal racing an optimistic action must never recreate the message.
    await page.evaluate(async () => {
      const t = testReaction;
      ChatApp.closeRoomSearch();
      await ChatApp.db.ref('pinnedMessages/test/' + t.key).remove();
      t.hold(); t.deletedWrite = t.toggle({ emoji: '🍕' });
      await Promise.resolve(); await t.messageRef.remove(); t.release(true); await t.deletedWrite;
    });
    assert.equal(await page.evaluate(async () => (await testReaction.messageRef.once('value')).exists()), false);
    assert.deepEqual(errors, []);
    console.log('PASS local same-click toggle in', immediate.elapsed.toFixed(2), 'ms, delayed/rejected/racing writes, preserved media and chips, animated GIF and video, search, pins and deletion');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
