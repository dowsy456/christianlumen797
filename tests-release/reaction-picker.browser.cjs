'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const fixture = require('../tests/room-loading-fixture.cjs');

async function checkPicker(browser, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 880 },
    hasTouch: mobile, isMobile: mobile
  });
  await context.addInitScript(fixture, { count: 24, latencyMs: 5 });
  await context.route(/^https?:\/\//, route => route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }));
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(6000);
  await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
  await page.waitForFunction(() => document.documentElement.dataset.appReady === 'true');
  await page.fill('#login-email', 'vincenzo.brogna@students.pittstonarea.com');
  await page.click('#btn-go-login');
  await page.fill('#login-code', 'TEST-USER');
  await page.click('#btn-login');
  await page.waitForFunction(() => ChatApp.membershipMap.has('test'));
  await page.evaluate(() => ChatApp.openRoom('test', { quiet: true }));
  await page.waitForFunction(() => !ChatApp.msgInitialTailPending && !ChatApp.roomLoadingActive && !ChatApp.bulkLoading);
  const bytes = fs.readFileSync(path.join(__dirname, 'fixtures/video-controls.webm'));
  await page.evaluate(async video => {
    const app = ChatApp, id = 'video-fixture';
    await app.db.ref('stickers/meta/' + id).set({ id, name: 'little Film', state: 'ready', creatorCode: 'TEST-USER',
      creatorUsername: 'Tester', kind: 'video', mimeType: 'video/webm', byteSize: video.length, createdAt: 1 });
    await app.db.ref('stickers/assets/' + id).set({ dataURL: 'data:video/webm;base64,' + video, dataChunkCount: 1 });
    await app.db.ref('stickerCollections/TEST-USER/' + id).set({ savedAt: 1 });
    app.closeToast();
  }, bytes.toString('base64'));
  await page.waitForFunction(() => ChatApp.stickerLibraryMeta.has('video-fixture'));
  const emoji = page.locator('#emoji-popover'), stickers = page.locator('#sticker-popover');
  const row = page.locator('#messages-inner [data-msgkey="k00000023"]');
  const openReact = async () => {
    if (mobile) await row.getByRole('button', { name: 'Message Actions' }).tap();
    else await row.locator('.bubble-text').click({ button: 'right' });
    await page.locator('#msg-menu').getByRole('menuitem', { name: 'React', exact: true }).click();
    await emoji.locator('.chat-popup-heading strong').filter({ hasText: /^React$/ }).waitFor();
  };
  const openComposer = async () => {
    if (!await page.locator('#btn-emoji').isVisible()) await page.click('#btn-composer-more');
    await page.click('#btn-emoji');
    await emoji.locator('.chat-popup-heading strong').filter({ hasText: /^Emoji$/ }).waitFor();
  };
  const contextMenu = page.locator('#emoji-ctx-menu');
  const openEmojiMenu = async button => {
    if (!mobile) await button.click({ button: 'right' });
    else {
      const cdp = await context.newCDPSession(page);
      const rect = await button.boundingBox();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart',
        touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }] });
      await contextMenu.waitFor();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
    }
    await contextMenu.waitFor();
  };
  await page.fill('#msg-input', 'my draft');
  await openComposer();
  assert.equal(await emoji.locator('.emoji-category').first().getAttribute('aria-label'), 'Favorite Emojis');
  assert.equal(await emoji.locator('.emoji-category[aria-pressed=true]').getAttribute('aria-label'), 'Faces');
  await emoji.getByRole('button', { name: 'Favorite Emojis' }).click();
  await emoji.getByText('No Favorite Emojis').waitFor();
  await emoji.getByPlaceholder('Search Emoji').fill('pizza');
  const pizza = emoji.locator('[data-emoji="🍕"]');
  await openEmojiMenu(pizza);
  assert.deepEqual(await contextMenu.getByRole('menuitem').allTextContents().then(v => v.map(s => s.trim())), ['Favorite', 'Copy']);
  await contextMenu.getByRole('menuitem', { name: 'Favorite', exact: true }).click();
  await emoji.getByRole('button', { name: 'Close Emoji' }).click();
  await openReact();
  assert.equal(await emoji.locator('.emoji-category[aria-pressed=true]').getAttribute('aria-label'), 'Favorite Emojis');
  assert.equal(await emoji.locator('.emoji-choice').count(), 1);
  await openEmojiMenu(pizza);
  await contextMenu.getByRole('menuitem', { name: 'Unfavorite' }).waitFor();
  if (mobile) await page.evaluate(() => window.dispatchEvent(new Event('chatapp:nativeback', { cancelable: true })));
  else await page.keyboard.press('Escape');
  await contextMenu.waitFor({ state: 'hidden' });
  assert.equal(await emoji.isVisible(), true);
  const switchMode = async (from, to) => {
    const toggle = from.locator('.reaction-mode-toggle');
    await toggle.evaluate(button => {
      let started, before;
      button.addEventListener('click', () => {
        before = button.getBoundingClientRect();
        started = performance.now();
      }, { capture: true, once: true });
      button.addEventListener('click', () => {
        const next = document.querySelector('.chat-popup[data-reaction-picker].open');
        const after = next?.querySelector('.reaction-mode-toggle').getBoundingClientRect();
        window.switchMeasurement = { name: next?.id, elapsed: performance.now() - started, width: next?.offsetWidth,
          movement: after && Math.hypot(before.x - after.x, before.y - after.y) };
      }, { once: true });
    });
    if (mobile) await toggle.tap(); else await toggle.click();
    const measurement = await page.evaluate(() => window.switchMeasurement);
    assert.equal(measurement.name, await to.getAttribute('id'));
    assert.ok(measurement.width > 0, 'destination is mounted in the selection event');
    assert.ok(measurement.movement <= 2, 'the header toggle stays in place: ' + JSON.stringify(measurement));
    return Math.round(measurement.elapsed);
  };
  const times = [];
  times.push(await switchMode(emoji, stickers));
  assert.equal(await stickers.locator('.chat-popup-heading strong').innerText(), 'React');
  assert.equal(await stickers.locator('#btn-sticker-upload').isVisible(), false);
  await stickers.getByPlaceholder('Search Stickers').fill('nothing here');
  await stickers.getByText('No Matching Stickers').waitFor();
  await stickers.getByPlaceholder('Search Stickers').fill('film');
  await stickers.getByRole('button', { name: 'React with little Film' }).waitFor();
  await stickers.locator('.sticker-tile video').waitFor();
  times.push(await switchMode(stickers, emoji));
  await pizza.click();
  await emoji.waitFor({ state: 'hidden' });
  await row.locator('.msg-reactions button').filter({ hasText: '🍕' }).waitFor();
  await openReact();
  times.push(await switchMode(emoji, stickers));
  await stickers.getByRole('button', { name: 'React with little Film' }).click();
  await stickers.waitFor({ state: 'hidden' });
  await row.locator('.msg-reactions video').waitFor();
  assert.equal(await page.inputValue('#msg-input'), 'my draft');
  await openComposer();
  assert.equal(await emoji.locator('.emoji-category[aria-pressed=true]').getAttribute('aria-label'), 'Favorite Emojis');
  await openEmojiMenu(pizza);
  await contextMenu.getByRole('menuitem', { name: 'Unfavorite' }).click();
  await emoji.getByRole('button', { name: 'Close Emoji' }).click();
  await openReact();
  assert.equal(await emoji.locator('.emoji-category[aria-pressed=true]').getAttribute('aria-label'), 'Faces');
  if (mobile) await page.evaluate(() => window.dispatchEvent(new Event('chatapp:nativeback', { cancelable: true })));
  else await page.keyboard.press('Escape');
  await emoji.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => ChatApp.currentRoomId), 'test');
  await page.fill('#room-search-input', 'history 23');
  const searchRow = page.locator('#room-search-results [data-msgkey="k00000023"]');
  await searchRow.locator('.bubble-text').click({ button: 'right' });
  await page.click('#msg-menu [data-act=react]');
  await emoji.locator('.chat-popup-heading strong').filter({ hasText: /^React$/ }).waitFor();
  await switchMode(emoji, stickers);
  await stickers.locator('.chat-popup-close').click();
  assert.ok(await searchRow.isVisible(), 'dismissing React preserves the result and open search');
  await page.click('#room-search-close');
  await openReact();
  await page.evaluate(() => ChatApp.db.ref('messages/test/k00000023').remove());
  await emoji.waitFor({ state: 'hidden' });
  // An independent account preference write arrives through the same listener
  // used when another signed-in device changes its favorites.
  await page.evaluate(() => ChatApp.db.ref('users/TEST-USER/prefs/favoriteEmoji/🍣').set(true));
  await openComposer();
  await emoji.locator('[data-emoji="🍣"]').waitFor();
  assert.equal(await emoji.locator('.emoji-category[aria-pressed=true]').getAttribute('aria-label'), 'Favorite Emojis');
  assert.equal(await emoji.locator('.emoji-choice').count(), 1);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('chatapp_emoji_favorites:TEST-USER'))), ['🍣']);
  assert.deepEqual(errors, []);
  console.log(mobile ? 'Phone layout' : 'Desktop', 'favorite, global search, emoji and video reactions, draft retention, nested dismissal passed. Mode switch ms:', times);
  await context.close();
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const mobile of [false, true]) await checkPicker(browser, mobile);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
