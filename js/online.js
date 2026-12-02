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

  async function apiFetch(path, opts) {
    if (location.protocol === 'file:') {
      backendOnline = false;
      return { offline: true, ok: false, status: 'offline' };
    }
    try {
      const res = await fetch(path, {
        cache: 'no-store',
        credentials: 'same-origin',
        ...opts,
        headers: {
          'Content-Type': 'application/json',
          ...(opts && opts.headers ? opts.headers : {}),
        },
      });
      if (res.status === 404 || res.status === 405 || res.status === 501) {
        backendOnline = false;
        return { offline: true, ok: false, status: 'offline' };
      }
      if (res.status === 429) {
        backendOnline = true;
        return { offline: false, ok: false, httpStatus: 429, status: 'rate_limited' };
      }
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        backendOnline = false;
        return { offline: true, ok: false, status: 'offline' };
      }
      const data = await res.json();
      if (res.status === 503 && data && data.status === 'no_db') {
        backendOnline = false;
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
    const res = await apiFetch('/api/session/verify', {
      method: 'POST',
      body: JSON.stringify({ saveId, deviceId, seqToken }),
    });
    if (res.ok && res.seqToken) {
      setSeqToken(res.seqToken);
    }
    return res;
  }

  async function ensureSessionUnlocked(saveId) {
    if (getSeqToken()) return { offline: false, ok: true };
    if (backendOnline === false) return { offline: true, ok: false, status: 'offline' };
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
      const res = await apiFetch('/api/transfer/issue', {
        method: 'POST',
        body: JSON.stringify({
          saveId,
          deviceId: getDeviceId(),
          seqToken: getSeqToken(),
          codeHash,
        }),
      });
      if (res.ok || res.offline) {
        clearSeqToken();
      }
      return res;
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

  window.USCCG_ONLINE = {
    newSaveId,
    getDeviceId,
    getSeqToken,
    setSeqToken,
    clearSeqToken,
    sha256Hex,
    isOnline,
    verifySession,
    issueTransfer,
    redeemTransfer,
    createRefer,
    redeemRefer,
    approveRefer,
    pollReferRewards,
  };
})();
