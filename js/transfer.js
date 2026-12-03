/**
 * USCCG Bank — Zero-Server Encrypted & Integrity-Hashed Transfer Code Codec
 * - Compactly packs complete game state (points, envelopes, accounts, inquiries,
 *   monthly cycle, 357-card Dex, 65 trophies, referrals, and stats).
 * - Compresses with native deflate-raw when supported, encrypts via salted
 *   keystream, and appends a 64-bit dual integrity hash (tamper-evident).
 * - Enforces strict size caps (anti zip-bomb) and full field sanitization on decode.
 */
(function () {
  'use strict';

  const PREFIX = 'USCCG-XFER-';
  const PEPPER = 'USCCG_BANK_OFFLINE_TRANSFER_2026_V1';
  const MAX_CODE_LEN = 65536;       // 64 KB max transfer string
  const MAX_INFLATED_BYTES = 262144; // 256 KB max decompressed JSON (blocks zip-bomb DoS)
  const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const VALID_TIERS = new Set(['N', 'R', 'SR', 'SSR', 'UR']);
  const VALID_LOG_CATS = new Set(['system', 'apply', 'recon', 'draw', 'credit', 'market', 'mail', 'event', 'lounge']);

  function safeStr(v, maxLen = 120, fallback = '') {
    const s = String(v ?? fallback);
    return s.length > maxLen ? s.slice(0, maxLen) : s;
  }

  function safeNum(v, fallback = 0, min = -1e9, max = 1e9) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function safeInt(v, fallback = 0, min = 0, max = 1e9) {
    return Math.round(safeNum(v, fallback, min, max));
  }

  function safeDateStr(v, fallback = '2025-01-15') {
    const s = String(v ?? '').trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : fallback;
  }

  function safeMonthStr(v, fallback = null) {
    const s = String(v ?? '').trim();
    return /^\d{4}-\d{2}$/.test(s) ? s : fallback;
  }

  function safeNumMap(obj, allowedKeys = null, min = 0, max = 1e9) {
    const out = {};
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
    for (const [k, v] of Object.entries(obj)) {
      if (DANGEROUS_KEYS.has(k) || k.length > 64) continue;
      if (allowedKeys && !allowedKeys.has(k)) continue;
      out[k] = safeNum(v, 0, min, max);
    }
    return out;
  }

  function safeStrMap(obj, maxValLen = 64, maxEntries = 400) {
    const out = {};
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
    let count = 0;
    for (const [k, v] of Object.entries(obj)) {
      if (count >= maxEntries) break;
      if (DANGEROUS_KEYS.has(k) || k.length > 120) continue;
      if (typeof v === 'string') {
        out[k] = safeStr(v, maxValLen);
        count++;
      }
    }
    return out;
  }

  function sanitizeBuilder(cb) {
    if (!cb || typeof cb !== 'object' || Array.isArray(cb)) return null;
    if (!cb.active) return null;
    return {
      active: true,
      deposit: safeInt(cb.deposit, 0, 0, 10000),
      limit: safeInt(cb.limit, 300, 0, 5000),
      monthsDone: safeInt(cb.monthsDone, 0, 0, 3),
      startMonth: safeMonthStr(cb.startMonth, '2025-01'),
    };
  }

  function sanitizeLogs(rawLogs) {
    if (!Array.isArray(rawLogs)) return [];
    const out = [];
    for (const x of rawLogs.slice(0, 40)) {
      if (!x || typeof x !== 'object') continue;
      const rawCat = safeStr(x.cat, 20, 'system').toLowerCase();
      out.push({
        ts: safeStr(x.ts, 16, '00:00:00'),
        sim: safeDateStr(x.sim, '2025-01-01'),
        cat: VALID_LOG_CATS.has(rawCat) ? rawCat : 'system',
        msg: safeStr(x.msg, 300, ''),
        dPts: safeInt(x.dPts, 0, -1e8, 1e8),
        dScore: safeInt(x.dScore, 0, -900, 900),
      });
    }
    return out;
  }

  function fnv32(bytes, seed) {
    let h = seed >>> 0;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function mac64(bytes) {
    const p = new TextEncoder().encode(PEPPER);
    const merged = new Uint8Array(p.length + bytes.length);
    merged.set(p, 0);
    merged.set(bytes, p.length);
    const h1 = fnv32(merged, 2166136261);
    // Second independent avalanche pass in reverse
    let h2 = 0x9e3779b9;
    for (let i = merged.length - 1; i >= 0; i--) {
      h2 ^= merged[i] + ((h1 >>> ((i & 3) * 8)) & 0xff);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 0x85ebca6b) >>> 0;
    }
    h2 = Math.imul(h2 ^ (h2 >>> 13), 0xc2b2ae35) >>> 0;
    h2 = (h2 ^ (h2 >>> 16)) >>> 0;
    const out = new Uint8Array(8);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, h1, false);
    dv.setUint32(4, h2, false);
    return out;
  }

  function xorStream(data, saltBytes) {
    const seedSrc = new Uint8Array(saltBytes.length + PEPPER.length);
    seedSrc.set(saltBytes, 0);
    seedSrc.set(new TextEncoder().encode(PEPPER), saltBytes.length);
    let s = fnv32(seedSrc, 0x811c9dc5) || 0x12345678;
    const out = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) {
      // SplitMix32 keystream byte
      s = (s + 0x9e3779b9) >>> 0;
      let z = s;
      z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
      z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
      z = (z ^ (z >>> 16)) >>> 0;
      out[i] = data[i] ^ (z & 0xff);
    }
    return out;
  }

  function toB64Url(bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromB64Url(str) {
    const clean = str.replace(/[^A-Za-z0-9\-_]/g, '');
    const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4));
    const bin = atob(clean.replace(/-/g, '+').replace(/_/g, '/') + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deflateBytes(raw) {
    if (typeof CompressionStream === 'undefined') return { flag: 0, bytes: raw };
    try {
      const cs = new CompressionStream('deflate-raw');
      const w = cs.writable.getWriter();
      w.write(raw);
      w.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      const comp = new Uint8Array(buf);
      return comp.length < raw.length ? { flag: 1, bytes: comp } : { flag: 0, bytes: raw };
    } catch (_) {
      return { flag: 0, bytes: raw };
    }
  }

  // Streaming decompression with hard byte limit to prevent zip-bomb browser OOM
  async function inflateBytes(bytes, flag) {
    if (flag === 0) {
      if (bytes.length > MAX_INFLATED_BYTES) throw new Error('Payload exceeds limit');
      return bytes;
    }
    if (flag !== 1) throw new Error('Unsupported compression flag');
    if (typeof DecompressionStream === 'undefined') throw new Error('No DecompressionStream');

    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const writePromise = writer.write(bytes).then(() => writer.close()).catch(() => {});

    const reader = ds.readable.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_INFLATED_BYTES) {
          await reader.cancel();
          throw new Error('Decompressed payload exceeds size limit');
        }
        chunks.push(value);
      }
    } finally {
      await writePromise;
    }

    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  }

  // Compact state -> minimal wire object using numeric card indices
  function packState(mem, cards) {
    const idxOf = Object.fromEntries(cards.map((c, i) => [c.id, i]));
    const toIdx = (arr) => (arr || []).map((id) => idxOf[id]).filter((n) => n !== undefined);
    return {
      v: 1,
      sid: mem.saveId || '',
      p: mem.points,
      e: mem.envelopes,
      ri: (mem.referInbox || []).map((x) => [idxOf[x.cardId] ?? -1, x.code, x.nonce]),
      rr: mem.redeemedRefs || [],
      ra: mem.redeemedAcks || [],
      it: mem.items || {},
      ac: (mem.accounts || []).map((a) => [
        idxOf[a.cardId] ?? -1, a.uid, a.openDate, a.closedDate || '',
        a.creditLimit || 0, a.paid ? 1 : 0, a.annivPaid || 0,
        a.bonusTier || 'R', a.bonusHero || '', a.bonusVal || 0,
        a.lastUsedDate || a.openDate, a.activeMonthsSinceUse || 0, a.nextUseDueIn || 4, a.needsUse ? 1 : 0,
        a.missedUseReminders || 0, a.firstYearWaived ? 1 : 0, a.bonusSub || '', a.bonusPerk || '',
      ]),
      iq: (mem.inquiries || []).map((q) => [idxOf[q.cardId] ?? -1, q.uid, q.date, q.approved ? 1 : 0, q.name || '']),
      sd: mem.simDate || '2025-01-15',
      bo: mem.baseOpen || '2025-01-15',
      mu: mem.monthlyUtil ?? 0.12,
      md: mem.monthPayoffDrop || 0,
      bl: mem.baseLimitBoost || 0,
      mm: mem.mailClaimedMonth || '',
      pm: mem.postClaimedMonth || '',
      mn: mem.mailNext || 0,
      pn: mem.postNext || 0,
      fm: mem.lastFrMonth || '',
      se: toIdx(mem.seen),
      eo: toIdx(mem.everOwned),
      rc: toIdx(mem.recent),
      tr: mem.trophies || [],
      st: mem.stats || {},
      dl: mem.dailyLast || '',
      om: mem.openedMonth || '',
      ru: mem.restUntil || 0,
      pma: mem.pendingMonthAdvance ? 1 : 0,
      lm: mem.loungeMonth || '',
      lp: mem.loungePts || 0,
      ls: mem.loungeScore || 0,
      lt: mem.loungeTotalScore || 0,
      ig: mem.issuerGreed || {},
      ifz: mem.issuerFreeze || {},
      mu_p: mem.monthUtilPenalty || 0,
      to: (mem.timedOffers || []).map((x) => [x.type, x.expMonth, x.boosted ? 1 : 0]),
      cb: mem.creditBuilder || null,
      cb_b: mem.builderScoreBonus || 0,
      cb_cd: mem.builderCoolUntil || '',
      cb_rm: mem.builderHpForgiven || 0,
      rfm: mem.referMonth || '',
      rfc: mem.referMonthCount || 0,
      mrc: mem.myReferCodes || {},
      qc: mem.quarterClaimed || '',
      rp: Array.isArray(mem.redeemedPromos) ? mem.redeemedPromos.slice(0, 40) : [],
      ag: [Number(mem.autoGiftStep50 || 0), Number(mem.autoGiftStep100 || 0)],
      ck: [Number(mem.cheatLuckLeft || 0), Number(mem.cheatDebtLeft || 0)],
      adm: mem.adminMode ? 1 : 0,
      acfg: mem.adminMode && mem.adminCfg ? mem.adminCfg : null,
      lgs: (mem.logs || []).slice(0, 40),
    };
  }

  function unpackState(wire, cards, blankFactory) {
    if (!wire || typeof wire !== 'object' || wire.v !== 1) throw new Error('Unsupported transfer version');
    const b = blankFactory();
    const fromIdx = (arr) => (Array.isArray(arr) ? arr.slice(0, 500) : []).map((i) => cards[i]?.id).filter(Boolean);
    const accounts = (Array.isArray(wire.ac) ? wire.ac.slice(0, 500) : []).map((r) => {
      if (!Array.isArray(r)) return null;
      const c = cards[r[0]];
      if (!c) return null;
      const openDate = safeDateStr(r[2], '2025-01-15');
      const rawTier = safeStr(r[7], 8, 'R');
      return {
        uid: safeStr(r[1], 64, `${Date.now()}`),
        cardId: c.id, name: c.name, issuer: c.issuer, segment: c.segment,
        isCharge: Boolean(c.isCharge),
        openDate,
        closedDate: r[3] ? safeDateStr(r[3], null) : null,
        creditLimit: safeInt(r[4], 0, 0, 10_000_000),
        paid: Boolean(r[5]),
        annivPaid: safeInt(r[6], 0, 0, 100),
        bonusTier: VALID_TIERS.has(rawTier) ? rawTier : 'R',
        bonusHero: safeStr(r[8], 80, ''),
        bonusVal: safeInt(r[9], 0, 0, 1_000_000),
        lastUsedDate: safeDateStr(r[10], openDate),
        activeMonthsSinceUse: safeInt(r[11], 0, 0, 200),
        nextUseDueIn: safeInt(r[12], 4, 1, 24),
        needsUse: Boolean(r[13]),
        missedUseReminders: safeInt(r[14], 0, 0, 20),
        firstYearWaived: Boolean(r[15]),
        bonusSub: safeStr(r[16], 160, ''),
        bonusPerk: safeStr(r[17], 120, ''),
        img: c.img, rep: c.rep,
      };
    }).filter(Boolean);

    const inquiries = (Array.isArray(wire.iq) ? wire.iq.slice(0, 1000) : []).map((r) => {
      if (!Array.isArray(r)) return null;
      const c = cards[r[0]];
      if (!c) return null;
      return {
        uid: safeStr(r[1], 64, `${Date.now()}`),
        cardId: c.id,
        name: safeStr(r[4] || c.name, 100, c.name),
        issuer: c.issuer,
        date: safeDateStr(r[2], '2025-01-15'),
        approved: Boolean(r[3]),
        img: c.img,
      };
    }).filter(Boolean);

    const referInbox = (Array.isArray(wire.ri) ? wire.ri.slice(0, 50) : []).map((r) => {
      if (!Array.isArray(r)) return null;
      const c = cards[r[0]];
      return c ? { cardId: c.id, code: safeStr(r[1], 32), nonce: safeStr(r[2], 16) } : null;
    }).filter(Boolean);

    const cleanSid = typeof wire.sid === 'string' && /^[A-Za-z0-9_\-:]{8,80}$/.test(wire.sid.trim())
      ? wire.sid.trim()
      : '';
    const validEnvTypes = new Set(['standard', 'bank', 'hotel', 'airline', 'business', 'archive', 'premium', 'legend', 'jubilee']);
    const validItemKeys = new Set(Object.keys(b.items || {}));
    const validStatKeys = new Set(Object.keys(b.stats || {}));

    const timedOffers = Array.isArray(wire.to)
      ? wire.to.slice(0, 60)
          .filter((r) => Array.isArray(r) && validEnvTypes.has(r[0]) && safeMonthStr(r[1]))
          .map((r) => ({ type: r[0], expMonth: safeMonthStr(r[1]), boosted: Boolean(r[2]) }))
      : [];

    const simDate = safeDateStr(wire.sd, '2025-01-15');

    return {
      ...b,
      saveId: cleanSid || b.saveId,
      _hadSaveId: Boolean(cleanSid),
      points: safeInt(wire.p, 0, 0, 1e9),
      envelopes: { ...b.envelopes, ...safeNumMap(wire.e, validEnvTypes, 0, 999) },
      referInbox,
      redeemedRefs: Array.isArray(wire.rr) ? wire.rr.slice(0, 500).map((x) => safeStr(x, 32)) : [],
      redeemedAcks: Array.isArray(wire.ra) ? wire.ra.slice(0, 500).map((x) => safeStr(x, 32)) : [],
      items: { ...b.items, ...safeNumMap(wire.it, validItemKeys, 0, 999) },
      accounts,
      inquiries,
      simDate,
      lastAppDate: simDate,
      baseOpen: safeDateStr(wire.bo, '2025-01-15'),
      monthlyUtil: safeNum(wire.mu, 0.12, 0.01, 0.99),
      monthPayoffDrop: safeNum(wire.md, 0, 0, 1),
      monthUtilPenalty: safeNum(wire.mu_p, 0, 0, 1),
      baseLimitBoost: safeInt(wire.bl, 0, 0, 10_000_000),
      mailClaimedMonth: safeMonthStr(wire.mm, null),
      postClaimedMonth: safeMonthStr(wire.pm, null),
      mailNext: safeInt(wire.mn, 0, 0, 4e12),
      postNext: safeInt(wire.pn, 0, 0, 4e12),
      lastFrMonth: safeMonthStr(wire.fm, null),
      openedMonth: safeMonthStr(wire.om, null),
      restUntil: safeInt(wire.ru, 0, 0, 4e12),
      pendingMonthAdvance: Boolean(wire.pma),
      loungeMonth: safeMonthStr(wire.lm, null),
      loungePts: safeInt(wire.lp, 0, 0, 10000),
      loungeScore: safeInt(wire.ls, 0, 0, 100),
      loungeTotalScore: safeInt(wire.lt, 0, 0, 100),
      issuerGreed: safeNumMap(wire.ig, null, 0, 1000),
      issuerFreeze: safeStrMap(wire.ifz, 16, 50),
      timedOffers,
      creditBuilder: sanitizeBuilder(wire.cb),
      builderScoreBonus: safeInt(wire.cb_b, 0, 0, 100),
      builderCoolUntil: safeMonthStr(wire.cb_cd, null),
      builderHpForgiven: safeInt(wire.cb_rm, 0, 0, 100),
      referMonth: safeMonthStr(wire.rfm, null),
      referMonthCount: safeInt(wire.rfc, 0, 0, 100),
      myReferCodes: safeStrMap(wire.mrc, 32, 400),
      quarterClaimed: typeof wire.qc === 'string' && /^\d{4}-Q[1-4]$/.test(wire.qc.trim()) ? wire.qc.trim() : null,
      redeemedPromos: Array.isArray(wire.rp) ? wire.rp.slice(0, 40).map((x) => safeStr(x, 32).toUpperCase()).filter(Boolean) : [],
      autoGiftStep50: Array.isArray(wire.ag) ? safeInt(wire.ag[0], 0, 0, 10000) : 0,
      autoGiftStep100: Array.isArray(wire.ag) ? safeInt(wire.ag[1], 0, 0, 10000) : 0,
      cheatLuckLeft: Array.isArray(wire.ck) ? safeInt(wire.ck[0], 0, 0, 500) : 0,
      cheatDebtLeft: Array.isArray(wire.ck) ? safeInt(wire.ck[1], 0, 0, 2000) : 0,
      adminMode: Boolean(wire.adm),
      adminCfg: wire.adm && wire.acfg && typeof wire.acfg === 'object' ? {
        infPoints: Boolean(wire.acfg.infPoints),
        freezeScore: Boolean(wire.acfg.freezeScore),
        frozenScore: safeInt(wire.acfg.frozenScore, 850, 300, 850),
        ignoreRules: Boolean(wire.acfg.ignoreRules),
        noCooldown: Boolean(wire.acfg.noCooldown),
        customRates: Boolean(wire.acfg.customRates),
        rates: {
          UR: safeNum(wire.acfg.rates?.UR, 20, 0, 1000),
          SSR: safeNum(wire.acfg.rates?.SSR, 30, 0, 1000),
          SR: safeNum(wire.acfg.rates?.SR, 30, 0, 1000),
          R: safeNum(wire.acfg.rates?.R, 15, 0, 1000),
          N: safeNum(wire.acfg.rates?.N, 5, 0, 1000),
        },
      } : null,
      logs: sanitizeLogs(wire.lgs),
      seen: fromIdx(wire.se),
      everOwned: fromIdx(wire.eo),
      recent: fromIdx(wire.rc).slice(0, 12),
      trophies: Array.isArray(wire.tr) ? wire.tr.slice(0, 200).map((x) => safeStr(x, 40)) : [],
      stats: { ...b.stats, ...safeNumMap(wire.st, validStatKeys, 0, 1e9) },
      dailyLast: wire.dl ? safeDateStr(wire.dl, null) : null,
      waitNext: 0,
      lastPostDrop: [],
    };
  }

  async function encode(mem, cards) {
    const wire = packState(mem, cards);
    const raw = new TextEncoder().encode(JSON.stringify(wire));
    const { flag, bytes: payload } = await deflateBytes(raw);
    const salt = new Uint8Array(4);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(salt);
    else for (let i = 0; i < 4; i++) salt[i] = Math.floor(Math.random() * 256);

    const cipher = xorStream(payload, salt);
    const body = new Uint8Array(2 + 4 + cipher.length);
    body[0] = 1; // version 1
    body[1] = flag; // 0 raw, 1 deflate-raw
    body.set(salt, 2);
    body.set(cipher, 6);

    const hash = mac64(body);
    const full = new Uint8Array(body.length + 8);
    full.set(body, 0);
    full.set(hash, body.length);
    return PREFIX + toB64Url(full);
  }

  async function decode(codeStr, cards, blankFactory) {
    const trimmed = String(codeStr || '').trim().replace(/\s+/g, '');
    if (trimmed.length > MAX_CODE_LEN) throw new Error('Transfer code too large');
    if (!trimmed.startsWith(PREFIX)) throw new Error('Bad prefix');
    const full = fromB64Url(trimmed.slice(PREFIX.length));
    if (full.length < 16) throw new Error('Truncated code');
    const body = full.subarray(0, full.length - 8);
    const givenHash = full.subarray(full.length - 8);
    const expectedHash = mac64(body);
    let diff = 0;
    for (let i = 0; i < 8; i++) diff |= (givenHash[i] ^ expectedHash[i]);
    if (diff !== 0) throw new Error('Integrity hash mismatch');
    const ver = body[0];
    const flag = body[1];
    if (ver !== 1) throw new Error('Unsupported version');
    const salt = body.subarray(2, 6);
    const cipher = body.subarray(6);
    const payload = xorStream(cipher, salt);
    const raw = await inflateBytes(payload, flag);
    const wire = JSON.parse(new TextDecoder().decode(raw));
    return unpackState(wire, cards, blankFactory);
  }

  window.USCCG_TRANSFER = { encode, decode, sanitizeBuilder, sanitizeLogs };
})();
