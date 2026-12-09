/* Public browser configuration. Never put a provider API key or TURN shared secret here.
 * See CALLING.md for the endpoint response and deployment checks.
 * This deployment retains STUN and supports UDP, TCP and TLS relay paths.
 */
globalThis.CHAT_CALL_CONFIG = globalThis.CHAT_CALL_CONFIG || {
  // Recommended: your authenticated HTTPS service returns short-lived credentials.
  // Use an absolute HTTPS URL if people also open index.html through file://.
  // iceServersEndpoint: 'https://your-calling-service.example/ice',

  // Optional auth hook for that service (example requires Firebase Authentication):
  // getIceAuthorization: async () => 'Bearer ' + await firebase.auth().currentUser.getIdToken(),

  // Deployment-provided TURN client credentials; direct STUN stays available.
  iceServers: [
    // Independent STUN discovery keeps direct routes available during a relay provider outage.
    { urls: ['stun:stun.relay.metered.ca:80', 'stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
    { urls: [
        'turn:global.relay.metered.ca:80',
        'turn:global.relay.metered.ca:80?transport=tcp',
        'turn:global.relay.metered.ca:443',
        'turns:global.relay.metered.ca:443?transport=tcp'
      ], username: '784bf0e7495f2e61a4d0b3d1', credential: 'kTyBfUPudYnOGkyV' }
  ],

  // ExpressTURN client login for the backup route. Keep provider API
  // tokens and TURN signing secrets on your credential service.
  backupIceServers: [{
    urls: ['turn:free.expressturn.com:3478?transport=udp',
           'turn:free.expressturn.com:3478?transport=tcp'],
    username: '000000002086900320',
    credential: '0cYkC0J1wwPAv6dK/yfHkvhjQy4='
  }],
  // Enable after deploying the project-owned callRelayCredentials Firebase function.
  useFirebaseCallRelay: false,
  iceTransportPolicy: 'all',
  // Screens are sent only to people who explicitly open them. Set true only
  // for compatibility with old clients that do not publish viewer presence.
  streamScreenToAll: false
};

// Public URL only. Deploy the free B2/Cloudflare Worker in README.md, then paste
// its HTTPS address here. B2 application keys belong in Worker secrets, never
// in this public repository. Empty means new file uploads need setup.
globalThis.CHAT_FILE_CONFIG = globalThis.CHAT_FILE_CONFIG || {
  endpoint: 'https://chatapp-files.sackednightmares.workers.dev'
};
