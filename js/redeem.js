/**
 * USCCG Bank — Points Wallet, Wings of the Points Transfer Engine (2026.11),
 * Low-Ratio Cash Out Desk, Origin→Destination Multi-Alliance Award Flight Engine
 * (Own + Partner + Realistic Niche Handling), Award Hotels,
 * Non-Refundable Travel Collectibles & Points Milestones.
 */
(function () {
  'use strict';

  const T = window.USCCG_TRAVEL;
  if (!T) return;

  const BANK_CUR_IDS = ['UR', 'MR', 'TYP', 'C1', 'BILT', 'WF'];
  const HOTEL_CUR_IDS = ['HYATT', 'MARRIOTT', 'HILTON', 'IHG'];
  const FN_CUR_IDS = ['FN_HYATT', 'FN_MARRIOTT', 'FN_HILTON', 'FN_IHG'];
  const AIRLINE_CUR_IDS = Object.keys(T.CURRENCIES).filter((k) => T.CURRENCIES[k].kind === 'airline');
  const BOOKABLE_AIRLINES = [
    'VS', 'AA', 'AC', 'AS', 'UA', 'NH', 'JL', 'CX', 'BA', 'QR', 'IB', 'AF', 'SQ', 'AV', 'DL', 'EK', 'TK', 'QF', 'WN', 'B6',
  ];

  const IHG_CARD_IDS = new Set([
    'chase-ihg-premier', 'chase-ihg-premier-business', 'chase-ihg-traveler', 'chase-ihg',
  ]);

  function blankTravel() {
    return {
      syncedUids: [],
      clawedUids: [],
      wallet: {},
      earned: {},
      cashoutMonth: null,
      cashoutMonthPts: 0,
      collectibles: [],
      citiesUnlocked: [],
      airlinesUnlocked: [],
      milestones: [],
      stats: {
        transfers: 0,
        flightsBooked: 0,
        partnerBooked: 0,
        hotelsBooked: 0,
        bonusNightUsed: 0,
        totalPtsBurned: 0,
        totalRetailUsd: 0,
        totalYqUsd: 0,
        bestCppX10: 0,
        bestCppLabel: '',
        cashoutUsd: 0,
        cashoutPtsEarned: 0,
        resaleCount: 0,
        resalePtsEarned: 0,
        schwabCashout: 0,
        negativeClawbacks: 0,
      },
    };
  }

  function ensureTravel(mem) {
    const b = blankTravel();
    if (!mem.travel || typeof mem.travel !== 'object') {
      mem.travel = b;
      return mem.travel;
    }
    const tr = mem.travel;
    if (!Array.isArray(tr.syncedUids)) tr.syncedUids = [];
    if (!Array.isArray(tr.clawedUids)) tr.clawedUids = [];
    if (!tr.wallet || typeof tr.wallet !== 'object') tr.wallet = {};
    if (!tr.earned || typeof tr.earned !== 'object') tr.earned = {};
    if (!Array.isArray(tr.collectibles)) tr.collectibles = [];
    if (!Array.isArray(tr.citiesUnlocked)) tr.citiesUnlocked = [];
    if (!Array.isArray(tr.airlinesUnlocked)) tr.airlinesUnlocked = [];
    if (!Array.isArray(tr.milestones)) tr.milestones = [];
    tr.cashoutMonth = tr.cashoutMonth || null;
    tr.cashoutMonthPts = Math.max(0, Math.round(Number(tr.cashoutMonthPts || 0)));
    tr.stats = { ...b.stats, ...(tr.stats && typeof tr.stats === 'object' ? tr.stats : {}) };
    return tr;
  }

  function hash01(seedStr) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  }

  function resolveFnCurrency(cardId) {
    const id = String(cardId || '').toLowerCase();
    if (id.includes('hyatt')) return 'FN_HYATT';
    if (id.includes('hilton')) return 'FN_HILTON';
    if (id.includes('ihg')) return 'FN_IHG';
    return 'FN_MARRIOTT';
  }

  /**
   * Parses an approved account's welcome bonus into { currency, amount }.
   * Works cleanly for both new approvals AND legacy saves via a.bonusHero + cards catalog.
   */
  function parseAccountReward(acct, byId) {
    if (!acct || acct.bonusTier === 'N') return null;
    const card = byId ? byId[acct.cardId] : null;
    const hero = String(acct.bonusHero || '').trim();
    const bb = card?.bonusBase;

    const fnMatch = hero.match(/(\d+)\s*(?:晚|Free\s*Night|FN)/i);
    if (fnMatch || bb?.kind === 'fn') {
      const n = fnMatch ? parseInt(fnMatch[1], 10) : Math.max(1, Number(bb?.athAmount || 1));
      if (n > 0) return { currency: resolveFnCurrency(acct.cardId), amount: n };
    }

    const ptsMatch = hero.match(/^([\d,.]+)\s*k\s+(.+)$/i);
    if (ptsMatch) {
      const kNum = parseFloat(ptsMatch[1].replace(/,/g, ''));
      const rawUnit = ptsMatch[2].trim();
      const mapped = T.UNIT_TO_CURRENCY[rawUnit]
        || (bb?.unit ? T.UNIT_TO_CURRENCY[bb.unit] : null)
        || (rawUnit.toUpperCase() in T.CURRENCIES ? rawUnit.toUpperCase() : 'CASH');
      if (Number.isFinite(kNum) && kNum > 0) {
        if (mapped === 'CASH') {
          return { currency: 'CASH', amount: Math.max(50, Math.round(Number(acct.bonusVal || kNum * 10))) };
        }
        return { currency: mapped, amount: Math.round(kNum * 1000) };
      }
    }

    const cashMatch = hero.match(/^\$\s*([\d,]+)/);
    if (cashMatch) {
      const usd = parseInt(cashMatch[1].replace(/,/g, ''), 10);
      if (Number.isFinite(usd) && usd > 0) {
        if (bb?.kind === 'pts' && bb.unit && ['UR', 'MR', 'TYP', 'Bilt', 'WF'].includes(bb.unit) && usd <= 500) {
          return { currency: T.UNIT_TO_CURRENCY[bb.unit], amount: usd * 100 };
        }
        return { currency: 'CASH', amount: usd };
      }
    }

    if (bb?.kind === 'pts' && bb.unit && T.UNIT_TO_CURRENCY[bb.unit]) {
      const cur = T.UNIT_TO_CURRENCY[bb.unit];
      if (cur !== 'CASH') {
        const estPts = Math.round(((acct.bonusVal || 200) / Math.max(0.4, bb.cpp || 1.2)) * 100 / 1000) * 1000;
        if (estPts > 0) return { currency: cur, amount: estPts };
      }
    }
    const fallbackUsd = Math.round(Number(acct.bonusVal || 0));
    return fallbackUsd > 0 ? { currency: 'CASH', amount: fallbackUsd } : null;
  }

  /**
   * Synchronizes mem.travel.wallet & earned from mem.accounts (idempotent & clawback-aware).
   */
  function syncWalletFromAccounts(mem, byId, diffDaysFn) {
    const tr = ensureTravel(mem);
    const syncedSet = new Set(tr.syncedUids);
    const clawedSet = new Set(tr.clawedUids);
    const newlyCredited = [];
    const newlyClawed = [];
    const wentNegative = [];

    for (const a of (mem.accounts || [])) {
      if (!a || !a.uid) continue;
      const rew = parseAccountReward(a, byId);
      if (!rew || rew.amount <= 0) {
        if (!syncedSet.has(a.uid)) {
          syncedSet.add(a.uid);
          tr.syncedUids.push(a.uid);
        }
        continue;
      }

      if (!syncedSet.has(a.uid)) {
        syncedSet.add(a.uid);
        tr.syncedUids.push(a.uid);
        tr.wallet[rew.currency] = Math.round((tr.wallet[rew.currency] || 0) + rew.amount);
        tr.earned[rew.currency] = Math.round((tr.earned[rew.currency] || 0) + rew.amount);
        newlyCredited.push({ uid: a.uid, cardId: a.cardId, ...rew });
      }

      if (a.closedDate && !clawedSet.has(a.uid)) {
        const daysHeld = typeof diffDaysFn === 'function' ? diffDaysFn(a.closedDate, a.openDate) : 400;
        if (daysHeld < 365) {
          clawedSet.add(a.uid);
          tr.clawedUids.push(a.uid);
          const before = Number(tr.wallet[rew.currency] || 0);
          tr.wallet[rew.currency] = Math.round(before - rew.amount);
          tr.earned[rew.currency] = Math.max(0, Math.round((tr.earned[rew.currency] || 0) - rew.amount));
          newlyClawed.push({ uid: a.uid, cardId: a.cardId, ...rew });
          if (tr.wallet[rew.currency] < 0 && before >= 0) {
            tr.stats.negativeClawbacks = (tr.stats.negativeClawbacks || 0) + 1;
            wentNegative.push({ currency: rew.currency, balance: tr.wallet[rew.currency] });
          }
        }
      }
    }
    return { newlyCredited, newlyClawed, wentNegative };
  }

  function openCardIds(mem) {
    return new Set((mem.accounts || []).filter((a) => !a.closedDate).map((a) => a.cardId));
  }

  // Rotating, irregular transfer promos: some months have 0 promos (off-cycle), 1 promo, or 2 promos with expiry dates
  function monthEndIso(ym) {
    const m = String(ym || '2026-05').match(/^(\d{4})-(\d{2})/);
    const y = m ? Number(m[1]) : 2026;
    const mo = m ? Number(m[2]) : 5;
    const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return `${y}-${String(mo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  }

  function getActiveTransferBonuses(simYm) {
    const pool = T.TRANSFER_BONUS_POOL;
    const ym = String(simYm || '2025-01').slice(0, 7);
    const modeRoll = hash01(`xfer_bonus_mode_${ym}`);
    if (modeRoll < 0.35) return [];
    const exp = monthEndIso(ym);
    const i1 = Math.floor(hash01(`xfer_bonus_1_${ym}`) * pool.length);
    const first = { ...pool[i1], expiresStr: exp };
    if (modeRoll < 0.78) return [first];
    let i2 = Math.floor(hash01(`xfer_bonus_2_${ym}`) * pool.length);
    if (i2 === i1) i2 = (i1 + 3) % pool.length;
    return [first, { ...pool[i2], expiresStr: exp }];
  }

  function findActiveBonus(fromCur, toCur, simYm) {
    return getActiveTransferBonuses(simYm).find((b) => b.from === fromCur && b.to === toCur) || null;
  }

  /**
   * Checks 2026 card transfer gates:
   * - Chase UR: requires CSP/CSR/CIP/CSR Biz to unlock; for UR -> HYATT, only CSR/CSR Biz/JPM keeps 1:1,
   *   while CSP/CIP drops to 4:3 (1:0.75) per Oct 2026 Chase devaluation!
   * - Citi TYP: Strata Elite/Premier/Prestige = 1:1; no-AF cards = 1:0.7.
   * - Wells Fargo: requires an Autograph series card.
   */
  function checkTransferGate(fromCur, mem, isSandbox = false, toCur = null) {
    const gate = T.TRANSFER_GATES[fromCur];
    if (!gate) return { unlocked: true, reduced: false, factor: 1 };
    const held = openCardIds(mem);

    if (fromCur === 'UR') {
      const ok = isSandbox || gate.unlockCards.some((id) => held.has(id));
      const hasHyattFull = isSandbox || (gate.hyattFullCards || []).some((id) => held.has(id));
      const hyattReduced = Boolean(ok && toCur === 'HYATT' && !hasHyattFull);
      return {
        unlocked: ok,
        reduced: hyattReduced,
        factor: hyattReduced ? (gate.hyattReducedFactor || 0.75) : 1,
        hasHyattFull,
        lockZh: gate.lockZh,
        lockEn: gate.lockEn,
        noteZh: gate.hyattNoteZh,
        noteEn: gate.hyattNoteEn,
      };
    }

    if (gate.unlockCards) {
      const ok = isSandbox || gate.unlockCards.some((id) => held.has(id));
      return { unlocked: ok, reduced: false, factor: 1, lockZh: gate.lockZh, lockEn: gate.lockEn };
    }
    if (gate.premiumCards) {
      const hasPrem = isSandbox || gate.premiumCards.some((id) => held.has(id));
      return {
        unlocked: true,
        reduced: !hasPrem,
        factor: hasPrem ? 1 : gate.reducedFactor,
        noteZh: gate.noteZh,
        noteEn: gate.noteEn,
      };
    }
    return { unlocked: true, reduced: false, factor: 1 };
  }

  /**
   * Computes exact output miles/points for a transfer including:
   * - Chase UR -> Hyatt 2026 4:3 (CSP/CIP) vs 1:1 (CSR/CSR Biz)
   * - Citi TYP premium 1:1 vs no-AF 1:0.7
   * - Marriott 3:1 + 60,000-pt block bonus (+5k / +10k UA / 0 AA/AV/DL)
   * - Monthly rotating transfer bonus (+15%..+40%)
   */
  function computeTransferOutput(fromCur, toCur, rawAmount, mem, simYm, isSandbox = false) {
    const routes = T.TRANSFERS[fromCur] || [];
    const route = routes.find((r) => r.to === toCur);
    if (!route) return null;
    const step = route.fromAmt;
    const amt = Math.max(0, Math.floor(Number(rawAmount || 0) / step) * step);
    const gate = checkTransferGate(fromCur, mem, isSandbox, toCur);
    const promo = findActiveBonus(fromCur, toCur, simYm);

    const blocks = Math.floor(amt / step);
    const baseOut = Math.round(blocks * route.toAmt * (gate.factor || 1));
    const marriott60kBlocks = (fromCur === 'MARRIOTT' && route.bonus60k) ? Math.floor(amt / 60000) : 0;
    const marriottBonus = marriott60kBlocks * (route.bonus60k || 0);
    const promoBonus = promo ? Math.round(baseOut * (promo.pct / 100)) : 0;
    const totalOut = baseOut + marriottBonus + promoBonus;

    return {
      route,
      gate,
      promo,
      step,
      fromAmt: amt,
      baseOut,
      marriott60kBlocks,
      marriottBonus,
      promoBonus,
      totalOut,
    };
  }

  function executeTransfer(mem, fromCur, toCur, rawAmount, simYm, isSandbox = false) {
    const tr = ensureTravel(mem);
    const calc = computeTransferOutput(fromCur, toCur, rawAmount, mem, simYm, isSandbox);
    if (!calc || calc.fromAmt <= 0) return { ok: false, reason: 'invalid_amount' };
    if (!calc.gate.unlocked) return { ok: false, reason: 'locked', gate: calc.gate };
    const bal = Math.round(Number(tr.wallet[fromCur] || 0));
    if (!isSandbox && bal < calc.fromAmt) return { ok: false, reason: 'insufficient', have: bal, need: calc.fromAmt };

    if (!isSandbox) {
      tr.wallet[fromCur] = bal - calc.fromAmt;
    }
    tr.wallet[toCur] = Math.round(Number(tr.wallet[toCur] || 0)) + calc.totalOut;
    tr.stats.transfers = (tr.stats.transfers || 0) + 1;
    return { ok: true, ...calc };
  }

  // ---------------- Low-Ratio Anti-Inflation Cash Out ----------------
  function ensureCashoutMonth(tr, simYm) {
    const ym = String(simYm || '2025-01').slice(0, 7);
    if (tr.cashoutMonth !== ym) {
      tr.cashoutMonth = ym;
      tr.cashoutMonthPts = 0;
    }
    return Math.max(0, T.CASHOUT_CONFIG.monthlyCapPts - tr.cashoutMonthPts);
  }

  function getCashoutInfo(curId, mem, isSandbox = false) {
    const rule = T.CASHOUT_CONFIG.rates[curId];
    if (!rule) return null;
    const held = openCardIds(mem);
    let cpp = rule.baseCpp;
    let badgeZh = rule.zh;
    let badgeEn = rule.en;
    let isSchwab = false;

    if (Array.isArray(rule.boostCards)) {
      for (const bc of rule.boostCards) {
        if (held.has(bc.id) || (isSandbox && bc.id === 'amex-platinum-for-schwab')) {
          if (bc.cpp > cpp) {
            cpp = bc.cpp;
            badgeZh = bc.zh;
            badgeEn = bc.en;
            if (bc.id === 'amex-platinum-for-schwab') isSchwab = true;
          }
        }
      }
    }
    return { curId, cpp, isUsd: Boolean(rule.isUsd), badgeZh, badgeEn, isSchwab };
  }

  function previewCashout(curId, amount, mem, simYm, isSandbox = false) {
    const tr = ensureTravel(mem);
    const info = getCashoutInfo(curId, mem, isSandbox);
    if (!info) return null;
    const remCap = ensureCashoutMonth(tr, simYm);
    const amt = Math.max(0, Math.floor(Number(amount || 0)));
    const usdVal = info.isUsd ? amt : Number(((amt * info.cpp) / 100).toFixed(2));
    const rawGamePts = Math.floor(usdVal * T.CASHOUT_CONFIG.usdToGamePts);
    const gamePts = isSandbox ? rawGamePts : Math.min(remCap, rawGamePts);
    return { ...info, amount: amt, usdVal, rawGamePts, gamePts, remCap, capped: !isSandbox && rawGamePts > remCap };
  }

  function executeCashout(mem, curId, amount, simYm, isSandbox = false) {
    const tr = ensureTravel(mem);
    const prev = previewCashout(curId, amount, mem, simYm, isSandbox);
    if (!prev || prev.amount <= 0) return { ok: false, reason: 'invalid_amount' };
    if (!isSandbox && prev.remCap <= 0) return { ok: false, reason: 'cap_hit', remCap: 0 };
    if (prev.gamePts <= 0) return { ok: false, reason: 'too_small' };

    const bal = Math.round(Number(tr.wallet[curId] || 0));
    if (!isSandbox && bal < prev.amount) return { ok: false, reason: 'insufficient', have: bal, need: prev.amount };

    if (!isSandbox) {
      tr.wallet[curId] = bal - prev.amount;
      tr.cashoutMonthPts += prev.gamePts;
    }
    tr.stats.cashoutUsd = Math.round((tr.stats.cashoutUsd || 0) + prev.usdVal);
    tr.stats.cashoutPtsEarned = Math.round((tr.stats.cashoutPtsEarned || 0) + prev.gamePts);
    if (prev.isSchwab) tr.stats.schwabCashout = (tr.stats.schwabCashout || 0) + 1;

    return { ok: true, ...prev };
  }

  // =========================================================================
  // ORIGIN -> DESTINATION REALISTIC MULTI-ALLIANCE AWARD FLIGHT ENGINE
  // =========================================================================
  function findOrigin(code) {
    return (T.ORIGINS || []).find((o) => o.code === code) || null;
  }

  function findDestination(code) {
    return (T.DESTINATIONS || []).find((d) => d.code === code) || null;
  }

  function cleanAirportZh(o) {
    return String(o.zh || o.code).replace(/\s+[A-Z]{3}$/, '').replace(/\s*\(.*?\)$/, '').trim();
  }

  function cleanAirportEn(o) {
    return String(o.en || o.code).replace(/\s*\(.*?\)$/, '').trim();
  }

  function matchDestinationByText(rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return null;
    const dests = T.DESTINATIONS || [];
    // 1) Exact IATA code match
    const exactCode = dests.find((d) => d.code.toLowerCase() === q);
    if (exactCode) return exactCode;
    // 2) Exact/substring match on zh, en, or alias tokens
    for (const d of dests) {
      const zh = d.zh.toLowerCase();
      const en = d.en.toLowerCase();
      const aliases = String(d.aliases || '').toLowerCase().split(/\s+/).filter(Boolean);
      if (zh.includes(q) || en.includes(q) || aliases.some((tk) => tk === q || (q.length >= 2 && (tk.includes(q) || q.includes(tk))))) {
        return d;
      }
    }
    return null;
  }

  function isKnownNonDestKeyword(rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return true;
    if ((T.ORIGINS || []).some((o) => o.code.toLowerCase() === q || o.zh.toLowerCase().includes(q) || o.en.toLowerCase().includes(q))) return true;
    for (const c of Object.values(T.CURRENCIES || {})) {
      if (c.kind === 'airline' && (`${c.id} ${c.short} ${c.nameZh} ${c.nameEn}`).toLowerCase().includes(q)) return true;
    }
    for (const c of Object.values(T.CARRIERS || {})) {
      if ((`${c.code} ${c.nameZh} ${c.nameEn} ${c.alliance}`).toLowerCase().includes(q)) return true;
    }
    const flightWords = [
      '头等', '商务', '豪经', '经济', 'first', 'business', 'economy', 'suite', 'room', 'qsuite', 'polaris',
      'a350', 'a380', '777', '787', '747', 'mint', 'avios', 'star', 'oneworld', 'skyteam', 'saver', 'partner', '伙伴', '直飞',
    ];
    if (flightWords.some((w) => w.includes(q) || q.includes(w))) return true;
    return false;
  }

  function mkDynAward(origin, dest, spec) {
    const fromZh = cleanAirportZh(origin);
    const fromEn = cleanAirportEn(origin);
    const toZh = cleanAirportZh(dest);
    const toEn = cleanAirportEn(dest);
    const stops = spec.stops || 0;
    const id = `dyn__${origin.code}__${dest.code}__${spec.program}__${spec.operating}__${spec.cabin}${spec.suffix ? '__' + spec.suffix : ''}`;
    return {
      id,
      isDynamic: true,
      isNicheDynamic: Boolean(spec.isNicheDynamic),
      region: dest.zone,
      program: spec.program,
      operating: spec.operating,
      cabin: spec.cabin,
      from: origin.code,
      to: dest.code,
      fromZh,
      toZh,
      fromEn,
      toEn,
      flightNo: spec.flightNo,
      aircraft: spec.aircraft,
      duration: spec.duration,
      stops,
      via: spec.via || '',
      productZh: spec.productZh,
      productEn: spec.productEn,
      partnerRuleZh: spec.partnerRuleZh,
      partnerRuleEn: spec.partnerRuleEn,
      tiers: spec.tiers,
    };
  }

  function defaultOriginForZone(zone, destCode) {
    if (zone === 'EUROPE' || zone === 'MIDEAST_MLE') return findOrigin('JFK');
    if (zone === 'SOUTH_AMERICA') return findOrigin('MIA');
    if (zone === 'OCEANIA' || zone === 'HAWAII' || zone === 'MEXICO') return findOrigin('LAX');
    if (zone === 'US_DOM') return findOrigin(destCode === 'JFK' ? 'LAX' : 'JFK');
    return findOrigin('SFO');
  }

  /**
   * Generates realistic Own-Metal & Alliance Partner itineraries for any Origin -> Destination.
   */
  function generateRouteAwards(origin, dest) {
    if (!origin || !dest || origin.code === dest.code) return [];

    const isWest = origin.coast === 'west';
    const isEast = origin.coast === 'east';
    const o = origin.code;
    const d = dest.code;
    const list = [];

    if (dest.zone === 'JAPAN') {
      const directTokyo = ['SFO', 'LAX', 'SEA', 'JFK', 'ORD', 'DFW', 'BOS', 'IAH', 'IAD', 'YVR', 'YYZ'].includes(o) && (d === 'HND' || d === 'NRT');
      const directKix = ['SFO', 'LAX'].includes(o) && d === 'KIX';
      const stops = (directTokyo || directKix) ? 0 : 1;
      const via = stops ? (d === 'HND' || d === 'NRT' ? (isWest ? 'SFO' : 'ORD') : 'HND') : '';
      const dur = isWest ? (stops ? '13h 15m' : '11h 10m') : (stops ? '16h 10m' : '14h 05m');
      const vsJ = isWest ? 52500 : 60000;
      const vsF = isWest ? 72500 : 85000;
      const acJ = isWest ? 55000 : 75000;

      list.push(
        mkDynAward(origin, dest, {
          program: 'VS', operating: 'NH', cabin: 'J',
          flightNo: stops ? 'NH107 + NH25' : 'NH107', aircraft: 'B777-300ER', duration: dur, stops, via,
          productZh: 'ANA The Room 商务舱', productEn: 'ANA The Room Business',
          partnerRuleZh: `维珍伙伴表美${isWest ? '西' : '东'}出全日空商务舱 ${vsJ / 1000}k 单程`,
          partnerRuleEn: `Virgin partner chart prices ANA Business at ${vsJ / 1000}k one-way`,
          tiers: {
            saver:    { miles: vsJ,             yq: 280, cash: isWest ? 5500 : 6400, scarcity: 0.44 },
            standard: { miles: vsJ + 15000,     yq: 290, cash: isWest ? 6200 : 7100, scarcity: 0.78 },
            peak:     { miles: vsJ * 2 + 10000, yq: 315, cash: isWest ? 7900 : 8800, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AA', operating: 'JL', cabin: 'J',
          flightNo: stops ? 'JL5 + JL107' : 'JL15', aircraft: 'A350-1000', duration: dur, stops, via,
          productZh: '日航旗舰商务舱', productEn: 'JAL Flagship Business',
          partnerRuleZh: '美航伙伴表全美飞日本商务舱统一 60k，低税费',
          partnerRuleEn: 'AA static partner chart prices US–Japan JAL Business at 60k',
          tiers: {
            saver:    { miles: 60000,  yq: 6, cash: isWest ? 5600 : 6500, scarcity: 0.50 },
            standard: { miles: 75000,  yq: 6, cash: isWest ? 6300 : 7200, scarcity: 0.82 },
            peak:     { miles: 150000, yq: 6, cash: isWest ? 7900 : 8900, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'VS', operating: 'NH', cabin: 'F',
          flightNo: stops ? 'NH109 + NH25' : 'NH109', aircraft: 'B777-300ER', duration: dur, stops, via,
          productZh: 'ANA The Suite 头等舱', productEn: 'ANA The Suite First Class',
          partnerRuleZh: `维珍伙伴表 ${vsF / 1000}k 兑换全日空头等舱`,
          partnerRuleEn: `Virgin partner chart prices ANA First at ${vsF / 1000}k`,
          tiers: {
            saver:    { miles: vsF,         yq: 290, cash: isWest ? 12400 : 14200, scarcity: 0.30 },
            standard: { miles: vsF + 15000, yq: 300, cash: isWest ? 13200 : 15000, scarcity: 0.62 },
            peak:     { miles: vsF * 2,     yq: 330, cash: isWest ? 15600 : 17400, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak First' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AC', operating: 'NH', cabin: 'J',
          flightNo: stops ? 'NH11 + NH21' : 'NH7', aircraft: 'B787-9', duration: dur, stops, via,
          productZh: '全日空星空联盟商务舱', productEn: 'ANA Star Alliance Business',
          partnerRuleZh: `加航距离表 ${acJ / 1000}k，无燃油附加费`,
          partnerRuleEn: `Aeroplan distance chart at ${acJ / 1000}k with $0 YQ`,
          tiers: {
            saver:    { miles: acJ,             yq: 48, cash: isWest ? 5400 : 6200, scarcity: 0.46 },
            standard: { miles: acJ + 20000,     yq: 48, cash: isWest ? 6100 : 6900, scarcity: 0.80 },
            peak:     { miles: acJ * 2 + 25000, yq: 48, cash: isWest ? 7800 : 8600, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AS', operating: 'JL', cabin: 'J',
          flightNo: stops ? 'JL1 + JL107' : 'JL1', aircraft: 'B777-300ER', duration: dur, stops, via,
          productZh: '日航 Sky Suite 商务舱', productEn: 'JAL Sky Suite Business',
          partnerRuleZh: `阿拉斯加航空距离表 ${isWest ? '60k' : '75k'} 兑换日航商务舱`,
          partnerRuleEn: `Alaska distance chart at ${isWest ? '60k' : '75k'} for JAL Business`,
          tiers: {
            saver:    { miles: isWest ? 60000 : 75000,  yq: 19, cash: isWest ? 5500 : 6300, scarcity: 0.45 },
            standard: { miles: isWest ? 85000 : 100000, yq: 19, cash: isWest ? 6200 : 7000, scarcity: 0.80 },
            peak:     { miles: 165000, yq: 19, cash: isWest ? 7800 : 8600, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'UA', operating: 'UA', cabin: 'J',
          flightNo: stops ? 'UA875 + NH' : 'UA875', aircraft: 'B777-300ER', duration: dur, stops, via,
          productZh: '美联航 Polaris 商务舱', productEn: 'United Polaris Business',
          partnerRuleZh: '美联航自家执飞无燃油费，淡季 100k 起',
          partnerRuleEn: 'United own metal with $5.60 tax from 100k Saver',
          tiers: {
            saver:    { miles: 100000, yq: 6, cash: isWest ? 5200 : 5900, scarcity: 0.48 },
            standard: { miles: 150000, yq: 6, cash: isWest ? 5900 : 6600, scarcity: 0.85 },
            peak:     { miles: 250000, yq: 6, cash: isWest ? 7800 : 8600, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'UA', operating: 'NH', cabin: 'Y',
          flightNo: stops ? 'NH7 + NH21' : 'NH7', aircraft: 'B787-9', duration: dur, stops, via,
          productZh: '全日空经济舱', productEn: 'ANA Economy',
          partnerRuleZh: '星空联盟经济舱 38.5k 里程起',
          partnerRuleEn: 'Star Alliance Economy from 38.5k UA miles',
          tiers: {
            saver:    { miles: 38500, yq: 6, cash: 1180, scarcity: 0.72 },
            standard: { miles: 55000, yq: 6, cash: 1420, scarcity: 0.92 },
            peak:     { miles: 95000, yq: 6, cash: 1950, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Economy' },
          },
        }),
      );
    } else if (dest.zone === 'CHINA_HK_TW') {
      const directHkg = ['SFO', 'LAX', 'JFK', 'ORD', 'BOS', 'YVR', 'YYZ'].includes(o) && d === 'HKG';
      const directTpe = ['SFO', 'LAX', 'SEA', 'JFK', 'ORD', 'IAH', 'YVR', 'YYZ'].includes(o) && d === 'TPE';
      const directPvg = ['SFO', 'LAX', 'SEA', 'DFW', 'JFK', 'YVR', 'YYZ'].includes(o) && (d === 'PVG' || d === 'PEK');
      const cxStops = directHkg ? 0 : 1;
      const brStops = directTpe ? 0 : 1;
      const uaStops = directPvg ? 0 : 1;
      const durBase = isWest ? 14 : 16;

      list.push(
        mkDynAward(origin, dest, {
          program: 'AC', operating: 'BR', cabin: 'J',
          flightNo: brStops ? 'BR15 + BR712' : 'BR15', aircraft: 'B777-300ER',
          duration: `${durBase + (brStops ? 3 : 0)}h 15m`, stops: brStops, via: brStops ? 'TPE' : '',
          productZh: '长荣航空皇玺桂冠舱',
          productEn: 'EVA Air Royal Laurel Business',
          partnerRuleZh: `加航星空联盟表 ${isWest ? '75k' : '87.5k'}，无燃油附加费`,
          partnerRuleEn: `Aeroplan Star Alliance chart at ${isWest ? '75k' : '87.5k'} with $0 YQ`,
          tiers: {
            saver:    { miles: isWest ? 75000 : 87500,  yq: 48, cash: isWest ? 4900 : 5700, scarcity: 0.52 },
            standard: { miles: isWest ? 95000 : 110000, yq: 48, cash: isWest ? 5600 : 6400, scarcity: 0.84 },
            peak:     { miles: 165000, yq: 48, cash: isWest ? 7400 : 8400, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'CX', operating: 'CX', cabin: 'J',
          flightNo: cxStops ? 'CX879 + CX368' : 'CX879', aircraft: 'B777-300ER',
          duration: `${durBase + (cxStops ? 2 : 0)}h 45m`, stops: cxStops, via: cxStops ? 'HKG' : '',
          productZh: '国泰航空 Aria Suite 商务舱',
          productEn: 'Cathay Pacific Aria Suite Business',
          partnerRuleZh: `国泰自家执飞，单程 ${isWest ? '88k' : '110k'} 里程`,
          partnerRuleEn: `Cathay own metal from ${isWest ? '88k' : '110k'} Asia Miles`,
          tiers: {
            saver:    { miles: isWest ? 88000 : 110000,  yq: 195, cash: isWest ? 5900 : 6800, scarcity: 0.60 },
            standard: { miles: isWest ? 115000 : 140000, yq: 195, cash: isWest ? 6600 : 7500, scarcity: 0.88 },
            peak:     { miles: 185000, yq: 215, cash: isWest ? 8500 : 9500, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Award' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AS', operating: 'JX', cabin: 'J',
          flightNo: brStops ? 'JX11 + JX802' : 'JX11', aircraft: 'A350-900',
          duration: `${durBase + (brStops ? 2 : 0)}h 40m`, stops: brStops, via: brStops ? 'TPE' : '',
          productZh: '星宇航空 A350 商务舱',
          productEn: 'STARLUX A350 Business',
          partnerRuleZh: `阿拉斯加航空独家伙伴，淡季 ${isWest ? '75k' : '85k'} 起`,
          partnerRuleEn: `Exclusive Alaska partner from ${isWest ? '75k' : '85k'} Saver`,
          tiers: {
            saver:    { miles: isWest ? 75000 : 85000, yq: 19, cash: isWest ? 5500 : 6200, scarcity: 0.42 },
            standard: { miles: 115000, yq: 19, cash: isWest ? 6100 : 6900, scarcity: 0.78 },
            peak:     { miles: 175000, yq: 19, cash: isWest ? 7600 : 8500, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AA', operating: 'CX', cabin: 'J',
          flightNo: cxStops ? 'CX841 + CX360' : 'CX841', aircraft: 'A350-1000',
          duration: `${durBase + (cxStops ? 2 : 0)}h 30m`, stops: cxStops, via: cxStops ? 'HKG' : '',
          productZh: '国泰航空旗舰商务舱', productEn: 'Cathay Pacific Business',
          partnerRuleZh: '美航伙伴表出国泰商务舱统一 70k 起',
          partnerRuleEn: 'AA partner chart prices Cathay Business at flat 70k',
          tiers: {
            saver:    { miles: 70000,  yq: 48, cash: isWest ? 5800 : 6700, scarcity: 0.28 },
            standard: { miles: 95000,  yq: 48, cash: isWest ? 6400 : 7300, scarcity: 0.65 },
            peak:     { miles: 175000, yq: 48, cash: isWest ? 8200 : 9200, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'UA', operating: 'UA', cabin: 'J',
          flightNo: uaStops ? 'UA857 + CA' : 'UA857', aircraft: 'B777-300ER',
          duration: `${durBase + (uaStops ? 2 : 0)}h 20m`, stops: uaStops, via: uaStops ? 'SFO' : '',
          productZh: '美联航 Polaris 商务舱', productEn: 'United Polaris Business',
          partnerRuleZh: '美联航自家执飞，淡季 100k 起',
          partnerRuleEn: 'United own metal from 100k Saver to peak dynamic pricing',
          tiers: {
            saver:    { miles: 100000, yq: 6, cash: isWest ? 5800 : 6500, scarcity: 0.36 },
            standard: { miles: 165000, yq: 6, cash: isWest ? 6800 : 7500, scarcity: 0.80 },
            peak:     { miles: 295000, yq: 6, cash: isWest ? 9200 : 9900, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AF', operating: 'CI', cabin: 'J',
          flightNo: brStops ? 'CI3 + CI501' : 'CI3', aircraft: 'A350-900',
          duration: `${durBase + (brStops ? 3 : 0)}h 10m`, stops: brStops, via: brStops ? 'TPE' : '',
          productZh: '中华航空 A350 商务舱', productEn: 'China Airlines A350 Business',
          partnerRuleZh: '法荷航 Flying Blue 天合联盟伙伴兑换',
          partnerRuleEn: 'Air France-KLM SkyTeam partner award on China Airlines',
          tiers: {
            saver:    { miles: isWest ? 85000 : 95000, yq: 165, cash: isWest ? 4600 : 5300, scarcity: 0.48 },
            standard: { miles: 115000, yq: 165, cash: isWest ? 5300 : 6000, scarcity: 0.82 },
            peak:     { miles: 195000, yq: 185, cash: isWest ? 7100 : 7900, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'UA', operating: 'UA', cabin: 'Y',
          flightNo: uaStops ? 'UA857 + CA' : 'UA857', aircraft: 'B777-300ER',
          duration: `${durBase + (uaStops ? 2 : 0)}h 20m`, stops: uaStops, via: uaStops ? 'SFO' : '',
          productZh: '美联航跨太平洋经济舱', productEn: 'United Transpacific Economy',
          partnerRuleZh: '美联航经济舱淡季 38.5k 起',
          partnerRuleEn: 'United Economy from 38.5k Saver',
          tiers: {
            saver:    { miles: 38500,  yq: 6, cash: 1150, scarcity: 0.68 },
            standard: { miles: 65000,  yq: 6, cash: 1480, scarcity: 0.90 },
            peak:     { miles: 110000, yq: 6, cash: 2100, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Economy' },
          },
        }),
      );
    } else if (dest.zone === 'KOREA') {
      const directKe = ['SFO', 'LAX', 'SEA', 'JFK', 'ORD', 'DFW', 'BOS', 'ATL', 'IAD', 'YVR', 'YYZ'].includes(o) && d === 'ICN';
      const stops = directKe ? 0 : 1;
      const via = stops ? (d === 'ICN' ? 'LAX' : 'ICN') : '';
      const dur = isWest ? (stops ? '14h 10m' : '12h 15m') : (stops ? '16h 40m' : '14h 40m');

      list.push(
        mkDynAward(origin, dest, {
          program: 'VS', operating: 'KE', cabin: 'J',
          flightNo: 'KE082', aircraft: 'B787-10', duration: dur, stops, via,
          productZh: '大韩航空 Prestige 商务舱', productEn: 'Korean Air Prestige Business',
          partnerRuleZh: `维珍天合联盟伙伴表 ${isWest ? '85k' : '105k'} 单程`,
          partnerRuleEn: `Virgin SkyTeam partner chart at ${isWest ? '85k' : '105k'} Business`,
          tiers: {
            saver:    { miles: isWest ? 85000 : 105000,  yq: 145, cash: isWest ? 4900 : 5800, scarcity: 0.45 },
            standard: { miles: isWest ? 105000 : 125000, yq: 155, cash: isWest ? 5600 : 6500, scarcity: 0.80 },
            peak:     { miles: 175000, yq: 175, cash: isWest ? 7200 : 8100, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AA', operating: 'JL', cabin: 'J',
          flightNo: 'JL15 + JL91', aircraft: 'B777-300ER', duration: isWest ? '15h 10m' : '17h 30m', stops: 1, via: 'HND',
          productZh: '日航联程商务舱', productEn: 'JAL Connecting Business',
          partnerRuleZh: '美航伙伴表美韩联程 60k 商务舱',
          partnerRuleEn: 'AA partner chart prices US–Korea on JAL at 60k Business',
          tiers: {
            saver:    { miles: 60000,  yq: 35, cash: isWest ? 5100 : 5900, scarcity: 0.46 },
            standard: { miles: 80000,  yq: 35, cash: isWest ? 5800 : 6600, scarcity: 0.82 },
            peak:     { miles: 155000, yq: 35, cash: isWest ? 7500 : 8300, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AC', operating: 'NH', cabin: 'J',
          flightNo: 'NH107 + NH861', aircraft: 'B777-300ER', duration: isWest ? '15h 00m' : '17h 20m', stops: 1, via: 'HND',
          productZh: '全日空联程商务舱', productEn: 'ANA Connecting Business',
          partnerRuleZh: `加航星空联盟距离表 ${isWest ? '75k' : '87.5k'}，无燃油费`,
          partnerRuleEn: `Aeroplan distance chart at ${isWest ? '75k' : '87.5k'} with $0 YQ`,
          tiers: {
            saver:    { miles: isWest ? 75000 : 87500, yq: 55, cash: isWest ? 5200 : 6000, scarcity: 0.48 },
            standard: { miles: 105000, yq: 55, cash: isWest ? 5900 : 6700, scarcity: 0.82 },
            peak:     { miles: 175000, yq: 55, cash: isWest ? 7400 : 8200, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'UA', operating: 'UA', cabin: 'J',
          flightNo: stops ? 'UA893 + UA' : 'UA893', aircraft: 'B787-9', duration: dur, stops, via: stops ? 'SFO' : '',
          productZh: '美联航 Polaris 商务舱', productEn: 'United Polaris Business',
          partnerRuleZh: '美联航自家执飞，淡季 100k 起',
          partnerRuleEn: 'United own metal from 100k Saver',
          tiers: {
            saver:    { miles: 100000, yq: 6, cash: isWest ? 4900 : 5700, scarcity: 0.45 },
            standard: { miles: 155000, yq: 6, cash: isWest ? 5600 : 6400, scarcity: 0.84 },
            peak:     { miles: 260000, yq: 6, cash: isWest ? 7500 : 8300, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'DL', operating: 'DL', cabin: 'J',
          flightNo: 'DL199', aircraft: 'A350-900', duration: dur, stops, via: stops ? 'SEA' : '',
          productZh: '达美 Delta One 商务套房', productEn: 'Delta One Suite',
          partnerRuleZh: '达美跨太平洋动态定价',
          partnerRuleEn: 'Delta dynamic transpacific award pricing',
          tiers: {
            saver:    { miles: 150000, yq: 6, cash: isWest ? 5000 : 5900, scarcity: 0.24 },
            standard: { miles: 285000, yq: 6, cash: isWest ? 5900 : 6800, scarcity: 0.80 },
            peak:     { miles: 420000, yq: 6, cash: isWest ? 7900 : 8800, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
      );
    } else if (dest.zone === 'SE_ASIA') {
      const directSin = ['SFO', 'LAX', 'SEA', 'JFK', 'EWR'].includes(o) && d === 'SIN';
      const sqStops = directSin ? 0 : 1;
      const sqSaver = isWest ? 112500 : 117000;
      const sqStd = isWest ? 155000 : 165000;
      const sqPeak = isWest ? 235000 : 245000;
      const dur = directSin ? (isWest ? '16h 45m' : '18h 50m') : (isWest ? '19h 30m' : '21h 45m');

      list.push(
        mkDynAward(origin, dest, {
          program: 'SQ', operating: 'SQ', cabin: 'J',
          flightNo: sqStops ? 'SQ31 + SQ942' : 'SQ31', aircraft: 'A350-900ULR',
          duration: dur, stops: sqStops, via: sqStops ? 'SIN' : '',
          productZh: '新加坡航空 A350 商务舱',
          productEn: 'Singapore Airlines A350 Business',
          partnerRuleZh: `新航自家执飞，淡季 ${sqSaver / 1000}k 起`,
          partnerRuleEn: `Singapore own metal from ${sqSaver / 1000}k Saver`,
          tiers: {
            saver:    { miles: sqSaver, yq: 18, cash: isWest ? 6100 : 6700, scarcity: 0.45 },
            standard: { miles: sqStd,   yq: 18, cash: isWest ? 6900 : 7500, scarcity: 0.85 },
            peak:     { miles: sqPeak,  yq: 18, cash: isWest ? 8800 : 9400, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AC', operating: 'BR', cabin: 'J',
          flightNo: 'BR15 + BR211', aircraft: 'B777-300ER',
          duration: isWest ? '19h 10m' : '21h 30m', stops: 1, via: 'TPE',
          productZh: '长荣航空联程商务舱', productEn: 'EVA Air Connecting Business',
          partnerRuleZh: '加航星空联盟距离表 87.5k 飞东南亚，无燃油费',
          partnerRuleEn: 'Aeroplan 87.5k to SE Asia with $0 YQ',
          tiers: {
            saver:    { miles: 87500,  yq: 55, cash: isWest ? 5400 : 6200, scarcity: 0.48 },
            standard: { miles: 115000, yq: 55, cash: isWest ? 6200 : 6900, scarcity: 0.82 },
            peak:     { miles: 185000, yq: 55, cash: isWest ? 8100 : 8900, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AA', operating: 'JL', cabin: 'J',
          flightNo: 'JL1 + JL725', aircraft: 'B777-300ER',
          duration: isWest ? '19h 40m' : '21h 55m', stops: 1, via: 'HND',
          productZh: '日航联程商务舱', productEn: 'JAL Connecting Business',
          partnerRuleZh: '美航伙伴表飞东南亚商务舱固定 70k 起',
          partnerRuleEn: 'AA partner chart prices US–SE Asia at flat 70k',
          tiers: {
            saver:    { miles: 70000,  yq: 38, cash: isWest ? 5700 : 6500, scarcity: 0.36 },
            standard: { miles: 95000,  yq: 38, cash: isWest ? 6500 : 7300, scarcity: 0.74 },
            peak:     { miles: 175000, yq: 38, cash: isWest ? 8500 : 9300, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'QR', operating: 'QR', cabin: 'J',
          flightNo: 'QR702 + QR962', aircraft: 'A350-1000',
          duration: isEast ? '21h 15m' : '23h 40m', stops: 1, via: 'DOH',
          productZh: '卡塔尔航空 Qsuite 商务套房', productEn: 'Qatar Airways Qsuite',
          partnerRuleZh: '卡航 Avios 95k 经多哈转机，旺季 Flexi 翻倍',
          partnerRuleEn: '95k Avios Saver Qsuite via Doha vs. 190k Flexi',
          tiers: {
            saver:    { miles: 95000,  yq: 155, cash: 6400, scarcity: 0.42 },
            standard: { miles: 115000, yq: 155, cash: 7100, scarcity: 0.78 },
            peak:     { miles: 190000, yq: 175, cash: 9200, scarcity: 1.0, noteZh: '旺季 Flexi', noteEn: 'Peak Flexi' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'CX', operating: 'CX', cabin: 'J',
          flightNo: 'CX879 + CX785', aircraft: 'A350-1000',
          duration: isWest ? '19h 25m' : '21h 45m', stops: 1, via: 'HKG',
          productZh: '国泰航空联程商务舱', productEn: 'Cathay Pacific Business',
          partnerRuleZh: '国泰亚万 115k 经香港联程',
          partnerRuleEn: '115k Asia Miles connecting via Hong Kong',
          tiers: {
            saver:    { miles: 115000, yq: 210, cash: 5900, scarcity: 0.56 },
            standard: { miles: 140000, yq: 210, cash: 6700, scarcity: 0.86 },
            peak:     { miles: 205000, yq: 225, cash: 8600, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Award' },
          },
        }),
      );
    } else if (dest.zone === 'EUROPE') {
      const durBase = isEast ? 7 : (isWest ? 11 : 8);
      const ibSaver = isEast ? 40500 : 50500;
      const ibStd = isEast ? 50000 : 62500;
      const ibPeak = isEast ? 59000 : 75000;
      const afSaver = isEast ? 45000 : 55000;
      const afStd = isEast ? 60000 : 70000;
      const acSaver = isEast ? 60000 : 70000;
      const isMad = d === 'MAD' || d === 'BCN';
      const isCdgAms = d === 'CDG' || d === 'AMS';
      const isFraZrh = d === 'FRA' || d === 'ZRH' || d === 'MUC' || d === 'GVA';
      const isLhr = d === 'LHR';
      const isIst = d === 'IST';

      list.push(
        mkDynAward(origin, dest, {
          program: 'IB', operating: 'IB', cabin: 'J',
          flightNo: d === 'MAD' ? 'IB6250' : 'IB6250 + IB3162', aircraft: 'A350-900',
          duration: `${durBase + (d === 'MAD' ? 0 : 2)}h 20m`, stops: d === 'MAD' ? 0 : 1, via: d === 'MAD' ? '' : 'MAD',
          productZh: '伊比利亚航空 A350 商务舱',
          productEn: 'Iberia A350 Business',
          partnerRuleZh: `Avios 固定表淡季 ${ibSaver / 1000}k，旺季 ${ibPeak / 1000}k`,
          partnerRuleEn: `Avios fixed chart from ${ibSaver / 1000}k Off-Peak to ${ibPeak / 1000}k Peak`,
          tiers: {
            saver:    { miles: ibSaver, yq: 145, cash: isEast ? 3700 : 4400, scarcity: 0.54 },
            standard: { miles: ibStd,   yq: 145, cash: isEast ? 4300 : 5000, scarcity: 0.86 },
            peak:     { miles: ibPeak,  yq: 165, cash: isEast ? 5600 : 6400, scarcity: 1.0, noteZh: '旺季固定表', noteEn: 'Peak Chart' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AF', operating: 'AF', cabin: 'J',
          flightNo: isCdgAms ? 'AF7' : 'AF7 + AF1204', aircraft: 'A350-900',
          duration: `${durBase + (isCdgAms ? 0 : 2)}h 15m`, stops: isCdgAms ? 0 : 1, via: isCdgAms ? '' : 'CDG',
          productZh: '法荷航 A350 商务舱',
          productEn: 'Air France-KLM A350 Business',
          partnerRuleZh: `法荷航淡季 ${afSaver / 1000}k 起，标准季 ${afStd / 1000}k`,
          partnerRuleEn: `Flying Blue from ${afSaver / 1000}k Promo to ${afStd / 1000}k Saver`,
          tiers: {
            saver:    { miles: afSaver, yq: 240, cash: isEast ? 4200 : 4900, scarcity: 0.48 },
            standard: { miles: afStd,   yq: 240, cash: isEast ? 4800 : 5600, scarcity: 0.86 },
            peak:     { miles: 220000,  yq: 265, cash: isEast ? 6800 : 7600, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AC', operating: (d === 'ZRH' || d === 'GVA') ? 'LX' : 'LH', cabin: 'J',
          flightNo: isFraZrh ? ((d === 'ZRH' || d === 'GVA') ? 'LX15' : 'LH401') : 'LH401 + LH902',
          aircraft: (d === 'ZRH' || d === 'GVA') ? 'A330-300' : 'B747-8',
          duration: `${durBase + (isFraZrh ? 0 : 2)}h 30m`, stops: isFraZrh ? 0 : 1, via: isFraZrh ? '' : 'FRA',
          productZh: `${(d === 'ZRH' || d === 'GVA') ? '瑞士国际航空' : '汉莎航空'}商务舱`,
          productEn: `${(d === 'ZRH' || d === 'GVA') ? 'SWISS' : 'Lufthansa'} Business`,
          partnerRuleZh: `加航距离表 ${acSaver / 1000}k，免高额燃油附加费`,
          partnerRuleEn: `Aeroplan ${acSaver / 1000}k with $0 carrier surcharges`,
          tiers: {
            saver:    { miles: acSaver,         yq: 58, cash: isEast ? 4300 : 5100, scarcity: 0.50 },
            standard: { miles: acSaver + 20000, yq: 58, cash: isEast ? 4900 : 5700, scarcity: 0.82 },
            peak:     { miles: 155000,          yq: 58, cash: isEast ? 6500 : 7400, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AV', operating: 'LH', cabin: isFraZrh ? 'F' : 'J',
          flightNo: isFraZrh ? 'LH431' : 'LH431 + LH232',
          aircraft: isFraZrh ? 'B747-8i' : 'A350-900',
          duration: `${durBase + (isFraZrh ? 0 : 2)}h 25m`, stops: isFraZrh ? 0 : 1, via: isFraZrh ? '' : 'FRA',
          productZh: isFraZrh ? '汉莎航空 B747-8 头等舱' : '汉莎航空星空联盟商务舱',
          productEn: isFraZrh ? 'Lufthansa 747-8 First Class' : 'Lufthansa Star Alliance Business',
          partnerRuleZh: isFraZrh ? 'LifeMiles 临期出汉莎头等舱 87k，无燃油费' : 'LifeMiles 美欧商务舱 63k，无燃油费',
          partnerRuleEn: isFraZrh ? 'LifeMiles close-in Lufthansa First at 87k' : 'LifeMiles US–Europe Business at 63k',
          tiers: isFraZrh ? {
            saver:    { miles: 87000,  yq: 45, cash: 11200, scarcity: 0.34 },
            standard: { miles: 115000, yq: 45, cash: 12000, scarcity: 0.65 },
            peak:     { miles: 185000, yq: 45, cash: 14200, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak First' },
          } : {
            saver:    { miles: 63000,  yq: 45, cash: isEast ? 4100 : 4800, scarcity: 0.50 },
            standard: { miles: 85000,  yq: 45, cash: isEast ? 4700 : 5400, scarcity: 0.82 },
            peak:     { miles: 145000, yq: 45, cash: isEast ? 6200 : 7100, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'TK', operating: 'TK', cabin: 'J',
          flightNo: isIst ? 'TK12' : 'TK12 + TK1821', aircraft: 'B787-9',
          duration: `${durBase + (isIst ? 2 : 5)}h 10m`, stops: isIst ? 0 : 1, via: isIst ? '' : 'IST',
          productZh: '土耳其航空旗舰商务舱',
          productEn: 'Turkish Airlines Business',
          partnerRuleZh: '土航美欧商务舱淡季 65k 起',
          partnerRuleEn: 'Turkish own metal from 65k Saver to Europe',
          tiers: {
            saver:    { miles: 65000,  yq: 220, cash: isEast ? 3900 : 4600, scarcity: 0.46 },
            standard: { miles: 105000, yq: 220, cash: isEast ? 4500 : 5200, scarcity: 0.80 },
            peak:     { miles: 135000, yq: 240, cash: isEast ? 6100 : 6900, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: isLhr ? 'BA' : 'UA', operating: isLhr ? 'BA' : 'UA', cabin: 'J',
          flightNo: isLhr ? 'BA178' : 'UA960', aircraft: isLhr ? 'A350-1000' : 'B777-200',
          duration: `${durBase}h 35m`, stops: isLhr ? 0 : (['SFO', 'EWR', 'ORD', 'IAD', 'IAH'].includes(o) ? 0 : 1),
          via: isLhr ? '' : (['SFO', 'EWR', 'ORD', 'IAD', 'IAH'].includes(o) ? '' : 'EWR'),
          productZh: isLhr ? '英国航空 Club Suite 商务舱' : '美联航 Polaris 商务舱',
          productEn: isLhr ? 'British Airways Club Suite Business' : 'United Polaris Business',
          partnerRuleZh: isLhr ? '伦敦直飞 80k Avios，附带燃油附加费' : '美联航自家直飞无燃油费，淡季 80k 起',
          partnerRuleEn: isLhr ? '80k Avios nonstop to London with carrier surcharges' : 'United own metal from 80k Saver',
          tiers: isLhr ? {
            saver:    { miles: 80000,  yq: 850, cash: isEast ? 4400 : 5100, scarcity: 0.65 },
            standard: { miles: 90000,  yq: 850, cash: isEast ? 4900 : 5600, scarcity: 0.90 },
            peak:     { miles: 150000, yq: 920, cash: isEast ? 6400 : 7200, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          } : {
            saver:    { miles: 80000,  yq: 6, cash: isEast ? 4100 : 4800, scarcity: 0.45 },
            standard: { miles: 140000, yq: 6, cash: isEast ? 4800 : 5500, scarcity: 0.85 },
            peak:     { miles: 220000, yq: 6, cash: isEast ? 6600 : 7400, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AF', operating: 'AF', cabin: 'Y',
          flightNo: isCdgAms ? 'AF7' : 'AF7 + AF1204', aircraft: 'A350-900',
          duration: `${durBase + (isCdgAms ? 0 : 2)}h 15m`, stops: isCdgAms ? 0 : 1, via: isCdgAms ? '' : 'CDG',
          productZh: '法荷航跨洋经济舱', productEn: 'Air France-KLM Economy',
          partnerRuleZh: '法荷航经济舱淡季 20k 起',
          partnerRuleEn: 'Flying Blue Economy from 20k Off-Peak',
          tiers: {
            saver:    { miles: isEast ? 20000 : 25000, yq: 95, cash: 860, scarcity: 0.72 },
            standard: { miles: 35000, yq: 95, cash: 1120, scarcity: 0.92 },
            peak:     { miles: 75000, yq: 110, cash: 1680, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Economy' },
          },
        }),
      );
      if (isMad) void 0;
    } else if (dest.zone === 'MIDEAST_MLE') {
      const isMle = d === 'MLE';
      const isDxb = d === 'DXB';
      const isDoh = d === 'DOH';
      const qrStops = isDoh ? 0 : 1;
      const dur = isMle ? (isEast ? '18h 15m' : '21h 10m') : (isEast ? '12h 40m' : '15h 40m');

      list.push(
        mkDynAward(origin, dest, {
          program: 'AA', operating: 'QR', cabin: 'J',
          flightNo: qrStops ? 'QR702 + QR674' : 'QR702', aircraft: 'A350-1000',
          duration: dur, stops: qrStops, via: qrStops ? 'DOH' : '',
          productZh: '卡塔尔航空 Qsuite 商务套房',
          productEn: 'Qatar Airways Qsuite Business',
          partnerRuleZh: '美航伙伴表美中东及印度洋一票 70k 起',
          partnerRuleEn: 'AA partner chart prices US–Middle East/Maldives at 70k',
          tiers: {
            saver:    { miles: 70000,  yq: 48, cash: isMle ? 7200 : 5800, scarcity: 0.36 },
            standard: { miles: 95000,  yq: 48, cash: isMle ? 7900 : 6500, scarcity: 0.72 },
            peak:     { miles: 175000, yq: 48, cash: isMle ? 10200 : 8400, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'QR', operating: 'QR', cabin: 'J',
          flightNo: qrStops ? 'QR726 + QR674' : 'QR726', aircraft: 'A350-1000',
          duration: dur, stops: qrStops, via: qrStops ? 'DOH' : '',
          productZh: '卡塔尔航空 Qsuite 商务套房',
          productEn: 'Qatar Airways Qsuite Business',
          partnerRuleZh: `卡航自家淡季 ${isMle ? '85k' : '70k'} Avios，旺季翻倍`,
          partnerRuleEn: `Qatar own metal from ${isMle ? '85k' : '70k'} Avios Saver`,
          tiers: {
            saver:    { miles: isMle ? 85000 : 70000,   yq: 115, cash: isMle ? 7100 : 5800, scarcity: 0.44 },
            standard: { miles: isMle ? 105000 : 85000,  yq: 115, cash: isMle ? 7800 : 6400, scarcity: 0.78 },
            peak:     { miles: isMle ? 170000 : 140000, yq: 135, cash: isMle ? 9900 : 8200, scarcity: 1.0, noteZh: '旺季 Flexi', noteEn: 'Peak Flexi' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AC', operating: 'EY', cabin: 'J',
          flightNo: d === 'AUH' ? 'EY2' : 'EY2 + EY278', aircraft: 'A350-1000',
          duration: dur, stops: d === 'AUH' ? 0 : 1, via: d === 'AUH' ? '' : 'AUH',
          productZh: '阿提哈德航空 A350 商务舱', productEn: 'Etihad Airways A350 Business',
          partnerRuleZh: `加航伙伴表 ${isMle ? '90k' : '85k'}，无燃油费`,
          partnerRuleEn: `Aeroplan partner chart at ${isMle ? '90k' : '85k'} with $0 YQ`,
          tiers: {
            saver:    { miles: isMle ? 90000 : 85000, yq: 65, cash: isMle ? 6800 : 5500, scarcity: 0.44 },
            standard: { miles: 115000, yq: 65, cash: isMle ? 7500 : 6200, scarcity: 0.80 },
            peak:     { miles: 185000, yq: 65, cash: isMle ? 9500 : 7900, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'EK', operating: 'EK', cabin: isDxb ? 'F' : 'J',
          flightNo: isDxb ? 'EK202' : 'EK202 + EK656', aircraft: 'A380-800',
          duration: dur, stops: isDxb ? 0 : 1, via: isDxb ? '' : 'DXB',
          productZh: isDxb ? '阿联酋航空 A380 头等舱' : '阿联酋航空 A380 商务舱',
          productEn: isDxb ? 'Emirates A380 First Class' : 'Emirates A380 Business',
          partnerRuleZh: '阿联酋航空自家执飞，含较高燃油附加费',
          partnerRuleEn: 'Emirates own-metal A380 award with carrier surcharges',
          tiers: isDxb ? {
            saver:    { miles: 163500, yq: 860, cash: 14800, scarcity: 0.34 },
            standard: { miles: 186000, yq: 860, cash: 15600, scarcity: 0.72 },
            peak:     { miles: 245000, yq: 890, cash: 18500, scarcity: 1.0, noteZh: '旺季头等', noteEn: 'Peak First' },
          } : {
            saver:    { miles: 138000, yq: 820, cash: 6900, scarcity: 0.48 },
            standard: { miles: 165000, yq: 820, cash: 7600, scarcity: 0.82 },
            peak:     { miles: 225000, yq: 850, cash: 9400, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'TK', operating: 'TK', cabin: 'J',
          flightNo: 'TK12 + TK730', aircraft: 'A350-900',
          duration: isEast ? '19h 30m' : '22h 15m', stops: 1, via: 'IST',
          productZh: '土耳其航空联程商务舱', productEn: 'Turkish Airlines Business',
          partnerRuleZh: '土航淡季 85k 经伊斯坦布尔联程',
          partnerRuleEn: '85k Saver connecting via Istanbul',
          tiers: {
            saver:    { miles: 85000,  yq: 245, cash: isMle ? 6500 : 5200, scarcity: 0.46 },
            standard: { miles: 130000, yq: 245, cash: isMle ? 7200 : 5900, scarcity: 0.82 },
            peak:     { miles: 170000, yq: 265, cash: isMle ? 8900 : 7500, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
      );
    } else if (dest.zone === 'OCEANIA') {
      const isPpt = d === 'PPT';
      const stops = isWest ? 0 : 1;
      const via = stops ? 'LAX' : '';
      const dur = isPpt ? (isWest ? '8h 25m' : '14h 30m') : (isWest ? '14h 55m' : '20h 20m');

      if (isPpt) {
        list.push(
          mkDynAward(origin, dest, {
            program: 'AF', operating: 'AF', cabin: 'J',
            flightNo: stops ? 'DL + AF76' : 'AF76', aircraft: 'A350-900', duration: dur, stops, via,
            productZh: '法国航空大溪地商务舱', productEn: 'Air France A350 Business',
            partnerRuleZh: '法航直飞大溪地淡季 70k 起',
            partnerRuleEn: 'Air France 5th-freedom LAX–PPT from 70k',
            tiers: {
              saver:    { miles: 70000,  yq: 230, cash: 4800, scarcity: 0.38 },
              standard: { miles: 110000, yq: 230, cash: 5500, scarcity: 0.78 },
              peak:     { miles: 230000, yq: 250, cash: 7400, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
            },
          }),
        );
      }

      list.push(
        mkDynAward(origin, dest, {
          program: 'AA', operating: 'QF', cabin: 'J',
          flightNo: stops ? 'AA + QF12' : 'QF12', aircraft: 'A380-800', duration: dur, stops, via,
          productZh: '澳洲航空跨太平洋商务舱', productEn: 'Qantas Business Suite',
          partnerRuleZh: '美航伙伴表出澳航大洋洲商务舱 80k 单程',
          partnerRuleEn: 'AA partner chart prices Qantas Business at 80k',
          tiers: {
            saver:    { miles: 80000,  yq: 55, cash: isPpt ? 5200 : 6800, scarcity: 0.32 },
            standard: { miles: 115000, yq: 55, cash: isPpt ? 5900 : 7600, scarcity: 0.72 },
            peak:     { miles: 210000, yq: 55, cash: isPpt ? 7800 : 9800, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'UA', operating: 'UA', cabin: 'J',
          flightNo: stops ? 'UA + UA863' : 'UA863', aircraft: 'B787-9', duration: dur, stops, via: stops ? 'SFO' : '',
          productZh: '美联航 Polaris 商务舱', productEn: 'United Polaris Business',
          partnerRuleZh: '美联航南太平洋航线淡季 100k 起',
          partnerRuleEn: 'United South Pacific Polaris from 100k Saver',
          tiers: {
            saver:    { miles: 100000, yq: 28, cash: isPpt ? 4900 : 6400, scarcity: 0.36 },
            standard: { miles: 175000, yq: 28, cash: isPpt ? 5800 : 7300, scarcity: 0.80 },
            peak:     { miles: 275000, yq: 28, cash: isPpt ? 7600 : 9500, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'QF', operating: 'QF', cabin: 'J',
          flightNo: stops ? 'AA + QF12' : 'QF12', aircraft: 'A380-800', duration: dur, stops, via,
          productZh: '澳洲航空 A380 商务套房', productEn: 'Qantas A380 Business',
          partnerRuleZh: '澳航自家 108.4k 积分起',
          partnerRuleEn: 'Qantas own metal from 108.4k Qantas Points',
          tiers: {
            saver:    { miles: 108400, yq: 210, cash: isPpt ? 5100 : 6700, scarcity: 0.42 },
            standard: { miles: 145000, yq: 210, cash: isPpt ? 5800 : 7500, scarcity: 0.78 },
            peak:     { miles: 215000, yq: 225, cash: isPpt ? 7600 : 9600, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'UA', operating: 'UA', cabin: 'Y',
          flightNo: stops ? 'UA + UA863' : 'UA863', aircraft: 'B787-9', duration: dur, stops, via: stops ? 'SFO' : '',
          productZh: '美联航大洋洲经济舱', productEn: 'United Economy',
          partnerRuleZh: '美联航大洋洲经济舱 40k 起',
          partnerRuleEn: 'United Economy from 40k miles',
          tiers: {
            saver:    { miles: 40000,  yq: 28, cash: 1280, scarcity: 0.66 },
            standard: { miles: 65000,  yq: 28, cash: 1580, scarcity: 0.90 },
            peak:     { miles: 115000, yq: 28, cash: 2250, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Economy' },
          },
        }),
      );
    } else if (dest.zone === 'SOUTH_AMERICA') {
      const direct = ['MIA', 'JFK', 'IAH', 'DFW', 'ATL', 'LAX'].includes(o);
      const stops = direct ? 0 : 1;
      const via = stops ? 'MIA' : '';
      const dur = stops ? '12h 10m' : '9h 45m';

      list.push(
        mkDynAward(origin, dest, {
          program: 'AA', operating: 'AA', cabin: 'J',
          flightNo: 'AA929', aircraft: 'B777-300ER', duration: dur, stops, via,
          productZh: '美航南美宽体商务舱', productEn: 'American Flagship Business',
          partnerRuleZh: '美航南美航线淡季 57.5k 起',
          partnerRuleEn: 'American Airlines to South America from 57.5k Saver',
          tiers: {
            saver:    { miles: 57500,  yq: 42, cash: 3600, scarcity: 0.46 },
            standard: { miles: 85000,  yq: 42, cash: 4300, scarcity: 0.80 },
            peak:     { miles: 155000, yq: 42, cash: 5900, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AC', operating: 'UA', cabin: 'J',
          flightNo: 'UA861', aircraft: 'B787-9', duration: dur, stops, via: stops ? 'IAH' : '',
          productZh: '美联航星空联盟南美商务舱', productEn: 'United Star Alliance Business',
          partnerRuleZh: '加航距离表南美商务舱 60k，无燃油费',
          partnerRuleEn: 'Aeroplan Star Alliance to South America at 60k',
          tiers: {
            saver:    { miles: 60000,  yq: 55, cash: 3500, scarcity: 0.48 },
            standard: { miles: 80000,  yq: 55, cash: 4200, scarcity: 0.82 },
            peak:     { miles: 145000, yq: 55, cash: 5600, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AV', operating: 'AV', cabin: 'J',
          flightNo: 'AV085', aircraft: 'B787-8', duration: dur, stops: d === 'LIM' ? 0 : 1, via: d === 'LIM' ? '' : 'BOG',
          productZh: '哥伦比亚航空南美商务舱', productEn: 'Avianca Business Class',
          partnerRuleZh: 'LifeMiles 南美航线 50k 起，低税费',
          partnerRuleEn: 'LifeMiles South America Business from 50k',
          tiers: {
            saver:    { miles: 50000,  yq: 45, cash: 2900, scarcity: 0.56 },
            standard: { miles: 68000,  yq: 45, cash: 3500, scarcity: 0.86 },
            peak:     { miles: 115000, yq: 45, cash: 4700, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'UA', operating: 'UA', cabin: 'Y',
          flightNo: 'UA861', aircraft: 'B787-9', duration: dur, stops, via: stops ? 'IAH' : '',
          productZh: '美联航南美经济舱', productEn: 'United South America Economy',
          partnerRuleZh: '美联航南美经济舱 30k 起',
          partnerRuleEn: 'United Economy to South America from 30k',
          tiers: {
            saver:    { miles: 30000, yq: 42, cash: 780,  scarcity: 0.72 },
            standard: { miles: 48000, yq: 42, cash: 1020, scarcity: 0.92 },
            peak:     { miles: 85000, yq: 42, cash: 1520, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Economy' },
          },
        }),
      );
    } else if (dest.zone === 'HAWAII') {
      const stops = isWest ? 0 : 1;
      const via = stops ? 'SFO' : '';
      const dur = isWest ? '5h 40m' : (isEast ? '11h 15m' : '8h 55m');

      list.push(
        mkDynAward(origin, dest, {
          program: 'TK', operating: 'UA', cabin: 'J',
          flightNo: stops ? 'UA + UA363' : 'UA363', aircraft: 'B777-200', duration: dur, stops, via,
          productZh: '美联航夏威夷平躺商务舱', productEn: 'United Hawaii Lie-Flat Business',
          partnerRuleZh: '土航星空联盟表全美飞夏威夷平躺 15k',
          partnerRuleEn: 'Turkish Star Alliance chart prices UA Hawaii Lie-Flat at 15k',
          tiers: {
            saver:    { miles: 15000, yq: 6, cash: isWest ? 1480 : 2150, scarcity: 0.26 },
            standard: { miles: 30000, yq: 6, cash: isWest ? 1780 : 2450, scarcity: 0.58 },
            peak:     { miles: 65000, yq: 6, cash: isWest ? 2650 : 3400, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AS', operating: 'AA', cabin: 'J',
          flightNo: stops ? 'AA + AA253' : 'AA253', aircraft: 'B777-200ER', duration: dur, stops, via,
          productZh: '美航夏威夷宽体商务舱', productEn: 'AA Widebody Business to Hawaii',
          partnerRuleZh: `阿拉斯加距离表 ${isWest ? '25k' : '45k'} 平躺飞夏威夷`,
          partnerRuleEn: `Alaska distance chart at ${isWest ? '25k' : '45k'} to Hawaii`,
          tiers: {
            saver:    { miles: isWest ? 25000 : 45000,  yq: 6, cash: isWest ? 1480 : 2150, scarcity: 0.54 },
            standard: { miles: isWest ? 40000 : 65000,  yq: 6, cash: isWest ? 1780 : 2450, scarcity: 0.86 },
            peak:     { miles: isWest ? 85000 : 120000, yq: 6, cash: isWest ? 2650 : 3400, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'UA', operating: 'UA', cabin: 'J',
          flightNo: stops ? 'UA + UA363' : 'UA363', aircraft: 'B777-200ER', duration: dur, stops, via,
          productZh: '美联航夏威夷宽体商务舱', productEn: 'United Widebody Business',
          partnerRuleZh: '美联航自家夏威夷航线，低税费',
          partnerRuleEn: 'United own metal to Hawaii with $5.60 tax',
          tiers: {
            saver:    { miles: isWest ? 55000 : 80000,  yq: 6, cash: isWest ? 1450 : 2100, scarcity: 0.50 },
            standard: { miles: isWest ? 80000 : 105000, yq: 6, cash: isWest ? 1750 : 2400, scarcity: 0.84 },
            peak:     { miles: 140000, yq: 6, cash: isWest ? 2600 : 3350, scarcity: 1.0, noteZh: '旺季动态', noteEn: 'Peak Dynamic' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'WN', operating: 'WN', cabin: 'Y',
          flightNo: stops ? 'WN802 + WN241' : 'WN802', aircraft: 'B737 MAX 8', duration: dur, stops, via: stops ? 'OAK' : '',
          productZh: '西南航空夏威夷经济舱', productEn: 'Southwest Hawaii Economy',
          partnerRuleZh: '西南航空收入挂钩积分表',
          partnerRuleEn: 'Revenue-linked Southwest Rapid Rewards',
          tiers: {
            saver:    { miles: isWest ? 14000 : 22000, yq: 6, cash: isWest ? 210 : 320, scarcity: 0.80 },
            standard: { miles: isWest ? 22000 : 32000, yq: 6, cash: isWest ? 310 : 440, scarcity: 0.94 },
            peak:     { miles: isWest ? 38000 : 52000, yq: 6, cash: isWest ? 510 : 690, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
      );
    } else if (dest.zone === 'MEXICO') {
      const isCun = d === 'CUN';
      const direct = (isCun && !isWest) || (!isCun && isWest) || ['DFW', 'IAH', 'LAX', 'SFO', 'JFK', 'ORD', 'MIA', 'ATL'].includes(o);
      const stops = direct ? 0 : 1;
      const dur = stops ? '6h 35m' : '4h 15m';

      list.push(
        mkDynAward(origin, dest, {
          program: 'AA', operating: 'AA', cabin: 'J',
          flightNo: 'AA1184', aircraft: 'A321neo', duration: dur, stops, via: stops ? 'DFW' : '',
          productZh: '美航墨西哥商务舱', productEn: 'American Airlines First to Mexico',
          partnerRuleZh: '美航墨西哥航线淡季 25k 起',
          partnerRuleEn: 'American Airlines from 25k Saver to Mexico',
          tiers: {
            saver:    { miles: 25000, yq: 65, cash: 780,  scarcity: 0.56 },
            standard: { miles: 42000, yq: 65, cash: 960,  scarcity: 0.86 },
            peak:     { miles: 78000, yq: 65, cash: 1450, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'BA', operating: 'AA', cabin: 'J',
          flightNo: 'AA1184', aircraft: 'A321neo', duration: dur, stops, via: stops ? 'DFW' : '',
          productZh: '英航 Avios 出美航商务舱', productEn: 'BA Avios on AA First',
          partnerRuleZh: '寰宇一家短途距离表 26k Avios',
          partnerRuleEn: 'oneworld short-haul distance chart at 26k Avios',
          tiers: {
            saver:    { miles: 26000, yq: 65, cash: 780,  scarcity: 0.52 },
            standard: { miles: 34000, yq: 65, cash: 940,  scarcity: 0.82 },
            peak:     { miles: 54000, yq: 65, cash: 1380, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'UA', operating: 'UA', cabin: 'Y',
          flightNo: 'UA1048', aircraft: 'B737-900ER', duration: dur, stops, via: stops ? 'IAH' : '',
          productZh: '美联航墨西哥经济舱', productEn: 'United Economy to Mexico',
          partnerRuleZh: '美联航经济舱 12.5k 起',
          partnerRuleEn: 'United Economy from 12.5k miles',
          tiers: {
            saver:    { miles: 12500, yq: 65, cash: 340, scarcity: 0.74 },
            standard: { miles: 22000, yq: 65, cash: 460, scarcity: 0.92 },
            peak:     { miles: 45000, yq: 65, cash: 720, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Economy' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'WN', operating: 'WN', cabin: 'Y',
          flightNo: 'WN1420', aircraft: 'B737 MAX 8', duration: dur, stops, via: stops ? 'HOU' : '',
          productZh: '西南航空墨西哥经济舱', productEn: 'Southwest Economy to Mexico',
          partnerRuleZh: '西南航空收入挂钩积分表',
          partnerRuleEn: 'Revenue-linked Southwest Rapid Rewards',
          tiers: {
            saver:    { miles: 11000, yq: 65, cash: 225, scarcity: 0.80 },
            standard: { miles: 18000, yq: 65, cash: 320, scarcity: 0.94 },
            peak:     { miles: 32000, yq: 65, cash: 510, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
      );
    } else if (dest.zone === 'US_DOM') {
      const isTranscon = (isWest && ['JFK', 'MIA', 'YYZ'].includes(d)) || (isEast && ['LAX', 'SFO', 'YVR'].includes(d));
      const dur = isTranscon ? '5h 55m' : '3h 25m';

      if (isTranscon) {
        list.push(
          mkDynAward(origin, dest, {
            program: 'B6', operating: 'B6', cabin: 'J',
            flightNo: 'B6 423', aircraft: 'A321LR', duration: dur, stops: 0, via: '',
            productZh: '捷蓝航空 Mint 平躺商务舱', productEn: 'JetBlue Mint Suite',
            partnerRuleZh: '捷蓝航空北美横贯平躺套房',
            partnerRuleEn: 'JetBlue transcontinental Mint lie-flat suite',
            tiers: {
              saver:    { miles: 59000,  yq: 6, cash: 1180, scarcity: 0.56 },
              standard: { miles: 88000,  yq: 6, cash: 1580, scarcity: 0.86 },
              peak:     { miles: 145000, yq: 6, cash: 2450, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
            },
          }),
        );
      }

      list.push(
        mkDynAward(origin, dest, {
          program: 'AA', operating: 'AA', cabin: 'J',
          flightNo: 'AA10', aircraft: isTranscon ? 'A321T' : 'A321neo',
          duration: dur, stops: 0, via: '',
          productZh: isTranscon ? '美航 Flagship 横贯平躺商务' : '美航北美商务舱',
          productEn: isTranscon ? 'AA Flagship Transcon Business' : 'American Domestic First',
          partnerRuleZh: `美航北美航线淡季 ${isTranscon ? '32.5k' : '20k'} 起`,
          partnerRuleEn: `American own metal from ${isTranscon ? '32.5k' : '20k'} miles`,
          tiers: {
            saver:    { miles: isTranscon ? 32500 : 20000, yq: 6, cash: isTranscon ? 1150 : 580, scarcity: 0.58 },
            standard: { miles: isTranscon ? 58000 : 35000, yq: 6, cash: isTranscon ? 1480 : 740, scarcity: 0.88 },
            peak:     { miles: isTranscon ? 110000 : 68000, yq: 6, cash: isTranscon ? 2250 : 1120, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'AS', operating: 'AA', cabin: 'Y',
          flightNo: 'AA164', aircraft: 'A321neo', duration: dur, stops: 0, via: '',
          productZh: '美航北美经济舱', productEn: 'AA Domestic Economy',
          partnerRuleZh: `阿拉斯加距离表 ${isTranscon ? '12.5k' : '7.5k'} 里程`,
          partnerRuleEn: `Alaska distance chart from ${isTranscon ? '12.5k' : '7.5k'} miles`,
          tiers: {
            saver:    { miles: isTranscon ? 12500 : 7500,  yq: 6, cash: isTranscon ? 260 : 185, scarcity: 0.72 },
            standard: { miles: isTranscon ? 20000 : 12500, yq: 6, cash: isTranscon ? 360 : 260, scarcity: 0.92 },
            peak:     { miles: isTranscon ? 35000 : 25000, yq: 6, cash: isTranscon ? 560 : 410, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'UA', operating: 'UA', cabin: 'Y',
          flightNo: 'UA512', aircraft: 'B737 MAX', duration: dur, stops: 0, via: '',
          productZh: '美联航北美经济舱', productEn: 'United Domestic Economy',
          partnerRuleZh: '美联航经济舱 10k 起',
          partnerRuleEn: 'United Economy from 10k miles',
          tiers: {
            saver:    { miles: isTranscon ? 15000 : 10000, yq: 6, cash: isTranscon ? 280 : 195, scarcity: 0.74 },
            standard: { miles: isTranscon ? 25000 : 17500, yq: 6, cash: isTranscon ? 390 : 275, scarcity: 0.92 },
            peak:     { miles: isTranscon ? 45000 : 32000, yq: 6, cash: isTranscon ? 620 : 440, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
        mkDynAward(origin, dest, {
          program: 'WN', operating: 'WN', cabin: 'Y',
          flightNo: 'WN1904', aircraft: 'B737-800', duration: dur, stops: 0, via: '',
          productZh: '西南航空北美经济舱', productEn: 'Southwest Domestic Economy',
          partnerRuleZh: '西南航空收入挂钩积分表',
          partnerRuleEn: 'Revenue-linked Southwest Rapid Rewards',
          tiers: {
            saver:    { miles: isTranscon ? 12000 : 8000,  yq: 6, cash: isTranscon ? 175 : 120, scarcity: 0.82 },
            standard: { miles: isTranscon ? 19000 : 14000, yq: 6, cash: isTranscon ? 270 : 195, scarcity: 0.95 },
            peak:     { miles: isTranscon ? 32000 : 25000, yq: 6, cash: isTranscon ? 450 : 340, scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
          },
        }),
      );
    }

    return list;
  }

  // ---------------- Calendar Date, Season & Instant-Convert ("随用随兑") Engine ----------------
  function parseIsoParts(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return { y: 2026, mo: 5, d: 15 };
    return { y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]) };
  }

  function addDaysIso(iso, deltaDays) {
    const { y, mo, d } = parseIsoParts(iso);
    const dt = new Date(Date.UTC(y, mo - 1, d + Math.round(Number(deltaDays || 0))));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  function diffNightsIso(checkIn, checkOut) {
    const a = parseIsoParts(checkIn);
    const b = parseIsoParts(checkOut);
    const ms = Date.UTC(b.y, b.mo - 1, b.d) - Date.UTC(a.y, a.mo - 1, a.d);
    return Math.round(ms / 86400000);
  }

  /**
   * Maps a calendar date (YYYY-MM-DD) + travel zone/city to realistic Saver / Standard / Peak fare season.
   */
  function seasonForDate(isoDate, zoneOrCity = '') {
    const { mo, d } = parseIsoParts(isoDate);
    const md = mo * 100 + d;
    const z = String(zoneOrCity || '').toUpperCase();

    // Global major peaks: Festive Christmas/NYE, Midsummer, Thanksgiving
    if (md >= 1218 || md <= 105) return 'peak';
    if (md >= 620 && md <= 822) return 'peak';
    if (md >= 1120 && md <= 1130) return 'peak';

    // Regional peaks: Japan Sakura & Autumn foliage, Lunar New Year, Maldives/Hawaii Winter
    if ((z === 'JAPAN' || z === 'KYOTO' || z === 'TOKYO') && ((md >= 320 && md <= 418) || (md >= 1110 && md <= 1130))) {
      return 'peak';
    }
    if ((z === 'CHINA_HK_TW' || z === 'CHINA' || z === 'HONGKONG') && (md >= 125 && md <= 214)) {
      return 'peak';
    }
    if ((z === 'MIDEAST_MLE' || z === 'MALDIVES' || z === 'DUBAI') && (md >= 201 && md <= 310)) {
      return 'standard';
    }

    // Sweet-spot Saver off-peak windows
    if (
      (md >= 106 && md <= 124)
      || (md >= 215 && md <= 319)
      || (md >= 501 && md <= 522)
      || (md >= 908 && md <= 1012)
      || (md >= 1101 && md <= 1119)
      || (md >= 1201 && md <= 1217)
    ) {
      return 'saver';
    }
    return 'standard';
  }

  /**
   * Computes minimum source bank/partner points needed to yield >= neededOut in toCur,
   * accounting for 2026 card gates (UR->Hyatt 4:3, TYP 0.7x), Marriott 60k bonus, and monthly promos.
   */
  function calcNeededSourceAmount(fromCur, toCur, neededOut, mem, simYm, isSandbox = false) {
    const routes = T.TRANSFERS[fromCur] || [];
    const route = routes.find((r) => r.to === toCur);
    if (!route || neededOut <= 0) return null;
    const step = route.fromAmt;
    const gate = checkTransferGate(fromCur, mem, isSandbox, toCur);
    const promo = findActiveBonus(fromCur, toCur, simYm);

    const effPerStep = Math.max(1, route.toAmt * (gate.factor || 1) * (1 + (promo ? promo.pct / 100 : 0)));
    let estBlocks = Math.max(1, Math.ceil(neededOut / effPerStep));
    // For Marriott 60k bonus, start slightly lower so we don't overshoot
    if (fromCur === 'MARRIOTT' && route.bonus60k) {
      estBlocks = Math.max(1, Math.floor(estBlocks * 0.65));
    }
    let fromAmt = estBlocks * step;
    let calc = computeTransferOutput(fromCur, toCur, fromAmt, mem, simYm, isSandbox);
    let guard = 0;
    while (calc && calc.totalOut < neededOut && guard < 500) {
      fromAmt += step;
      calc = computeTransferOutput(fromCur, toCur, fromAmt, mem, simYm, isSandbox);
      guard++;
    }
    // Step down if we overshot due to a Marriott 60k block jump
    while (fromAmt > step) {
      const prev = computeTransferOutput(fromCur, toCur, fromAmt - step, mem, simYm, isSandbox);
      if (prev && prev.totalOut >= neededOut) {
        fromAmt -= step;
        calc = prev;
      } else {
        break;
      }
    }
    return calc;
  }

  /**
   * Computes all seamless "随用随兑" instant payment options for targetCur:
   * - Direct program balance first
   * - Single-source instant conversion from any eligible bank / Avios / Marriott partner
   * - Auto multi-source combo conversion when multiple banks together cover the shortfall!
   */
  function getInstantPayOptions(mem, targetCur, neededAmt, simYm, isSandbox = false) {
    const tr = ensureTravel(mem);
    const need = Math.max(0, Math.round(Number(neededAmt || 0)));
    const directBal = Math.max(0, Math.round(Number(tr.wallet[targetCur] || 0)));
    const shortfall = Math.max(0, need - directBal);
    const directEnough = isSandbox || shortfall === 0;

    const feeders = getFeedersForTarget(targetCur);
    const singleOptions = [];
    let maxConvertible = 0;

    for (const f of feeders) {
      const srcBal = Math.max(0, Math.round(Number(tr.wallet[f.from] || 0)));
      const gate = checkTransferGate(f.from, mem, isSandbox, targetCur);
      const maxCalc = computeTransferOutput(f.from, targetCur, srcBal, mem, simYm, isSandbox);
      const maxOut = gate.unlocked && maxCalc ? maxCalc.totalOut : 0;
      maxConvertible += maxOut;

      const reqCalc = shortfall > 0
        ? calcNeededSourceAmount(f.from, targetCur, shortfall, mem, simYm, isSandbox)
        : null;
      const canAfford = isSandbox || (gate.unlocked && reqCalc && srcBal >= reqCalc.fromAmt);
      const effRatio = f.route.fromAmt === 3000
        ? (f.route.bonus60k === 10000 ? '3:1.5' : f.route.bonus60k === 5000 ? '3:1.25' : '3:1')
        : (f.from === 'UR' && targetCur === 'HYATT' && gate.reduced ? '4:3' : `1:${Number(((f.route.toAmt * (gate.factor || 1)) / f.route.fromAmt).toFixed(2))}`);

      singleOptions.push({
        id: `single_${f.from}`,
        type: 'single',
        fromCur: f.from,
        targetCur,
        unlocked: gate.unlocked,
        reduced: gate.reduced,
        gate,
        srcBal,
        maxOut,
        ratioLabel: effRatio,
        promo: reqCalc?.promo || findActiveBonus(f.from, targetCur, simYm),
        needFromAmt: reqCalc ? reqCalc.fromAmt : 0,
        willReceive: reqCalc ? reqCalc.totalOut : 0,
        canAfford: Boolean(canAfford),
        transfers: reqCalc ? [{ from: f.from, to: targetCur, amount: reqCalc.fromAmt, out: reqCalc.totalOut }] : [],
      });
    }

    // Rank best instant-convert options: affordable first, bank currencies before Marriott, promos prioritized, highest ratio
    const isBank = (c) => BANK_CUR_IDS.includes(c);
    singleOptions.sort((a, b) => {
      if (b.canAfford !== a.canAfford) return Number(b.canAfford) - Number(a.canAfford);
      if (b.unlocked !== a.unlocked) return Number(b.unlocked) - Number(a.unlocked);
      if (Boolean(b.promo) !== Boolean(a.promo)) return Number(Boolean(b.promo)) - Number(Boolean(a.promo));
      if (isBank(b.fromCur) !== isBank(a.fromCur)) return Number(isBank(b.fromCur)) - Number(isBank(a.fromCur));
      return b.maxOut - a.maxOut;
    });

    // Multi-bank automatic combo plan if direct isn't enough and combined unlocked sources cover shortfall
    let comboOption = null;
    if (!directEnough && !singleOptions.some((o) => o.canAfford) && maxConvertible >= shortfall) {
      let rem = shortfall;
      const steps = [];
      const usable = singleOptions
        .filter((o) => o.unlocked && o.maxOut > 0)
        .sort((a, b) => {
          if (isBank(b.fromCur) !== isBank(a.fromCur)) return Number(isBank(b.fromCur)) - Number(isBank(a.fromCur));
          return b.maxOut - a.maxOut;
        });
      for (const u of usable) {
        if (rem <= 0) break;
        const takeOut = Math.min(rem, u.maxOut);
        const calc = takeOut >= u.maxOut
          ? computeTransferOutput(u.fromCur, targetCur, u.srcBal, mem, simYm, isSandbox)
          : calcNeededSourceAmount(u.fromCur, targetCur, takeOut, mem, simYm, isSandbox);
        if (calc && calc.fromAmt > 0 && calc.totalOut > 0 && calc.fromAmt <= u.srcBal) {
          steps.push({ from: u.fromCur, to: targetCur, amount: calc.fromAmt, out: calc.totalOut });
          rem = Math.max(0, rem - calc.totalOut);
        }
      }
      if (rem === 0 && steps.length >= 2) {
        comboOption = {
          id: 'combo_auto',
          type: 'combo',
          targetCur,
          unlocked: true,
          canAfford: true,
          transfers: steps,
          willReceive: steps.reduce((s, x) => s + x.out, 0),
        };
      }
    }

    const canInstantPay = directEnough || singleOptions.some((o) => o.canAfford) || Boolean(comboOption);

    return {
      targetCur,
      neededAmt: need,
      directBal,
      shortfall,
      directEnough,
      maxConvertible,
      totalBuyingPower: directBal + maxConvertible,
      canInstantPay,
      singleOptions,
      comboOption,
    };
  }

  function getMaxBuyingPower(mem, targetCur, simYm, isSandbox = false) {
    const tr = ensureTravel(mem);
    const direct = Math.max(0, Math.round(Number(tr.wallet[targetCur] || 0)));
    let convertible = 0;
    for (const f of getFeedersForTarget(targetCur)) {
      const gate = checkTransferGate(f.from, mem, isSandbox, targetCur);
      if (!gate.unlocked) continue;
      const srcBal = Math.max(0, Math.round(Number(tr.wallet[f.from] || 0)));
      if (srcBal < f.route.fromAmt) continue;
      const calc = computeTransferOutput(f.from, targetCur, srcBal, mem, simYm, isSandbox);
      if (calc) convertible += calc.totalOut;
    }
    return { direct, convertible, total: direct + convertible };
  }

  function executeInstantFunding(mem, plan, simYm, isSandbox = false) {
    if (!plan || !Array.isArray(plan.transfers) || plan.transfers.length === 0) {
      return { ok: true, executed: [] };
    }
    // Pre-validate every transfer step before mutating balances
    const tr = ensureTravel(mem);
    if (!isSandbox) {
      for (const step of plan.transfers) {
        const calc = computeTransferOutput(step.from, step.to, step.amount, mem, simYm, false);
        if (!calc || !calc.gate.unlocked) return { ok: false, reason: 'locked' };
        const bal = Math.round(Number(tr.wallet[step.from] || 0));
        if (bal < calc.fromAmt) return { ok: false, reason: 'insufficient', currency: step.from };
      }
    }
    const executed = [];
    for (const step of plan.transfers) {
      const res = executeTransfer(mem, step.from, step.to, step.amount, simYm, isSandbox);
      if (!res.ok) return res;
      executed.push({ from: step.from, to: step.to, fromAmt: res.fromAmt, totalOut: res.totalOut });
    }
    return { ok: true, executed };
  }

  function computeFlightTimes(award) {
    const seed = hash01(`time_${award.from}_${award.to}_${award.flightNo}`);
    const depH = 8 + Math.floor(seed * 14); // 08:00 .. 21:45
    const depM = [0, 10, 15, 25, 30, 40, 45, 50][Math.floor(hash01(`min_${award.id}`) * 8)];
    const dm = String(award.duration || '10h 30m').match(/(\d+)h\s*(\d+)?m?/);
    const durMins = (dm ? Number(dm[1]) * 60 + Number(dm[2] || 0) : 600);
    const arrTotal = depH * 60 + depM + durMins;
    const dayOffset = Math.floor(arrTotal / 1440);
    const arrH = Math.floor((arrTotal % 1440) / 60);
    const arrM = arrTotal % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return {
      depTime: `${pad(depH)}:${pad(depM)}`,
      arrTime: `${pad(arrH)}:${pad(arrM)}${dayOffset > 0 ? `+${dayOffset}` : ''}`,
      dayOffset,
    };
  }

  function generatePnr(seedStr) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 6; i++) {
      out += chars[Math.floor(hash01(`pnr_${seedStr}_${i}`) * chars.length)];
    }
    return out;
  }

  function generateSeats(cabin, pax, seedStr) {
    const n = Math.max(1, Math.min(4, Number(pax || 1)));
    const fPool = ['1A', '1K', '2A', '2K'];
    const jPool = ['3A', '3D', '3G', '3K', '5A', '5D', '5G', '5K'];
    const yPool = ['24A', '24B', '24C', '24D', '31H', '31J', '31K', '31L'];
    const pool = cabin === 'F' ? fPool : (cabin === 'Y' || cabin === 'W' ? yPool : jPool);
    const start = Math.floor(hash01(`seat_${seedStr}`) * Math.max(1, pool.length - n));
    return pool.slice(start, start + n).join(', ');
  }

  /**
   * Generates alliance-consistent partner awards when a player searches inside a specific airline portal
   * (e.g., searching SFO -> CDG inside ANA or Cathay Pacific, or JFK -> HND inside Qatar or BA).
   */
  function generatePortalAllianceAwards(portalCode, origin, dest) {
    if (!origin || !dest || origin.code === dest.code) return [];
    const cur = T.CURRENCIES[portalCode];
    if (!cur || cur.kind !== 'airline') return [];
    const alliance = cur.alliance;
    const isWest = origin.coast === 'west';
    const isEast = origin.coast === 'east';
    const z = dest.zone;

    if (portalCode === 'WN' && !['US_DOM', 'HAWAII', 'MEXICO'].includes(z)) return [];
    if (portalCode === 'B6' && !['US_DOM', 'MEXICO', 'EUROPE'].includes(z)) return [];
    if (portalCode === 'EK' && ['US_DOM', 'HAWAII', 'MEXICO'].includes(z)) return [];

    const mkAlly = (operating, cabin, milesS, milesStd, milesP, yq, cash, stops, via, dur, aircraft, prodZh, prodEn, ruleZh, ruleEn) => {
      const fromZh = cleanAirportZh(origin);
      const fromEn = cleanAirportEn(origin);
      const toZh = cleanAirportZh(dest);
      const toEn = cleanAirportEn(dest);
      return {
        id: `ally__${portalCode}__${origin.code}__${dest.code}__${operating}__${cabin}`,
        isDynamic: true,
        region: z,
        program: portalCode,
        operating,
        cabin,
        from: origin.code,
        to: dest.code,
        fromZh,
        toZh,
        fromEn,
        toEn,
        flightNo: `${operating}${101 + ((origin.code.charCodeAt(0) + dest.code.charCodeAt(0)) % 780)}`,
        aircraft,
        duration: dur,
        stops,
        via,
        productZh: prodZh,
        productEn: prodEn,
        partnerRuleZh: ruleZh,
        partnerRuleEn: ruleEn,
        tiers: {
          saver:    { miles: milesS,   yq, cash,                          scarcity: 0.44 },
          standard: { miles: milesStd, yq, cash: Math.round(cash * 1.14), scarcity: 0.80 },
          peak:     { miles: milesP,   yq: yq + 20, cash: Math.round(cash * 1.48), scarcity: 1.0, noteZh: '旺季全价', noteEn: 'Peak Fare' },
        },
      };
    };

    const out = [];
    const isLongHaul = !['US_DOM', 'HAWAII', 'MEXICO'].includes(z);

    if (alliance === 'Star Alliance') {
      if (z === 'EUROPE') {
        const op = (dest.code === 'ZRH' || dest.code === 'GVA') ? 'LX' : (dest.code === 'IST' ? 'TK' : 'LH');
        const yq = ['AC', 'UA', 'AV'].includes(portalCode) ? 55 : 290;
        const sM = portalCode === 'NH' ? 50000 : (portalCode === 'SQ' ? 81000 : 65000);
        out.push(
          mkAlly(op, 'J', sM, Math.round(sM * 1.35), Math.round(sM * 2.2), yq, isEast ? 4300 : 5000, ['FRA', 'MUC', 'ZRH', 'IST'].includes(dest.code) ? 0 : 1, 'FRA', isEast ? '8h 20m' : '11h 40m', 'A350-900', `${T.CARRIERS[op].nameZh}商务舱`, `${T.CARRIERS[op].nameEn} Business`, `星空联盟伙伴兑换`, `Star Alliance partner award`),
          mkAlly('UA', 'Y', Math.round(sM * 0.48), Math.round(sM * 0.72), Math.round(sM * 1.15), 25, 920, 1, 'EWR', isEast ? '8h 10m' : '11h 30m', 'B777-200ER', '美联航经济舱', 'United Economy', `星空联盟经济舱`, `Star Alliance Economy`),
        );
      } else if (['JAPAN', 'CHINA_HK_TW', 'KOREA', 'SE_ASIA'].includes(z)) {
        const op = z === 'JAPAN' ? 'NH' : (z === 'SE_ASIA' ? 'SQ' : 'BR');
        const yq = ['AC', 'UA', 'AV'].includes(portalCode) ? 48 : 240;
        const sM = portalCode === 'NH' ? 52500 : (portalCode === 'SQ' ? 105000 : 80000);
        out.push(
          mkAlly(op, 'J', sM, Math.round(sM * 1.3), Math.round(sM * 2.1), yq, isWest ? 5400 : 6300, z === 'JAPAN' || dest.code === 'TPE' || dest.code === 'SIN' ? 0 : 1, op === 'NH' ? 'HND' : (op === 'BR' ? 'TPE' : 'SIN'), isWest ? '13h 20m' : '16h 15m', 'B777-300ER', `${T.CARRIERS[op].nameZh}商务舱`, `${T.CARRIERS[op].nameEn} Business`, `星空联盟伙伴兑换`, `Star Alliance partner Business`),
          mkAlly('UA', 'Y', 38500, 58000, 95000, 22, 1180, 1, 'SFO', isWest ? '13h 10m' : '16h 00m', 'B787-9', '星空联盟经济舱', 'Star Alliance Economy', `星空联盟经济舱`, `Star Alliance Economy`),
        );
      } else if (z === 'MIDEAST_MLE' || z === 'OCEANIA' || z === 'SOUTH_AMERICA') {
        const op = z === 'MIDEAST_MLE' ? 'TK' : (z === 'SOUTH_AMERICA' ? 'AV' : 'UA');
        const yq = ['AC', 'UA', 'AV'].includes(portalCode) ? 58 : 240;
        const sM = z === 'SOUTH_AMERICA' ? 60000 : 85000;
        out.push(
          mkAlly(op, 'J', sM, Math.round(sM * 1.4), Math.round(sM * 2.3), yq, z === 'SOUTH_AMERICA' ? 3600 : 6400, 1, z === 'MIDEAST_MLE' ? 'IST' : (z === 'SOUTH_AMERICA' ? 'BOG' : 'SFO'), z === 'SOUTH_AMERICA' ? '10h 30m' : '18h 30m', 'B787-9', `${T.CARRIERS[op].nameZh}商务舱`, `${T.CARRIERS[op].nameEn} Business`, `星空联盟洲际伙伴`, `Star Alliance long-haul partner`),
        );
      } else {
        const sM = z === 'HAWAII' ? 30000 : 22500;
        out.push(
          mkAlly('UA', 'J', sM, Math.round(sM * 1.5), Math.round(sM * 2.4), 6, z === 'HAWAII' ? 1480 : 690, 0, '', z === 'HAWAII' ? '5h 45m' : '4h 05m', 'B777', '美联航北美商务舱', 'United First', `星空联盟北美伙伴`, `Star Alliance North America partner`),
          mkAlly('UA', 'Y', Math.round(sM * 0.45), Math.round(sM * 0.7), Math.round(sM * 1.2), 6, 310, 0, '', z === 'HAWAII' ? '5h 45m' : '4h 05m', 'B737 MAX', '美联航经济舱', 'United Economy', `星空联盟经济舱`, `Star Alliance Economy`),
        );
      }
    } else if (alliance === 'oneworld') {
      if (z === 'EUROPE') {
        const op = (dest.code === 'MAD' || dest.code === 'BCN') ? 'IB' : (dest.code === 'LHR' ? 'BA' : 'AA');
        const yq = op === 'BA' ? 780 : (op === 'IB' ? 145 : 35);
        const sM = portalCode === 'IB' ? (isEast ? 40500 : 50500) : (portalCode === 'AA' ? 57500 : 65000);
        out.push(
          mkAlly(op, 'J', sM, Math.round(sM * 1.3), Math.round(sM * 2.1), yq, isEast ? 4100 : 4800, op === 'AA' ? 0 : 1, op === 'IB' ? 'MAD' : 'LHR', isEast ? '7h 45m' : '11h 10m', 'A350-900', `${T.CARRIERS[op].nameZh}商务舱`, `${T.CARRIERS[op].nameEn} Business`, `寰宇一家伙伴兑换`, `oneworld partner award`),
          mkAlly('AA', 'Y', 25000, 38000, 68000, 28, 860, 0, '', isEast ? '7h 30m' : '10h 55m', 'B787-9', '美国航空经济舱', 'AA Economy', `寰宇一家经济舱`, `oneworld Economy`),
        );
      } else if (['JAPAN', 'CHINA_HK_TW', 'KOREA', 'SE_ASIA'].includes(z)) {
        const op = z === 'JAPAN' || z === 'KOREA' ? 'JL' : 'CX';
        const yq = portalCode === 'AA' || portalCode === 'AS' ? 28 : 210;
        const sM = portalCode === 'AA' ? (z === 'JAPAN' ? 60000 : 70000) : (isWest ? 75000 : 88000);
        out.push(
          mkAlly(op, 'J', sM, Math.round(sM * 1.3), Math.round(sM * 2.15), yq, isWest ? 5600 : 6500, (dest.code === 'HND' || dest.code === 'HKG') ? 0 : 1, op === 'JL' ? 'HND' : 'HKG', isWest ? '13h 15m' : '15h 55m', op === 'JL' ? 'A350-1000' : 'B777-300ER', `${T.CARRIERS[op].nameZh}商务舱`, `${T.CARRIERS[op].nameEn} Business`, `寰宇一家伙伴兑换`, `oneworld partner Business`),
          mkAlly(op, 'Y', 35000, 52000, 88000, 48, 1180, 0, '', isWest ? '12h 40m' : '15h 20m', 'B787-9', `${T.CARRIERS[op].nameZh}经济舱`, `${T.CARRIERS[op].nameEn} Economy`, `寰宇一家经济舱`, `oneworld Economy`),
        );
      } else if (z === 'MIDEAST_MLE' || z === 'OCEANIA' || z === 'SOUTH_AMERICA') {
        const op = z === 'MIDEAST_MLE' ? 'QR' : (z === 'SOUTH_AMERICA' ? 'AA' : 'QF');
        const sM = z === 'SOUTH_AMERICA' ? 57500 : (portalCode === 'AA' ? (z === 'MIDEAST_MLE' ? 70000 : 80000) : 85000);
        out.push(
          mkAlly(op, 'J', sM, Math.round(sM * 1.3), Math.round(sM * 2.1), portalCode === 'AA' ? 48 : 165, z === 'SOUTH_AMERICA' ? 3700 : 6800, z === 'MIDEAST_MLE' ? 1 : 0, z === 'MIDEAST_MLE' ? 'DOH' : '', z === 'SOUTH_AMERICA' ? '10h 15m' : '16h 20m', op === 'QR' ? 'A350-1000' : 'A380-800', `${T.CARRIERS[op].nameZh}商务舱`, `${T.CARRIERS[op].nameEn} Business`, `寰宇一家伙伴兑换`, `oneworld partner Business`),
        );
      } else {
        const sM = z === 'HAWAII' ? 25000 : 20000;
        out.push(
          mkAlly('AA', 'J', sM, Math.round(sM * 1.5), Math.round(sM * 2.5), 6, z === 'HAWAII' ? 1480 : 680, 0, '', z === 'HAWAII' ? '5h 45m' : '4h 10m', 'A321neo', '美国航空商务舱', 'AA First', `寰宇一家北美伙伴`, `oneworld North America partner`),
          mkAlly('AA', 'Y', 12500, 19000, 34000, 6, 260, 0, '', z === 'HAWAII' ? '5h 45m' : '4h 10m', 'A321neo', '美国航空经济舱', 'AA Economy', `寰宇一家经济舱`, `oneworld Economy`),
        );
      }
    } else if (alliance === 'SkyTeam') {
      const op = z === 'KOREA' ? 'KE' : (z === 'CHINA_HK_TW' ? 'CI' : (z === 'EUROPE' ? 'AF' : 'DL'));
      const isDl = portalCode === 'DL';
      const sM = isLongHaul ? (isDl ? 155000 : (z === 'EUROPE' ? 55000 : 85000)) : (isDl ? 45000 : 25000);
      out.push(
        mkAlly(op, 'J', sM, Math.round(sM * (isDl ? 1.85 : 1.35)), Math.round(sM * (isDl ? 2.85 : 2.3)), isDl ? 6 : 190, isLongHaul ? 5200 : 880, isLongHaul && op !== 'DL' ? 1 : 0, op === 'KE' ? 'ICN' : (op === 'CI' ? 'TPE' : 'CDG'), isLongHaul ? '13h 40m' : '4h 50m', 'A350-900', `${T.CARRIERS[op].nameZh}商务舱`, `${T.CARRIERS[op].nameEn} Business`, `天合联盟伙伴兑换`, `SkyTeam partner award`),
        mkAlly(op, 'Y', Math.round(sM * 0.42), Math.round(sM * 0.65), Math.round(sM * 1.1), isDl ? 6 : 95, isLongHaul ? 1080 : 290, 0, '', isLongHaul ? '13h 20m' : '4h 50m', 'A350-900', `${T.CARRIERS[op].nameZh}经济舱`, `${T.CARRIERS[op].nameEn} Economy`, `天合联盟经济舱`, `SkyTeam Economy`),
      );
    } else if (portalCode === 'EK' && isLongHaul) {
      out.push(
        mkAlly('EK', 'J', 138000, 168000, 235000, 820, 6200, 1, 'DXB', '21h 15m', 'A380-800', '阿联酋航空 A380 商务舱', 'Emirates A380 Business', '阿联酋航空自家执飞', 'Emirates own metal via Dubai'),
      );
    } else if (portalCode === 'B6' && z === 'EUROPE') {
      out.push(
        mkAlly('B6', 'J', 78000, 115000, 185000, 45, 3900, 0, '', isEast ? '7h 15m' : '11h 10m', 'A321LR', '捷蓝航空 Mint 商务舱', 'JetBlue Mint Suite', '捷蓝航空跨大西洋平躺商务', 'JetBlue transatlantic Mint suite'),
      );
    }

    return out;
  }

  function resolveAwardById(awardId) {
    if (!awardId) return null;
    if (typeof awardId === 'object' && awardId.id) return awardId;
    const staticHit = T.FLIGHT_AWARDS.find((f) => f.id === awardId);
    if (staticHit) return staticHit;
    const str = String(awardId);
    if (str.startsWith('dyn__')) {
      const parts = str.split('__');
      if (parts.length < 6) return null;
      const orig = findOrigin(parts[1]);
      const dest = findDestination(parts[2]);
      if (!orig || !dest) return null;
      return generateRouteAwards(orig, dest).find((a) => a.id === str) || null;
    }
    if (str.startsWith('ally__')) {
      const parts = str.split('__');
      if (parts.length < 6) return null;
      const orig = findOrigin(parts[2]);
      const dest = findDestination(parts[3]);
      if (!orig || !dest) return null;
      return generatePortalAllianceAwards(parts[1], orig, dest).find((a) => a.id === str) || null;
    }
    return null;
  }

  // ---------------- Award Flight Quoting, Portal Search & 7-Day Calendar ----------------
  function getFlightTierAvailability(award, tierKey, dateOrYm, passengers = 1) {
    const t = award.tiers[tierKey];
    if (!t) return { available: false, seats: 0 };
    const pax = Math.max(1, Math.min(4, Math.round(Number(passengers || 1))));
    if (tierKey === 'peak' || t.scarcity >= 1) return { available: true, seats: 9 };
    const r = hash01(`flt_${dateOrYm}_${award.id}_${tierKey}`);
    const hasSpace = r <= t.scarcity;
    const seats = hasSpace ? (tierKey === 'saver' ? (r < t.scarcity * 0.35 ? 1 : (r < t.scarcity * 0.78 ? 2 : 4)) : 4) : 0;
    return { available: seats >= pax, seats };
  }

  function calcFlightQuote(award, tierKey, dateOrYm, passengers = 1) {
    const t = award.tiers[tierKey];
    if (!t) return null;
    const pax = Math.max(1, Math.min(4, Math.round(Number(passengers || 1))));
    const avail = getFlightTierAvailability(award, tierKey, dateOrYm, pax);
    const totalMiles = t.miles * pax;
    const totalYq = t.yq * pax;
    const totalCash = t.cash * pax;
    const netUsd = Math.max(0, totalCash - totalYq);
    const cpp = Number(((netUsd / Math.max(1, totalMiles)) * 100).toFixed(2));
    const times = computeFlightTimes(award);
    return {
      award,
      tierKey,
      passengers: pax,
      milesPerPax: t.miles,
      miles: totalMiles,
      yq: totalYq,
      cash: totalCash,
      netUsd,
      cpp,
      depTime: times.depTime,
      arrTime: times.arrTime,
      dayOffset: times.dayOffset,
      available: avail.available,
      seats: avail.seats,
      isPartner: award.program !== award.operating,
      noteZh: t.noteZh || '',
      noteEn: t.noteEn || '',
    };
  }

  /**
   * Level-2 Airline Website Portal Search:
   * Searches flights bookable specifically through `portalCode` (own metal + alliance/non-alliance partners)
   * using real Departure Date -> Fare Season + Passenger Count!
   */
  function searchPortalFlights(portalCode, {
    from = '',
    to = '',
    query = '',
    date = '2026-05-15',
    passengers = 1,
    cabin = 'ALL',
    tierOverride = null,
    simYm = '2026-05',
  } = {}) {
    const rawQ = String(query || '').trim();
    const pax = Math.max(1, Math.min(4, Math.round(Number(passengers || 1))));
    let effTo = to;
    if (rawQ) {
      const m = matchDestinationByText(rawQ);
      if (m) effTo = m.code;
    }

    const originObj = from ? findOrigin(from) : null;
    const destObj = effTo ? findDestination(effTo) : null;
    const tierKey = tierOverride || seasonForDate(date, destObj?.zone || '');
    const dateKey = date || simYm;

    if (!originObj || !destObj) {
      return {
        portalCode, quotes: [], idle: true, tierKey, date, passengers: pax,
        portalStatus: null, suggestedPortals: [],
        origin: originObj, dest: destObj,
      };
    }

    if (originObj.code === destObj.code) {
      return {
        portalCode, quotes: [], idle: false, tierKey, date, passengers: pax,
        portalStatus: 'same_airport', suggestedPortals: [],
        origin: originObj, dest: destObj,
      };
    }

    const candidates = [];
    const seen = new Set();
    const pushUnique = (a) => {
      if (a.program !== portalCode) return;
      const k = `${a.operating}|${a.cabin}`;
      if (seen.has(k)) return;
      seen.add(k);
      candidates.push(a);
    };

    for (const a of T.FLIGHT_AWARDS) {
      if (a.from === originObj.code && a.to === destObj.code) pushUnique(a);
    }
    for (const a of generateRouteAwards(originObj, destObj)) {
      pushUnique(a);
    }
    if (candidates.length === 0) {
      for (const a of generatePortalAllianceAwards(portalCode, originObj, destObj)) {
        pushUnique(a);
      }
    }

    if (candidates.length === 0) {
      const allForRoute = [...T.FLIGHT_AWARDS.filter((a) => a.from === originObj.code && a.to === destObj.code), ...generateRouteAwards(originObj, destObj)];
      const suggestedPortals = [...new Set(allForRoute.map((a) => a.program))].slice(0, 4);
      return {
        portalCode, quotes: [], idle: false, tierKey, date, passengers: pax,
        portalStatus: 'not_served', suggestedPortals,
        origin: originObj, dest: destObj,
      };
    }

    const quotes = candidates
      .map((a) => calcFlightQuote(a, tierKey, dateKey, pax))
      .filter((q) => q && (cabin === 'ALL' || q.award.cabin === cabin));

    quotes.sort((a, b) => {
      if (b.available !== a.available) return Number(b.available) - Number(a.available);
      return a.miles - b.miles;
    });

    return {
      portalCode, quotes, idle: false, tierKey, date, passengers: pax,
      portalStatus: null, suggestedPortals: [],
      origin: originObj, dest: destObj,
    };
  }

  function getFlightCalendarStrip(portalCode, {
    from = '',
    to = '',
    query = '',
    centerDate = '2026-05-15',
    passengers = 1,
    cabin = 'ALL',
    simYm = '2026-05',
  } = {}) {
    if (!from || !to) return [];
    const days = [];
    for (let offset = -3; offset <= 3; offset++) {
      const dStr = addDaysIso(centerDate, offset);
      const res = searchPortalFlights(portalCode, { from, to, query, date: dStr, passengers, cabin, simYm });
      const availQ = res.quotes.filter((q) => q.available);
      const minMiles = availQ.length
        ? Math.min(...availQ.map((q) => q.miles))
        : (res.quotes.length ? Math.min(...res.quotes.map((q) => q.miles)) : null);
      days.push({
        date: dStr,
        selected: offset === 0,
        tierKey: res.tierKey,
        minMiles,
        hasAvail: availQ.length > 0,
      });
    }
    return days;
  }

  function searchAwardFlights({
    from = 'ALL',
    to = 'ALL',
    query = '',
    cabin = 'ALL',
    program = 'ALL',
    ownMode = 'ALL',
    tierKey = 'saver',
    sort = 'cpp',
    simYm = '2025-01',
  } = {}) {
    const rawQ = String(query || '').trim();
    const qLower = rawQ.toLowerCase();

    let effFrom = from && from !== 'ALL' ? from : 'ALL';
    let effTo = to && to !== 'ALL' ? to : 'ALL';
    let matchedDestFromQuery = null;

    if (effTo === 'ALL' && rawQ) {
      matchedDestFromQuery = matchDestinationByText(rawQ);
      if (matchedDestFromQuery) {
        effTo = matchedDestFromQuery.code;
      }
    }

    const originObj = effFrom !== 'ALL' ? findOrigin(effFrom) : null;
    const destObj = effTo !== 'ALL' ? findDestination(effTo) : null;

    if (effFrom !== 'ALL' && effTo !== 'ALL' && effFrom === effTo) {
      return { quotes: [], origin: originObj, dest: destObj };
    }

    let candidates = [];
    const seenKeys = new Set();
    const pushUnique = (a) => {
      const key = `${a.from}|${a.to}|${a.program}|${a.operating}|${a.cabin}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      candidates.push(a);
    };

    if (originObj && destObj) {
      for (const a of T.FLIGHT_AWARDS) {
        if (a.from === originObj.code && a.to === destObj.code) pushUnique(a);
      }
      for (const a of generateRouteAwards(originObj, destObj)) {
        pushUnique(a);
      }
    } else if (!originObj && destObj) {
      for (const a of T.FLIGHT_AWARDS) {
        if (a.to === destObj.code) pushUnique(a);
      }
      const gw = defaultOriginForZone(destObj.zone, destObj.code);
      if (gw && gw.code !== destObj.code) {
        for (const a of generateRouteAwards(gw, destObj)) pushUnique(a);
      }
    } else if (originObj && !destObj) {
      for (const a of T.FLIGHT_AWARDS) {
        if (a.from === originObj.code) pushUnique(a);
      }
      const sampleDests = ['HND', 'PVG', 'CDG', 'MLE', 'OGG'].filter((c) => c !== originObj.code);
      for (const code of sampleDests) {
        const dObj = findDestination(code);
        if (dObj) {
          for (const a of generateRouteAwards(originObj, dObj).slice(0, 2)) pushUnique(a);
        }
      }
    } else {
      for (const a of T.FLIGHT_AWARDS) pushUnique(a);
    }

    const applyFreeText = Boolean(qLower && !matchedDestFromQuery);
    const quotes = candidates
      .map((a) => calcFlightQuote(a, tierKey, simYm))
      .filter((q) => {
        if (!q) return false;
        const a = q.award;
        if (cabin !== 'ALL' && a.cabin !== cabin) return false;
        if (program !== 'ALL' && a.program !== program) return false;
        if (ownMode === 'own' && q.isPartner) return false;
        if (ownMode === 'partner' && !q.isPartner) return false;
        if (applyFreeText) {
          const hay = `${a.from} ${a.to} ${a.fromZh} ${a.toZh} ${a.fromEn} ${a.toEn} ${a.program} ${a.operating} ${a.flightNo} ${a.aircraft} ${a.productZh} ${a.productEn} ${T.CURRENCIES[a.program]?.nameZh || ''} ${T.CARRIERS[a.operating]?.nameZh || ''} ${T.CARRIERS[a.operating]?.nameEn || ''}`.toLowerCase();
          if (!hay.includes(qLower)) return false;
        }
        return true;
      });

    quotes.sort((a, b) => {
      if (sort === 'miles') return a.miles - b.miles;
      if (sort === 'cash') return b.cash - a.cash;
      return b.cpp - a.cpp;
    });

    return { quotes, origin: originObj, dest: destObj };
  }

  function bookFlight(mem, awardOrId, tierKey, simYm, isSandbox = false, opts = {}) {
    const tr = ensureTravel(mem);
    const award = resolveAwardById(awardOrId);
    if (!award) return { ok: false, reason: 'not_found' };
    const pax = Math.max(1, Math.min(4, Math.round(Number(opts.passengers || 1))));
    const dateKey = opts.departDate || simYm;
    const q = calcFlightQuote(award, tierKey, dateKey, pax);
    if (!q) return { ok: false, reason: 'invalid_tier' };
    if (!q.available && !isSandbox) return { ok: false, reason: 'sold_out' };

    let instantTransfers = [];
    if (opts.fundingPlan && Array.isArray(opts.fundingPlan.transfers) && opts.fundingPlan.transfers.length > 0) {
      const fRes = executeInstantFunding(mem, opts.fundingPlan, simYm, isSandbox);
      if (!fRes.ok) return fRes;
      instantTransfers = fRes.executed || [];
    }

    const bal = Math.round(Number(tr.wallet[award.program] || 0));
    if (!isSandbox && bal < q.miles) {
      return { ok: false, reason: 'insufficient', have: bal, need: q.miles, currency: award.program };
    }
    if (!isSandbox) {
      tr.wallet[award.program] = bal - q.miles;
    }

    const prog = T.CURRENCIES[award.program];
    const op = T.CARRIERS[award.operating];
    const uid = `flt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const departDate = opts.departDate || addDaysIso(mem.simDate || '2026-05-01', 14);
    const pnr = generatePnr(uid);
    const eTicketNo = `${100 + Math.floor(hash01(`etk_${award.program}`) * 880)}-${String(Math.floor(1000000000 + hash01(`etk2_${uid}`) * 8999999999))}`;
    const seats = generateSeats(award.cabin, pax, uid);
    const gate = `${['A', 'B', 'C', 'G', 'T'][Math.floor(hash01(`gate_${uid}`) * 5)]}${1 + Math.floor(hash01(`gnum_${uid}`) * 48)}`;

    const col = {
      id: uid,
      type: 'flight',
      refId: award.id,
      bookedDate: mem.simDate || '2025-01-15',
      departDate,
      depTime: q.depTime,
      arrTime: q.arrTime,
      passengers: pax,
      pnr,
      eTicketNo,
      seats,
      gate,
      program: award.program,
      operating: award.operating,
      isPartner: q.isPartner,
      from: award.from,
      to: award.to,
      flightNo: award.flightNo,
      aircraft: award.aircraft,
      cabin: award.cabin,
      tierKey,
      ptsSpent: q.miles,
      fnUsed: 0,
      yq: q.yq,
      retailUsd: q.cash,
      cpp: q.cpp,
      titleZh: `${award.from} → ${award.to} · ${award.productZh}`,
      titleEn: `${award.from} → ${award.to} · ${award.productEn}`,
      subZh: `${prog?.short || award.program} 出票 · ${op?.nameZh || award.operating} 执飞 · ${award.flightNo}${pax > 1 ? ` · ${pax} 人` : ''}`,
      subEn: `Ticketed by ${prog?.short || award.program} · Operated by ${op?.nameEn || award.operating} · ${award.flightNo}${pax > 1 ? ` · ${pax} Pax` : ''}`,
      logo: prog?.logo || '',
      opLogo: op?.logo || '',
    };

    tr.collectibles.unshift(col);
    if (tr.collectibles.length > 200) tr.collectibles.length = 200;
    if (!tr.airlinesUnlocked.includes(award.operating)) tr.airlinesUnlocked.push(award.operating);

    tr.stats.flightsBooked = (tr.stats.flightsBooked || 0) + 1;
    if (q.isPartner) tr.stats.partnerBooked = (tr.stats.partnerBooked || 0) + 1;
    tr.stats.totalPtsBurned = (tr.stats.totalPtsBurned || 0) + q.miles;
    tr.stats.totalRetailUsd = (tr.stats.totalRetailUsd || 0) + q.netUsd;
    tr.stats.totalYqUsd = (tr.stats.totalYqUsd || 0) + q.yq;
    const cppX10 = Math.round(q.cpp * 10);
    if (cppX10 > (tr.stats.bestCppX10 || 0)) {
      tr.stats.bestCppX10 = cppX10;
      tr.stats.bestCppLabel = `${award.from}-${award.to} (${award.program}/${award.operating})`;
    }
    return { ok: true, collectible: col, quote: q, instantTransfers };
  }

  // ---------------- Award Hotel Engine ----------------
  function getHotelTierAvailability(hotel, tierKey, dateOrYm) {
    const r = hotel.rates[tierKey];
    if (!r) return { available: false };
    if (tierKey === 'peak' || r.scarcity >= 1) return { available: true };
    const roll = hash01(`htl_${dateOrYm}_${hotel.id}_${tierKey}`);
    return { available: roll <= r.scarcity };
  }

  function calcHotelQuote(hotel, tierKey, nights, mem, dateOrYm, useFn = false, rooms = 1) {
    const r = hotel.rates[tierKey];
    if (!r) return null;
    const n = Math.max(1, Math.min(5, Math.round(Number(nights || 1))));
    const rm = Math.max(1, Math.min(2, Math.round(Number(rooms || 1))));
    const avail = getHotelTierAvailability(hotel, tierKey, dateOrYm);
    const held = openCardIds(mem);
    const hasIhgCard = [...IHG_CARD_IDS].some((id) => held.has(id));

    let paidNights = n;
    let bonusNightLabelZh = '';
    let bonusNightLabelEn = '';
    let bonusNight = false;

    if (!useFn) {
      if ((hotel.chain === 'HILTON' || hotel.chain === 'MARRIOTT') && n === 5) {
        paidNights = 4;
        bonusNight = true;
        bonusNightLabelZh = '住五付四';
        bonusNightLabelEn = '5th Night Free';
      } else if (hotel.chain === 'IHG' && n === 4 && hasIhgCard) {
        paidNights = 3;
        bonusNight = true;
        bonusNightLabelZh = '住四付三';
        bonusNightLabelEn = '4th Night Free';
      }
    }

    const totalCash = r.cash * n * rm;
    const totalPts = useFn ? 0 : r.pts * paidNights * rm;
    const canUseFn = Boolean(hotel.fnTier && n === 1 && rm === 1 && tierKey !== 'peak');
    const cpp = useFn ? 0 : Number(((totalCash / Math.max(1, totalPts)) * 100).toFixed(2));

    return {
      hotel,
      tierKey,
      nights: n,
      rooms: rm,
      paidNights,
      nightlyPts: r.pts,
      nightlyCash: r.cash,
      totalPts,
      totalCash,
      cpp,
      available: avail.available,
      bonusNight,
      bonusNightLabelZh,
      bonusNightLabelEn,
      hasIhgCard,
      canUseFn,
      useFn: Boolean(useFn && canUseFn),
      noteZh: r.noteZh || '',
      noteEn: r.noteEn || '',
    };
  }

  function bookHotel(mem, hotelId, tierKey, nights, simYm, useFn = false, isSandbox = false, opts = {}) {
    const tr = ensureTravel(mem);
    const hotel = T.HOTELS.find((h) => h.id === hotelId);
    if (!hotel) return { ok: false, reason: 'not_found' };
    const rm = Math.max(1, Math.min(2, Math.round(Number(opts.rooms || 1))));
    const guests = Math.max(1, Math.min(4, Math.round(Number(opts.guests || 2))));
    const dateKey = opts.checkIn || simYm;
    const q = calcHotelQuote(hotel, tierKey, nights, mem, dateKey, useFn, rm);
    if (!q) return { ok: false, reason: 'invalid_tier' };
    if (!q.available && !isSandbox) return { ok: false, reason: 'sold_out' };

    let instantTransfers = [];
    if (!useFn && opts.fundingPlan && Array.isArray(opts.fundingPlan.transfers) && opts.fundingPlan.transfers.length > 0) {
      const fRes = executeInstantFunding(mem, opts.fundingPlan, simYm, isSandbox);
      if (!fRes.ok) return fRes;
      instantTransfers = fRes.executed || [];
    }

    if (useFn) {
      if (!q.canUseFn) return { ok: false, reason: 'fn_not_eligible' };
      const fnBal = Math.round(Number(tr.wallet[hotel.fnTier] || 0));
      if (!isSandbox && fnBal < 1) return { ok: false, reason: 'insufficient_fn', currency: hotel.fnTier };
      if (!isSandbox) tr.wallet[hotel.fnTier] = fnBal - 1;
    } else {
      const bal = Math.round(Number(tr.wallet[hotel.chain] || 0));
      if (!isSandbox && bal < q.totalPts) {
        return { ok: false, reason: 'insufficient', have: bal, need: q.totalPts, currency: hotel.chain };
      }
      if (!isSandbox) tr.wallet[hotel.chain] = bal - q.totalPts;
    }

    const chain = T.CURRENCIES[hotel.chain];
    const cityObj = T.HOTEL_CITIES.find((c) => c.id === hotel.city);
    const portalMeta = (T.HOTEL_PORTALS || []).find((p) => p.chain === hotel.chain);
    const uid = `htl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const checkIn = opts.checkIn || addDaysIso(mem.simDate || '2026-05-01', 14);
    const checkOut = opts.checkOut || addDaysIso(checkIn, q.nights);
    const confirmNo = `${hotel.chain.slice(0, 3)}-${String(Math.floor(100000 + hash01(`cfm_${uid}`) * 899999))}`;
    const isVilla = ['maldives', 'borabora', 'dubai', 'bali'].includes(hotel.city);
    const roomZh = isVilla ? '海景独栋泳池别墅' : (portalMeta?.roomDefaultZh || '尊享大床客房');
    const roomEn = isVilla ? 'Overwater Pool Villa' : (portalMeta?.roomDefaultEn || 'King Deluxe Room');

    const col = {
      id: uid,
      type: 'hotel',
      refId: hotel.id,
      bookedDate: mem.simDate || '2025-01-15',
      checkIn,
      checkOut,
      guests,
      rooms: rm,
      confirmNo,
      roomZh,
      roomEn,
      program: hotel.chain,
      city: hotel.city,
      cat: hotel.cat,
      nights: q.nights,
      bonusNight: q.bonusNight,
      tierKey,
      ptsSpent: q.totalPts,
      fnUsed: useFn ? 1 : 0,
      yq: 0,
      retailUsd: q.totalCash,
      cpp: q.cpp,
      titleZh: hotel.nameZh,
      titleEn: hotel.nameEn,
      subZh: `${cityObj?.zh || hotel.city} · ${q.nights} 晚${rm > 1 ? ` × ${rm} 间` : ''}${q.bonusNight ? ' · 含免房夜' : ''}${useFn ? ' · 房券' : ''}`,
      subEn: `${cityObj?.en || hotel.city} · ${q.nights}N${rm > 1 ? ` × ${rm} Rm` : ''}${q.bonusNight ? ' · Free Night' : ''}${useFn ? ' · FNC' : ''}`,
      img: hotel.img,
      logo: chain?.logo || '',
    };

    tr.collectibles.unshift(col);
    if (tr.collectibles.length > 200) tr.collectibles.length = 200;
    if (!tr.citiesUnlocked.includes(hotel.city)) tr.citiesUnlocked.push(hotel.city);

    tr.stats.hotelsBooked = (tr.stats.hotelsBooked || 0) + 1;
    if (q.bonusNight) tr.stats.bonusNightUsed = (tr.stats.bonusNightUsed || 0) + 1;
    if (!useFn) {
      tr.stats.totalPtsBurned = (tr.stats.totalPtsBurned || 0) + q.totalPts;
      tr.stats.totalRetailUsd = (tr.stats.totalRetailUsd || 0) + q.totalCash;
      const cppX10 = Math.round(q.cpp * 10);
      if (cppX10 > (tr.stats.bestCppX10 || 0)) {
        tr.stats.bestCppX10 = cppX10;
        tr.stats.bestCppLabel = hotel.nameEn;
      }
    } else {
      tr.stats.totalRetailUsd = (tr.stats.totalRetailUsd || 0) + q.totalCash;
    }

    return { ok: true, collectible: col, quote: q, instantTransfers };
  }

  // ---------------- Non-Refundable Collectible Low-Value Resale ----------------
  function calcCollectibleResalePts(col) {
    if (!col) return { usd: 0, gamePts: 0 };
    const retail = Math.max(0, Number(col.retailUsd || 0));
    const resaleUsd = Math.round(retail * T.CASHOUT_CONFIG.resaleUsdRate);
    const progCur = T.CURRENCIES[col.program];
    const basePtsUsd = col.ptsSpent > 0 ? (col.ptsSpent * (progCur?.baseCpp || 0.8) / 100) : retail * 0.25;
    const antiArbUsd = Math.round(basePtsUsd * 0.30);
    const effectiveUsd = Math.max(20, Math.min(resaleUsd, antiArbUsd || resaleUsd));
    const gamePts = Math.min(
      T.CASHOUT_CONFIG.resaleMaxPts,
      Math.max(10, Math.round(effectiveUsd * T.CASHOUT_CONFIG.usdToGamePts))
    );
    return { usd: effectiveUsd, gamePts };
  }

  function sellCollectible(mem, colId, simYm, isSandbox = false) {
    const tr = ensureTravel(mem);
    const idx = tr.collectibles.findIndex((c) => c.id === colId);
    if (idx < 0) return { ok: false, reason: 'not_found' };
    const col = tr.collectibles[idx];
    const remCap = ensureCashoutMonth(tr, simYm);
    const est = calcCollectibleResalePts(col);
    if (!isSandbox && remCap <= 0) return { ok: false, reason: 'cap_hit', remCap: 0 };
    const payout = isSandbox ? est.gamePts : Math.min(remCap, est.gamePts);
    if (payout <= 0) return { ok: false, reason: 'cap_hit', remCap };

    tr.collectibles.splice(idx, 1);
    if (!isSandbox) tr.cashoutMonthPts += payout;
    tr.stats.resaleCount = (tr.stats.resaleCount || 0) + 1;
    tr.stats.resalePtsEarned = (tr.stats.resalePtsEarned || 0) + payout;
    return { ok: true, collectible: col, usd: est.usd, gamePts: payout, remCapAfter: Math.max(0, remCap - payout) };
  }

  // ---------------- Historical Avg CPP & Milestones ----------------
  function getOverallAvgCpp(mem) {
    const tr = ensureTravel(mem);
    const burned = Number(tr.stats.totalPtsBurned || 0);
    const retail = Number(tr.stats.totalRetailUsd || 0);
    if (burned <= 0) return 0;
    return Number(((retail / burned) * 100).toFixed(2));
  }

  function getCppRank(cpp) {
    if (cpp <= 0)  return { id: 'none',   zh: '尚未兑换',     en: 'No Redemptions Yet' };
    if (cpp < 1.2) return { id: 'cash',   zh: '保底变现',     en: 'Cash Floor' };
    if (cpp < 2.2) return { id: 'solid',  zh: '稳健兑换',     en: 'Solid Redeemer' };
    if (cpp < 4.0) return { id: 'pro',    zh: '高价值转点',   en: 'Sweet Spot Hunter' };
    if (cpp < 7.0) return { id: 'biz',    zh: '环球两舱达人', en: 'Business Class Pro' };
    return                { id: 'legend', zh: '环球旅行家',   en: 'First Class Legend' };
  }

  function getMilestoneMetrics(mem) {
    const tr = ensureTravel(mem);
    const e = tr.earned || {};
    const earnedAir = AIRLINE_CUR_IDS.reduce((s, k) => s + Number(e[k] || 0), 0);
    const earnedHotel = HOTEL_CUR_IDS.reduce((s, k) => s + Number(e[k] || 0), 0);
    return {
      earned_UR: Number(e.UR || 0),
      earned_MR: Number(e.MR || 0),
      earned_TYP: Number(e.TYP || 0),
      earned_C1: Number(e.C1 || 0),
      earned_BILT: Number(e.BILT || 0),
      earned_AIR: earnedAir,
      earned_HOTEL: earnedHotel,
      subVal: Number(mem.stats?.totalBonus || 0),
      transfers: Number(tr.stats.transfers || 0),
      flightsBooked: Number(tr.stats.flightsBooked || 0),
      partnerBooked: Number(tr.stats.partnerBooked || 0),
      hotelsBooked: Number(tr.stats.hotelsBooked || 0),
      bonusNightUsed: Number(tr.stats.bonusNightUsed || 0),
      bestCppX10: Number(tr.stats.bestCppX10 || 0),
      citiesVisited: tr.citiesUnlocked.length,
      schwabCashout: Number(tr.stats.schwabCashout || 0),
    };
  }

  function checkTravelMilestones(mem) {
    const tr = ensureTravel(mem);
    const metrics = getMilestoneMetrics(mem);
    const newlyUnlocked = [];
    for (const m of T.MILESTONES) {
      if (tr.milestones.includes(m.id)) continue;
      const curVal = metrics[m.metric] || 0;
      if (curVal >= m.target) {
        tr.milestones.push(m.id);
        newlyUnlocked.push(m);
      }
    }
    return newlyUnlocked;
  }

  function getTotalFlexiblePoints(mem) {
    const tr = ensureTravel(mem);
    return BANK_CUR_IDS.reduce((s, k) => s + Math.max(0, Number(tr.wallet[k] || 0)), 0);
  }

  function getTotalTravelMilesAndHotel(mem) {
    const tr = ensureTravel(mem);
    const air = AIRLINE_CUR_IDS.reduce((s, k) => s + Math.max(0, Number(tr.wallet[k] || 0)), 0);
    const htl = HOTEL_CUR_IDS.reduce((s, k) => s + Math.max(0, Number(tr.wallet[k] || 0)), 0);
    const fn = FN_CUR_IDS.reduce((s, k) => s + Math.max(0, Number(tr.wallet[k] || 0)), 0);
    return { air, htl, fn };
  }

  function getFeedersForTarget(targetCur) {
    const feeders = [];
    for (const [src, routes] of Object.entries(T.TRANSFERS)) {
      const hit = routes.find((r) => r.to === targetCur);
      if (hit) feeders.push({ from: src, route: hit });
    }
    return feeders;
  }

  window.USCCG_REDEEM = Object.freeze({
    BANK_CUR_IDS,
    HOTEL_CUR_IDS,
    FN_CUR_IDS,
    AIRLINE_CUR_IDS,
    BOOKABLE_AIRLINES,
    blankTravel,
    ensureTravel,
    parseAccountReward,
    syncWalletFromAccounts,
    getActiveTransferBonuses,
    findActiveBonus,
    checkTransferGate,
    computeTransferOutput,
    executeTransfer,
    ensureCashoutMonth,
    getCashoutInfo,
    previewCashout,
    executeCashout,
    findOrigin,
    findDestination,
    matchDestinationByText,
    addDaysIso,
    diffNightsIso,
    seasonForDate,
    calcNeededSourceAmount,
    getInstantPayOptions,
    getMaxBuyingPower,
    executeInstantFunding,
    computeFlightTimes,
    generateRouteAwards,
    generatePortalAllianceAwards,
    resolveAwardById,
    searchAwardFlights,
    searchPortalFlights,
    getFlightCalendarStrip,
    getFlightTierAvailability,
    calcFlightQuote,
    bookFlight,
    getHotelTierAvailability,
    calcHotelQuote,
    bookHotel,
    calcCollectibleResalePts,
    sellCollectible,
    getOverallAvgCpp,
    getCppRank,
    getMilestoneMetrics,
    checkTravelMilestones,
    getTotalFlexiblePoints,
    getTotalTravelMilesAndHotel,
    getFeedersForTarget,
  });
})();
