/**
 * USCCG Bank — Zero-Server Encrypted & Integrity-Hashed Transfer Code Codec
 * - Compactly packs complete game state (points, envelopes, accounts, inquiries,
 *   monthly cycle, 357-card Dex, 65 trophies, referrals, and stats).
 * - Compresses with native deflate-raw when supported, encrypts via salted
 *   keystream, and appends a 64-bit dual integrity hash (tamper-evident).
 * - Works 100% offline across http://, https://, and file:// with zero backend.
 */
(function () {
  'use strict';

  const PREFIX = 'USCCG-XFER-';
  const PEPPER = 'USCCG_BANK_OFFLINE_TRANSFER_2026_V1';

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

  async function inflateBytes(bytes, flag) {
    if (flag === 0) return bytes;
    if (typeof DecompressionStream === 'undefined') throw new Error('No DecompressionStream');
    const ds = new DecompressionStream('deflate-raw');
    const w = ds.writable.getWriter();
    w.write(bytes);
    w.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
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
      lgs: (mem.logs || []).slice(0, 40),
    };
  }

  function unpackState(wire, cards, blankFactory) {
    if (!wire || wire.v !== 1) throw new Error('Unsupported transfer version');
    const b = blankFactory();
    const fromIdx = (arr) => (arr || []).map((i) => cards[i]?.id).filter(Boolean);
    const accounts = (wire.ac || []).map((r) => {
      const c = cards[r[0]];
      if (!c) return null;
      return {
        uid: r[1], cardId: c.id, name: c.name, issuer: c.issuer, segment: c.segment,
        isCharge: Boolean(c.isCharge), openDate: r[2], closedDate: r[3] || null,
        creditLimit: Number(r[4] || 0), paid: Boolean(r[5]), annivPaid: Number(r[6] || 0),
        bonusTier: r[7] || 'R', bonusHero: r[8] || '', bonusVal: Number(r[9] || 0),
        lastUsedDate: r[10] || r[2],
        activeMonthsSinceUse: Number(r[11] || 0),
        nextUseDueIn: Number(r[12] || 4),
        needsUse: Boolean(r[13]),
        img: c.img, rep: c.rep,
      };
    }).filter(Boolean);
    const inquiries = (wire.iq || []).map((r) => {
      const c = cards[r[0]];
      if (!c) return null;
      return { uid: r[1], cardId: c.id, name: r[4] || c.name, issuer: c.issuer, date: r[2], approved: Boolean(r[3]), img: c.img };
    }).filter(Boolean);
    const referInbox = (wire.ri || []).map((r) => {
      const c = cards[r[0]];
      return c ? { cardId: c.id, code: r[1], nonce: r[2] } : null;
    }).filter(Boolean);

    return {
      ...b,
      saveId: wire.sid || b.saveId,
      _hadSaveId: Boolean(wire.sid),
      points: Number(wire.p || 0),
      envelopes: { ...b.envelopes, ...(wire.e || {}) },
      referInbox,
      redeemedRefs: Array.isArray(wire.rr) ? wire.rr : [],
      redeemedAcks: Array.isArray(wire.ra) ? wire.ra : [],
      items: { ...b.items, ...(wire.it || {}) },
      accounts,
      inquiries,
      simDate: wire.sd || '2025-01-15',
      lastAppDate: wire.sd || '2025-01-15',
      baseOpen: wire.bo || '2025-01-15',
      monthlyUtil: typeof wire.mu === 'number' ? wire.mu : 0.12,
      monthPayoffDrop: Number(wire.md || 0),
      monthUtilPenalty: Number(wire.mu_p || 0),
      baseLimitBoost: Number(wire.bl || 0),
      mailClaimedMonth: wire.mm || null,
      postClaimedMonth: wire.pm || null,
      mailNext: Number(wire.mn || 0),
      postNext: Number(wire.pn || 0),
      lastFrMonth: wire.fm || null,
      openedMonth: wire.om || null,
      restUntil: Number(wire.ru || 0),
      loungeMonth: wire.lm || null,
      loungePts: Number(wire.lp || 0),
      loungeScore: Number(wire.ls || 0),
      loungeTotalScore: Number(wire.lt || 0),
      issuerGreed: wire.ig && typeof wire.ig === 'object' ? wire.ig : {},
      issuerFreeze: wire.ifz && typeof wire.ifz === 'object' ? wire.ifz : {},
      timedOffers: Array.isArray(wire.to) ? wire.to.map((r) => ({ type: r[0], expMonth: r[1], boosted: Boolean(r[2]) })) : [],
      creditBuilder: wire.cb && typeof wire.cb === 'object' ? wire.cb : null,
      builderScoreBonus: Number(wire.cb_b || 0),
      builderCoolUntil: wire.cb_cd || null,
      builderHpForgiven: Number(wire.cb_rm || 0),
      referMonth: wire.rfm || null,
      referMonthCount: Number(wire.rfc || 0),
      myReferCodes: wire.mrc && typeof wire.mrc === 'object' ? wire.mrc : {},
      logs: Array.isArray(wire.lgs) ? wire.lgs : [],
      seen: fromIdx(wire.se),
      everOwned: fromIdx(wire.eo),
      recent: fromIdx(wire.rc),
      trophies: Array.isArray(wire.tr) ? wire.tr : [],
      stats: { ...b.stats, ...(wire.st || {}) },
      dailyLast: wire.dl || null,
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
    if (!trimmed.startsWith(PREFIX)) throw new Error('Bad prefix');
    const full = fromB64Url(trimmed.slice(PREFIX.length));
    if (full.length < 16) throw new Error('Truncated code');
    const body = full.subarray(0, full.length - 8);
    const givenHash = full.subarray(full.length - 8);
    const expectedHash = mac64(body);
    for (let i = 0; i < 8; i++) {
      if (givenHash[i] !== expectedHash[i]) throw new Error('Integrity hash mismatch');
    }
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

  window.USCCG_TRANSFER = { encode, decode };
})();
