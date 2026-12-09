'use strict';
const { onRequest } = require('firebase-functions/v2/https');
const { getDatabase } = require('firebase-admin/database');
const { authenticate } = require('./account-auth');

const ttl = 3600;
const grants = new Map();
const readValue = async path => (await getDatabase().ref(path).get()).val();

exports.callRelayCredentials = onRequest({
  region: 'us-central1', cors: true, maxInstances: 1, concurrency: 20, timeoutSeconds: 15,
  secrets: ['TURN_KEY_ID', 'TURN_KEY_API_TOKEN']
}, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (req.method !== 'POST' || !req.is('application/json')) return res.sendStatus(400);
  const { code, password } = req.body || {};
  try {
    if (!await authenticate(code, password, readValue)) return res.sendStatus(403);
    const key = process.env.TURN_KEY_ID;
    const token = process.env.TURN_KEY_API_TOKEN;
    if (!key || !token) return res.sendStatus(503);
    const now = Date.now();
    for (const [id, grant] of grants) {
      if (!grant.pending && Math.max(grant.expiresAt || 0, grant.retryAt) <= now) grants.delete(id);
    }
    let grant = grants.get(code);
    if (!grant) {
      grant = { retryAt: 0 };
      grants.set(code, grant);
    }
    if (grant.expiresAt > now + 90000) return res.json({ iceServers: grant.iceServers, expiresAt: grant.expiresAt });
    if (!grant.pending && grant.retryAt > now) return res.sendStatus(429);
    if (!grant.pending) {
      grant.retryAt = now + 30000;
      grant.pending = (async () => {
        const response = await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/' + encodeURIComponent(key) + '/credentials/generate-ice-servers', {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3500),
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ttl })
        });
        if (!response.ok) throw Error('Relay Unavailable');
        const payload = await response.json();
        if (!Array.isArray(payload.iceServers) || !payload.iceServers.some(server =>
          server?.username && server.credential && [].concat(server.urls || []).some(url => /^turns?:/i.test(url)))) throw Error('Relay Unavailable');
        grant.iceServers = payload.iceServers;
        grant.expiresAt = now + ttl * 1000;
      })().finally(() => { grant.pending = null; });
    }
    await grant.pending;
    return res.json({ iceServers: grant.iceServers, expiresAt: grant.expiresAt });
  } catch {
    return res.sendStatus(503);
  }
});
