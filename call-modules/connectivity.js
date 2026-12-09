/* calling/connectivity: methods register before ordered initialization. */
(function (App) {
  "use strict";
App.callRuntimeConfig = function () {
  return globalThis.CHAT_CALL_CONFIG && typeof globalThis.CHAT_CALL_CONFIG === 'object' ? globalThis.CHAT_CALL_CONFIG : {};
};
App.callValidateIceServers = function (value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 12).flatMap(server => {
    if (!server || typeof server !== 'object') return [];
    const urls = (Array.isArray(server.urls) ? server.urls : [server.urls || server.url]).filter(url => typeof url === 'string' && /^(stun|stuns|turn|turns):/i.test(url));
    if (!urls.length) return [];
    const relay = urls.some(url => /^turns?:/i.test(url));
    if (relay && (!server.username || !server.credential)) return [];
    return [{
      urls,
      ...(relay ? {
        username: String(server.username),
        credential: String(server.credential)
      } : {})
    }];
  });
};
// The Chat App password is accepted only by the same project's account verifier.
const projectRelayURL = "https://us-central1-chatappv6-e9da9.cloudfunctions.net/callRelayCredentials";
let customSource = null, projectSource = null;
function activeSources() {
  const runtime = App.callRuntimeConfig();
  const url = String(runtime.iceServersEndpoint || "");
  if (!url) customSource = null;
  else if (customSource?.url !== url) customSource = { url };
  const user = App.currentUser;
  if (runtime.useFirebaseCallRelay !== true || !user?.code || !user.password || App.accountSessionRevoked || App.passwordChangeInFlight) projectSource = null;
  else if (projectSource?.code !== user.code || projectSource?.identity !== user.credentialHash) {
    projectSource = { url: projectRelayURL, code: user.code, identity: user.credentialHash };
  }
  return [customSource, projectSource].filter(Boolean);
}
App.callFreshIceServers = function () {
  return activeSources().flatMap(source => source.expiresAt > Date.now() + 5000 ? source.iceServers : []);
};
async function renew(source, force) {
  if (source.pending) return source.pending;
  const now = Date.now();
  if ((!force && source.expiresAt > now + 60000) || source.retryAt > now) return;
  source.retryAt = now + 15000;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 4500);
  source.pending = (async () => {
    try {
      const url = new URL(source.url, document.baseURI || location.href);
      if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) {
        throw Error("ICE endpoint must use HTTPS (or localhost for development).");
      }
      const headers = { Accept: "application/json" };
      const request = { signal: abort.signal, cache: "no-store", credentials: "omit", headers };
      if (source === projectSource) {
        headers["Content-Type"] = "application/json";
        request.method = "POST";
        request.redirect = "error";
        request.body = JSON.stringify({ code: source.code, password: App.currentUser.password });
      } else {
        const authorize = App.callRuntimeConfig().getIceAuthorization;
        if (typeof authorize === "function") {
          const authorization = await Promise.race([Promise.resolve().then(() => authorize()), new Promise((_, reject) =>
            abort.signal.addEventListener("abort", () => reject(Error("Relay authorization timed out.")), { once: true }))]);
          if (authorization) headers.Authorization = authorization;
        }
      }
      const response = await fetch(url.href, request);
      if (!response.ok) throw Error("ICE endpoint returned HTTP " + response.status);
      const payload = await response.json();
      const iceServers = App.callValidateIceServers(payload.iceServers || payload);
      if (!iceServers.length) throw Error("ICE endpoint returned no valid servers.");
      const rawExpiry = Number(payload.expiresAt);
      const ttl = Math.max(60, Math.min(86400, Number(payload.ttlSeconds) || 600));
      const expiresAt = rawExpiry > 0 ? rawExpiry < 1e12 ? rawExpiry * 1000 : rawExpiry : Date.now() + ttl * 1000;
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() + 30000) throw Error("ICE credentials expire too soon.");
      if (!activeSources().includes(source)) return;
      const firstGrant = !source.iceServers;
      const changed = !firstGrant && JSON.stringify(source.iceServers) !== JSON.stringify(iceServers);
      Object.assign(source, { iceServers, expiresAt, error: null });
      const combined = App.callMakeRtcConfig().iceServers;
      for (const pc of App.callPeerMap.values()) {
        if (pc.__closing) continue;
        try { pc.setConfiguration({ ...pc.getConfiguration(), iceServers: combined }); } catch {}
        // A credential service can recover after failed ICE checks have started.
        // Updating the configuration alone does not gather a new generation.
        if (firstGrant && pc.remoteDescription && !globalThis.ChatCallPolicy.isConnected(pc)) {
          pc.__requestRecovery?.("relay-credentials-ready");
        }
        if (changed && !pc.__polite && pc.remoteDescription && pc.__qualityStats?.relay) {
          clearTimeout(pc.__credentialRestartTimer);
          pc.__credentialRestartTimer = setTimeout(() => {
            pc.__credentialRestartTimer = null;
            if (App.callPeerIsCurrent(pc, pc.__peerCode)) void App.callSendOffer(pc.__peerCode, pc.__roomId, { iceRestart: true });
          }, 250 + Math.floor(Math.random() * 750));
        }
      }
    } catch (error) {
      source.error = String(error?.message || error);
      source.retryAt = Date.now() + 60000;
      console.warn("Call relay configuration:", source.error);
    }
  })();
  try { await source.pending; }
  finally { clearTimeout(timer); source.pending = null; }
}
App.callRefreshIceServers = async function ({ force = false } = {}) {
  const sources = activeSources();
  await Promise.all(sources.map(source => renew(source, force)));
  App.callConnectivityStatus.lastError = activeSources().map(source => source.error).filter(Boolean).join(" / ") || null;
  App.callScheduleIceCredentialRefresh();
  return App.callMakeRtcConfig().iceServers;
};
App.callScheduleIceCredentialRefresh = function () {
  clearTimeout(App.callIceRefreshTimer);
  App.callIceRefreshTimer = null;
  const sources = activeSources();
  if (!App.currentCallRoomId || !sources.length) return;
  const now = Date.now();
  const next = Math.min(...sources.map(source => source.error ? source.retryAt : (source.expiresAt || now + 120000) - 60000));
  App.callIceRefreshTimer = setTimeout(() => {
    App.callIceRefreshTimer = null;
    void App.callRefreshIceServers();
  }, Math.max(15000, next - now));
};
App.callShowConnectivityNotice = function () {
  if (App.callConnectivityNoticeShown || !App.currentCallRoomId || !App.callSessionId) return;
  const self = String(App.currentUser?.code || '');
  const hasRemoteMembers = App.callMembersCache.some(member => member && String(member.code) !== self && member.connected !== false);
  // Joining the signaling room does not prove a remote media path is ready.
  // Solo calls are ready after their acknowledged join; group calls wait for
  // the first established transport and never toast again for later peers.
  if (hasRemoteMembers && !Array.from(App.callPeerMap.values()).some(globalThis.ChatCallPolicy.isConnected)) return;
  App.callConnectivityNoticeShown = true;
  App.showToast({
    title: 'Connected',
    duration: 1000
  });
};

// Network events wake recovery; a disconnected radio must not run a permanent
// retry loop or queue obsolete offers in Firebase. Existing media stays alive
// while a replacement ICE generation finds a route after Wi-Fi/cellular handoff.
App.callCanSignal = function () {
  return navigator.onLine !== false && App.callSignalingConnected !== false;
};
App.callHandleNetworkChange = function (reason = 'network-change') {
  if (!App.currentCallRoomId || !App.callSessionId) return;
  const room = App.currentCallRoomId, session = App.callSessionId;
  const networkType = String(navigator.connection?.type || '');
  const switched = !!(networkType && App.callLastNetworkType && networkType !== App.callLastNetworkType);
  App.callLastNetworkType = networkType;
  if (reason === 'network-online' || switched) App.callNetworkHandoffPending = true;
  void App.callUpdateConnectionQuality();
  if (App.callNetworkChangeTimer) clearTimeout(App.callNetworkChangeTimer);
  App.callNetworkChangeTimer = null;
  if (!App.callCanSignal()) return;
  App.callNetworkChangeTimer = setTimeout(async () => {
    App.callNetworkChangeTimer = null;
    const current = () => App.currentCallRoomId === room && App.callSessionId === session && App.callCanSignal();
    if (!current()) return;
    await App.callRefreshIceServers();
    if (!current()) return;
    const handoff = App.callNetworkHandoffPending;
    App.callNetworkHandoffPending = false;
    void App.callEnsurePeers(room);
    for (const pc of App.callPeerMap.values()) {
      if (!App.callPeerIsCurrent(pc, pc.__peerCode)) continue;
      if (pc.__resumeAnswerWatchdog) {
        const resume = pc.__resumeAnswerWatchdog;
        pc.__resumeAnswerWatchdog = null;
        void resume();
      }
      if (!globalThis.ChatCallPolicy.isConnected(pc)) {
        pc.__requestRecovery?.(reason);
      } else if (handoff && Date.now() - Number(pc.__lastNetworkRestartAt || 0) > 10000) {
        // Either side can change networks. Perfect negotiation handles the
        // collision if both radios switch together; the polite side cannot
        // wait for a remote network event that may never occur.
        pc.__lastNetworkRestartAt = Date.now();
        void App.callSendOffer(pc.__peerCode, room, { iceRestart: true });
      }
      if (pc.__offerQueued) void App.callPumpQueuedOffer(pc);
    }
    App.callScheduleMediaBudget();
    void App.callResumeRemoteAudio({ fromGesture: false });
  }, 600);
};
App.callCancelNetworkRecovery = function () {
  if (App.callNetworkChangeTimer) clearTimeout(App.callNetworkChangeTimer);
  App.callNetworkChangeTimer = null;
  App.callNetworkHandoffPending = false;
};

App.register("calling/connectivity", function initializeFeature() {
App.callIceRefreshTimer = null;
App.callConnectivityNoticeShown = false;
App.callNetworkChangeTimer = null;
App.callNetworkHandoffPending = false;
App.callLastNetworkType = String(navigator.connection?.type || '');
App.callConnectivityStatus = {
  relayConfigured: false,
  credentialSource: 'stun',
  lastError: null
};
App.CALL_PUBLIC_STUN = Object.freeze([{
  urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302']
}]);
globalThis.getChatCallDiagnostics = function () {
  return {
    topology: 'peer-to-peer mesh',
    active: !!App.currentCallRoomId,
    participantCount: App.callPeerMap.size + (App.currentCallRoomId ? 1 : 0),
    connectivity: {
      ...App.callConnectivityStatus
    },
    budget: App.callGetMediaBudget(),
    quality: {
      ...App.callConnectionQuality
    },
    peers: Array.from(App.callPeerMap.values(), pc => ({
      connectionState: pc.connectionState,
      iceConnectionState: pc.iceConnectionState,
      signalingState: pc.signalingState,
      recoveryAttempts: pc.__restartAttempts || 0,
      stats: pc.__qualityStats ? {
        ...pc.__qualityStats
      } : null
    }))
  };
};

/* Capture targets stay stable; diagnostics report aggregate mesh demand. */
});
})(globalThis.ChatApp);
