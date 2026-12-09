'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const auth = require('../backend/functions/account-auth');

function fixture() {
  const requests = [];
  const digest = crypto.createHash('sha256').update('test-only-account-password').digest('hex');
  const records = { ['credentials/' + digest]: 'a', 'users/a/credentialHash': digest };
  const env = { TURN_KEY_ID: 'fixture-key-id', TURN_KEY_API_TOKEN: 'fixture-token' };
  const state = { status: 201 };
  const context = {
    exports: {}, process: { env }, Date, AbortSignal,
    require(name) {
      if (name === './account-auth') return auth;
      if (name === 'firebase-functions/v2/https') return { onRequest(options, handler) {
        assert.deepEqual([...options.secrets], ['TURN_KEY_ID','TURN_KEY_API_TOKEN']);
        return handler;
      } };
      if (name === 'firebase-admin/database') return { getDatabase: () => ({ ref: key => ({
        async get() { return { val: () => records[key] }; }
      }) }) };
      throw Error(name);
    },
    async fetch(url, options) {
      requests.push({ url, options });
      return { ok: state.status === 201, json: async () => ({
        iceServers: [{ urls:['turn:test.invalid:3478'], username:'temp-user', credential:'short-lived-fixture' }]
      }) };
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../backend/functions/call-relay.js'), 'utf8'), context);
  async function request(password, code = 'a') {
    const res = { status:200, set(k,v) { assert.equal(k,'Cache-Control'); assert.equal(v,'no-store'); },
      sendStatus(n) { this.status = n; }, json(v) { this.value = v; } };
    await context.exports.callRelayCredentials({ method:'POST', is:() => true, body:{ code, password } }, res);
    return res;
  }
  return { env, records, requests, request, state };
}

test('only a verified account can receive a cached temporary relay credential', async () => {
  const f = fixture();
  assert.equal((await f.request('wrong')).status, 403);
  assert.equal((await f.request('test-only-account-password','bad/path')).status, 403);
  assert.equal(f.requests.length, 0);
  const results = await Promise.all([f.request('test-only-account-password'), f.request('test-only-account-password')]);
  assert.equal(f.requests.length, 1);
  assert.ok(results.every(result => result.value.iceServers[0].credential === 'short-lived-fixture' && result.value.expiresAt > Date.now()));
  const { url, options } = f.requests[0];
  assert.equal(url, 'https://rtc.live.cloudflare.com/v1/turn/keys/fixture-key-id/credentials/generate-ice-servers');
  assert.equal(options.redirect, 'error');
  assert.equal(options.headers.Authorization, 'Bearer fixture-token');
  assert.deepEqual(JSON.parse(options.body), { ttl:3600 });
  assert.equal(JSON.stringify(options).includes('test-only-account-password'), false);
  assert.equal((await f.request('test-only-account-password')).status, 200);
  delete f.records['users/a/credentialHash'];
  assert.equal((await f.request('test-only-account-password')).status, 403);
  assert.equal(f.requests.length, 1);
});

test('unconfigured issuer and provider failures do not grant credentials or repeatedly contact Cloudflare', async () => {
  const f = fixture();
  delete f.env.TURN_KEY_API_TOKEN;
  assert.equal((await f.request('test-only-account-password')).status, 503);
  assert.equal(f.requests.length, 0);
  f.env.TURN_KEY_API_TOKEN = 'fixture-token';
  f.state.status = 503;
  assert.equal((await f.request('test-only-account-password')).status, 503);
  assert.equal((await f.request('test-only-account-password')).status, 429);
  assert.equal(f.requests.length, 1);
});
