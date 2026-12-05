/**
 * USCCG Bank — Online Sync & Anti-Clone Client (Cloudflare Pages Functions + D1)
 * - Gracefully degrades to offline mode on localhost / file:// (when /api/* returns 404).
 * - Enforces single-device save binding + rotating seqToken via Web Locks API so multiple
 *   tabs in the same browser stay synced while raw localStorage / profile clones lock out.
 * - Registers & burns one-time Transfer Codes and powers automatic online Referral payouts
 *   with POST requests, seqToken authentication, and local dedupe to minimize D1 usage.
 */
(function () {
  'use strict';

  const DEVICE_KEY = 'usccg_bank_device_id';
  const SEQ_KEY = 'usccg_bank_seq_token';
  const REG_REFS_KEY = 'usccg_bank_reg_refs_v1';

  function randHex(len) {
    const bytes = new Uint8Array(Math.ceil(len / 2));
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, len);
  }

  function newSaveId() {
    if (window.crypto && typeof crypto.randomUUID === 'function') {
      return 's_' + crypto.randomUUID().replace(/-/g, '');
    }
    return 's_' + randHex(32);
  }

  function getDeviceId() {
    try {
      let id = localStorage.getItem(DEVICE_KEY);
      if (!id || id.length < 12) {
        id = 'd_' + (window.crypto && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '')
          : randHex(32));
        localStorage.setItem(DEVICE_KEY, id);
      }
      return id;
    } catch (_) {
      return 'd_ephemeral_' + randHex(16);
    }
  }

  function getSeqToken() {
    try { return localStorage.getItem(SEQ_KEY) || ''; } catch (_) { return ''; }
  }

  function setSeqToken(tok) {
    try {
      if (tok) localStorage.setItem(SEQ_KEY, String(tok));
      else localStorage.removeItem(SEQ_KEY);
    } catch (_) {}
  }

  function clearSeqToken() {
    try {
      localStorage.removeItem(SEQ_KEY);
      localStorage.removeItem(REG_REFS_KEY);
    } catch (_) {}
  }

  function loadRegisteredRefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(REG_REFS_KEY) || '[]');
      return new Set(Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : []);
    } catch (_) {
      return new Set();
    }
  }

  function markRefRegistered(saveId, code) {
    try {
      const set = loadRegisteredRefs();
      set.add(`${saveId}:${code}`);
      const arr = Array.from(set).slice(-400);
      localStorage.setItem(REG_REFS_KEY, JSON.stringify(arr));
    } catch (_) {}
  }

  function isRefRegistered(saveId, code) {
    return loadRegisteredRefs().has(`${saveId}:${code}`);
  }

  // Pure-JS SHA-256 fallback for insecure origins where crypto.subtle is unavailable
  function sha256Fallback(str) {
    const bytes = new TextEncoder().encode(String(str || ''));
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
    ];
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bitLen = bytes.length * 8;
    const padLen = ((bytes.length + 9 + 63) & ~63);
    const buf = new Uint8Array(padLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(padLen - 4, bitLen >>> 0, false);
    const W = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < padLen; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map((x) => x.toString(16).padStart(8, '0')).join('');
  }

  async function sha256Hex(str) {
    const s = String(str || '');
    if (window.crypto && crypto.subtle && typeof crypto.subtle.digest === 'function') {
      try {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
        return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
      } catch (_) {}
    }
    return sha256Fallback(s);
  }

  let memQueue = Promise.resolve();
  function withSessionLock(fn) {
    if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
      return navigator.locks.request('usccg_bank_session_lock', fn);
    }
    const next = memQueue.then(fn, fn);
    memQueue = next.catch(() => {});
    return next;
  }

  let backendOnline = null;
  let backendOfflineAt = 0;
  const OFFLINE_RETRY_MS = 30_000;

  function isBackendStaleOffline() {
    if (backendOnline !== false) return false;
    if (location.protocol === 'file:') return true;
    return (_DateNow() - backendOfflineAt) < OFFLINE_RETRY_MS;
  }

  // Capture raw timing functions at script boot for anti-speed-hack drift checks
  const _DateNow = Date.now.bind(Date);
  const _perfNow = (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now.bind(performance)
    : () => _DateNow();

  let serverAnchor = 0;
  let perfAnchor = 0;
  let dateAnchor = 0;
  let lastUtcDate = '';
  let lastClockSyncPerf = 0;
  let lastSpeedRatio = 1;
  let speedDriftFlag = false;
  let tabHidSinceSync = false;
  let inflightTimeReq = null;

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) tabHidSinceSync = true;
    });
  }

  function detectLocalTimerTamper() {
    // Behavioral-only check (never false-positives on privacy browsers / adblockers wrapping performance.now):
    // Returns true only if server-vs-client clock ratio already showed active speed tampering.
    return Boolean(speedDriftFlag);
  }

  function recordServerTime(serverNow, utcDate, rttMs = 0) {
    const sNow = Number(serverNow);
    if (!Number.isFinite(sNow) || sNow < 1700000000000) return;
    const adjusted = Math.round(sNow + Math.min(2000, Math.max(0, rttMs / 2)));
    const pNow = _perfNow();
    const dNow = _DateNow();

    if (serverAnchor > 0) {
      const sDelta = adjusted - serverAnchor;
      const pDelta = pNow - perfAnchor;
      const dDelta = dNow - dateAnchor;
      if (sDelta >= 1800) {
        const pRatio = pDelta / sDelta;
        const dRatio = dDelta / sDelta;
        lastSpeedRatio = Math.max(pRatio, dRatio);
        // Flag speed-up (> 1.55x) or active foreground slow-mo (< 0.55x without tab backgrounding or OS sleep).
        // When a laptop sleeps without firing visibilitychange, wall-clock dDelta advances while perf pDelta pauses.
        const likelySleep = dDelta > pDelta + 5000;
        if (pDelta > sDelta * 1.55 + 2200 || dDelta > sDelta * 1.55 + 3000) {
          speedDriftFlag = true;
        } else if (!tabHidSinceSync && !likelySleep && pDelta >= 0 && pDelta < sDelta * 0.55 - 2200) {
          speedDriftFlag = true;
        } else if (pRatio >= 0.8 && pRatio <= 1.25 && dRatio >= 0.8 && dRatio <= 1.25) {
          speedDriftFlag = false;
        }
      }
    }

    serverAnchor = adjusted;
    perfAnchor = pNow;
    dateAnchor = dNow;
    lastClockSyncPerf = pNow;
    tabHidSinceSync = false;
    if (utcDate && typeof utcDate === 'string') lastUtcDate = utcDate;
    else lastUtcDate = new Date(adjusted).toISOString().slice(0, 10);
  }

  function getNow() {
    if (serverAnchor > 0) {
      const pDelta = Math.max(0, _perfNow() - perfAnchor);
      const dDelta = Math.max(0, _DateNow() - dateAnchor);
      // If performance.now runs far ahead of Date.now (perf speed hack), trust smaller delta;
      // if laptop slept (Date.now moved ahead by >60s while perf paused), trust Date.now until resync.
      let elapsed = pDelta;
      if (pDelta > dDelta + 4000) elapsed = dDelta;
      else if (dDelta > pDelta + 60000) elapsed = dDelta;
      return Math.round(serverAnchor + elapsed);
    }
    return _DateNow();
  }

  async function fetchServerNow(force = false) {
    const pStart = _perfNow();
    if (!force && serverAnchor > 0 && Math.abs(pStart - lastClockSyncPerf) < 1200) {
      return {
        online: backendOnline === true,
        serverNow: getNow(),
        utcDate: lastUtcDate || new Date(getNow()).toISOString().slice(0, 10),
        driftFlag: speedDriftFlag || detectLocalTimerTamper(),
        speedRatio: lastSpeedRatio,
      };
    }
    if (isBackendStaleOffline() || location.protocol === 'file:') {
      const n = _DateNow();
      return {
        online: false,
        serverNow: n,
        utcDate: new Date(n).toISOString().slice(0, 10),
        driftFlag: detectLocalTimerTamper(),
        speedRatio: 1,
      };
    }
    if (inflightTimeReq) return inflightTimeReq;
    inflightTimeReq = (async () => {
      try {
        const res = await apiFetch('/api/time', { method: 'GET' });
        const rtt = Math.max(0, _perfNow() - pStart);
        if (!res.offline && res.ok && res.serverNow) {
          recordServerTime(res.serverNow, res.utcDate, rtt);
          return {
            online: true,
            serverNow: serverAnchor,
            utcDate: lastUtcDate,
            driftFlag: speedDriftFlag || detectLocalTimerTamper(),
            speedRatio: lastSpeedRatio,
          };
        }
        const n = getNow();
        return {
          online: false,
          serverNow: n,
          utcDate: new Date(n).toISOString().slice(0, 10),
          driftFlag: speedDriftFlag || detectLocalTimerTamper(),
          speedRatio: lastSpeedRatio,
        };
      } finally {
        inflightTimeReq = null;
      }
    })();
    return inflightTimeReq;
  }

  async function verifyCooldownGate(deadlineMs) {
    const tInfo = await fetchServerNow(true);
    const now = tInfo.serverNow;
    const dl = Number(deadlineMs || 0);
    if (dl > 0 && now < dl - 1200) {
      return {
        allowed: false,
        remainingMs: Math.max(0, dl - now),
        serverNow: now,
        utcDate: tInfo.utcDate,
        online: tInfo.online,
        driftFlag: tInfo.driftFlag,
      };
    }
    return {
      allowed: true,
      remainingMs: 0,
      serverNow: now,
      utcDate: tInfo.utcDate,
      online: tInfo.online,
      driftFlag: tInfo.driftFlag,
    };
  }

  async function apiFetch(path, opts) {
    if (location.protocol === 'file:') {
      backendOnline = false;
      backendOfflineAt = _DateNow();
      return { offline: true, ok: false, status: 'offline' };
    }
    try {
      const method = String(opts?.method || 'GET').toUpperCase();
      const baseHeaders = method === 'GET' || method === 'HEAD' ? {} : { 'Content-Type': 'application/json' };
      const res = await fetch(path, {
        cache: 'no-store',
        credentials: 'same-origin',
        ...opts,
        headers: {
          ...baseHeaders,
          ...(opts && opts.headers ? opts.headers : {}),
        },
      });
      const ct = res.headers.get('content-type') || '';
      if ((res.status === 404 || res.status === 405 || res.status === 501) && !ct.includes('application/json')) {
        backendOnline = false;
        backendOfflineAt = _DateNow();
        return { offline: true, ok: false, status: 'offline' };
      }
      if (res.status === 429) {
        backendOnline = true;
        return { offline: false, ok: false, httpStatus: 429, status: 'rate_limited' };
      }
      if (!ct.includes('application/json')) {
        // Transient 5xx proxy/HTML error: back off briefly instead of permanently disabling online sync
        if (res.status >= 500) {
          return { offline: true, ok: false, httpStatus: res.status, status: 'network_error' };
        }
        backendOnline = false;
        backendOfflineAt = _DateNow();
        return { offline: true, ok: false, status: 'offline' };
      }
      const data = await res.json();
      if (res.status === 503 && data && data.status === 'no_db') {
        backendOnline = false;
        backendOfflineAt = _DateNow();
        return { offline: true, ok: false, status: 'no_db' };
      }
      backendOnline = true;
      return { offline: false, httpStatus: res.status, ...data };
    } catch (_) {
      return { offline: true, ok: false, status: 'network_error' };
    }
  }

  function isOnline() {
    return backendOnline === true;
  }

  async function verifySessionUnlocked(saveId) {
    const deviceId = getDeviceId();
    const seqToken = getSeqToken();
    const pStart = _perfNow();
    const res = await apiFetch('/api/session/verify', {
      method: 'POST',
      body: JSON.stringify({ saveId, deviceId, seqToken }),
    });
    if (res.ok && res.seqToken) {
      setSeqToken(res.seqToken);
    }
    if (res && res.serverNow) {
      recordServerTime(res.serverNow, res.utcDate, Math.max(0, _perfNow() - pStart));
    }
    return res;
  }

  async function ensureSessionUnlocked(saveId) {
    if (getSeqToken()) return { offline: false, ok: true };
    if (isBackendStaleOffline()) return { offline: true, ok: false, status: 'offline' };
    return verifySessionUnlocked(saveId);
  }

  async function verifySession(saveId) {
    if (!saveId) return { offline: true, ok: false };
    return withSessionLock(() => verifySessionUnlocked(saveId));
  }

  async function issueTransfer(saveId, codeStr) {
    const cleanCode = String(codeStr || '').trim().replace(/\s+/g, '');
    const codeHash = await sha256Hex(cleanCode);
    return withSessionLock(async () => {
      const hadToken = Boolean(getSeqToken());
      const res = await apiFetch('/api/transfer/issue', {
        method: 'POST',
        body: JSON.stringify({
          saveId,
          deviceId: getDeviceId(),
          seqToken: getSeqToken(),
          codeHash,
        }),
      });
      // Only wipe local seqToken if the server confirmed issuance OR this is a genuinely serverless local preview.
      // Never wipe seqToken on transient network_error — otherwise the user's save is permanently bricked!
      const pureOffline = Boolean(res.offline && res.status !== 'network_error' && !hadToken);
      if (res.ok || pureOffline) {
        clearSeqToken();
      }
      return { ...res, pureOffline };
    });
  }

  async function redeemTransfer(saveId, codeStr) {
    const cleanCode = String(codeStr || '').trim().replace(/\s+/g, '');
    const codeHash = await sha256Hex(cleanCode);
    const resolvedSaveId = saveId || ('legacy_' + codeHash.slice(0, 16));
    return withSessionLock(async () => {
      const res = await apiFetch('/api/transfer/redeem', {
        method: 'POST',
        body: JSON.stringify({
          saveId: resolvedSaveId,
          newDeviceId: getDeviceId(),
          codeHash,
        }),
      });
      if (res.ok && res.seqToken) {
        setSeqToken(res.seqToken);
      }
      return { ...res, resolvedSaveId };
    });
  }

  async function createRefer(code, cardId, referrerSaveId) {
    if (!code || !cardId || !referrerSaveId) return { offline: true, ok: false };
    if (isRefRegistered(referrerSaveId, code)) {
      return { offline: false, ok: true, code, cached: true };
    }
    return withSessionLock(async () => {
      const ensured = await ensureSessionUnlocked(referrerSaveId);
      if (ensured.offline || !ensured.ok) return ensured;
      const res = await apiFetch('/api/refer/create', {
        method: 'POST',
        body: JSON.stringify({
          code,
          cardId,
          referrerSaveId,
          referrerDeviceId: getDeviceId(),
          seqToken: getSeqToken(),
        }),
      });
      if (res.ok) markRefRegistered(referrerSaveId, code);
      return res;
    });
  }

  async function redeemRefer(code, cardId, redeemerSaveId) {
    if (!code || !redeemerSaveId) return { offline: true, ok: false };
    return withSessionLock(async () => {
      const ensured = await ensureSessionUnlocked(redeemerSaveId);
      if (ensured.offline || !ensured.ok) return ensured;
      return apiFetch('/api/refer/redeem', {
        method: 'POST',
        body: JSON.stringify({
          code,
          cardId,
          redeemerSaveId,
          redeemerDeviceId: getDeviceId(),
          seqToken: getSeqToken(),
        }),
      });
    });
  }

  async function approveRefer(code, redeemerSaveId) {
    if (!code || !redeemerSaveId) return { offline: true, ok: false };
    return withSessionLock(async () => {
      const ensured = await ensureSessionUnlocked(redeemerSaveId);
      if (ensured.offline || !ensured.ok) return ensured;
      return apiFetch('/api/refer/approve', {
        method: 'POST',
        body: JSON.stringify({
          code,
          redeemerSaveId,
          redeemerDeviceId: getDeviceId(),
          seqToken: getSeqToken(),
        }),
      });
    });
  }

  async function pollReferRewards(saveId) {
    if (!saveId) return { offline: true, ok: false, rewards: [] };
    return withSessionLock(async () => {
      const ensured = await ensureSessionUnlocked(saveId);
      if (ensured.offline || !ensured.ok) return { ...ensured, rewards: [] };
      return apiFetch('/api/refer/rewards', {
        method: 'POST',
        body: JSON.stringify({
          saveId,
          deviceId: getDeviceId(),
          seqToken: getSeqToken(),
        }),
      });
    });
  }

  async function registerInvite(code, saveId) {
    if (!code || !saveId) return { offline: true, ok: false };
    return withSessionLock(async () => {
      const ensured = await ensureSessionUnlocked(saveId);
      if (ensured.offline || !ensured.ok) return ensured;
      return apiFetch('/api/invite/register', {
        method: 'POST',
        body: JSON.stringify({
          code,
          saveId,
          deviceId: getDeviceId(),
          seqToken: getSeqToken(),
        }),
      });
    });
  }

  async function redeemInvite(code, inviteeSaveId) {
    if (!code || !inviteeSaveId) return { offline: true, ok: false };
    return withSessionLock(async () => {
      const ensured = await ensureSessionUnlocked(inviteeSaveId);
      if (ensured.offline || !ensured.ok) return ensured;
      return apiFetch('/api/invite/redeem', {
        method: 'POST',
        body: JSON.stringify({
          code,
          inviteeSaveId,
          inviteeDeviceId: getDeviceId(),
          seqToken: getSeqToken(),
        }),
      });
    });
  }

  async function activateInvite(inviteeSaveId, cardId) {
    if (!inviteeSaveId || !cardId) return { offline: true, ok: false };
    return withSessionLock(async () => {
      const ensured = await ensureSessionUnlocked(inviteeSaveId);
      if (ensured.offline || !ensured.ok) return ensured;
      return apiFetch('/api/invite/activate', {
        method: 'POST',
        body: JSON.stringify({
          inviteeSaveId,
          inviteeDeviceId: getDeviceId(),
          seqToken: getSeqToken(),
          cardId,
        }),
      });
    });
  }

  async function pollInviteRewards(saveId) {
    if (!saveId) return { offline: true, ok: false, newlyPaid: 0, legendEnvelopes: 0 };
    return withSessionLock(async () => {
      const ensured = await ensureSessionUnlocked(saveId);
      if (ensured.offline || !ensured.ok) return { ...ensured, newlyPaid: 0, legendEnvelopes: 0 };
      return apiFetch('/api/invite/rewards', {
        method: 'POST',
        body: JSON.stringify({
          saveId,
          deviceId: getDeviceId(),
          seqToken: getSeqToken(),
        }),
      });
    });
  }

  const QUALIFIED_KEY = 'usccg_bank_qualified_v1';
  let cachedSiteStats = null;
  let cachedSiteStatsAt = 0;

  async function fetchSiteStats(force = false) {
    const now = Date.now();
    if (!force && cachedSiteStats && (now - cachedSiteStatsAt) < 90_000) {
      return cachedSiteStats;
    }
    const res = await apiFetch('/api/stats', { method: 'GET' });
    if (res && !res.offline && res.ok) {
      cachedSiteStats = res;
      cachedSiteStatsAt = now;
      return res;
    }
    return cachedSiteStats || null;
  }

  async function reportQualifiedPlay(saveId) {
    if (!saveId) return { offline: true, ok: false };
    const dev = getDeviceId();
    try {
      if (localStorage.getItem(QUALIFIED_KEY) === dev) {
        return { ok: true, qualified: true, newlyQualified: false, cached: true };
      }
    } catch (_) {}
    return withSessionLock(async () => {
      const ensured = await ensureSessionUnlocked(saveId);
      if (ensured.offline || !ensured.ok) return ensured;
      const res = await apiFetch('/api/stats/qualify', {
        method: 'POST',
        body: JSON.stringify({
          saveId,
          deviceId: dev,
          seqToken: getSeqToken(),
        }),
      });
      if (res && !res.offline && res.ok && res.qualified) {
        try { localStorage.setItem(QUALIFIED_KEY, dev); } catch (_) {}
        if (res.newlyQualified) cachedSiteStatsAt = 0;
      }
      return res;
    });
  }

  async function redeemMilestone(code, saveId) {
    if (!code || !saveId) return { offline: true, ok: false };
    return withSessionLock(async () => {
      const ensured = await ensureSessionUnlocked(saveId);
      if (ensured.offline || !ensured.ok) return ensured;
      return apiFetch('/api/promo/milestone', {
        method: 'POST',
        body: JSON.stringify({
          saveId,
          deviceId: getDeviceId(),
          seqToken: getSeqToken(),
          code: String(code).trim().toUpperCase(),
        }),
      });
    });
  }

  async function claimAutoGifts(saveId, clientStep50 = 0, clientStep100 = 0) {
    if (!saveId) return { offline: true, ok: false };
    return withSessionLock(async () => {
      const ensured = await ensureSessionUnlocked(saveId);
      if (ensured.offline || !ensured.ok) return ensured;
      return apiFetch('/api/stats/auto-gifts', {
        method: 'POST',
        body: JSON.stringify({
          saveId,
          deviceId: getDeviceId(),
          seqToken: getSeqToken(),
          clientStep50: Math.max(0, Math.floor(Number(clientStep50 || 0))),
          clientStep100: Math.max(0, Math.floor(Number(clientStep100 || 0))),
        }),
      });
    });
  }

  window.USCCG_ONLINE = {
    newSaveId,
    getDeviceId,
    getSeqToken,
    setSeqToken,
    clearSeqToken,
    sha256Hex,
    isOnline,
    getNow,
    fetchServerNow,
    fetchSiteStats,
    reportQualifiedPlay,
    redeemMilestone,
    claimAutoGifts,
    verifyCooldownGate,
    detectLocalTimerTamper,
    verifySession,
    issueTransfer,
    redeemTransfer,
    createRefer,
    redeemRefer,
    approveRefer,
    pollReferRewards,
    registerInvite,
    redeemInvite,
    activateInvite,
    pollInviteRewards,
  };
})();
