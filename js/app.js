/**
 * USCCG Bank — Envelope Gacha (v11)
 * - Complete ZH / EN bilingual UI via window.USCCG_I18N (instant live switch).
 * - Monthly turn-based cycle: Mailbox (5 Standard, once/month + 5-min cooldown),
 *   Post Office (6 Random, once/month), Daily ◆5,000.
 * - Multi-card & 10-pull result letters lock to "Back to Pre-Qual" while pending cards remain.
 * - Floating Pay Statement (-5% ~ -15% util) & Floating Recon Script (+5% ~ +20% odds).
 * - Retired partial "Reset Memory" -> replaced with Offline Encrypted/Hashed Transfer Code
 *   (takes current device offline immediately upon export) + 3-Step Factory Reset.
 * - 65 authentic 美卡论坛 / USCardForum trophies + Retention, FR 4506-C, $500 Floor, NLL & MDD eggs.
 */
(function () {
  'use strict';

  const CARDS = window.USCCG_CARDS || [];
  const BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));
  const R = window.USCCG_RULES;
  const DUMMY = window.USCCG_DUMMY || null;
  const FX = window.USCCG_FX;
  const SFX = window.USCCG_SFX || new Proxy({}, { get: () => () => {} });
  const I18N = window.USCCG_I18N;
  const XFER = window.USCCG_TRANSFER;
  const ONLINE = window.USCCG_ONLINE;
  const TRAVEL = window.USCCG_TRAVEL || null;
  const REDEEM = window.USCCG_REDEEM || null;
  const REDEEM_UI = window.USCCG_REDEEM_UI || null;
  const GUIDE = window.USCCG_GUIDE || null;
  // Freeze global modules & card catalog to deter casual DevTools console monkey-patching
  try {
    CARDS.forEach((c) => { if (c && typeof c === 'object') Object.freeze(c); });
    Object.freeze(CARDS);
    if (R) Object.freeze(R);
    if (DUMMY) Object.freeze(DUMMY);
    if (FX) Object.freeze(FX);
    if (XFER) Object.freeze(XFER);
    if (ONLINE) Object.freeze(ONLINE);
    if (TRAVEL) Object.freeze(TRAVEL);
    if (REDEEM) Object.freeze(REDEEM);
    if (GUIDE) Object.freeze(GUIDE);
  } catch (_) {}
  const t = (k, v) => I18N.t(k, v);
  const fmtOffer = (s) => I18N.formatOffer(s);

  const KEY = 'usccg_bank_gacha_v11';
  const LEGACY_KEYS = ['usccg_bank_gacha_v10', 'usccg_bank_gacha_v9'];
  const GUARD_KEY = 'usccg_bank_guard_v1';
  const OFFLINE_KEY = 'usccg_bank_offline_seal';
  const ONBOARD_KEY = 'usccg_bank_onboarded_v1';

  const TIERS = ['UR', 'SSR', 'SR', 'R', 'N'];
  const TIER_GLOW = { UR: '#EC4899', SSR: '#F0C75E', SR: '#A78BFA', R: '#5B9BFF', N: '#C4C9D4' };
  const TIER_RANK = { UR: 5, SSR: 4, SR: 3, R: 2, N: 1 };
  const CARD_REP_BASE = { N: 130, R: 230, SR: 400, SSR: 700, UR: 1200 };
  const BONUS_TIER_MULT = { N: 0.45, R: 1.00, SR: 1.35, SSR: 1.85, UR: 2.60 };
  const SELL_PRICE = { N: 60, R: 120, SR: 220, SSR: 420, UR: 750 };
  const HOLD_YIELD = { N: 10, R: 16, SR: 28, SSR: 45, UR: 75 };
  const MONTHLY_CLOSE_CAP = 2;
  const PORTFOLIO_DIV_CAP = 1800;
  const REFER_BONUS = { N: 250, R: 400, SR: 600, SSR: 900, UR: 1300 };
  const BASE_W = { N: 44, R: 37, SR: 13, SSR: 5.2, UR: 0.8 };
  const PITY_W = { SR: 83, SSR: 15.5, UR: 1.5 };

  const MAIL_MS = 0;
  const POST_MS = 0;
  const MAIL_QTY = 6;
  const POST_QTY = 6;
  const QUARTER_QTY = 8;
  const WAIT_MS = 5 * 60 * 1000;
  const DAILY_PTS = 5000;
  const NEW_CARD_BONUS = 100;
  const MAILBOX_CAP = 30;
  const REFER_MONTH_CAP = 5;
  const BUILDER_SCORE_THRESHOLD = 670;
  const SPEED_KEY = 'usccg_bank_speed';
  const SPEED_SCALE = { slow: 1.5, normal: 1.0, fast: 0.45, none: 0 };

  let animSpeed = 'normal';
  let syncEnvTiltLoop = () => {};
  try {
    const savedSpd = localStorage.getItem(SPEED_KEY);
    if (savedSpd && SPEED_SCALE[savedSpd] !== undefined) animSpeed = savedSpd;
  } catch (_) {}
  function applyAnimSpeed(spd) {
    animSpeed = SPEED_SCALE[spd] !== undefined ? spd : 'normal';
    try { localStorage.setItem(SPEED_KEY, animSpeed); } catch (_) {}
    document.documentElement.dataset.speed = animSpeed;
    syncEnvTiltLoop();
  }
  applyAnimSpeed(animSpeed);
  const ms = (base) => {
    const k = SPEED_SCALE[animSpeed] ?? 1;
    return k === 0 ? 0 : Math.max(16, Math.round(base * k));
  };

  const RANDOM_BANKS = [
    'Chase', 'AmEx', 'Citi', 'BoA', 'Capital One', 'US Bank', 'Wells Fargo',
    'Barclays', 'Cardless', 'Synchrony', 'FNBO', 'HSBC',
  ];
  const LOUNGE_MAX_PTS = 900;
  const LOUNGE_MAX_SCORE = 10;
  const LOUNGE_MAX_TOTAL_SCORE = 60;

  const POST_POOL = [
    { type: 'standard', weight: 46.5, rarity: 'common' },
    { type: 'bank',     weight: 14.0, rarity: 'rare' },
    { type: 'hotel',    weight: 12.0, rarity: 'rare' },
    { type: 'airline',  weight: 12.0, rarity: 'rare' },
    { type: 'business', weight: 8.0,  rarity: 'rare' },
    { type: 'archive',  weight: 3.5,  rarity: 'epic' },
    { type: 'premium',  weight: 2.0,  rarity: 'epic' },
    { type: 'nll',      weight: 1.5,  rarity: 'epic' },
    { type: 'legend',   weight: 0.5,  rarity: 'legend' },
  ];

  // Every 3 months (per banking quarter): 8 varied specialty envelopes with boosted Epic/Legend odds!
  const QUARTER_POOL = [
    { type: 'standard', weight: 14, rarity: 'common' },
    { type: 'bank',     weight: 18, rarity: 'rare' },
    { type: 'hotel',    weight: 15, rarity: 'rare' },
    { type: 'airline',  weight: 15, rarity: 'rare' },
    { type: 'business', weight: 14, rarity: 'rare' },
    { type: 'archive',  weight: 9,  rarity: 'epic' },
    { type: 'premium',  weight: 7,  rarity: 'epic' },
    { type: 'nll',      weight: 4,  rarity: 'epic' },
    { type: 'legend',   weight: 4,  rarity: 'legend' },
  ];

  const defaultAdminCfg = () => ({
    infPoints: false,
    freezeScore: false,
    frozenScore: 850,
    ignoreRules: false,
    noCooldown: false,
    customRates: false,
    rates: { UR: 20, SSR: 30, SR: 30, R: 15, N: 5 },
  });

  const ENV_TYPES = {
    refer:    { count: 1, price: 0,    allowTen: false, shopHidden: true, theme: 't-refer',    icon: '🎁', weights: BASE_W, pool: () => true },
    standard: { count: 1, price: 680,  allowTen: true,  theme: '',           icon: '✉️', weights: BASE_W, pool: () => true },
    bank:     { count: 3, price: 2500, allowTen: false, theme: 't-bank',     icon: '🏦', weights: BASE_W, randomBank: true, pool: () => true },
    hotel:    { count: 1, price: 1150, allowTen: false, theme: 't-hotel',    icon: '🏨', weights: BASE_W, pool: (c) => c.cats.includes('hotel') },
    airline:  { count: 1, price: 1150, allowTen: false, theme: 't-airline',  icon: '✈️', weights: BASE_W, pool: (c) => c.cats.includes('airline') },
    business: { count: 2, price: 1980, allowTen: false, theme: 't-business', icon: '💼', weights: BASE_W, pool: (c) => c.segment === 'business' },
    archive:  { count: 1, price: 2180, allowTen: false, theme: 't-archive',  icon: '📜', weights: { N: 32, R: 39, SR: 19, SSR: 8.5, UR: 1.5 }, pool: (c) => c.status !== 'active' },
    premium:  { count: 1, price: 3600, allowTen: false, theme: 't-premium',  icon: '🖤', weights: { SR: 79, SSR: 18.5, UR: 2.5 }, pool: () => true },
    nll:      { count: 1, price: 0,    allowTen: false, shopHidden: true, theme: 't-nll',     icon: '🏄', weights: { R: 12, SR: 56, SSR: 27, UR: 5 }, pool: (c) => c.issuer === 'AmEx' && c.status === 'active' && c.id !== 'american-express-centurion-card' },
    jubilee:  { count: 2, price: 0,    allowTen: false, shopHidden: true, theme: 't-jubilee', icon: '🔖', weights: { SR: 66, SSR: 30, UR: 4 }, pool: () => true },
    legend:   { count: 1, price: 9200, allowTen: false, theme: 't-legend',   icon: '🌈', weights: { SSR: 92, UR: 8 }, pool: () => true },
  };
  const LEGACY_ENV_ORDER = ['refer', 'standard', 'bank', 'hotel', 'airline', 'business', 'archive', 'premium', 'legend'];
  const V4_ENV_ORDER = ['refer', 'jubilee', 'standard', 'bank', 'hotel', 'airline', 'business', 'archive', 'premium', 'legend'];
  const TYPE_ORDER = ['refer', 'nll', 'jubilee', 'standard', 'bank', 'hotel', 'airline', 'business', 'archive', 'premium', 'legend'];
  const SHOP_ORDER = TYPE_ORDER.filter((k) => !ENV_TYPES[k].shopHidden);
  const envName = (k) => t(`env_${k}_name`);
  const envTitle = (k) => t(`env_${k}_title`);
  const envDesc = (k) => t(`env_${k}_desc`);

  const ISSUER_THEME = {
    Chase: 't-chase', AmEx: 't-amex', Citi: 't-citi', BoA: 't-boa',
    'Capital One': 't-c1', 'Wells Fargo': 't-wf', 'US Bank': 't-usbank',
    Barclays: 't-barclays', Cardless: 't-cardless', Synchrony: 't-sync',
    Discover: 't-discover', HSBC: 't-hsbc', Bilt: 't-bilt', FNBO: 't-fnbo',
  };

  const ITEMS = {
    payoff:      { icon: '🧾', price: 1950, svg: 'M7 3.5h10v17l-2.5-1.5L12 20.5l-2.5-1.5L7 20.5zM9.5 10l2 2 3.5-3.5M9.5 15.5h5' },
    cli:         { icon: '📈', price: 3250, svg: 'M4 18l5-5 3.5 3.5L20 8.5M14.5 8.5H20V14' },
    timeMachine: { icon: '⏳', price: 3000, svg: 'M7 3.5h10M7 20.5h10M8 3.5c0 4 8 5 8 8.5s-8 4.5-8 8.5M16 3.5c0 4-8 5-8 8.5s8 4.5 8 8.5' },
    reconBoost:  { icon: '📞', price: 2650, svg: 'M6.5 4h3l1.5 4-2 1.5a10 10 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15.5 15.5 0 0 1 4.5 6a2 2 0 0 1 2-2Z' },
  };

  const BY_TIER = {};
  for (const c of CARDS) (BY_TIER[c.rep] = BY_TIER[c.rep] || []).push(c);

  /* ---------------- Memory ---------------- */
  const blankStats = () => ({
    opened: 0, declined: 0, burned: 0, reconWins: 0, reconDoubleHP: 0, reconCounterAccept: 0,
    beyond: 0, popup: 0, sold: 0, clawbacks: 0, xfers: 0,
    citiBlocked: 0, boaBlocked: 0, barclaysBlocked: 0, c1Blocked: 0, wfBlocked: 0, usbBlocked: 0, chase524Blocked: 0,
    legendOpened: 0, maxChase524: 0, maxAmexSlots: 0, maxAmexChargeSlots: 0, totalBonus: 0, approvedTotal: 0,
    mailClaims: 0, packsOpened: 0, tenPulls: 0, maxScore: 0, minScore: 900,
    monthsPassed: 0, highUtilSaves: 0, refersUsed: 0,
    floorLimits: 0, nllWins: 0, nllBypassed: 0, nllEnvsFound: 0, familyBlocked: 0, mddWins: 0, blackStarWins: 0, retentionWins: 0, frSurvived: 0, shutdowns: 0,
    retGanks: 0, citiIt: 0, pujCancels: 0, loungeGames: 0, builderGrads: 0, sockSwipes: 0, inactCloses: 0,
    amexSoftPulls: 0, c1TriplePulls: 0, productChanges: 0, ritzPc: 0, q5Payouts: 0,
    dummySeen: 0, dummyShredded: 0, dummyKept: 0,
  });
  const blank = () => ({
    saveId: ONLINE ? ONLINE.newSaveId() : ('s_' + Math.random().toString(36).slice(2) + Date.now().toString(36)),
    points: 2000,
    envelopes: { standard: 5, bank: 1 },
    timedOffers: [],
    referInbox: [],
    redeemedRefs: [],
    redeemedAcks: [],
    myReferCodes: {},
    myInviteCode: null,
    invitedByCode: null,
    inviteUrActivated: false,
    inviteStats: null,
    referMonth: null, referMonthCount: 0,
    items: { reconBoost: 0 },
    accounts: [], inquiries: [],
    simDate: '2025-01-01', lastAppDate: '2025-01-01', baseOpen: '2025-01-01',
    monthlyUtil: 0.12, monthPayoffDrop: 0, monthUtilPenalty: 0, baseLimitBoost: 0,
    mailClaimedMonth: null, postClaimedMonth: null, quarterClaimed: null,
    mailNext: 0, postNext: 0, lastFrMonth: null,
    openedMonth: null, openedCountMonth: null, openedThisMonth: 0,
    appsMonth: null, appsThisMonth: 0,
    closesMonth: null, closesThisMonth: 0,
    monthStartedAt: 0, monthBaseDenom: null, monthBaseMonth: null,
    restUntil: 0, restDuration: WAIT_MS, pendingMonthAdvance: false,
    loungeMonth: null, loungePts: 0, loungeScore: 0, loungeTotalScore: 0, loungeBest: {},
    issuerGreed: {}, issuerFreeze: {},
    creditBuilder: null, builderScoreBonus: 0, builderCoolUntil: null, builderHpForgiven: 0,
    redeemedPromos: [], autoGiftStep50: 0, autoGiftStep100: 0, cheatLuckLeft: 0, cheatDebtLeft: 0,
    adminMode: false, adminCfg: null,
    travel: REDEEM ? REDEEM.blankTravel() : null,
    logs: [],
    seen: [], everOwned: [], recent: [], trophies: [],
    stats: blankStats(),
    waitNext: 0, lastPostDrop: [], lastPostDropMonth: null, lastQuarterDrop: [], lastQuarterDropQ: null,
    dailyLast: null, dailyNextAt: 0,
  });

  // Synchronous tamper-evident integrity seal over economic, cooldown, promo, travel & sandbox fields.
  // Backward-compatible: v2, v3, v4 & v5 saves verify cleanly and auto-upgrade to v6 on next save.
  function computeSaveSig(st, ver = 'v6') {
    if (!st || typeof st !== 'object') return '';
    const envKeys = (ver === 'v2' || ver === 'v3') ? LEGACY_ENV_ORDER : ver === 'v4' ? V4_ENV_ORDER : TYPE_ORDER;
    const envPart = envKeys.map((k) => `${k}:${Number(st.envelopes?.[k] || 0)}`).join(',');
    const acctPart = Array.isArray(st.accounts)
      ? st.accounts.map((a) => `${a.cardId || ''}:${a.bonusTier || ''}:${Number(a.bonusVal || 0)}:${a.closedDate ? 1 : 0}`).join('|')
      : '';
    const fields = [
      ver === 'v2' ? 'USCCG_SEAL_V2' : ver === 'v3' ? 'USCCG_SEAL_V3' : ver === 'v4' ? 'USCCG_SEAL_V4' : ver === 'v5' ? 'USCCG_SEAL_V5' : 'USCCG_SEAL_V6',
      String(st.saveId || ''),
      Math.round(Number(st.points || 0)),
      String(st.simDate || ''),
      String(st.dailyLast || ''),
      Math.round(Number(st.dailyNextAt || 0)),
      String(st.mailClaimedMonth || ''),
      Math.round(Number(st.mailNext || 0)),
      Math.round(Number(st.postNext || 0)),
      Math.round(Number(st.monthStartedAt || 0)),
      Math.round(Number(st.monthBaseDenom || 0)),
      Math.round(Number(st.loungePts || 0)),
      Math.round(Number(st.loungeScore || 0)),
      Math.round(Number(st.loungeTotalScore || 0)),
      Math.round(Number(st.items?.reconBoost || 0)),
      Array.isArray(st.trophies) ? st.trophies.length : 0,
      Math.round(Number(st.stats?.opened || 0)),
      Math.round(Number(st.stats?.approvedTotal || 0)),
      Math.round(Number(st.stats?.mailClaims || 0)),
      envPart,
      acctPart,
    ];
    if (ver !== 'v2') {
      fields.push(
        String(st.postClaimedMonth || ''),
        String(st.quarterClaimed || ''),
        (Array.isArray(st.redeemedPromos) ? [...st.redeemedPromos].sort().join(',') : ''),
        Math.round(Number(st.cheatLuckLeft || 0)),
        Math.round(Number(st.cheatDebtLeft || 0)),
        st.adminMode ? '1' : '0'
      );
    }
    if (ver === 'v4' || ver === 'v5' || ver === 'v6') {
      fields.push(
        Math.round(Number(st.autoGiftStep50 || 0)),
        Math.round(Number(st.autoGiftStep100 || 0))
      );
    }
    if (ver === 'v6') {
      const tw = st.travel?.wallet && typeof st.travel.wallet === 'object' ? st.travel.wallet : {};
      const walletPart = Object.keys(tw).sort().map((k) => `${k}:${Math.round(Number(tw[k] || 0))}`).join(',');
      fields.push(
        walletPart,
        Math.round(Number(st.travel?.cashoutMonthPts || 0)),
        Array.isArray(st.travel?.collectibles) ? st.travel.collectibles.length : 0,
        Array.isArray(st.travel?.milestones) ? st.travel.milestones.length : 0
      );
    }
    const payload = fields.join('#');
    let h1 = 0x811c9dc5 >>> 0;
    let h2 = 0x9e3779b9 >>> 0;
    for (let i = 0; i < payload.length; i++) {
      const ch = payload.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + ((i * 31) & 0xff));
      h2 = Math.imul(h2 ^ (h2 >>> 13), 0x85ebca6b) >>> 0;
    }
    h1 = (h1 ^ (h2 >>> 7)) >>> 0;
    h2 = (h2 ^ (h1 >>> 11)) >>> 0;
    const prefix = ver === 'v2' ? 'v2' : ver === 'v3' ? 'v3' : ver === 'v4' ? 'v4' : ver === 'v5' ? 'v5' : 'v6';
    return `${prefix}:` + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  function encodeGuard(obj) {
    try {
      const jsonStr = JSON.stringify(obj);
      const mask = 0x5a;
      let out = '';
      for (let i = 0; i < jsonStr.length; i++) {
        out += String.fromCharCode(jsonStr.charCodeAt(i) ^ ((mask + i * 7) & 0xff));
      }
      return btoa(unescape(encodeURIComponent(out)));
    } catch (_) { return ''; }
  }
  function decodeGuard(str) {
    try {
      if (!str) return null;
      const raw = decodeURIComponent(escape(atob(str)));
      const mask = 0x5a;
      let out = '';
      for (let i = 0; i < raw.length; i++) {
        out += String.fromCharCode(raw.charCodeAt(i) ^ ((mask + i * 7) & 0xff));
      }
      const parsed = JSON.parse(out);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) { return null; }
  }
  function writeGuardShadow(st, sig) {
    const snap = {
      saveId: st.saveId,
      sig,
      points: Number(st.points || 0),
      envelopes: { ...st.envelopes },
      mailClaimedMonth: st.mailClaimedMonth || null,
      postClaimedMonth: st.postClaimedMonth || null,
      quarterClaimed: st.quarterClaimed || null,
      mailNext: Number(st.mailNext || 0),
      postNext: Number(st.postNext || 0),
      monthStartedAt: Number(st.monthStartedAt || 0),
      monthBaseDenom: Number(st.monthBaseDenom || 0),
      monthBaseMonth: st.monthBaseMonth || null,
      dailyLast: st.dailyLast || null,
      dailyNextAt: Number(st.dailyNextAt || 0),
      loungePts: Number(st.loungePts || 0),
      loungeScore: Number(st.loungeScore || 0),
      loungeTotalScore: Number(st.loungeTotalScore || 0),
      items: { ...st.items },
      redeemedPromos: Array.isArray(st.redeemedPromos) ? [...st.redeemedPromos] : [],
      autoGiftStep50: Number(st.autoGiftStep50 || 0),
      autoGiftStep100: Number(st.autoGiftStep100 || 0),
      cheatLuckLeft: Number(st.cheatLuckLeft || 0),
      cheatDebtLeft: Number(st.cheatDebtLeft || 0),
      adminMode: Boolean(st.adminMode),
      travelWallet: st.travel?.wallet ? { ...st.travel.wallet } : {},
      cashoutMonthPts: Number(st.travel?.cashoutMonthPts || 0),
    };
    const enc = encodeGuard(snap);
    if (!enc) return;
    try { sessionStorage.setItem(GUARD_KEY, enc); } catch (_) {}
    try { localStorage.setItem(GUARD_KEY, enc); } catch (_) {}
  }
  function readGuardShadow(saveId) {
    for (const store of [typeof sessionStorage !== 'undefined' ? sessionStorage : null, typeof localStorage !== 'undefined' ? localStorage : null]) {
      if (!store) continue;
      try {
        const g = decodeGuard(store.getItem(GUARD_KEY));
        if (g && g.saveId === saveId) return g;
      } catch (_) {}
    }
    return null;
  }

  let pendingTamperAlert = false;

  function load() {
    try {
      let rawStr = localStorage.getItem(KEY);
      if (!rawStr) {
        for (const lk of LEGACY_KEYS) { rawStr = localStorage.getItem(lk); if (rawStr) break; }
      }
      if (!rawStr) return blank();
      const raw = JSON.parse(rawStr);
      if (!raw) return blank();
      const b = blank();
      const simDate = raw.simDate || raw.lastAppDate || '2025-01-01';
      const VALID_TIERS_LOAD = new Set(['N', 'R', 'SR', 'SSR', 'UR']);
      const syncedAccounts = Array.isArray(raw.accounts) ? raw.accounts.filter((a) => a && typeof a === 'object').map((a) => {
        const latest = BY_ID[a.cardId];
        const safeRep = latest ? latest.rep : (VALID_TIERS_LOAD.has(a.rep) ? a.rep : 'R');
        const safeMissed = Math.max(0, Math.min(20, Math.round(Number(a.missedUseReminders || 0))));
        return latest
          ? { ...a, rep: safeRep, img: latest.img || a.img, missedUseReminders: safeMissed }
          : { ...a, rep: safeRep, missedUseReminders: safeMissed };
      }) : [];
      const loaded = {
        ...b,
        ...raw,
        accounts: syncedAccounts,
        saveId: raw.saveId || b.saveId,
        simDate,
        lastAppDate: raw.lastAppDate && raw.lastAppDate > simDate ? raw.lastAppDate : simDate,
        baseOpen: raw.baseOpen || '2025-01-01',
        monthlyUtil: typeof raw.monthlyUtil === 'number' ? raw.monthlyUtil : 0.12,
        monthPayoffDrop: Number(raw.monthPayoffDrop || (raw.monthPaid ? 0.15 : 0)),
        monthUtilPenalty: Number(raw.monthUtilPenalty || 0),
        baseLimitBoost: Number(raw.baseLimitBoost || 0),
        mailClaimedMonth: raw.mailClaimedMonth || null,
        postClaimedMonth: raw.postClaimedMonth || null,
        quarterClaimed: raw.quarterClaimed || null,
        mailNext: Number(raw.mailNext || 0),
        postNext: Number(raw.postNext || 0),
        lastFrMonth: raw.lastFrMonth || null,
        openedMonth: raw.openedMonth || null,
        openedCountMonth: raw.openedCountMonth || null,
        openedThisMonth: Number(raw.openedThisMonth || 0),
        appsMonth: raw.appsMonth || null,
        appsThisMonth: Number(raw.appsThisMonth || 0),
        closesMonth: raw.closesMonth || null,
        closesThisMonth: Number(raw.closesThisMonth || 0),
        monthStartedAt: Number(raw.monthStartedAt || 0),
        monthBaseDenom: typeof raw.monthBaseDenom === 'number' && Number.isFinite(raw.monthBaseDenom) ? Math.max(0, raw.monthBaseDenom) : null,
        monthBaseMonth: raw.monthBaseMonth || null,
        restUntil: 0,
        restDuration: WAIT_MS,
        pendingMonthAdvance: false,
        loungeMonth: raw.loungeMonth || null,
        loungePts: Number(raw.loungePts || 0),
        loungeScore: Number(raw.loungeScore || 0),
        loungeTotalScore: Number(raw.loungeTotalScore || 0),
        loungeBest: raw.loungeBest && typeof raw.loungeBest === 'object' ? raw.loungeBest : {},
        issuerGreed: raw.issuerGreed && typeof raw.issuerGreed === 'object' ? raw.issuerGreed : {},
        issuerFreeze: raw.issuerFreeze && typeof raw.issuerFreeze === 'object' ? raw.issuerFreeze : {},
        timedOffers: Array.isArray(raw.timedOffers) ? raw.timedOffers : [],
        creditBuilder: XFER?.sanitizeBuilder ? XFER.sanitizeBuilder(raw.creditBuilder) : (raw.creditBuilder && typeof raw.creditBuilder === 'object' ? raw.creditBuilder : null),
        builderScoreBonus: Number(raw.builderScoreBonus || 0),
        builderCoolUntil: raw.builderCoolUntil || null,
        builderHpForgiven: Number(raw.builderHpForgiven || 0),
        travel: XFER?.sanitizeTravel && raw.travel ? XFER.sanitizeTravel(raw.travel) : (REDEEM ? REDEEM.blankTravel() : null),
        logs: XFER?.sanitizeLogs ? XFER.sanitizeLogs(raw.logs) : (Array.isArray(raw.logs) ? raw.logs : []),
        envelopes: { ...b.envelopes, ...raw.envelopes },
        referInbox: Array.isArray(raw.referInbox) ? raw.referInbox : [],
        redeemedRefs: Array.isArray(raw.redeemedRefs) ? raw.redeemedRefs : [],
        redeemedAcks: Array.isArray(raw.redeemedAcks) ? raw.redeemedAcks : [],
        myReferCodes: raw.myReferCodes && typeof raw.myReferCodes === 'object' ? raw.myReferCodes : {},
        myInviteCode: typeof raw.myInviteCode === 'string' ? raw.myInviteCode : null,
        invitedByCode: typeof raw.invitedByCode === 'string' ? raw.invitedByCode : null,
        inviteUrActivated: Boolean(raw.inviteUrActivated),
        inviteStats: raw.inviteStats && typeof raw.inviteStats === 'object' ? raw.inviteStats : null,
        referMonth: raw.referMonth || null,
        referMonthCount: Number(raw.referMonthCount || 0),
        items: { ...b.items, ...raw.items },
        stats: { ...b.stats, ...raw.stats },
        waitNext: Number(raw.waitNext || 0),
        lastPostDrop: Array.isArray(raw.lastPostDrop) ? raw.lastPostDrop : [],
        lastPostDropMonth: raw.lastPostDropMonth || null,
        lastQuarterDrop: Array.isArray(raw.lastQuarterDrop) ? raw.lastQuarterDrop : [],
        lastQuarterDropQ: raw.lastQuarterDropQ || null,
        dailyNextAt: Number(raw.dailyNextAt || 0),
        redeemedPromos: Array.isArray(raw.redeemedPromos) ? raw.redeemedPromos.map((x) => String(x || '').toUpperCase()).filter(Boolean) : [],
        autoGiftStep50: Math.max(0, Math.floor(Number(raw.autoGiftStep50 || 0))),
        autoGiftStep100: Math.max(0, Math.floor(Number(raw.autoGiftStep100 || 0))),
        cheatLuckLeft: Math.max(0, Math.round(Number(raw.cheatLuckLeft || 0))),
        cheatDebtLeft: Math.max(0, Math.round(Number(raw.cheatDebtLeft || 0))),
        adminMode: Boolean(raw.adminMode),
        adminCfg: raw.adminMode ? {
          ...defaultAdminCfg(),
          ...(raw.adminCfg && typeof raw.adminCfg === 'object' ? raw.adminCfg : {}),
          frozenScore: clamp(Math.round(Number(raw.adminCfg?.frozenScore ?? 850) || 850), 300, 850),
          rates: {
            ...defaultAdminCfg().rates,
            ...(raw.adminCfg?.rates && typeof raw.adminCfg.rates === 'object' ? raw.adminCfg.rates : {}),
          },
        } : null,
      };

      // Seamless migration for legacy v37 saves that were mid-rest or lacked monthStartedAt
      const loadedYm = String(loaded.simDate || '2025-01-01').slice(0, 7);
      const regCountLoad = TYPE_ORDER.filter((k) => k !== 'refer').reduce((s, k) => s + Number(loaded.envelopes?.[k] || 0), 0);
      if (loaded.monthBaseDenom == null || loaded.monthBaseMonth !== loadedYm) {
        loaded.monthBaseMonth = loadedYm;
        loaded.monthBaseDenom = Math.max(0, regCountLoad + (loaded.mailClaimedMonth === loadedYm ? 0 : MAIL_QTY));
      }
      if (!loaded.monthStartedAt) {
        if (raw.pendingMonthAdvance && Number(raw.restUntil || 0) > Date.now()) {
          const left = Math.min(WAIT_MS, Number(raw.restUntil) - Date.now());
          loaded.monthStartedAt = Date.now() - Math.max(0, WAIT_MS - left);
        } else {
          loaded.monthStartedAt = Date.now();
        }
      }

      // Verify integrity seal for v2..v6 signed saves (older seals upgrade cleanly to v6 on next save).
      // Also blocks both "edit points + delete guard shadow" AND "strip _sig from signed save"!
      const hasValidSigFmt = typeof raw._sig === 'string' && /^v[23456]:/.test(raw._sig) && raw._sig.length === 19;
      const existingGuard = readGuardShadow(loaded.saveId);
      const sigStripped = !hasValidSigFmt && Boolean(existingGuard);
      const sigMismatch = hasValidSigFmt && raw._sig !== computeSaveSig(loaded, raw._sig.slice(0, 2));
      if (sigStripped || sigMismatch) {
        pendingTamperAlert = true;
        const guard = existingGuard;
        if (guard) {
          loaded.points = guard.points;
          loaded.envelopes = { ...b.envelopes, ...guard.envelopes };
          loaded.mailClaimedMonth = guard.mailClaimedMonth;
          if (guard.postClaimedMonth !== undefined) loaded.postClaimedMonth = guard.postClaimedMonth;
          if (guard.quarterClaimed !== undefined) loaded.quarterClaimed = guard.quarterClaimed;
          loaded.mailNext = guard.mailNext;
          loaded.postNext = guard.postNext;
          if (guard.monthStartedAt) loaded.monthStartedAt = guard.monthStartedAt;
          if (guard.monthBaseDenom != null) loaded.monthBaseDenom = guard.monthBaseDenom;
          if (guard.monthBaseMonth) loaded.monthBaseMonth = guard.monthBaseMonth;
          loaded.dailyLast = guard.dailyLast;
          loaded.dailyNextAt = guard.dailyNextAt;
          loaded.loungePts = guard.loungePts;
          loaded.loungeScore = guard.loungeScore;
          loaded.loungeTotalScore = guard.loungeTotalScore;
          loaded.items = { ...b.items, ...guard.items };
          if (Array.isArray(guard.redeemedPromos)) loaded.redeemedPromos = guard.redeemedPromos;
          if (guard.autoGiftStep50 !== undefined) loaded.autoGiftStep50 = Number(guard.autoGiftStep50 || 0);
          if (guard.autoGiftStep100 !== undefined) loaded.autoGiftStep100 = Number(guard.autoGiftStep100 || 0);
          if (guard.cheatLuckLeft !== undefined) loaded.cheatLuckLeft = guard.cheatLuckLeft;
          if (guard.cheatDebtLeft !== undefined) loaded.cheatDebtLeft = guard.cheatDebtLeft;
          if (guard.adminMode !== undefined) loaded.adminMode = Boolean(guard.adminMode);
          if (guard.travelWallet && loaded.travel) loaded.travel.wallet = { ...guard.travelWallet };
          if (guard.cashoutMonthPts !== undefined && loaded.travel) loaded.travel.cashoutMonthPts = Number(guard.cashoutMonthPts || 0);
        } else {
          // Attacker tampered with signed save AND deliberately deleted shadow guard -> neutralize inflated economy!
          loaded.points = Math.min(Number(loaded.points || 0), 2000);
          loaded.envelopes = { standard: 0, bank: 0 };
          loaded.items = { reconBoost: 0 };
          loaded.adminMode = false;
          loaded.adminCfg = null;
          if (REDEEM) loaded.travel = REDEEM.blankTravel();
        }
      }
      if (REDEEM) REDEEM.syncWalletFromAccounts(loaded, BY_ID, R.diffDays);
      return loaded;
    } catch (_) { return blank(); }
  }
  let guideSyncQueued = false;
  function scheduleGuideSync() {
    if (guideSyncQueued || !GUIDE) return;
    guideSyncQueued = true;
    queueMicrotask(() => {
      guideSyncQueued = false;
      if (typeof route !== 'undefined' && route === 'home') GUIDE.renderCompass?.();
      GUIDE.syncCoach?.(false);
    });
  }
  function save() {
    try {
      const sig = computeSaveSig(mem, 'v6');
      mem._sig = sig;
      localStorage.setItem(KEY, JSON.stringify(mem));
      writeGuardShadow(mem, sig);
    } catch (_) {}
    scheduleGuideSync();
  }
  let mem = load();

  /* ---------------- Helpers ---------------- */
  const $ = (id) => document.getElementById(id);
  const wait = (dur) => {
    const d = ms(dur);
    return d <= 0 ? Promise.resolve() : new Promise((r) => setTimeout(r, d));
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fmt = (n) => Number(n || 0).toLocaleString('en-US');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const curMonth = () => String(mem.simDate || '2025-01-01').slice(0, 7);
  function curQuarter(ymStr) {
    const ym = String(ymStr || curMonth() || '2025-01');
    const [y, m] = ym.split('-').map(Number);
    const q = Math.floor((Math.max(1, m || 1) - 1) / 3) + 1;
    return `${y || 2025}-Q${q}`;
  }
  function nextQuarterInfo(ymStr) {
    const ym = String(ymStr || curMonth() || '2025-01');
    const [y, m] = ym.split('-').map(Number);
    const yr = y || 2025, mo = Math.max(1, m || 1);
    const q = Math.floor((mo - 1) / 3) + 1;
    const nextStart = q * 3 + 1;
    const ny = nextStart > 12 ? yr + 1 : yr;
    const nm = nextStart > 12 ? 1 : nextStart;
    return {
      nextQ: `${ny}-Q${q === 4 ? 1 : q + 1}`,
      nextYm: `${ny}-${String(nm).padStart(2, '0')}`,
      monthsLeft: (ny - yr) * 12 + (nm - mo),
    };
  }
  const isAdminOn = (k) => Boolean(mem.adminMode && mem.adminCfg && mem.adminCfg[k]);
  const hasPoints = (cost) => isAdminOn('infPoints') || mem.points >= cost;
  const spendPoints = (cost) => { if (!isAdminOn('infPoints')) mem.points = Math.max(0, mem.points - cost); };
  const envCount = (k) => (k === 'refer' ? (mem.referInbox || []).length : (mem.envelopes[k] || 0));
  const regularEnvelopeCount = () => TYPE_ORDER.filter((k) => k !== 'refer').reduce((s, k) => s + envCount(k), 0);
  const totalEnvelopes = () => TYPE_ORDER.reduce((s, k) => s + envCount(k), 0);
  const openAccounts = () => mem.accounts.filter((a) => !a.closedDate);
  // Real-world AmEx rule: existing open AmEx cardholders get Soft Pulls (0 HP) on subsequent AmEx apps & Recon!
  const isAmexSoftPull = (card) => Boolean(card && card.issuer === 'AmEx' && openAccounts().some((a) => a.issuer === 'AmEx'));

  // Authentic USCreditCardGuide Product Change families ONLY (held >= 12m, 0 HP, 0 5/24 impact).
  // No arbitrary cross-family PCs: e.g. Chase Hyatt/Co-brands cannot PC to Freedom, Ink Premier cannot PC, Schwab Plat cannot PC!
  const PC_FAMILIES = [
    // Chase Personal
    ['chase-sapphire-reserve', 'chase-sapphire-preferred', 'chase-sapphire', 'chase-freedom-flex', 'chase-freedom-unlimited', 'chase-freedom'],
    ['chase-marriott-premier-plus', 'chase-marriott-bonvoy-bountiful', 'chase-marriott-bonvoy-bold', 'chase-ritz-carlton'],
    ['chase-united-gateway', 'chase-united-mileageplus-explorer', 'chase-ua-quest', 'united-mileageplus-club'],
    ['chase-southwest-plus', 'chase-southwest-premier', 'chase-southwest-priority'],
    ['chase-ihg-traveler', 'chase-ihg-premier'],
    ['chase-disney-rewards', 'chase-disney-premier', 'chase-disney-inspire'],
    // Chase Business (Ink Premier excluded per real Chase rules!)
    ['chase-ink-cash', 'chase-ink-unlimited', 'chase-ink-preferred'],
    ['chase-southwest-premier-business', 'chase-southwest-performance-business'],
    // AmEx Personal (Vanilla Charge only — Schwab/MS/GS cannot PC!)
    ['amex-green', 'amex-premier-rewards-gold', 'amex-platinum'],
    ['amex-hilton', 'amex-hilton-surpass', 'amex-hilton-aspire'],
    ['amex-blue-delta-skymiles', 'amex-gold-delta-skymiles', 'amex-platinum-delta-skymiles', 'amex-delta-reserve'],
    ['amex-starwood-preferred-guest-spg', 'amex-marriott-bonvoy-bevy', 'amex-spg-luxury'],
    ['blue-cash-everyday', 'blue-cash-preferred'],
    ['amex-everyday', 'amex-everyday-preferred'],
    // AmEx Business
    ['amex-business-green-rewards', 'amex-business-gold-rewards', 'amex-business-platinum'],
    ['amex-gold-delta-skymiles-business', 'amex-platinum-delta-skymiles-business', 'amex-delta-reserve-business'],
    // Citi Personal
    ['citi-double-cash', 'citi-custom-cash', 'citi-thankyou-premier', 'citi-strata', 'citi-strata-elite', 'citi-rewards-plus'],
    ['citi-aadvantage-mileup', 'citi-aadvantage-platinum-select', 'citi-aadvantage-executive', 'citi-aadvantage-globe'],
    // BoA Personal
    ['boa-cash-rewards', 'boa-unlimited-cash-rewards', 'boa-travel-rewards', 'boa-premium-rewards', 'boa-premium-rewards-elite'],
    ['boa-alaska-atmos-ascent', 'boa-alaska-atmos-summit'],
    // Capital One / Wells Fargo / US Bank / Discover Personal
    ['capital-one-quicksilver', 'capital-one-savorone', 'capital-one-savor', 'capital-one-ventureone', 'capital-one-venture', 'capital-one-venture-x'],
    ['wells-fargo-active-cash', 'wells-fargo-autograph', 'wells-fargo-autograph-journey', 'wells-fargo-reflect'],
    ['us-bank-altitude-go', 'us-bank-altitude-connect', 'us-bank-cash-plus', 'us-bank-shopper-cash-rewards'],
    ['discover-it', 'discover-it-miles'],
  ];

  // Directional USCCG PC paths (e.g. legacy/starter cards into active family, Citi AA -> DC/CC, UAR downgrade)
  const PC_DIRECTIONAL = [
    {
      from: ['chase-slate', 'chase-slate-edge', 'chase-freedom-rise', 'chase-freedom-student'],
      to: ['chase-freedom-flex', 'chase-freedom-unlimited', 'chase-freedom', 'chase-sapphire-preferred', 'chase-sapphire-reserve'],
    },
    { from: ['chase-marriott'], to: ['chase-marriott-premier-plus', 'chase-marriott-bonvoy-bountiful', 'chase-marriott-bonvoy-bold', 'chase-ritz-carlton'] },
    { from: ['chase-ihg'], to: ['chase-ihg-traveler', 'chase-ihg-premier'] },
    { from: ['chase-ink-plus'], to: ['chase-ink-cash', 'chase-ink-unlimited', 'chase-ink-preferred'] },
    { from: ['chase-united-mileageplus-rewards', 'chase-united-travelbank'], to: ['chase-united-gateway', 'chase-united-mileageplus-explorer', 'chase-ua-quest', 'united-mileageplus-club'] },
    { from: ['amex-hilton-surpass-old'], to: ['amex-hilton', 'amex-hilton-surpass', 'amex-hilton-aspire'] },
    {
      from: ['citi-aadvantage-mileup', 'citi-aadvantage-platinum-select', 'citi-aadvantage-executive', 'citi-aadvantage-globe', 'citi-aadvantage-gold'],
      to: ['citi-double-cash', 'citi-custom-cash', 'citi-aadvantage-mileup', 'citi-aadvantage-platinum-select', 'citi-aadvantage-executive'],
    },
    {
      from: ['citi-prestige', 'citi-diamond-preferred', 'citi-simplicity', 'citi-forward'],
      to: ['citi-double-cash', 'citi-custom-cash', 'citi-strata', 'citi-thankyou-premier', 'citi-strata-elite'],
    },
    { from: ['us-bank-altitude-reserve'], to: ['us-bank-altitude-go', 'us-bank-altitude-connect', 'us-bank-cash-plus'] },
    { from: ['wells-fargo-premier-autograph'], to: ['wells-fargo-active-cash', 'wells-fargo-autograph', 'wells-fargo-autograph-journey'] },
  ];

  const QUARTER_5X_IDS = new Set([
    'chase-freedom', 'chase-freedom-flex', 'discover-it', 'citi-custom-cash', 'us-bank-cash-plus',
  ]);

  function getPcTargets(acct, refDate) {
    if (!acct || acct.closedDate) return [];
    if (Math.max(0, R.diffDays(refDate || mem.simDate || '2025-01-01', acct.openDate)) < 365) return [];
    const curCard = BY_ID[acct.cardId];
    if (!curCard) return [];
    const ids = new Set();
    for (const fam of PC_FAMILIES) {
      if (fam.includes(acct.cardId)) {
        for (const id of fam) if (id !== acct.cardId && BY_ID[id]) ids.add(id);
      }
    }
    for (const rule of PC_DIRECTIONAL) {
      if (rule.from.includes(acct.cardId)) {
        for (const id of rule.to) if (id !== acct.cardId && BY_ID[id]) ids.add(id);
      }
    }
    return Array.from(ids)
      .map((id) => BY_ID[id])
      .filter((target) => {
        if (!target) return false;
        // Strict rarity rules: nobody can PC into a UR card (UR->UR, SSR->UR, SR->UR blocked),
        // and no card can jump 2+ rarity tiers upward (e.g. N->SR, R->SSR blocked).
        if (target.rep === 'UR') return false;
        if ((TIER_RANK[target.rep] || 1) - (TIER_RANK[curCard.rep] || 1) >= 2) return false;
        return true;
      });
  }
  const nowMs = () => (ONLINE && typeof ONLINE.getNow === 'function') ? ONLINE.getNow() : Date.now();
  const todayStr = (epochMs) => new Date(epochMs || nowMs()).toLocaleDateString('en-CA');
  const nextLocalMidnightMs = (epochMs) => {
    const d = new Date(epochMs || nowMs());
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0).getTime();
  };
  const setGlow = (c) => document.documentElement.style.setProperty('--glow', c);
  const mmss = (dur) => { const s = Math.max(0, Math.ceil(dur / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  const bonusLabel = (tier) => t(`b${tier}`);
  const calcApprovalPoints = (cardRep, bonusTier) => {
    const base = CARD_REP_BASE[cardRep] || 120;
    const mult = BONUS_TIER_MULT[bonusTier] || 0.9;
    return Math.max(30, Math.round((base * mult) / 10) * 10);
  };

  // Composite Approval Rating: Card Tier primary (×3), Welcome Bonus Tier secondary (×1) -> score 4..20
  const APP_GRADES = [
    { min: 20, id: 'myth',    rank: 8, icon: '✦', cls: 'g-myth',    titleKey: 'grade_myth' },
    { min: 18, id: 'hof',     rank: 7, icon: '♛', cls: 'g-hof',     titleKey: 'grade_hof' },
    { min: 16, id: 'private', rank: 6, icon: '◈', cls: 'g-private', titleKey: 'grade_private' },
    { min: 14, id: 'elite',   rank: 5, icon: '◆', cls: 'g-elite',   titleKey: 'grade_elite' },
    { min: 12, id: 'sig',     rank: 4, icon: '❖', cls: 'g-sig',     titleKey: 'grade_sig' },
    { min: 9,  id: 'pref',    rank: 3, icon: '●', cls: 'g-pref',    titleKey: 'grade_pref' },
    { min: 7,  id: 'classic', rank: 2, icon: '○', cls: 'g-classic', titleKey: 'grade_classic' },
    { min: 0,  id: 'drawer',  rank: 1, icon: '·', cls: 'g-drawer',  titleKey: 'grade_drawer' },
  ];
  function calcAppGrade(cardRep, bonusTier) {
    const c = TIER_RANK[cardRep] || 1;
    const b = TIER_RANK[bonusTier] || 1;
    const score = c * 3 + b;
    const g = APP_GRADES.find((x) => score >= x.min) || APP_GRADES[APP_GRADES.length - 1];
    return { ...g, score, cardRep: cardRep || 'N', bonusTier: bonusTier || 'N', title: t(g.titleKey) };
  }
  function appGradeBadgeHtml(cardRep, bonusTier, compact = false) {
    const g = calcAppGrade(cardRep, bonusTier);
    const bd = t('gradeBreakdown', { card: g.cardRep, bonus: g.bonusTier });
    return `<div class="app-grade ${g.cls}${compact ? ' compact' : ''}" title="${esc(t('gradeHint'))}">
      <span class="ag-emblem" aria-hidden="true">${g.icon}</span>
      <div class="ag-copy">
        <span class="ag-kicker">${esc(t('gradeLbl'))}</span>
        <b class="ag-title">${esc(g.title)}</b>
      </div>
      <span class="ag-formula">${esc(bd)}</span>
    </div>`;
  }

  // Monthly cycle auto-countdown starts immediately on entering each month — zero lockout!
  const isResting = () => false;

  function ensureMonthTrackers() {
    const ym = curMonth();
    if (mem.openedCountMonth !== ym) { mem.openedCountMonth = ym; mem.openedThisMonth = 0; }
    if (mem.appsMonth !== ym) { mem.appsMonth = ym; mem.appsThisMonth = 0; }
    if (mem.closesMonth !== ym) { mem.closesMonth = ym; mem.closesThisMonth = 0; }
  }

  function ensureMonthCycleAnchor(nowEpoch) {
    const ym = curMonth();
    ensureMonthTrackers();
    if (mem.monthBaseMonth !== ym || mem.monthBaseDenom == null) {
      mem.monthBaseMonth = ym;
      const pendingMonthly = mem.mailClaimedMonth === ym ? 0 : MAIL_QTY;
      mem.monthBaseDenom = Math.max(0, regularEnvelopeCount() + pendingMonthly);
      mem.monthStartedAt = nowEpoch || nowMs();
    }
    if (!mem.monthStartedAt) mem.monthStartedAt = nowEpoch || nowMs();
  }

  function pendingPreqCount() {
    if (!cur || !Array.isArray(cur.offers) || !cur.offers.length) return 0;
    return cur.offers.filter((o) => o.status === 'pending').length;
  }
  const hasActivePreq = () => pendingPreqCount() > 0;

  // Automatic 5:00 monthly countdown accelerated live by:
  //   - Envelopes opened this month / (month-start regular envelopes + baseline monthly mail)
  //     (bought envelopes, refer envelopes, and post office drops NEVER inflate the denominator!)
  //   - Each card application shaves 45s (>2 applications unlocks instant Next Month!)
  function getMonthWaitInfo(now = nowMs()) {
    ensureMonthCycleAnchor(now);
    const denom = Math.max(0, Number(mem.monthBaseDenom ?? MAIL_QTY));
    const opened = Math.max(0, Number(mem.openedThisMonth || 0));
    const apps = Math.max(0, Number(mem.appsThisMonth || 0));
    const start = Number(mem.monthStartedAt || now);
    const ym = curMonth();
    const nothingToOpen = denom === 0 || (
      regularEnvelopeCount() === 0 &&
      mem.mailClaimedMonth === ym &&
      mem.postClaimedMonth === ym &&
      mem.quarterClaimed === curQuarter(ym)
    );
    const openRatio = nothingToOpen ? 1 : clamp(opened / denom, 0, 1);
    if (isAdminOn('noCooldown') || apps > 2 || nothingToOpen) {
      return { leftMs: 0, readyAt: start, requiredMs: 0, progress: 1, denom: nothingToOpen ? 0 : denom, opened, apps, openRatio: 1 };
    }
    const openSavedMs = Math.round(WAIT_MS * openRatio);
    const appSavedMs = apps * 45 * 1000;
    const requiredMs = Math.max(0, WAIT_MS - openSavedMs - appSavedMs);
    const readyAt = start + requiredMs;
    const leftMs = Math.max(0, readyAt - now);
    const progress = requiredMs <= 0 ? 1 : clamp((now - start) / requiredMs, 0, 1);
    return { leftMs, readyAt, requiredMs, progress, denom, opened, apps, openRatio };
  }
  const computeNextMonthWaitMs = () => getMonthWaitInfo().leftMs;
  const canAdvanceFree = () => getMonthWaitInfo().leftMs === 0;

  function calcCardMonthlyYield(a, refDate) {
    const ref = refDate || mem.simDate || '2025-01-01';
    const monthsHeld = Math.max(0, Math.floor(R.diffDays(ref, a.openDate) / 30.4375));
    const mult = monthsHeld >= 36 ? 2.0 : monthsHeld >= 24 ? 1.6 : monthsHeld >= 12 ? 1.25 : 1.0;
    const isZeroAf = (BY_ID[a.cardId]?.af || 0) === 0;
    const paused = Boolean(isZeroAf && a.needsUse);
    const base = HOLD_YIELD[a.rep] || 6;
    return { base, mult, pts: paused ? 0 : Math.round(base * mult), monthsHeld, paused };
  }

  function calcPortfolioDividend(refDate) {
    const ref = refDate || mem.simDate || '2025-01-01';
    const open = openAccounts();
    if (!open.length) return { total: 0, synergyMult: 1, activeCount: 0, distinctIssuers: 0 };
    let raw = 0;
    const issuers = new Set();
    for (const a of open) {
      issuers.add(a.issuer);
      raw += calcCardMonthlyYield(a, ref).pts;
    }
    const cnt = open.length;
    const sizeBonus = cnt >= 20 ? 0.4 : cnt >= 15 ? 0.3 : cnt >= 10 ? 0.2 : cnt >= 5 ? 0.1 : 0;
    const bankBonus = issuers.size >= 4 ? 0.1 : 0;
    const synergyMult = Number((1 + sizeBonus + bankBonus).toFixed(2));
    return {
      total: Math.min(PORTFOLIO_DIV_CAP, Math.round(raw * synergyMult)),
      synergyMult,
      activeCount: cnt,
      distinctIssuers: issuers.size,
    };
  }

  function recentClosedCount(refDate, issuer = null) {
    const ref = refDate || mem.simDate || '2025-01-01';
    return mem.accounts.filter((a) => {
      if (!a.closedDate) return false;
      if (issuer && a.issuer !== issuer) return false;
      const d = R.diffDays(ref, a.closedDate);
      return d >= 0 && d < 365;
    }).length;
  }

  function isOldestPersonalAnchor(acct, refDate) {
    const ref = refDate || mem.simDate || '2025-01-01';
    if (!acct || !reportsToPersonal(acct)) return false;
    if (R.diffDays(ref, acct.openDate) < 365) return false;
    const pers = openAccounts().filter(reportsToPersonal);
    if (pers.length < 2) return false;
    const oldest = pers.reduce((best, x) => (x.openDate < best.openDate ? x : best), pers[0]);
    return oldest.uid === acct.uid;
  }

  /* ---------------- Background Audit Logger ---------------- */
  function addLog(cat, msg, meta = {}) {
    if (!mem.logs) mem.logs = [];
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    mem.logs.unshift({
      ts,
      sim: mem.simDate || '2025-01-01',
      cat: cat || 'system',
      msg: String(msg || ''),
      dPts: typeof meta.dPts === 'number' && meta.dPts !== 0 ? meta.dPts : 0,
      dScore: typeof meta.dScore === 'number' && meta.dScore !== 0 ? meta.dScore : 0,
    });
    if (mem.logs.length > 300) mem.logs.length = 300;
    if ($('logDialog')?.open) renderLogDialog();
  }

  /* ---------------- Mailbox Cap (30) & Boosted Limited-Time Offer Expiry ---------------- */
  function addEnvelopesWithCap(type, qty, expMonth = null, boosted = false) {
    if (type === 'refer') return { added: qty, dropped: 0 };
    const bypass = isAdminOn('noCooldown');
    const room = bypass ? qty : Math.max(0, MAILBOX_CAP - regularEnvelopeCount());
    const added = Math.min(qty, room);
    const dropped = qty - added;
    if (added > 0) {
      mem.envelopes[type] = envCount(type) + added;
      if (expMonth) {
        mem.timedOffers = mem.timedOffers || [];
        for (let i = 0; i < added; i++) mem.timedOffers.push({ type, expMonth, boosted: Boolean(boosted) });
      }
    }
    return { added, dropped };
  }

  function consumeTimedOffers(type, qty) {
    if (!mem.timedOffers || !mem.timedOffers.length) return 0;
    const matchingIdx = [];
    mem.timedOffers.forEach((x, idx) => { if (x.type === type) matchingIdx.push({ idx, exp: x.expMonth, boosted: Boolean(x.boosted) }); });
    matchingIdx.sort((a, b) => a.exp.localeCompare(b.exp));
    const picked = matchingIdx.slice(0, qty);
    const toRemove = new Set(picked.map((x) => x.idx));
    if (toRemove.size) mem.timedOffers = mem.timedOffers.filter((_, idx) => !toRemove.has(idx));
    return picked.filter((x) => x.boosted).length;
  }

  function soonestExpForType(type) {
    if (!mem.timedOffers || !mem.timedOffers.length) return null;
    const list = mem.timedOffers.filter((x) => x.type === type).map((x) => x.expMonth).sort();
    return list[0] || null;
  }

  function expireTimedOffers() {
    if (!mem.timedOffers || !mem.timedOffers.length) return [];
    const ym = curMonth();
    const expired = {};
    const kept = [];
    for (const item of mem.timedOffers) {
      if (item.expMonth < ym) {
        if (envCount(item.type) > 0) {
          mem.envelopes[item.type] = Math.max(0, envCount(item.type) - 1);
          expired[item.type] = (expired[item.type] || 0) + 1;
        }
      } else {
        kept.push(item);
      }
    }
    mem.timedOffers = kept;
    const entries = Object.entries(expired);
    if (entries.length) {
      const totalExp = entries.reduce((s, [, n]) => s + n, 0);
      const listStr = entries.map(([k, n]) => `${envName(k)} ×${n}`).join('、');
      addLog('mail', t('tExpWarn', { n: totalExp, list: listStr }));
      setTimeout(() => toast(t('tExpWarn', { n: totalExp, list: listStr })), 850);
    }
    return entries;
  }

  function syncSfxButton() {
    const btn = $('sfxToggleBtn');
    if (!btn) return;
    const on = typeof SFX.isEnabled === 'function' ? SFX.isEnabled() : true;
    btn.classList.toggle('muted', !on);
    btn.setAttribute('aria-pressed', String(on));
    btn.title = t(on ? 'sfxBtnTitle' : 'sfxBtnMutedTitle');
    const icOn = btn.querySelector('.ic-sfx-on');
    const icOff = btn.querySelector('.ic-sfx-off');
    if (icOn) icOn.hidden = !on;
    if (icOff) icOff.hidden = on;
  }

  let siteStats = null;
  let milestoneClaimBusy = false;

  function calcMilestonePct(count, targets) {
    const n = targets.length;
    if (!n) return 0;
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const tv = Number(targets[i] || 0);
      if (count <= tv) {
        const frac = (count - prev) / Math.max(1, tv - prev);
        return clamp(((i + frac) / n) * 100, 0, 100);
      }
      prev = tv;
    }
    return 100;
  }

  function formatMilestoneReward(m) {
    const parts = [];
    if (m.pts) parts.push(`◆${fmt(m.pts)}`);
    if (m.envelopes && typeof m.envelopes === 'object') {
      for (const [k, qty] of Object.entries(m.envelopes)) {
        if (qty > 0) parts.push(`${qty} ${t(`msEnv_${k}`)}`);
      }
    }
    if (m.items?.reconBoost > 0) {
      parts.push(`${m.items.reconBoost} ${t('msItemRecon')}`);
    }
    return parts.join(' + ');
  }

  function renderSiteStats() {
    const el = $('milestoneBanner');
    if (!el) return;
    const list = Array.isArray(siteStats?.milestones) ? siteStats.milestones : [];
    if (!siteStats || !siteStats.ok || !list.length) { el.hidden = true; return; }

    const count = Number(siteStats.qualifiedPlayers || 0);
    const redeemed = new Set(Array.isArray(mem.redeemedPromos) ? mem.redeemedPromos : []);
    const targets = list.map((m) => m.target);
    const pct = calcMilestonePct(count, targets);
    const nextTarget = Number(siteStats.nextMilestone || targets[targets.length - 1]);
    const allUnlocked = count >= targets[targets.length - 1];
    const claimableCnt = list.filter((m) => m.unlocked && m.code && !redeemed.has(m.code)).length;
    const unit = t('msNodeUnit');

    el.hidden = false;
    el.classList.toggle('has-claimable', claimableCnt > 0);
    el.innerHTML = `
      <div class="ms-head">
        <div class="ms-head-l">
          <span class="ms-title">🏆 ${esc(t('msTitle'))}</span>
          <span class="ms-count">${esc(t('msCount'))} <b>${fmt(count)}</b></span>
          <span class="ms-tip">${esc(t('msRuleTip'))}</span>
        </div>
        <div class="ms-head-r">
          ${claimableCnt > 0 ? `<span class="ms-alert-pill">${esc(t('msClaimable', { n: claimableCnt }))}</span>` : ''}
          <span class="ms-next-lbl">${allUnlocked ? esc(t('msAllDone')) : esc(t('msNext', { cur: fmt(count), target: fmt(nextTarget) }))}</span>
        </div>
      </div>
      <div class="ms-track-wrap" aria-hidden="true">
        <div class="ms-track"><div class="ms-fill" style="width:${pct.toFixed(2)}%"></div></div>
        <div class="ms-ticks">
          ${list.map((m, i) => {
            const leftPos = i === list.length - 1 ? 'calc(100% - 6px)' : `${((i + 1) / list.length) * 100}%`;
            const isClaimed = Boolean(m.code && redeemed.has(m.code));
            const cls = isClaimed ? 'claimed' : m.unlocked ? 'on' : '';
            return `<i class="ms-tick ${cls}" style="left:${leftPos}"></i>`;
          }).join('')}
        </div>
      </div>
      <div class="ms-nodes">
        ${list.map((m) => {
          const isClaimed = Boolean(m.code && redeemed.has(m.code));
          const cls = isClaimed ? 'claimed' : m.unlocked ? 'unlocked' : '';
          const rewTxt = formatMilestoneReward(m);
          return `
            <div class="ms-node ${cls}">
              <div class="ms-node-top">
                <span class="ms-node-target">${fmt(m.target)}${esc(unit)}</span>
                ${m.unlocked && m.code ? `<span class="ms-code-chip">${esc(m.code)}</span>` : ''}
              </div>
              <div class="ms-node-rew">${esc(rewTxt)}</div>
              <div class="ms-node-foot">
                ${isClaimed
                  ? `<span class="ms-state-done">✓ ${esc(t('msClaimed'))}</span>`
                  : (m.unlocked && m.code)
                    ? `<button type="button" class="ms-claim-btn" data-ms-claim="${esc(m.code)}">${esc(t('msClaimBtn'))}</button>`
                    : `<span class="ms-state-lock">🔒 ${esc(t('msLocked'))}</span>`}
              </div>
            </div>`;
        }).join('')}
      </div>
      ${(() => {
        const ag = siteStats.autoGifts || {
          step50: Math.floor(count / 50),
          step100: Math.floor(count / 100),
          next50At: (Math.floor(count / 50) + 1) * 50,
          next100At: (Math.floor(count / 100) + 1) * 100,
        };
        const left50 = Math.max(1, ag.next50At - count);
        const left100 = Math.max(1, ag.next100At - count);
        const got50 = Math.max(0, Number(mem.autoGiftStep50 || 0));
        const got100 = Math.max(0, Number(mem.autoGiftStep100 || 0));
        return `
          <div class="ms-auto-bar">
            <div class="ms-auto-pill">
              <span>✉️ ${t('msAuto50')}</span>
              <span class="ms-auto-sub">${esc(t('msAutoNext', { left: fmt(left50), at: fmt(ag.next50At) }))}</span>
              ${got50 > 0 ? `<span class="ms-auto-got">${esc(t('msAutoGot', { n: fmt(got50) }))}</span>` : ''}
            </div>
            <div class="ms-auto-pill jubilee" title="${esc(t('env_jubilee_desc'))}">
              <span>🔖 ${t('msAuto100')}</span>
              <span class="ms-auto-sub">${esc(t('msAutoJubileeTip'))} · ${esc(t('msAutoNext', { left: fmt(left100), at: fmt(ag.next100At) }))}</span>
              ${got100 > 0 ? `<span class="ms-auto-got">${esc(t('msAutoGot', { n: fmt(got100) }))}</span>` : ''}
            </div>
          </div>`;
      })()}`;

    el.querySelectorAll('[data-ms-claim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        claimMilestoneCode(btn.dataset.msClaim, null, btn);
      });
    });
  }

  let autoGiftSyncBusy = false;
  async function maybeSyncAutoGifts(statsObj) {
    if (autoGiftSyncBusy || sessionLocked || getOfflineSeal()) return;
    if (!ONLINE || typeof ONLINE.claimAutoGifts !== 'function') return;
    const count = Number(statsObj?.qualifiedPlayers || 0);
    const ag = statsObj?.autoGifts || {
      step50: Math.floor(count / 50),
      step100: Math.floor(count / 100),
    };
    const have50 = Math.max(0, Number(mem.autoGiftStep50 || 0));
    const have100 = Math.max(0, Number(mem.autoGiftStep100 || 0));
    if (ag.step50 <= have50 && ag.step100 <= have100) return;

    autoGiftSyncBusy = true;
    try {
      const res = await ONLINE.claimAutoGifts(mem.saveId, have50, have100);
      if (!res || res.offline || !res.ok) {
        if (res && (res.status === 'cloned' || res.status === 'desynced' || res.status === 'transferred')) {
          lockSession(res.status);
        }
        return;
      }
      const addStd = Math.max(0, Math.round(Number(res.granted?.standard || 0)));
      const addJub = Math.max(0, Math.round(Number(res.granted?.jubilee || 0)));
      mem.autoGiftStep50 = Math.max(have50, Number(res.step50 || 0));
      mem.autoGiftStep100 = Math.max(have100, Number(res.step100 || 0));

      if (addStd > 0 || addJub > 0) {
        if (addStd > 0) mem.envelopes.standard = (mem.envelopes.standard || 0) + addStd;
        if (addJub > 0) mem.envelopes.jubilee = (mem.envelopes.jubilee || 0) + addJub;
        const parts = [];
        if (addStd > 0) parts.push(`✉️ ${t('msEnv_standard')} ×${addStd}`);
        if (addJub > 0) parts.push(`🔖 ${t('msEnv_jubilee')} ×${addJub}`);
        const rewStr = parts.join(' + ');
        addLog('mail', `🎁 Community Auto-Gift (${fmt(res.qualifiedPlayers || count)}): ${rewStr}`);
        save();
        SFX.claim();
        if (addJub > 0 && animSpeed !== 'none') FX.launchConfetti('SSR');
        renderTop();
        renderSiteStats();
        if (route === 'home') renderHome();
        if (route === 'draw' && phase === 'idle') { renderTypeBar(); showEnvelope('preq'); }
        toast(t('msAutoToast', { count: fmt(res.qualifiedPlayers || count), reward: rewStr }), 6500);
      } else {
        save();
        renderSiteStats();
      }
    } catch (_) {
    } finally {
      autoGiftSyncBusy = false;
    }
  }

  async function loadSiteStats(force = false) {
    if (!ONLINE || typeof ONLINE.fetchSiteStats !== 'function') return;
    try {
      const s = await ONLINE.fetchSiteStats(force);
      if (s && s.ok) {
        siteStats = s;
        renderSiteStats();
        if ($('dataDialog')?.open) renderDataDialog();
        maybeSyncAutoGifts(s);
      }
    } catch (_) {}
  }

  async function maybeReportQualifiedPlay() {
    if (!ONLINE || typeof ONLINE.reportQualifiedPlay !== 'function') return;
    if (sessionLocked || getOfflineSeal()) return;
    if ((mem.stats?.opened || 0) < 1 && (mem.seen?.length || 0) < 1) return;
    try {
      const res = await ONLINE.reportQualifiedPlay(mem.saveId);
      if (res && res.ok && res.newlyQualified) {
        loadSiteStats(true);
      }
    } catch (_) {}
  }

  async function claimMilestoneCode(rawCode, feedbackEl = null, btnEl = null) {
    const code = String(rawCode || '').trim().toUpperCase();
    const setFb = (msg, cls) => {
      if (feedbackEl && feedbackEl.isConnected) {
        feedbackEl.textContent = msg;
        feedbackEl.className = `refer-hint ${cls || ''}`.trim();
      }
      toast(msg);
    };
    if (!code) return { handled: false, ok: false };

    mem.redeemedPromos = Array.isArray(mem.redeemedPromos) ? mem.redeemedPromos : [];
    if (mem.redeemedPromos.includes(code)) {
      setFb(t('msErrDup', { code }), 'err');
      return { handled: true, ok: false };
    }
    if (!ONLINE || typeof ONLINE.redeemMilestone !== 'function') {
      setFb(t('msErrOffline'), 'err');
      return { handled: false, ok: false };
    }
    if (milestoneClaimBusy) return { handled: true, ok: false };
    milestoneClaimBusy = true;
    if (btnEl) btnEl.disabled = true;
    try {
      const res = await ONLINE.redeemMilestone(code, mem.saveId);
      if (!res || res.offline) {
        setFb(t('msErrOffline'), 'err');
        return { handled: false, ok: false };
      }
      if (!res.ok) {
        if (res.status === 'cloned' || res.status === 'desynced' || res.status === 'transferred') {
          lockSession(res.status);
          return { handled: true, ok: false };
        }
        if (res.status === 'not_found') {
          return { handled: false, ok: false };
        }
        if (res.status === 'locked') {
          setFb(t('msErrLocked', { cur: fmt(res.current || 0), target: fmt(res.target || 0) }), 'err');
          return { handled: true, ok: false };
        }
        if (res.status === 'already_claimed') {
          if (!mem.redeemedPromos.includes(code)) mem.redeemedPromos.push(code);
          save();
          renderSiteStats();
          if ($('dataDialog')?.open) renderDataDialog();
          setFb(t('msErrDup', { code }), 'err');
          return { handled: true, ok: false };
        }
        setFb(t('promoErrUnknown'), 'err');
        return { handled: true, ok: false };
      }

      // Grant server-verified milestone rewards (bypasses 30-envelope cap so gifts are never lost!)
      const pts = Number(res.pts || 0);
      if (pts > 0) mem.points += pts;
      let totalEnv = 0;
      if (res.envelopes && typeof res.envelopes === 'object') {
        for (const [k, qty] of Object.entries(res.envelopes)) {
          const n = Math.max(0, Math.round(Number(qty || 0)));
          if (n > 0 && ENV_TYPES[k]) {
            mem.envelopes[k] = (mem.envelopes[k] || 0) + n;
            totalEnv += n;
          }
        }
      }
      if (res.items?.reconBoost > 0) {
        mem.items.reconBoost = (mem.items.reconBoost || 0) + Math.round(Number(res.items.reconBoost));
      }
      if (!mem.redeemedPromos.includes(res.code)) mem.redeemedPromos.push(res.code);
      const rewStr = formatMilestoneReward(res);
      addLog('mail', `🏆 Milestone ${res.target} (${res.code}): ${rewStr}`, { dPts: pts });
      save();

      SFX.claim();
      if (animSpeed !== 'none') FX.launchConfetti(res.envelopes?.legend ? 'UR' : 'SSR');
      if (btnEl) {
        if (pts > 0) flyTo(btnEl, $('ptsChip'), `+◆${fmt(pts)}`);
        if (totalEnv > 0) flyTo(btnEl, $('envChip'), `🎁 +${totalEnv}`);
      }
      const okMsg = t('msOkRedeem', { target: fmt(res.target), code: res.code, reward: rewStr });
      renderTop();
      renderSiteStats();
      if (route === 'home') renderHome();
      if (route === 'draw' && phase === 'idle') { renderTypeBar(); showEnvelope('preq'); }
      if (route === 'market') renderMarket();
      if ($('dataDialog')?.open) {
        renderDataDialog();
        const freshFb = $('promoFeedback');
        if (freshFb) { freshFb.textContent = okMsg; freshFb.className = 'refer-hint ok'; }
      }
      setFb(okMsg, 'ok');
      checkTrophies();
      return { handled: true, ok: true };
    } finally {
      milestoneClaimBusy = false;
      if (btnEl && btnEl.isConnected) btnEl.disabled = false;
    }
  }

  function applyStaticI18n() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    if ($('ptsChip')) $('ptsChip').title = t('chipPtsTitle');
    if ($('envChip')) $('envChip').title = t('chipEnvTitle');
    if ($('settingsBtn')) $('settingsBtn').title = t('settingsBtnTitle');
    syncSfxButton();
    renderSiteStats();
    if ($('postSub')) $('postSub').innerHTML = t('postSub');
    if ($('postDialog')?.open) updatePostDialogState();
    if ($('refRedeemDesc')) $('refRedeemDesc').innerHTML = t('refRedeemDesc');
    if ($('referInput')) $('referInput').placeholder = t('refInputPh');
    if ($('factorTipToggle')) $('factorTipToggle').textContent = showFactorTips ? t('rulesHide') : t('rulesShow');
  }

  let toastT = null;
  function hideToast() {
    const el = $('toast');
    if (!el) return;
    clearTimeout(toastT);
    el.classList.remove('show');
    if (typeof el.hidePopover === 'function') {
      try { if (el.matches(':popover-open')) el.hidePopover(); } catch (_) {}
    }
  }
  function toast(msg, customDur) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    if (typeof el.showPopover === 'function') {
      try {
        if (el.matches(':popover-open')) el.hidePopover();
        el.showPopover();
      } catch (_) {}
    }
    el.classList.add('show');
    clearTimeout(toastT);
    const dur = (typeof customDur === 'number' && Number.isFinite(customDur) && customDur >= 800)
      ? Math.min(12000, customDur)
      : (String(msg || '').length > 26 ? 3400 : 2700);
    toastT = setTimeout(hideToast, dur);
  }
  function bump(el) { if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

  // Modern top-layer dialog exit fallback (per Modern Web Guidance: Safari & Firefox lack overlay/display transitions)
  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) return false;
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }
  const supportsTopLayerExit = () => Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
  const prefersReducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  async function closeSheet(dlg, rv) {
    if (!dlg || !dlg.open) return;
    dlg.style.transform = '';
    if (animSpeed !== 'none' && !prefersReducedMotion() && !supportsTopLayerExit()) {
      if (dlg.hasAttribute('data-closing')) return;
      dlg.setAttribute('data-closing', '');
      const anims = typeof dlg.getAnimations === 'function' ? dlg.getAnimations({ subtree: false }) : [];
      if (anims.length) {
        await Promise.race([
          Promise.allSettled(anims.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 340)),
        ]);
      }
      if (!dlg.hasAttribute('data-closing')) return;
      dlg.removeAttribute('data-closing');
    }
    if (dlg.open) {
      if (rv !== undefined) dlg.close(rv);
      else dlg.close();
    }
  }

  let eventDismissible = false;
  function setEventDismissible(allow) {
    eventDismissible = Boolean(allow);
    const dlg = $('eventDialog');
    const chrome = $('eventChrome');
    if (chrome) chrome.hidden = !eventDismissible;
    if (dlg) {
      if (eventDismissible) dlg.setAttribute('closedby', 'any');
      else dlg.removeAttribute('closedby');
    }
  }

  function bindSheetSwipe(dlg, canDismissFn) {
    if (!dlg) return;
    let sy = 0, sx = 0, dy = 0, dragging = false;
    dlg.addEventListener('touchstart', (e) => {
      if (window.innerWidth > 640 || !dlg.open || e.touches.length !== 1) return;
      if (canDismissFn && !canDismissFn()) return;
      const inChrome = Boolean(e.target.closest('.sheet-chrome'));
      if (!inChrome && dlg.scrollTop > 2) return;
      if (e.target.closest('input, textarea, select, [data-swipe-ignore]')) return;
      sy = e.touches[0].clientY;
      sx = e.touches[0].clientX;
      dy = 0;
      dragging = true;
      dlg.classList.add('is-dragging');
    }, { passive: true });
    dlg.addEventListener('touchmove', (e) => {
      if (!dragging || e.touches.length !== 1) return;
      const ny = e.touches[0].clientY - sy;
      const nx = e.touches[0].clientX - sx;
      if (ny <= 0 || (Math.abs(nx) > Math.abs(ny) * 1.15 && dy < 16)) {
        if (dy === 0) { dragging = false; dlg.classList.remove('is-dragging'); }
        return;
      }
      dy = ny;
      dlg.style.transform = `translateY(${Math.round(Math.min(dy, 360))}px)`;
    }, { passive: true });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      dlg.classList.remove('is-dragging');
      if (dy > 82) {
        closeSheet(dlg, 'swipe');
      } else {
        dlg.style.transform = '';
      }
      dy = 0;
    };
    dlg.addEventListener('touchend', endDrag, { passive: true });
    dlg.addEventListener('touchcancel', endDrag, { passive: true });
  }

  let shownPts = mem.points;
  let ptsRafId = 0;
  function renderTop() {
    const infPts = isAdminOn('infPoints');
    const target = mem.points;
    const from = shownPts;
    shownPts = target;
    if (ptsRafId) { cancelAnimationFrame(ptsRafId); ptsRafId = 0; }
    const els = [$('ptsVal'), $('balVal')];
    $('ptsChip')?.classList.toggle('inf-pts', infPts);
    const ab = $('adminBadgeBtn');
    if (ab) { ab.hidden = !mem.adminMode; ab.textContent = t('admBadgeText'); }
    if (infPts) {
      els.forEach((el) => { if (el) el.textContent = '∞'; });
    } else if (from === target || animSpeed === 'none') {
      els.forEach((el) => { if (el) el.textContent = fmt(target); });
    } else {
      const dur = ms(650);
      const t0 = performance.now();
      const step = (now) => {
        const k = clamp((now - t0) / Math.max(16, dur), 0, 1);
        const v = fmt(Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3))));
        els.forEach((el) => { if (el) el.textContent = v; });
        if (k < 1) ptsRafId = requestAnimationFrame(step);
        else ptsRafId = 0;
      };
      ptsRafId = requestAnimationFrame(step);
      bump($('ptsChip'));
    }
    const regCnt = regularEnvelopeCount();
    const refCnt = envCount('refer');
    const capStr = isAdminOn('noCooldown') ? '∞' : String(MAILBOX_CAP);
    $('envVal').textContent = refCnt > 0 ? `${regCnt}/${capStr}+${refCnt}` : `${regCnt}/${capStr}`;
    const mc = $('mailboxCap');
    if (mc) {
      mc.textContent = `${regCnt} / ${capStr}`;
      mc.classList.toggle('full', !isAdminOn('noCooldown') && regCnt >= MAILBOX_CAP);
    }
  }

  function flyTo(fromEl, toEl, html) {
    if (!fromEl || !toEl) return;
    if (animSpeed === 'none') { bump(toEl); return; }
    const a = fromEl.getBoundingClientRect();
    const b = toEl.getBoundingClientRect();
    const f = document.createElement('div');
    f.className = 'fly';
    f.innerHTML = html;
    document.body.appendChild(f);
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2;
    const x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
    f.animate([
      { transform: `translate(${x0}px, ${y0}px) translate(-50%, -50%) scale(0.6)`, opacity: 0 },
      { transform: `translate(${x0}px, ${y0 - 40}px) translate(-50%, -50%) scale(1.2)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${x1}px, ${y1}px) translate(-50%, -50%) scale(0.7)`, opacity: 0.9 },
    ], { duration: ms(920), easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => { f.remove(); bump(toEl); };
  }

  /* ---------------- Monthly Banking Cycle & Stricter FICO 8 ---------------- */
  const BASE_LIMIT = 24000;
  const BASE_AGES_DAYS = [1640, 1180, 820];

  function rollMonthlyUtil() {
    const r = Math.random();
    if (r < 0.28) return { ratio: Number((0.04 + Math.random() * 0.10).toFixed(3)), tagKey: 'uLow' };
    if (r < 0.56) return { ratio: Number((0.15 + Math.random() * 0.14).toFixed(3)), tagKey: 'uNorm' };
    if (r < 0.78) return { ratio: Number((0.30 + Math.random() * 0.19).toFixed(3)), tagKey: 'uHigh' };
    if (r < 0.93) return { ratio: Number((0.50 + Math.random() * 0.24).toFixed(3)), tagKey: 'uChurn' };
    return { ratio: Number((0.75 + Math.random() * 0.17).toFixed(3)), tagKey: 'uMax' };
  }

  function settleBuilderMonths(months) {
    const cb = mem.creditBuilder;
    if (!cb || !cb.active) return null;
    const isDep = (cb.deposit || 0) > 0;
    const monthlyRebate = isDep ? 1200 : 900;
    const steps = Math.min(months, Math.max(0, 3 - (cb.monthsDone || 0)));
    let totalPts = 0, totalScore = 0, graduated = false, lastDone = cb.monthsDone || 0;
    for (let s = 0; s < steps; s++) {
      cb.monthsDone = (cb.monthsDone || 0) + 1;
      lastDone = cb.monthsDone;
      const gainSc = 12 + Math.floor(Math.random() * 7); // +12..18 FICO
      mem.builderScoreBonus = Math.min(75, (mem.builderScoreBonus || 0) + gainSc);
      mem.builderHpForgiven = (mem.builderHpForgiven || 0) + 1;
      mem.points += monthlyRebate;
      totalPts += monthlyRebate;
      totalScore += gainSc;
      addLog('credit', t('tBldMonthTick', { m: cb.monthsDone, sc: gainSc, reb: fmt(monthlyRebate) }), { dPts: monthlyRebate, dScore: gainSc });
      if (cb.monthsDone >= 3) {
        const gradPayout = isDep ? 3000 : 1800;
        mem.points += gradPayout;
        totalPts += gradPayout;
        graduated = true;
        mem.creditBuilder = null;
        mem.builderCoolUntil = R.addMonthsExact(mem.simDate || '2025-01-01', 6, 1).slice(0, 7);
        mem.stats.builderGrads = (mem.stats.builderGrads || 0) + 1;
        addLog('credit', t('tBldGraduated', { pts: fmt(gradPayout) }), { dPts: gradPayout });
        break;
      }
    }
    return steps > 0 ? { monthsDone: lastDone, graduated, ptsGain: totalPts, scoreGain: totalScore } : null;
  }

  // Zero-AF Sock-Drawer Keep-Alive: reminds every 3-5 active months; 5 consecutive missed reminders -> auto-closed next month!
  function processSockDrawer(activePlayMonth) {
    const ref = mem.simDate || '2025-01-01';
    let dueCount = 0;
    const closedNames = [];
    for (const a of openAccounts()) {
      const card = BY_ID[a.cardId];
      if (!card || card.af > 0) continue;
      if (!a.lastUsedDate) a.lastUsedDate = a.openDate;
      if (!a.nextUseDueIn) a.nextUseDueIn = 3 + Math.floor(Math.random() * 3);
      if (a.needsUse) {
        const nextStrike = (a.missedUseReminders || 1) + 1;
        if (nextStrike > 5) {
          a.closedDate = ref;
          a.needsUse = false;
          a.missedUseReminders = 0;
          mem.stats.inactCloses = (mem.stats.inactCloses || 0) + 1;
          closedNames.push(a.name);
          continue;
        }
        a.missedUseReminders = nextStrike;
      } else if (activePlayMonth) {
        a.activeMonthsSinceUse = (a.activeMonthsSinceUse || 0) + 1;
        if (a.activeMonthsSinceUse >= a.nextUseDueIn) {
          a.needsUse = true;
          a.missedUseReminders = 1;
        }
      }
      if (a.needsUse) dueCount++;
    }
    if (closedNames.length) {
      const msg = t('tSockClosed', { names: closedNames.join(', ') });
      addLog('event', msg);
      setTimeout(() => toast(msg), ms(1100));
    }
    return { dueCount, closedCount: closedNames.length, closedNames };
  }

  // Quarterly 5% Rotating Category Cashback Dividend (Q1/Q2/Q3/Q4 on active non-idle 5% cards!)
  function settleQuarterly5x(oldYm, newYm) {
    const [y0, m0] = String(oldYm || '2025-01').split('-').map(Number);
    const [y1, m1] = String(newYm || '2025-01').split('-').map(Number);
    const q0 = Math.floor((m0 - 1) / 3) + y0 * 4;
    const q1 = Math.floor((m1 - 1) / 3) + y1 * 4;
    if (q1 <= q0) return null;
    const active5x = new Set();
    for (const a of openAccounts()) {
      if (QUARTER_5X_IDS.has(a.cardId) && !a.needsUse) active5x.add(a.cardId);
    }
    if (!active5x.size) return null;
    const quartersCrossed = Math.min(2, q1 - q0);
    const pts = Math.min(600, active5x.size * 150) * quartersCrossed;
    const quarter = Math.floor((m1 - 1) / 3) + 1;
    mem.points += pts;
    mem.stats.q5Payouts = (mem.stats.q5Payouts || 0) + quartersCrossed;
    addLog('credit', t('tQ5Bonus', { q: quarter, pts: fmt(pts), n: active5x.size }), { dPts: pts });
    return { quarter, pts, count: active5x.size };
  }

  function advanceMonth(months = 1, opts = {}) {
    const oldYm = curMonth();
    const wasPlayedMonth = mem.openedMonth === oldYm;
    const curDate = mem.simDate || '2025-01-01';
    mem.simDate = R.addMonthsExact(curDate, months, 1);
    mem.lastAppDate = mem.simDate;
    mem.monthPayoffDrop = 0;
    mem.monthUtilPenalty = 0;
    mem.stats.monthsPassed = (mem.stats.monthsPassed || 0) + months;
    const newYm = curMonth();

    // Reset monthly Lounge & activity trackers cleanly whenever advancing to a new banking month
    if (mem.loungeMonth !== newYm) {
      mem.loungeMonth = newYm;
      mem.loungePts = 0;
      mem.loungeScore = 0;
    }
    mem.openedCountMonth = newYm;
    mem.openedThisMonth = 0;
    mem.appsMonth = newYm;
    mem.appsThisMonth = 0;
    mem.closesMonth = newYm;
    mem.closesThisMonth = 0;

    // Monthly guaranteed base stipend (120-160 pts/mo) + active Portfolio Holding Dividends!
    // Pure 6-month Time Machine skip NEVER accumulates 6 months of stipend, dividends, builder rebates, Q5 bonuses, or sock-drawer strikes.
    const isTimeMachine = Boolean(opts.fromTimeMachine);
    let stipend = 0;
    let portfolioDiv = 0;
    if (!isTimeMachine) {
      for (let i = 0; i < months; i++) stipend += 120 + Math.floor(Math.random() * 41);
      const portInfo = calcPortfolioDividend(mem.simDate);
      portfolioDiv = portInfo.total * months;
      mem.points += stipend + portfolioDiv;
    }

    // 6-Month Time Machine skips ahead without unlocking extra monthly/quarterly free mail!
    if (opts.preserveMailClaims) {
      mem.mailClaimedMonth = newYm;
      mem.postClaimedMonth = newYm;
      mem.quarterClaimed = curQuarter(newYm);
      mem.restUntil = 0;
      mem.restDuration = WAIT_MS;
      mem.pendingMonthAdvance = false;
    }

    // Sync any open pending Pre-Qual offer dates forward so Time Machine clears cooldowns for held offers!
    if (cur && Array.isArray(cur.offers)) {
      for (const o of cur.offers) {
        if (o.status === 'pending' && mem.simDate > (o.date || '')) o.date = mem.simDate;
      }
    }

    const rolled = rollMonthlyUtil();
    mem.monthlyUtil = rolled.ratio;
    const expiredEntries = expireTimedOffers();
    const expiredCount = expiredEntries.reduce((s, [, n]) => s + n, 0);

    // Lock the new month's auto-countdown baseline AFTER expiring old timed mail:
    // Time Machine (+6m) allows immediate Next Month with zero forced wait (and never invents a bogus 0/1 denom).
    const anchorNow = Number(opts.anchorNow || nowMs());
    const rawDenom = regularEnvelopeCount() + (opts.preserveMailClaims ? 0 : MAIL_QTY);
    mem.monthBaseMonth = newYm;
    mem.monthStartedAt = isTimeMachine ? Math.max(1, anchorNow - WAIT_MS) : anchorNow;
    mem.monthBaseDenom = Math.max(0, rawDenom);
    mem.restUntil = 0;
    mem.pendingMonthAdvance = false;

    const builderInfo = isTimeMachine ? null : settleBuilderMonths(months);
    // Pure Time Machine jump ignores zero-AF sock-drawer reminders completely (no new prompts, no missed strikes, no closures).
    const sockInfo = isTimeMachine
      ? { dueCount: 0, closedCount: 0, closedNames: [] }
      : processSockDrawer(!opts.skipped && months === 1 && wasPlayedMonth);
    const q5Info = isTimeMachine ? null : settleQuarterly5x(oldYm, newYm);
    return { oldYm, newYm, months, stipend, portfolioDiv, rolled, expiredCount, builderInfo, sockInfo, q5Info };
  }

  // Real-world US bureau reporting: Personal cards + Capital One Business cards report to personal bureaus!
  const reportsToPersonal = (a) => a.segment === 'personal' || a.issuer === 'Capital One';

  function creditReport(asOfDate) {
    const baseRef = mem.simDate || '2025-01-01';
    const ref = asOfDate && asOfDate > baseRef
      ? asOfDate
      : (mem.lastAppDate && mem.lastAppDate > baseRef ? mem.lastAppDate : baseRef);
    const anchor = mem.baseOpen || '2025-01-01';
    const shiftDays = Math.max(0, R.diffDays(ref, anchor));
    const open = openAccounts();
    const openPersonal = open.filter(reportsToPersonal);

    let cardLimit = 0;
    let recentUnpaidCards = 0;
    for (const a of openPersonal) {
      if (a.isCharge) continue;
      cardLimit += a.creditLimit || 0;
      const d = R.diffDays(ref, a.openDate);
      if (!a.paid && d >= -30 && d < 90) recentUnpaidCards++;
    }
    const builderLimit = mem.creditBuilder?.active ? (mem.creditBuilder.limit || 300) : 0;
    const totalLimit = BASE_LIMIT + (mem.baseLimitBoost || 0) + cardLimit + builderLimit;

    // 1) Utilization (30%) — non-C1 business limits excluded from personal denominator!
    const limitFactor = clamp(Math.pow(BASE_LIMIT / Math.max(12000, totalLimit), 0.24), 0.74, 1.32);
    const builderUtilRelief = mem.creditBuilder?.active ? 0.12 : 0;
    const rawUtil = clamp((mem.monthlyUtil || 0.12) * limitFactor + recentUnpaidCards * 0.045 + (mem.monthUtilPenalty || 0) - builderUtilRelief, 0.02, 0.96);
    const util = clamp(rawUtil - (mem.monthPayoffDrop || 0), 0.01, 0.96);

    let qUtil;
    if (util <= 0.08) qUtil = 1.0;
    else if (util <= 0.20) qUtil = 1.0 - (util - 0.08) * 1.15;
    else if (util <= 0.40) qUtil = 0.862 - (util - 0.20) * 1.65;
    else if (util <= 0.65) qUtil = 0.532 - (util - 0.40) * 1.45;
    else qUtil = Math.max(0.02, 0.1695 - (util - 0.65) * 0.50);
    qUtil = clamp(qUtil, 0.02, 1);

    // 2) Average Age (15%) — fade legacy virtual anchors as real personal cards grow!
    const allPersonal = mem.accounts.filter(reportsToPersonal);
    const anchorKeep = allPersonal.length >= 6 ? 1 : allPersonal.length >= 3 ? 2 : 3;
    const baseAges = BASE_AGES_DAYS.slice(0, anchorKeep).map((d) => Math.min(3287, d + shiftDays));
    const acctAges = allPersonal.map((a) => Math.max(0, R.diffDays(ref, a.openDate)));
    const allAges = baseAges.concat(acctAges);
    const avgM = allAges.reduce((s, x) => s + x, 0) / allAges.length / 30.4375;
    const qAge = clamp(0.16 + 0.84 * Math.pow(Math.min(avgM, 108) / 108, 0.72), 0.16, 1);

    // 3) Hard Inquiries (15%) — continuous drag even past 10+ HPs!
    const rawInq = mem.inquiries.filter((q) => { const d = R.diffDays(ref, q.date); return d >= -30 && d < 365; }).length;
    const inq = Math.max(0, rawInq - Math.min(rawInq, mem.builderHpForgiven || 0));
    const qInq = clamp(1 - Math.min(inq, 6) * 0.105 - Math.max(0, inq - 6) * 0.075, 0.02, 1);
    const excessInqDrag = Math.max(0, inq - 10) * 5;

    // 4) Credit Mix & Velocity (10%) — deeper 6-month velocity penalty!
    const issuers = new Set(open.map((a) => a.issuer)).size + 2 + (mem.creditBuilder?.active ? 1 : 0);
    const recent6m = allPersonal.filter((a) => { const d = R.diffDays(ref, a.openDate); return d >= -30 && d < 180; }).length;
    const velDrag = Math.max(0, recent6m - 2) * 0.095;
    const excessVelDrag = Math.max(0, recent6m - 4) * 4;
    const qMix = clamp(0.55 + issuers * 0.035 - velDrag, 0.04, 1);

    // 5) Payment History (30%) + Lounge/Builder buffers - excess HP, velocity & frequent-closure churn drags
    const qPay = 1;
    const sum = 0.30 * qPay + 0.30 * qUtil + 0.15 * qAge + 0.15 * qInq + 0.10 * qMix;
    const loungeBoost = clamp(mem.loungeTotalScore || 0, 0, LOUNGE_MAX_TOTAL_SCORE);
    const builderBoost = clamp(mem.builderScoreBonus || 0, 0, 75);
    const recentCloses12m = recentClosedCount(ref);
    const churnDrag = recentCloses12m >= 3 ? Math.min(30, (recentCloses12m - 2) * 8) : 0;
    const rawScore = clamp(Math.round(300 + 550 * sum + loungeBoost + builderBoost - excessInqDrag - excessVelDrag - churnDrag), 300, 850);
    const score = isAdminOn('freezeScore')
      ? clamp(Math.round(Number(mem.adminCfg?.frozenScore) || 850), 300, 850)
      : rawScore;
    const q = (v) => (v >= 0.75 ? 'good' : v >= 0.45 ? 'ok' : 'bad');
    const y = Math.floor(avgM / 12), mo = Math.round(avgM % 12);

    return {
      ref, score, util, limit: totalLimit, cardLimit,
      factors: [
        { name: t('fPay'),  w: '30%', val: '100%', q: qPay, cls: q(qPay), tip: t('fPayTip') },
        { name: t('fUtil'), w: '30%', val: `${Math.round(util * 100)}%`, q: qUtil, cls: q(qUtil), tip: t('fUtilTip') },
        { name: t('fAge'),  w: '15%', val: t('ageFmt', { y, m: mo }), q: qAge, cls: q(qAge), tip: t('fAgeTip') },
        { name: t('fInq'),  w: '15%', val: t('inqFmt', { n: inq }), q: qInq, cls: q(qInq), tip: t('fInqTip') },
        { name: t('fMix'),  w: '10%', val: t('bankFmt', { n: issuers }), q: qMix, cls: q(qMix), tip: t('fMixTip') },
      ],
    };
  }
  const scoreLabel = (s) => (s >= 800 ? 'Exceptional' : s >= 740 ? 'Very Good' : s >= 670 ? 'Good' : s >= 580 ? 'Fair' : 'Poor');
  function trackScore() {
    const s = creditReport().score;
    mem.stats.maxScore = Math.max(mem.stats.maxScore, s);
    mem.stats.minScore = Math.min(mem.stats.minScore, s);
  }

  /* ---------------- Trophies (65 Authentic 美卡论坛 / USCardForum Trophies) ---------------- */
  const has = (id) => openAccounts().some((a) => a.cardId === id);
  const ever = (id) => mem.everOwned.includes(id) || mem.accounts.some((a) => a.cardId === id);
  const seenAny = (ids) => ids.some((id) => mem.seen.includes(id));
  const everAny = (ids) => ids.some((id) => ever(id));
  const countOpenBy = (fn) => openAccounts().filter(fn).length;
  const countEverBy = (fn) => mem.accounts.filter(fn).length;
  const totalOpenAF = () => openAccounts().reduce((s, a) => s + (BY_ID[a.cardId]?.af || 0), 0);

  const TROPHIES = [
    { id: 'first',      icon: '💳', name: '第一张卡',         desc: '获批人生第一张信用卡',                       reward: 250,  prog: () => [mem.stats.approvedTotal, 1] },
    { id: 'five',       icon: '🗂️', name: '卡包初成',         desc: '累计获批 5 张卡',                            reward: 450,  prog: () => [mem.stats.approvedTotal, 5] },
    { id: 'twenty',     icon: '🃏', name: '资深卡奴',         desc: '累计获批 20 张卡',                           reward: 1000, prog: () => [mem.stats.approvedTotal, 20] },
    { id: 'fifty',      icon: '🏛️', name: '五十卡大满贯',     desc: '累计获批 50 张卡',                           reward: 1800, prog: () => [mem.stats.approvedTotal, 50] },
    { id: 'tenpull',    icon: '⚡', name: '十连起飞',         desc: '完成一次标准信 10 连拆信',                   reward: 350,  prog: () => [mem.stats.tenPulls, 1] },
    { id: 'tenpull5',   icon: '🌪️', name: '十连常客',         desc: '累计完成 5 次标准信 10 连',                  reward: 750,  prog: () => [mem.stats.tenPulls, 5] },
    { id: 'mail',       icon: '📬', name: '勤快的邮差',       desc: '领取本月信箱或邮局累计 10 次',               reward: 450,  prog: () => [mem.stats.mailClaims, 10] },
    { id: 'packs',      icon: '📦', name: '主题收藏家',       desc: '拆开 5 封主题信封',                          reward: 450,  prog: () => [mem.stats.packsOpened, 5] },
    { id: 'legend',     icon: '🌈', name: '镭射之光',         desc: '拆开一封传奇镭射信',                         reward: 500,  prog: () => [mem.stats.legendOpened, 1] },
    { id: 'months12',   icon: '🗓️', name: '时光旅人',         desc: '银行日历累计推进 12 个月',                   reward: 600,  prog: () => [mem.stats.monthsPassed || 0, 12] },

    { id: 'disney',     icon: '🏰', name: '迪士尼宇宙神卡',   desc: '获批任意 Chase Disney 联名卡',               reward: 500,  prog: () => [everAny(['chase-disney-rewards', 'chase-disney-premier', 'chase-disney-inspire']) ? 1 : 0, 1] },
    { id: 'waste524',   icon: '🤡', name: '5/24 浪费大师',    desc: '把宝贵的 Chase 申卡位花在 Bold/Slate/Starbucks/Gateway 等入门卡上', reward: 400, prog: () => [everAny(['chase-marriott-bonvoy-bold', 'chase-ihg-traveler', 'chase-united-gateway', 'chase-slate', 'chase-slate-edge', 'chase-starbucks', 'chase-aarp', 'chase-freedom-rise']) ? 1 : 0, 1] },
    { id: 'ritz',       icon: '🦁', name: '栗子传家宝',       desc: '获批 Chase Ritz-Carlton 栗子卡',             reward: 700,  prog: () => [ever('chase-ritz-carlton') ? 1 : 0, 1] },
    { id: 'trifecta',   icon: '🎯', name: 'Chase 三宝',       desc: '同时持有蓝宝石 CSP/CSR、CFU 与 CFF',         reward: 950,  prog: () => [[(has('chase-sapphire-reserve') || has('chase-sapphire-preferred')), has('chase-freedom-unlimited'), has('chase-freedom-flex')].filter(Boolean).length, 3] },
    { id: 'inktrain',   icon: '🚂', name: 'Ink 商业火车',     desc: '累计获批 3 张 Chase Ink 商业卡',             reward: 750,  prog: () => [countEverBy((a) => a.cardId.startsWith('chase-ink-')), 3] },
    { id: 'hyatt',      icon: '🌐', name: '凯悦环球客',       desc: '获批 Chase World of Hyatt 个人或商业卡',     reward: 500,  prog: () => [everAny(['chase-world-of-hyatt', 'chase-world-of-hyatt-business', 'chase-hyatt']) ? 1 : 0, 1] },
    { id: 'aspire2',    icon: '💎', name: '水钻多持军团',     desc: '同时持有 2 张及以上 Hilton Aspire / 希尔顿卡', reward: 650, prog: () => [countOpenBy((a) => a.cardId.includes('hilton')), 2] },
    { id: 'couponbook', icon: '🎟️', name: 'Coupon Book 集邮', desc: '同时持有 AmEx 白金 / 金卡 / CSR 任意 2 张',  reward: 650,  prog: () => [[has('amex-platinum') || has('amex-platinum-for-schwab') || has('amex-platinum-for-morgan-stanley'), has('amex-premier-rewards-gold'), has('chase-sapphire-reserve')].filter(Boolean).length, 2] },
    { id: 'platmulti',  icon: '🪞', name: '白金多胞胎',       desc: '同时持有 2 张不同版本的 AmEx Platinum',      reward: 700,  prog: () => [countOpenBy((a) => a.cardId.includes('amex-platinum') || a.cardId === 'amex-business-platinum'), 2] },
    { id: 'blackcard',  icon: '🖤', name: '黑卡传说',         desc: '解锁或获批百夫长黑卡 / 摩根钯金卡',          reward: 900,  prog: () => [seenAny(['american-express-centurion-card', 'jp-morgan-palladium']) ? 1 : 0, 1] },
    { id: 'syw',        icon: '⛽', name: '神油卡信徒',       desc: '获批 Citi SYW / SYW 5321 定向返现神油卡',    reward: 650,  prog: () => [everAny(['citi-sears-shop-your-way', 'shop-your-way-syw-5321']) ? 1 : 0, 1] },
    { id: 'c1duo',      icon: '⚔️', name: 'C1 双剑合璧',      desc: '同时持有 Capital One Venture X 与 Savor',    reward: 750,  prog: () => [[has('capital-one-venture-x') || has('capital-one-venture-x-business'), has('capital-one-savorone') || has('capital-one-savor')].filter(Boolean).length, 2] },
    { id: 'luxury',     icon: '🧱', name: '智商税镀金砖',     desc: '获批任意 Luxury Card 金属高年费卡',          reward: 550,  prog: () => [everAny(['luxury-card-mastercard-gold-card', 'luxury-card-mastercard-black-card', 'luxury-card-mastercard-titanium-card']) ? 1 : 0, 1] },
    { id: 'student',    icon: '🎒', name: '留学生起手式',     desc: '获批 Discover it 或 BoA 123 启蒙神卡',       reward: 350,  prog: () => [everAny(['discover-it', 'boa-cash-rewards']) ? 1 : 0, 1] },
    { id: 'bilt',       icon: '🏠', name: '交房租攒点教徒',   desc: '获批任意 Bilt 信用卡',                       reward: 450,  prog: () => [everAny(['bilt-mastercard', 'bilt-palladium', 'bilt-obsidian', 'bilt-blue']) ? 1 : 0, 1] },
    { id: 'lazy3',      icon: '🦥', name: '万物一卡流',       desc: '获批 Robinhood Gold 或 Capital One Venture X', reward: 550, prog: () => [everAny(['robinhood-gold-card', 'capital-one-venture-x']) ? 1 : 0, 1] },
    { id: 'ripfintech', icon: '🪦', name: '跑路 Fintech 纪念馆', desc: '解锁或获批 Mesa / Deserve / Paceline 等短命卡', reward: 400, prog: () => [seenAny(['mesa-homeowners-card', 'deserve-edu', 'deserve-pro', 'paceline']) ? 1 : 0, 1] },
    { id: 'redfly',     icon: '✈️', name: '刷一笔传说',       desc: '解锁或获批巴克莱红飞 / 夏威夷商卡等刷一笔神车', reward: 500, prog: () => [seenAny(['barclaycard-aadvantage-aviator-red', 'barclaycard-hawaiian-airlines-business', 'barclaycard-us-airways']) ? 1 : 0, 1] },
    { id: 'highaf',     icon: '💸', name: '年费大冤种',       desc: '当前持有卡片总年费达到 $2,000 以上',         reward: 750,  prog: () => [totalOpenAF(), 2000] },

    { id: 'c524',       icon: '🎓', name: '5/24 毕业生',      desc: 'Chase 5/24 计数达到 5',                      reward: 500,  prog: () => [mem.stats.maxChase524, 5] },
    { id: 'c524hit',    icon: '🚧', name: '5/24 撞墙实录',    desc: '因 Chase 5/24 规则被当场秒拒',               reward: 350,  prog: () => [mem.stats.chase524Blocked || 0, 1] },
    { id: 'citi',       icon: '🧊', name: '花旗冷却中',       desc: '撞上 Citi 1/8 或 2/65 规则',                 reward: 350,  prog: () => [mem.stats.citiBlocked, 1] },
    { id: 'boa234',     icon: '🧱', name: 'BoA 2/3/4 封顶',   desc: '触发 Bank of America 2/3/4 规则',            reward: 350,  prog: () => [mem.stats.boaBlocked || 0, 1] },
    { id: 'amex5',      icon: '🖐️', name: '运通五子登科',     desc: '同时持有 5 张 AmEx 信用卡',                  reward: 700,  prog: () => [mem.stats.maxAmexSlots, 5] },
    { id: 'barc624',    icon: '🦅', name: '巴克莱 6/24 劝退', desc: '撞上 Barclays 6/24 规则',                    reward: 350,  prog: () => [mem.stats.barclaysBlocked || 0, 1] },
    { id: 'c1_16',      icon: '🔒', name: 'C1 渣 IT 冷却',    desc: '撞上 Capital One 1/6 规则',                  reward: 350,  prog: () => [mem.stats.c1Blocked || 0, 1] },
    { id: 'wf_16',      icon: '🐎', name: '富国 1/6 冷却',    desc: '撞上 Wells Fargo 1/6 规则',                  reward: 350,  prog: () => [mem.stats.wfBlocked || 0, 1] },
    { id: 'usb012',     icon: '🛡️', name: 'US Bank 0/12 守门', desc: '触发 US Bank 0/12 严格风控预警',            reward: 350,  prog: () => [mem.stats.usbBlocked || 0, 1] },

    { id: 'decline',    icon: '📭', name: '人生第一封拒信',   desc: '收到第一封银行拒批信',                       reward: 200,  prog: () => [mem.stats.declined, 1] },
    { id: 'ashes',      icon: '🔥', name: '骨灰收藏家',       desc: '累计 10 张卡在拒批后化成灰',                 reward: 650,  prog: () => [mem.stats.burned, 10] },
    { id: 'recon',      icon: '📞', name: '电话战神',         desc: 'Recon 复议翻盘成功',                         reward: 500,  prog: () => [mem.stats.reconWins, 1] },
    { id: 'recondhp',   icon: '💀', name: 'Recon 翻车双 HP',  desc: 'Recon 复议意外被审批官补拉额外硬查询',       reward: 400,  prog: () => [mem.stats.reconDoubleHP || 0, 1] },
    { id: 'reconco',    icon: '🤝', name: '屈辱降级接盘',     desc: '接受银行在 Recon 中给出的同行低等级替代方案', reward: 450,  prog: () => [mem.stats.reconCounterAccept || 0, 1] },
    { id: 'beyond',     icon: '🚀', name: '超越史高',         desc: '拿到超越 USCCG 史高的 UR 浮动开卡奖励',      reward: 700,  prog: () => [mem.stats.beyond, 1] },
    { id: 'popup',      icon: '🫥', name: '弹窗监狱常客',     desc: '批卡成功但触发弹窗，无开卡奖励',             reward: 250,  prog: () => [mem.stats.popup, 1] },
    { id: 'floor500',   icon: '🪜', name: '$500 地板羞辱',    desc: '在 US Bank 或 Capital One 批出 $500 地板额度', reward: 450, prog: () => [mem.stats.floorLimits || 0, 1] },
    { id: 'nll',        icon: '🏄', name: 'NLL 冲浪手',       desc: '通过 AmEx NLL 无终身限制链接成功批卡',       reward: 650,  prog: () => [mem.stats.nllWins || 0, 1] },
    { id: 'nllmaster',  icon: '🌊', name: 'NLL 破限宗师',     desc: '用 NLL 打破 AmEx 1/Lifetime 或同系列限制拿到开卡奖', reward: 800, prog: () => [mem.stats.nllBypassed || 0, 1] },
    { id: 'amexfamily', icon: '🪜', name: '运通梯子踩坑',     desc: '遭遇 AmEx 同系列 Family Language 限制拦截',  reward: 350, prog: () => [mem.stats.familyBlocked || 0, 1] },
    { id: 'mdd',        icon: '🧙', name: 'MDD 奇技淫巧',     desc: '触发同月连申双卡 MDD 奇技淫巧彩蛋',          reward: 600,  prog: () => [mem.stats.mddWins || 0, 1] },
    { id: 'retention',  icon: '🙏', name: '顶级要饭人',       desc: '卡片满 12 个月周年化缘 Retention Offer 成功', reward: 600,  prog: () => [mem.stats.retentionWins || 0, 1] },
    { id: 'frpass',     icon: '📑', name: '4506-C 幸存者',    desc: '遭遇 AmEx FR / Chase 风控审查并安全过关',    reward: 750,  prog: () => [mem.stats.frSurvived || 0, 1] },
    { id: 'shutdown',   icon: '☠️', name: '喜提杀全家',       desc: '在风控审查中惨遭银行强关持卡',               reward: 500,  prog: () => [mem.stats.shutdowns || 0, 1] },

    { id: 'score800',   icon: '🏅', name: '800 俱乐部',       desc: '信用分达到 800 Exceptional',                 reward: 650,  prog: () => [mem.stats.maxScore, 800] },
    { id: 'score650',   icon: '📉', name: '信用透支',         desc: '信用分跌破 650',                             reward: 300,  prog: () => [mem.stats.minScore <= 650 ? 1 : 0, 1] },
    { id: 'score600',   icon: '🆘', name: '信用破产边缘',     desc: '信用分跌破 600 Poor',                        reward: 450,  prog: () => [mem.stats.minScore < 600 ? 1 : 0, 1] },
    { id: 'highsave',   icon: '🧯', name: '账单拆弹专家',     desc: '在 70%+ 高危使用率月份购买还清账单救命',     reward: 450,  prog: () => [mem.stats.highUtilSaves || 0, 1] },
    { id: 'clawback',   icon: '🪝', name: 'Clawback 受害者',  desc: '持卡未满 12 个月卖卡触发银行爬回扣减',       reward: 250,  prog: () => [mem.stats.clawbacks || 0, 1] },
    { id: 'refer',      icon: '🎁', name: 'Refer 传销大师',   desc: '成功兑换好友 Refer 推荐码或批卡回执码',      reward: 450,  prog: () => [mem.stats.refersUsed || 0, 1] },
    { id: 'banks6',     icon: '🏦', name: '全美大行通吃',     desc: '同时持有 6 家以上不同银行的信用卡',          reward: 750,  prog: () => [new Set(openAccounts().map((a) => a.issuer)).size, 6] },
    { id: 'urcard',     icon: '✨', name: '真神降临',         desc: '图鉴解锁第一张 UR 口碑神卡',                 reward: 500,  prog: () => [mem.seen.filter((id) => BY_ID[id]?.rep === 'UR').length, 1] },
    { id: 'ur5',        icon: '👑', name: '泥潭五神',         desc: '图鉴解锁 5 张 UR 口碑神卡',                  reward: 1200, prog: () => [mem.seen.filter((id) => BY_ID[id]?.rep === 'UR').length, 5] },
    { id: 'dex50',      icon: '📚', name: '图鉴 50',          desc: '图鉴解锁 50 张不同信用卡',                   reward: 700,  prog: () => [mem.seen.length, 50] },
    { id: 'dex150',     icon: '🗺️', name: '图鉴 150',         desc: '图鉴解锁 150 张不同信用卡',                  reward: 1500, prog: () => [mem.seen.length, 150] },
    { id: 'bonus10k',   icon: '💰', name: '万元户',           desc: '累计获批开卡奖励估值 $10,000',               reward: 700,  prog: () => [mem.stats.totalBonus, 10000] },
    { id: 'seller',     icon: '🏷️', name: '无情关卡人',       desc: '在市场卖出（关闭）3 张持卡',                 reward: 300,  prog: () => [mem.stats.sold, 3] },
    { id: 'xfer',       icon: '🔐', name: '数据迁徙者',       desc: '生成或导入一次离线加密移动码',               reward: 250,  prog: () => [mem.stats.xfers || 0, 1] },
    { id: 'retgank',    icon: '🤡', name: '化缘反被 Gank',    desc: '周年化缘激怒客服遭遇砍额度、风控巡检或误关卡', reward: 450,  prog: () => [mem.stats.retGanks || 0, 1] },
    { id: 'citiit',     icon: '📠', name: '花旗渣 IT 受害者', desc: '触发 Citi 网页 500 白屏 / 传真机重复 HP 彩蛋', reward: 350,  prog: () => [mem.stats.citiIt || 0, 1] },
    { id: 'pujcancel',  icon: '🏃', name: '弹窗光速撤退',     desc: '触发 AmEx 弹窗后选择取消，0 Hard Pull 无损脱身', reward: 300, prog: () => [mem.stats.pujCancels || 0, 1] },
    { id: 'lounge',     icon: '☕', name: '休息室摸鱼王',     desc: '在银行休息室累计完成 5 局街机小游戏',         reward: 300,  prog: () => [mem.stats.loungeGames || 0, 5] },
    { id: 'zhait',      icon: '🎰', name: '渣 IT 救我狗命',   desc: '头铁硬申触发罕见渣 IT 漏洞奇迹批卡',           reward: 1500, prog: () => [mem.stats.zhaItWins || 0, 1] },
    { id: 'builder',    icon: '🛡️', name: '信用重建毕业生',   desc: '完成 3 个月 USCCG Credit Builder 计划顺利毕业', reward: 500, prog: () => [mem.stats.builderGrads || 0, 1] },
    { id: 'sockdrawer', icon: '🧹', name: '抽屉卡保活大师',   desc: '在「持卡管理」对 3 张 0 年费卡刷 $1 保活',      reward: 300,  prog: () => [mem.stats.sockSwipes || 0, 3] },
    { id: 'inactclose', icon: '💤', name: '抽屉吃灰惨案',     desc: '连续 5 次未点击 0 年费卡保活提醒被银行自动关卡', reward: 200,  prog: () => [mem.stats.inactCloses || 0, 1] },
    { id: 'amexsp',     icon: '✨', name: 'AmEx 软拉大师',    desc: '凭借已有 AmEx 持卡触发 3 次 0 HP Soft Pull',   reward: 400,  prog: () => [mem.stats.amexSoftPulls || 0, 3] },
    { id: 'ritzpc',     icon: '🔄', name: '转卡炼金术',       desc: '通过同银行产品线累计完成 3 次 0 HP 转卡',        reward: 650, prog: () => [mem.stats.productChanges || 0, 3] },
    { id: 'c1triple',   icon: '💀', name: '三局全拉受害者',   desc: '亲身体验 Capital One 传说中的三局全拉',         reward: 350,  prog: () => [mem.stats.c1TriplePulls || 0, 1] },
    { id: 'q5bonus',    icon: '💰', name: '季度 5% 薅毛王',   desc: '累计领取 2 次季度 5% 轮换返现分红',            reward: 400,  prog: () => [mem.stats.q5Payouts || 0, 2] },
    { id: 'plastic_fake', icon: '🪪', name: '塑料假卡受害者', desc: '拆开预批信结果摸到一张银行塑料假卡',           reward: 350,  prog: () => [mem.stats.dummySeen || 0, 1] },
    { id: 'shredder_pro', icon: '✂️', name: '垃圾信碎纸机',   desc: '累计剪碎或撕胶留念 5 张预批塑料假卡',          reward: 600,  prog: () => [(mem.stats.dummyShredded || 0) + (mem.stats.dummyKept || 0), 5] },
  ];

  const bannerQueue = [];
  let bannerBusy = false;
  function syncTravelWalletAndMilestones(notify = true) {
    if (!REDEEM) return false;
    const syncRes = REDEEM.syncWalletFromAccounts(mem, BY_ID, R.diffDays);
    let changed = Boolean(syncRes.newlyCredited.length || syncRes.newlyClawed.length);
    if (notify && syncRes.wentNegative.length) {
      const negStr = syncRes.wentNegative.map((x) => `${x.currency} ${fmt(x.balance)}`).join(', ');
      toast(I18N.getLang() === 'en'
        ? `☠️ Clawback pushed points negative (${negStr})! Earn more to clear debt.`
        : `☠️ 未满 12 月关卡触发爬回，点数账户变为负数（${negStr}）！需新赚点数填平。`, 4500);
      addLog('credit', `☠️ Points Clawback Negative Balance: ${negStr}`);
    }
    const unlockedMs = REDEEM.checkTravelMilestones(mem);
    if (unlockedMs.length) {
      changed = true;
      for (const m of unlockedMs) {
        const pts = Number(m.reward?.pts || 0);
        if (pts > 0) mem.points += pts;
        if (m.reward?.env) addEnvelopesWithCap(m.reward.env, 1, null);
        addLog('event', `🏆 Milestone: ${m.en} (+◆${fmt(pts)}${m.reward?.env ? ` + ${m.reward.env}` : ''})`, pts ? { dPts: pts } : undefined);
        if (notify) {
          bannerQueue.push({
            id: m.id,
            icon: m.icon,
            name: m.zh,
            nameEn: m.en,
            reward: pts,
            isTravelMilestone: true,
          });
        }
      }
      if (notify) {
        renderTop();
        runBanners();
      }
      if (route === 'dex') renderDex();
    }
    return changed;
  }

  function checkTrophies() {
    const prevMax = mem.stats?.maxScore;
    trackScore();
    const travelChanged = syncTravelWalletAndMilestones(true);
    const unlocked = [];
    for (const tr of TROPHIES) {
      if (mem.trophies.includes(tr.id)) continue;
      const [c, n] = tr.prog();
      if (c >= n) { mem.trophies.push(tr.id); mem.points += tr.reward; unlocked.push(tr); }
    }
    if (unlocked.length || travelChanged || mem.stats?.maxScore !== prevMax) save();
    if (unlocked.length) { renderTop(); bannerQueue.push(...unlocked); runBanners(); }
  }
  async function runBanners() {
    if (bannerBusy) return;
    bannerBusy = true;
    const el = $('trophyBanner');
    while (bannerQueue.length) {
      const tr = bannerQueue.shift();
      const tx = tr.isTravelMilestone
        ? { name: I18N.getLang() === 'en' ? tr.nameEn : tr.name }
        : I18N.trophyText(tr);
      const kicker = tr.isTravelMilestone ? 'MILESTONE UNLOCKED' : 'TROPHY UNLOCKED';
      el.innerHTML = `<span class="tb-icon">${tr.icon}</span><span class="tb-text"><small>${kicker}</small><b>${esc(tx.name)}</b></span><span class="tb-pts">+◆${fmt(tr.reward)}</span>`;
      el.classList.add('show');
      SFX.trophy();
      await wait(2400);
      el.classList.remove('show');
      await wait(450);
    }
    bannerBusy = false;
  }
  function updateRuleStats() {
    const r = R.evaluateAllRules(mem.simDate || mem.lastAppDate || '2025-01-15', mem.accounts, mem.inquiries);
    mem.stats.maxChase524 = Math.max(mem.stats.maxChase524, r.chase524.count);
    mem.stats.maxAmexSlots = Math.max(mem.stats.maxAmexSlots, r.amex.slots);
    mem.stats.maxAmexChargeSlots = Math.max(mem.stats.maxAmexChargeSlots || 0, r.amex.chargeSlots || 0);
  }

  // Dynamic Chase 5/24 exact-jump calculator (20% per-month discount vs +6m Time Machine, min 800 pts)
  function getChase524JumpInfo(refDateISO) {
    const ref = refDateISO || mem.simDate || '2025-01-01';
    const info = R.monthsToClearChase524 ? R.monthsToClearChase524(ref, mem.accounts) : null;
    if (!info || !info.months) return null;
    const price = Math.max(800, info.months * 400);
    return { ...info, price };
  }

  // Targeted Chase Black Star Offer roll (co-branded 25%, core Chase 12%, +5% on boosted mail)
  function rollBlackStar(card, boosted = false) {
    if (!card || card.issuer !== 'Chase') return false;
    const cobrand = R.isChaseCobrand ? R.isChaseCobrand(card) : false;
    const p = (cobrand ? 0.25 : 0.12) + (boosted ? 0.05 : 0);
    return Math.random() < p;
  }

  // Targeted AmEx NLL (No Lifetime Language) roll:
  // - 100% guaranteed inside an AmEx NLL Mailer ('nll')
  // - 0% on Friend Referrals ('refer') to prevent referral farming
  // - Wild NLL surprise on any drawn AmEx card (excl. Centurion): 8% base, 14% if LL/Family-blocked, +6% on boosted mail!
  function rollWildNll(card, boosted = false, envType = '') {
    if (!card || card.issuer !== 'AmEx') return false;
    if (envType === 'nll') return true;
    if (envType === 'refer') return false;
    if (card.id === 'american-express-centurion-card') return false;
    const ownedEver = (mem.everOwned || []).includes(card.id) || (mem.accounts || []).some((a) => a.cardId === card.id);
    const famBlocked = !ownedEver && Boolean(R.checkAmexFamilyBlock && R.checkAmexFamilyBlock(card, mem.accounts, mem.everOwned));
    const p = ((ownedEver || famBlocked) ? 0.14 : 0.08) + (boosted ? 0.06 : 0);
    return Math.random() < p;
  }

  // Surprise bonus AmEx NLL Mailer slipped into Monthly Mailbox (16% base, 22% if player already owns >=2 AmEx cards; expires in 2 months)
  function rollMonthlyNllMailer(nextYm) {
    const amexHistory = (mem.accounts || []).filter((a) => a.issuer === 'AmEx').length;
    const p = amexHistory >= 2 ? 0.22 : 0.16;
    if (Math.random() >= p) return false;
    mem.envelopes.nll = (mem.envelopes.nll || 0) + 1;
    mem.timedOffers = mem.timedOffers || [];
    mem.timedOffers.push({ type: 'nll', expMonth: nextYm, boosted: false });
    mem.stats.nllEnvsFound = (mem.stats.nllEnvsFound || 0) + 1;
    return true;
  }

  function effectiveOfferDate(o) {
    const sim = mem.simDate || '2025-01-01';
    if (!o || !o.date) return sim;
    return o.date < sim ? sim : o.date;
  }

  function offerRuleOpts(o) {
    return {
      blackStar: Boolean(o && o.blackStar),
      isNll: Boolean(o && o.isNll),
      everOwned: mem.everOwned || [],
      amexGreed: Number(mem.issuerGreed?.AmEx || 0),
      amexFrozen: Boolean(mem.issuerFreeze?.AmEx && mem.issuerFreeze.AmEx > curMonth()),
      batchApprovedUids: Array.isArray(cur?.batchApprovedUids) ? cur.batchApprovedUids : [],
    };
  }

  /* ---------------- Router (Indestructible Navigation + View Transitions) ---------------- */
  const ROUTE_ORDER = ['home', 'draw', 'dex', 'market', 'redeem'];
  let route = 'home';
  let initialRouteDone = false;
  let activeVT = null;

  function runViewTransition(updateFn, dir = 'none', focusEl = null) {
    const canVT = Boolean(
      initialRouteDone
      && typeof document.startViewTransition === 'function'
      && animSpeed !== 'none'
      && !prefersReducedMotion()
      && !document.querySelector('dialog[open]')
    );
    if (!canVT) {
      updateFn();
      if (focusEl) { focusEl.setAttribute('tabindex', '-1'); focusEl.focus({ preventScroll: true }); }
      return;
    }
    if (activeVT) {
      try { activeVT.skipTransition(); } catch (_) {}
      activeVT = null;
    }
    const root = document.documentElement;
    if (dir && dir !== 'none') root.dataset.vtDir = dir;
    else delete root.dataset.vtDir;
    let ran = false;
    try {
      const tr = document.startViewTransition(() => {
        ran = true;
        updateFn();
      });
      activeVT = tr;
      tr.updateCallbackDone.catch(() => {
        if (!ran) { ran = true; updateFn(); }
      });
      tr.finished.catch(() => {}).finally(() => {
        if (activeVT === tr) activeVT = null;
        delete root.dataset.vtDir;
        if (!ran) { ran = true; updateFn(); }
        if (focusEl) { focusEl.setAttribute('tabindex', '-1'); focusEl.focus({ preventScroll: true }); }
      });
    } catch (_) {
      delete root.dataset.vtDir;
      if (!ran) updateFn();
      if (focusEl) { focusEl.setAttribute('tabindex', '-1'); focusEl.focus({ preventScroll: true }); }
    }
  }

  function go(name, opts = {}) {
    if (name === 'trophy') {
      dexTab = 'trophies';
      name = 'dex';
    }
    if (!['home', 'draw', 'dex', 'redeem', 'market'].includes(name)) name = 'home';
    // Keep URL hash & browser history cleanly in sync so clicking Home or Back NEVER deadlocks!
    if (location.hash !== `#${name}`) {
      try {
        if (initialRouteDone && !opts.fromPop) history.pushState(null, '', `#${name}`);
        else history.replaceState(null, '', `#${name}`);
      } catch (_) { location.hash = name; }
    }
    const prevIdx = ROUTE_ORDER.indexOf(route);
    const nextIdx = ROUTE_ORDER.indexOf(name);
    const dir = !initialRouteDone || prevIdx === nextIdx ? 'none' : (nextIdx > prevIdx ? 'fwd' : 'back');
    const activeDomView = document.querySelector('.view.active')?.dataset?.view;
    const changed = route !== name || activeDomView !== name || !initialRouteDone;
    if (name !== 'draw') {
      settleDrawOnLeave();
    }
    if (name !== 'dex') {
      destroyDexBankTs();
    }
    route = name;

    const applyRoute = () => {
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.dataset.view === name));
      document.querySelectorAll('[data-route]').forEach((a) => a.classList.toggle('active', a.dataset.route === name));
      if (name === 'home') renderHome();
      if (name === 'draw') enterDraw();
      if (name === 'dex') renderDex();
      if (name === 'redeem') REDEEM_UI?.render();
      if (name === 'market') renderMarket();
      GUIDE?.syncCoach?.(false);
      window.scrollTo({ top: 0, behavior: 'instant' });
    };

    const heading = changed ? document.querySelector(`#view-${name} h1`) : null;
    if (changed) runViewTransition(applyRoute, dir, initialRouteDone ? heading : null);
    else applyRoute();
    initialRouteDone = true;
    syncEnvTiltLoop();
  }

  function refreshAllUI() {
    applyStaticI18n();
    renderTop();
    if (route === 'home') renderHome();
    if (route === 'dex') renderDex();
    if (route === 'redeem') REDEEM_UI?.render();
    if (route === 'market') renderMarket();
    if (route === 'draw') {
      enterDraw();
    }
    if ($('postDialog')?.open) {
      if (postDialogMode === 'quarter') openQuarterCrate();
      else openPostOffice();
    }
    if ($('dataDialog')?.open) renderDataDialog();
    if ($('calendarDialog')?.open) renderCalendarDialog();
    if ($('loungeDialog')?.open && loungeView === 'menu') renderLoungeDialog();
    if ($('builderDialog')?.open) renderBuilderDialog();
    if ($('logDialog')?.open) renderLogDialog();
    if (!$('offlineScreen').hidden) renderOfflineScreen();
    GUIDE?.syncCoach?.(false);
  }

  /* ---------------- HOME ---------------- */
  let showFactorTips = false;
  function capRing(cur, max, cls) {
    const k = clamp(max ? cur / max : 0, 0, 1);
    const C = 2 * Math.PI * 15;
    return `<svg class="cap-ring ${cls || ''}" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="cr-track"/><circle cx="18" cy="18" r="15" class="cr-fill" stroke-dasharray="${(C * k).toFixed(2)} ${C.toFixed(2)}"/></svg>`;
  }
  function renderLoungeStrip() {
    const el = $('openLoungeBtn');
    if (!el) return;
    ensureLoungeMonth();
    const p = mem.loungePts || 0, sc = mem.loungeScore || 0;
    el.innerHTML = `
      <span class="ls-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M6 9h12a3 3 0 0 1 3 3v2a4 4 0 0 1-4 4h-1.2l-1.8-2h-4l-1.8 2H7a4 4 0 0 1-4-4v-2a3 3 0 0 1 3-3ZM8 12v3M6.5 13.5h3M15.5 12.5h.01M17.5 14.5h.01"/></svg></span>
      <span class="ls-main"><b>${esc(t('lgQuickTitle'))}</b><small>${esc(t('lgQuickSub'))}</small></span>
      <span class="ls-cap">${capRing(p, LOUNGE_MAX_PTS, 'gold')}<span><b>◆${fmt(p)}</b><small>/${fmt(LOUNGE_MAX_PTS)}</small></span></span>
      <span class="ls-cap">${capRing(sc, LOUNGE_MAX_SCORE, 'green')}<span><b>+${sc}</b><small>/${LOUNGE_MAX_SCORE} FICO</small></span></span>
      <span class="ls-go" aria-hidden="true">→</span>`;
  }
  const MONTH_SHORT_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const MONTH_SHORT_ZH = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
  function parseYmParts(ym) {
    const [yr = '2025', mo = '01'] = String(ym || '2025-01').split('-');
    const idx = clamp((Number(mo) || 1) - 1, 0, 11);
    return {
      yr,
      mo: String(idx + 1).padStart(2, '0'),
      mon: I18N.getLang() === 'en' ? MONTH_SHORT_EN[idx] : MONTH_SHORT_ZH[idx],
    };
  }

  let pendingAnnivAfterFlip = false;
  let monthFlipDocking = false;
  function animateFlipCalToSide(dlg) {
    if (monthFlipDocking || !dlg || !dlg.open) return;
    if (animSpeed === 'none' || prefersReducedMotion()) {
      dlg.close('ok');
      return;
    }
    const calEl = dlg.querySelector('#mflipBigCal');
    const homeLeaf = $('homeCalLeaf');
    const homeRect = homeLeaf ? homeLeaf.getBoundingClientRect() : null;
    const targetEl = (homeRect && homeRect.width > 10 && homeRect.height > 10) ? homeLeaf : document.querySelector('.brand');
    const toRect = targetEl ? targetEl.getBoundingClientRect() : null;
    if (!calEl || !toRect || toRect.width < 10) {
      dlg.close('ok');
      return;
    }

    monthFlipDocking = true;
    const fromRect = calEl.getBoundingClientRect();
    const scale = clamp(toRect.width / Math.max(1, fromRect.width), 0.18, 0.8);
    const dx = (toRect.left + toRect.width / 2) - (fromRect.left + fromRect.width / 2);
    const dy = (toRect.top + toRect.height / 2) - (fromRect.top + fromRect.height / 2);

    dlg.classList.add('is-docking');
    calEl.style.transition = `transform ${ms(520)}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${ms(480)}ms ease-in`;
    calEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    calEl.style.opacity = '0.25';

    setTimeout(() => {
      dlg.classList.remove('is-docking');
      monthFlipDocking = false;
      if (dlg.open) dlg.close('ok');
      if (homeLeaf && homeRect && homeRect.width > 10) {
        homeLeaf.classList.remove('cal-landed');
        void homeLeaf.offsetWidth;
        homeLeaf.classList.add('cal-landed');
        setTimeout(() => homeLeaf.classList.remove('cal-landed'), 650);
      }
    }, ms(530));
  }

  function openMonthFlipDialog(sum) {
    const dlg = $('monthFlipDialog');
    const body = $('monthFlipBody');
    if (!dlg || !body || !sum) {
      if (sum && sum.annivDue) setTimeout(checkAnniversaryEvent, ms(320));
      return;
    }
    SFX.monthFlip();
    const oldP = parseYmParts(sum.oldYm);
    const newP = parseYmParts(sum.newYm);
    const dScore = sum.s1 - sum.s0;
    const scoreCls = dScore > 0 ? 'up' : (dScore < 0 ? 'down' : 'flat');
    const scoreBadge = dScore > 0 ? `+${dScore}` : (dScore < 0 ? `${dScore}` : '±0');
    const totalPayout = (sum.stipend || 0) + (sum.portfolioDiv || 0);
    const payoutSub = sum.fromTimeMachine
      ? t('mflipTmNoPay')
      : sum.portfolioDiv > 0
        ? t('mflipPayoutSub', { s: fmt(sum.stipend || 0), d: fmt(sum.portfolioDiv || 0) })
        : t('mflipPayoutBase');

    // Minimal visual icon chips (only notable events — zero text clutter!)
    const chips = [];
    if (sum.mailReady) {
      chips.push(`<span class="mf-chip ok"><i></i><b>✉</b>${esc(t('mflipMailReady'))}</span>`);
    }
    if (sum.postReady) {
      chips.push(`<span class="mf-chip ok"><i></i><b>📮</b>${esc(t('mflipPostReady'))}</span>`);
    }
    if (sum.quarterReady) {
      chips.push(`<span class="mf-chip gold"><i></i><b>🎁</b>${esc(t('mflipQuarterReady'))}</span>`);
    }
    if (sum.c524Delta < 0) {
      chips.push(`<span class="mf-chip ok"><i></i><b>5/24</b>${sum.c524Now}/5 (${sum.c524Delta})</span>`);
    }
    if (sum.builderInfo) {
      const bLbl = sum.builderInfo.graduated
        ? `${t('mflipBldGrad')} +◆${fmt(sum.builderInfo.ptsGain)}`
        : `CB ${sum.builderInfo.monthsDone}/3 +◆${fmt(sum.builderInfo.ptsGain)}`;
      chips.push(`<span class="mf-chip gold"><i></i><b>CB</b>${esc(bLbl)}</span>`);
    }
    if (sum.q5Info && sum.q5Info.pts > 0) {
      chips.push(`<span class="mf-chip ok"><i></i><b>5%</b>${esc(t('mflipQ5', { q: sum.q5Info.quarter, pts: fmt(sum.q5Info.pts) }))}</span>`);
    }
    if (sum.sockInfo && sum.sockInfo.dueCount > 0) {
      chips.push(`<span class="mf-chip warn"><i></i><b>💳</b>${esc(t('mflipSockDue', { n: sum.sockInfo.dueCount }))}</span>`);
    }
    if (sum.sockInfo && sum.sockInfo.closedCount > 0) {
      chips.push(`<span class="mf-chip bad"><i></i><b>✕</b>${esc(t('mflipSockClosed', { n: sum.sockInfo.closedCount }))}</span>`);
    }
    if (sum.expiredCount > 0) {
      chips.push(`<span class="mf-chip warn"><i></i><b>⚡</b>${esc(t('mflipExp', { n: sum.expiredCount }))}</span>`);
    }
    if (sum.annivDue) {
      chips.push(`<span class="mf-chip gold"><i></i><b>🎂</b>${esc(t('mflipAnniv'))}</span>`);
    }

    body.innerHTML = `
      <div class="mflip-stage ${animSpeed === 'none' ? 'no-anim' : ''}" aria-hidden="true">
        <div class="mflip-cal" id="mflipBigCal">
          <span class="mflip-rings"><i></i><i></i><i></i><i></i></span>
          ${sum.months > 1 ? `<span class="mflip-jump">+${sum.months}M</span>` : ''}
          <div class="mflip-leaf under">
            <span class="mflip-yr">${esc(newP.yr)}</span>
            <b class="mflip-mo">${esc(newP.mo)}</b>
            <span class="mflip-mon">${esc(newP.mon)}</span>
          </div>
          <div class="mflip-leaf over">
            <span class="mflip-yr">${esc(oldP.yr)}</span>
            <b class="mflip-mo">${esc(oldP.mo)}</b>
            <span class="mflip-mon">${esc(oldP.mon)}</span>
          </div>
        </div>
      </div>

      <div class="mflip-reveal-panel">
        <h1 class="mflip-title" id="mflipTitle">${esc(sum.oldYm)} <span class="mflip-arr">→</span> <em>${esc(sum.newYm)}</em></h1>

        <div class="mflip-metrics">
          <div class="mf-card">
            <div class="mf-head">
              <span>${esc(t('mflipScore'))}</span>
              <em class="mf-delta ${scoreCls}">${esc(scoreBadge)}</em>
            </div>
            <div class="mf-nums"><small>${sum.s0}</small><span>→</span><b class="${scoreCls}" id="mflipScoreNum">${sum.s0}</b></div>
          </div>
          <div class="mf-card mf-card-pay">
            <div class="mf-head">
              <span>${esc(t('mflipPayout'))}</span>
              <em class="mf-delta ${sum.fromTimeMachine ? 'flat' : 'gold'}">${sum.fromTimeMachine ? '—' : '+◆'}</em>
            </div>
            <div class="mf-nums"><b class="${sum.fromTimeMachine ? 'flat' : 'gold'}" id="mflipPayNum">${sum.fromTimeMachine ? '◆0' : `+◆${fmt(totalPayout)}`}</b></div>
            <small class="mf-sub">${esc(payoutSub)}</small>
          </div>
        </div>

        ${chips.length ? `<div class="mf-chips">${chips.join('')}</div>` : ''}

        <div class="mflip-foot">
          <button type="button" class="btn-gold mflip-go" id="mflipCloseBtn" autofocus>${esc(t('mflipConfirm', { ym: sum.newYm }))}</button>
        </div>
      </div>`;

    pendingAnnivAfterFlip = Boolean(sum.annivDue);
    monthFlipDocking = false;
    dlg.classList.remove('is-docking');
    $('mflipCloseBtn')?.addEventListener('click', () => animateFlipCalToSide(dlg));
    if (!dlg.open) dlg.showModal();

    // Smooth FICO number count-up synced right as the 3D calendar leaf reveals the new month!
    const scoreEl = $('mflipScoreNum');
    if (scoreEl) {
      if (animSpeed === 'none' || sum.s0 === sum.s1) {
        scoreEl.textContent = String(sum.s1);
      } else {
        const startT = performance.now() + ms(420);
        const dur = ms(620);
        const stepScore = (nowT) => {
          if (!dlg.open) return;
          if (nowT < startT) { requestAnimationFrame(stepScore); return; }
          const k = clamp((nowT - startT) / Math.max(1, dur), 0, 1);
          const eased = 1 - Math.pow(1 - k, 3);
          scoreEl.textContent = String(Math.round(sum.s0 + (sum.s1 - sum.s0) * eased));
          if (k < 1) requestAnimationFrame(stepScore);
        };
        requestAnimationFrame(stepScore);
      }
    }
  }

  function renderHome() {
    const h = new Date().getHours();
    $('greetTitle').textContent = h < 5 ? t('greetNight') : h < 12 ? t('greetMorning') : h < 18 ? t('greetAfternoon') : t('greetEvening');
    REDEEM_UI?.renderHomeStrip();

    const rep = creditReport();
    const ymStr = String(rep.ref || '2025-01-01').slice(0, 7);
    if ($('simMonthBadge')) $('simMonthBadge').textContent = ymStr;
    const cp = parseYmParts(ymStr);
    if ($('homeCalYr')) $('homeCalYr').textContent = cp.yr;
    if ($('homeCalMo')) $('homeCalMo').textContent = cp.mo;
    if ($('homeCalMon')) $('homeCalMon').textContent = cp.mon;
    $('scoreVal').textContent = String(rep.score);
    $('scoreLabel').textContent = scoreLabel(rep.score);
    requestAnimationFrame(() => { $('gFill').style.strokeDashoffset = String(264 * (1 - (rep.score - 300) / 550)); });

    const fWrap = $('factors');
    fWrap.className = `factors ${showFactorTips ? 'show-tips' : ''}`;
    fWrap.innerHTML = rep.factors.map((f) => `
      <div class="fx-row">
        <span class="fx-name">${esc(f.name)}<small>${f.w}</small></span>
        <span class="fx-val q-${f.cls}">${esc(f.val)}</span>
        <div class="fx-bar"><i class="q-${f.cls}-bg" style="width:${Math.round(f.q * 100)}%"></i></div>
        <span class="fx-tip">${esc(f.tip)}</span>
      </div>`).join('');

    const r = R.evaluateAllRules(rep.ref, mem.accounts, mem.inquiries);
    $('statCards').textContent = String(openAccounts().length);
    $('statLimit').textContent = `$${fmt(rep.cardLimit + (mem.baseLimitBoost || 0) + (mem.creditBuilder?.active ? (mem.creditBuilder.limit || 300) : 0))}`;
    $('stat524').textContent = `${r.chase524.count}/5`;

    // USCCG Credit Builder low-score banner (<670 FICO or currently active)
    const bb = $('builderBanner');
    if (bb) {
      const cb = mem.creditBuilder;
      const inCool = Boolean(mem.builderCoolUntil && curMonth() < mem.builderCoolUntil);
      const showBuilder = Boolean((cb && cb.active) || (rep.score < BUILDER_SCORE_THRESHOLD && !inCool));
      bb.hidden = !showBuilder;
      if (showBuilder) {
        const isAct = Boolean(cb && cb.active);
        const reb = isAct && (cb.deposit || 0) > 0 ? 1200 : 900;
        bb.className = `builder-banner ${isAct ? 'active' : ''}`.trim();
        const md = isAct ? (cb.monthsDone || 0) : 0;
        bb.innerHTML = `
          <span class="bb-art" aria-hidden="true"><i></i><em>CB</em></span>
          <div class="bb-main">
            <div class="bb-title"><b>Credit Builder</b><span class="bb-tag">${esc(isAct ? t('bldBannerTagAct', { m: md }) : t('bldBannerTagLow'))}</span></div>
            ${isAct ? `
              <div class="bb-steps">${[1, 2, 3].map((i) => `<i class="${i <= md ? 'done' : i === md + 1 ? 'cur' : ''}"></i>`).join('')}<span class="bb-reb">◆${fmt(reb)}<small>/${esc(t('uMo'))}</small></span></div>` : `
              <div class="bb-chips">
                <span><b>0</b> HP</span>
                <span class="up"><b>+12–18</b> FICO</span>
                <span class="up"><b>−12%</b> ${esc(t('bldStatUtil'))}</span>
                <span class="gold"><b>◆900+</b>/${esc(t('uMo'))}</span>
              </div>`}
          </div>
          <button type="button" class="claim-btn shrink-0" id="builderBannerBtn">${esc(t(isAct ? 'bldBannerBtnManage' : 'bldBannerBtnOpen'))}</button>`;
        $('builderBannerBtn')?.addEventListener('click', openBuilderDialog);
      }
    }

    // Zero-AF Sock-Drawer Keep-Alive Reminder (NEVER auto-closes; directs player to My Cards to click swipe!)
    const dueCards = openAccounts().filter((a) => a.needsUse && (BY_ID[a.cardId]?.af || 0) === 0);
    if ($('kpiCardsDot')) $('kpiCardsDot').hidden = !dueCards.length;
    if ($('mSellBadge')) {
      $('mSellBadge').hidden = !dueCards.length;
      $('mSellBadge').textContent = String(dueCards.length);
    }
    const sb = $('sockBanner');
    if (sb) {
      sb.hidden = !dueCards.length;
      if (dueCards.length) {
        sb.innerHTML = `
          <div class="sock-banner-head">
            <span class="sock-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" d="M3.5 6.5h17v11h-17zM3.5 10h17M7 14.5h4"/></svg></span>
            <div>
              <b>${esc(t('sockTitle2', { n: dueCards.length }))}</b>
              <small style="display:block;margin-left:0">${esc(t('sockHint'))}</small>
            </div>
            <button type="button" class="claim-btn shrink-0" id="goHeldSwipeBtn" style="margin-left:auto">${esc(t('sockGoWallet'))}</button>
          </div>
          <div class="sock-list">
            ${dueCards.slice(0, 4).map((a) => {
              const st = Math.max(1, Math.min(20, Math.round(Number(a.missedUseReminders || 1))));
              return `
              <span class="sock-item ${st >= 4 ? 'danger' : ''}">
                ${issuerBadge(a.issuer, 'xs')}
                <span>${esc(a.name)}</span>
                <em class="sock-strike">${st}/5</em>
              </span>`;
            }).join('')}
          </div>`;
        $('goHeldSwipeBtn')?.addEventListener('click', () => {
          mtab = 'sell';
          go('market');
        });
      }
    }

    const n = totalEnvelopes();
    const regN = regularEnvelopeCount();
    const noCdCap = isAdminOn('noCooldown');
    $('stackBadge').textContent = `×${n}`;
    if ($('mailboxCap')) {
      $('mailboxCap').textContent = `${regN} / ${noCdCap ? '∞' : MAILBOX_CAP}`;
      $('mailboxCap').classList.toggle('full', !noCdCap && regN >= MAILBOX_CAP);
    }
    $('homeStack').classList.toggle('empty', n === 0);
    const owned = TYPE_ORDER.filter((k) => envCount(k) > 0);
    const themes = [owned[0], owned[1] || owned[0], owned[2] || owned[0]].map((k) => (k ? ENV_TYPES[k].theme : ''));
    ['s1', 's2', 's3'].forEach((s, i) => { document.querySelector(`#homeStack .${s}`).className = `mini-env ${s} ${themes[i]}`; });

    renderLoungeStrip();
    renderRuleList();
    tickClaims();
    GUIDE?.renderCompass?.();
    GUIDE?.syncCoach?.(false);
    renderSiteStats();

    const sec = $('recentSec');
    sec.hidden = !mem.recent.length;
    if (mem.recent.length) {
      $('recentStrip').innerHTML = mem.recent.map((id) => {
        const c = BY_ID[id];
        return c ? `<div class="rc" data-card="${esc(c.id)}" role="button" tabindex="0" style="--tc:${TIER_GLOW[c.rep]}"><img src="${esc(c.img)}" alt="" loading="lazy" decoding="async"><span>${esc(c.name)}</span></div>` : '';
      }).join('');
    }
  }

  let mailClaimBusy = false;
  let postClaimBusy = false;
  let claimAllMailBusy = false;
  let dailyClaimBusy = false;
  let restStartBusy = false;
  let restVerifyBusy = false;
  let restVerifySkipTicks = 0;

  function tickClaims() {
    if (document.hidden) return;
    const now = nowMs();
    const ym = curMonth();
    const qKey = curQuarter(ym);
    const nq = nextQuarterInfo(ym);
    const mw = getMonthWaitInfo(now);
    const noCd = isAdminOn('noCooldown');
    const set = (rowId, btnId, timerId, ready, text, allowClickAlways) => {
      const row = $(rowId); if (!row) return;
      row.classList.toggle('ready', ready);
      $(btnId).disabled = allowClickAlways ? false : !ready;
      $(timerId).textContent = text;
    };

    // Monthly Mailbox (6 Standard): claimable immediately upon entering each new banking month!
    const mailMonthDone = !noCd && mem.mailClaimedMonth === ym;
    const mailReady = !mailMonthDone;
    const mailStatus = mailMonthDone ? t('claimedMonth') : t('readyMonth', { ym });
    set('claimMail', 'mailBtn', 'mailTimer', mailReady, mailStatus, false);

    // Monthly Post Office (6 Random): claimable once per banking month!
    const postMonthDone = !noCd && mem.postClaimedMonth === ym;
    const postReady = !postMonthDone;
    const postStatus = postMonthDone ? t('claimedMonth') : t('readyMonth', { ym });
    set('claimPost', 'postBtn', 'postTimer', postReady, postStatus, true);
    if ($('postBtn')) $('postBtn').textContent = postReady ? t('btnClaim') : t('btnEnter');

    // Quarterly Mega Crate (8 Mixed Specialty): claimable once every 3 banking months!
    const quarterDone = !noCd && mem.quarterClaimed === qKey;
    const quarterReady = !quarterDone;
    const quarterStatus = quarterDone ? t('claimedQuarter', { ym: nq.nextYm }) : t('readyQuarter', { q: qKey });
    set('claimQuarter', 'quarterBtn', 'quarterTimer', quarterReady, quarterStatus, true);
    if ($('quarterBtn')) $('quarterBtn').textContent = quarterReady ? t('btnClaim') : t('btnEnter');

    const dailyReady = noCd || (mem.dailyLast !== todayStr(now) && now >= (mem.dailyNextAt || 0));
    set('claimDaily', 'dailyBtn', 'dailyTimer', dailyReady, dailyReady ? t('readyNow') : t('comeTomorrow'), false);

    // One-Click Claim All Mail banner button (Monthly + Post Office + Quarterly)
    const readyMailSrcs = (mailReady ? 1 : 0) + (postReady ? 1 : 0) + (quarterReady ? 1 : 0);
    const readyMailTotal = (mailReady ? MAIL_QTY : 0) + (postReady ? POST_QTY : 0) + (quarterReady ? QUARTER_QTY : 0);
    const mailCapFull = !noCd && regularEnvelopeCount() >= MAILBOX_CAP;
    const camBtn = $('claimAllMailBtn');
    if (camBtn) {
      camBtn.hidden = readyMailSrcs === 0;
      if (readyMailSrcs > 0) {
        camBtn.disabled = mailCapFull;
        const metaEl = $('claimAllMailMeta');
        if (metaEl) {
          metaEl.textContent = mailCapFull
            ? t('claimAllMailCapFull', { cap: MAILBOX_CAP })
            : t('claimAllMailMeta', { n: readyMailTotal });
        }
      }
    }

    // Automatic Monthly Countdown on Home Desk Calendar (starts immediately on entering each month!)
    const wb = $('waitMonthBtn');
    const pendingPreq = pendingPreqCount();
    const waitingNextMonth = mw.leftMs > 0;
    if (wb) {
      wb.disabled = waitingNextMonth || pendingPreq > 0;
      wb.classList.toggle('preq-locked', !waitingNextMonth && pendingPreq > 0);
      wb.classList.toggle('ready-go', !waitingNextMonth && pendingPreq === 0);
      wb.textContent = pendingPreq > 0
        ? t('waitFinishPreq', { n: pendingPreq })
        : waitingNextMonth
          ? t('waitAutoCd', { t: mmss(mw.leftMs) })
          : t('waitEnterNext');
    }

    const calBox = $('homeCalCard');
    if (calBox) {
      calBox.classList.toggle('is-resting', waitingNextMonth);
      calBox.classList.toggle('is-ready', !waitingNextMonth && pendingPreq === 0);
      const bar = $('homeCalBar');
      if (bar) bar.style.width = `${(mw.progress * 100).toFixed(1)}%`;
      const sub = $('homeCalSub');
      if (sub) {
        const nextYm = R.addMonthsExact(mem.simDate || '2025-01-01', 1, 1).slice(0, 7);
        sub.textContent = pendingPreq > 0
          ? t('calPendingPreq', { n: pendingPreq })
          : waitingNextMonth
            ? t('calAutoStats', { o: mw.opened, d: mw.denom, a: mw.apps, t: mmss(mw.leftMs) })
            : (mw.apps > 2 ? t('calReadyApps', { a: mw.apps, ym: nextYm }) : t('calAutoReady', { ym: nextYm }));
      }
    }

    // Centurion Lounge opens ONLY while waiting on next-month countdown!
    const loungeOpen = waitingNextMonth;
    const lb = $('openLoungeBtn');
    if (lb) {
      lb.hidden = !loungeOpen;
      if (loungeOpen) lb.classList.toggle('pulse', true);
    }

    if ($('drawResting')) $('drawResting').hidden = true;

    const et = $('emptyTimer');
    if (et) {
      et.textContent = mailReady
        ? t('emptyMailReady', { ym })
        : postReady
          ? t('emptyPostReady', { ym })
          : quarterReady
            ? t('emptyQuarterReady', { q: qKey })
            : waitingNextMonth
              ? t('calAutoStats', { o: mw.opened, d: mw.denom, a: mw.apps, t: mmss(mw.leftMs) })
              : t('emptyAllDone', { ym });
      if ($('emptyClaimAllBtn')) {
        $('emptyClaimAllBtn').hidden = readyMailSrcs < 2;
        $('emptyClaimAllBtn').disabled = mailCapFull;
        if (readyMailSrcs >= 2) $('emptyClaimAllBtn').textContent = t('emptyClaimAllBtn', { n: readyMailTotal });
      }
      if ($('emptyClaimBtn')) {
        $('emptyClaimBtn').hidden = !mailReady;
        $('emptyClaimBtn').disabled = !mailReady;
      }
      if ($('emptyPostBtn')) {
        $('emptyPostBtn').hidden = !postReady;
        $('emptyPostBtn').disabled = !postReady;
      }
      if ($('emptyQuarterBtn')) {
        $('emptyQuarterBtn').hidden = !quarterReady;
        $('emptyQuarterBtn').disabled = !quarterReady;
      }
      if ($('emptyNextMonthBtn')) {
        $('emptyNextMonthBtn').disabled = waitingNextMonth || pendingPreq > 0;
        $('emptyNextMonthBtn').textContent = waitingNextMonth
          ? t('waitAutoCd', { t: mmss(mw.leftMs) })
          : t('emptyNextBtn');
      }
    }

    if ($('postDialog')?.open) updatePostDialogState();
    if ($('loungeDialog')?.open && loungeView === 'menu') {
      const mEl = document.querySelector('#lgBoard [data-lg-month-val]');
      if (mEl) {
        mEl.textContent = mw.leftMs > 0 ? mmss(mw.leftMs) : t('lgStCanAdvance');
        mEl.closest('.lgb-row')?.classList.toggle('st-wait', mw.leftMs > 0);
        mEl.closest('.lgb-row')?.classList.toggle('st-ok', mw.leftMs <= 0);
      } else {
        renderLoungeBoard();
      }
    }
  }

  async function claimMail(btn) {
    if (mailClaimBusy) return;
    const ym = curMonth();
    const noCd = isAdminOn('noCooldown');
    if (!noCd && mem.mailClaimedMonth === ym) { toast(t('tMailDone')); return; }
    if (!noCd && regularEnvelopeCount() >= MAILBOX_CAP) { toast(t('tCapFull', { cap: MAILBOX_CAP })); return; }

    mailClaimBusy = true;
    try {
      const nextYm = R.addMonthsExact(mem.simDate || '2025-01-01', 1, 1).slice(0, 7);
      let added = 0, dropped = 0, boostedCnt = 0;
      for (let i = 0; i < MAIL_QTY; i++) {
        // 25% chance a free monthly standard offer is a Boosted Limited-Time Offer!
        const isBoosted = Math.random() < 0.25;
        const res = addEnvelopesWithCap('standard', 1, isBoosted ? nextYm : null, isBoosted);
        added += res.added; dropped += res.dropped;
        if (res.added && isBoosted) boostedCnt++;
      }
      const gotNllMailer = rollMonthlyNllMailer(nextYm);
      mem.mailClaimedMonth = curMonth();
      mem.mailNext = 0;
      mem.stats.mailClaims++;
      addLog('mail', `${t('claimMailTitle')} (+${added}${boostedCnt ? `, ⚡${boostedCnt}` : ''}${gotNllMailer ? ', 🏄 +1 NLL' : ''}${dropped ? `, cap -${dropped}` : ''})`);
      save();
      if (gotNllMailer) {
        SFX.nllChime();
        if (animSpeed !== 'none') FX.launchConfetti('SSR');
        toast(t('tNllMailerDrop', { ym: nextYm }), 4600);
      } else {
        if (dropped > 0) toast(t('tCapPartial', { cap: MAILBOX_CAP, got: added, drop: dropped }));
        SFX.claim();
      }
      flyTo(btn, $('envChip'), gotNllMailer ? `🏄 +${added + 1}` : `✉ +${added}`);
      renderTop();
      if (route === 'home') renderHome();
      if (route === 'draw' && phase === 'idle') { renderTypeBar(); showEnvelope('preq'); }
      checkTrophies();
    } finally {
      mailClaimBusy = false;
    }
  }

  /* ---- Monthly Post Office (6 Random) & Quarterly Mega Crate (8 Mixed Specialty) ---- */
  let postDialogMode = 'post'; // 'post' | 'quarter'

  function pickFromPool(pool) {
    const total = pool.reduce((s, p) => s + p.weight, 0);
    let r = Math.random() * total;
    for (const p of pool) { r -= p.weight; if (r <= 0) return p; }
    return pool[0];
  }

  function rollPostDrop() {
    const items = [];
    for (let i = 0; i < POST_QTY; i++) items.push(pickFromPool(POST_POOL));
    if (!items.some((x) => x.type !== 'standard')) {
      items[POST_QTY - 1] = pickFromPool(POST_POOL.filter((p) => p.type !== 'standard'));
    }
    return items;
  }

  function rollQuarterDrop() {
    const items = [];
    for (let i = 0; i < QUARTER_QTY; i++) items.push(pickFromPool(QUARTER_POOL));
    // Guarantee at least 1 Epic/Legend (archive / premium / legend)
    if (!items.some((x) => x.rarity === 'epic' || x.rarity === 'legend')) {
      items[QUARTER_QTY - 1] = pickFromPool(QUARTER_POOL.filter((p) => p.rarity === 'epic' || p.rarity === 'legend'));
    }
    // Guarantee rich variety: at least 4 distinct envelope types across the 8 drops!
    const distinct = () => new Set(items.map((x) => x.type));
    let guard = 0;
    while (distinct().size < 4 && guard < 12) {
      guard++;
      const seenSet = distinct();
      const missing = QUARTER_POOL.filter((p) => !seenSet.has(p.type));
      if (!missing.length) break;
      // Replace a duplicate non-epic/non-legend slot
      const counts = {};
      items.forEach((x) => { counts[x.type] = (counts[x.type] || 0) + 1; });
      const dupIdx = items.findIndex((x) => counts[x.type] > 1 && x.rarity !== 'legend' && x.rarity !== 'epic');
      const targetIdx = dupIdx >= 0 ? dupIdx : 0;
      items[targetIdx] = pickFromPool(missing);
    }
    return items;
  }

  function renderPostDropGrid(items, isQuarter = false) {
    const box = $('postDrop');
    box.classList.toggle('q-grid', Boolean(isQuarter));
    if (!items || !items.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = items.map((it, idx) => {
      const T = ENV_TYPES[it.type];
      return `<div class="post-item r-${it.rarity}" style="animation-delay:${idx * 0.065}s">
        <div class="mini-env ${T.theme}"></div>
        <b>${esc(envName(it.type))}</b>
        <span class="post-rarity">${esc(t(`postRarity_${it.rarity}`))} · ${esc(t('shopQty', { n: T.count }))}</span>
      </div>`;
    }).join('');
  }

  function updatePostDialogState() {
    const isQ = postDialogMode === 'quarter';
    const noCd = isAdminOn('noCooldown');
    const ym = curMonth();
    const qKey = curQuarter(ym);
    const nq = nextQuarterInfo(ym);
    const ready = isQ
      ? (noCd || mem.quarterClaimed !== qKey)
      : (noCd || mem.postClaimedMonth !== ym);
    const dlg = $('postDialog');
    if (dlg) dlg.classList.toggle('is-quarter', isQ);
    if ($('postEyebrow')) $('postEyebrow').textContent = t(isQ ? 'quarterEyebrow' : 'postEyebrow');
    if ($('postTitle')) $('postTitle').textContent = t(isQ ? 'quarterTitle' : 'postTitle');
    if ($('postSub')) $('postSub').innerHTML = t(isQ ? 'quarterSub' : 'postSub');
    const btn = $('postClaimBtn');
    const goBtn = $('postGoDraw');
    const timer = $('postDialogTimer');
    btn.disabled = !ready;
    if (isQ) {
      btn.textContent = ready ? t('quarterBtnClaim') : t('quarterBtnDone', { ym: nq.nextYm });
      timer.textContent = ready
        ? t('quarterTimerReady', { q: qKey })
        : t('quarterTimerDone', { q: qKey, m: nq.monthsLeft, ym: nq.nextYm });
    } else {
      btn.textContent = ready ? t('postBtnClaim') : t('postBtnDone');
      timer.textContent = ready ? t('postTimerReady', { ym }) : t('postTimerDone');
    }
    goBtn.hidden = totalEnvelopes() === 0;
  }

  function openPostOffice() {
    postDialogMode = 'post';
    $('postOdds').innerHTML = POST_POOL.map((p) =>
      `<span class="po-pill r-${p.rarity}">${esc(envName(p.type))}<b>${p.weight}%</b></span>`
    ).join('');
    const showLast = mem.postClaimedMonth === curMonth() && mem.lastPostDropMonth === curMonth() ? mem.lastPostDrop : [];
    renderPostDropGrid(showLast, false);
    updatePostDialogState();
    if (!$('postDialog').open) $('postDialog').showModal();
  }

  function openQuarterCrate() {
    postDialogMode = 'quarter';
    $('postOdds').innerHTML = QUARTER_POOL.map((p) =>
      `<span class="po-pill r-${p.rarity}">${esc(envName(p.type))}<b>${p.weight}%</b></span>`
    ).join('');
    const qKey = curQuarter();
    const showLast = mem.quarterClaimed === qKey && mem.lastQuarterDropQ === qKey ? mem.lastQuarterDrop : [];
    renderPostDropGrid(showLast, true);
    updatePostDialogState();
    if (!$('postDialog').open) $('postDialog').showModal();
  }

  async function claimPostOffice(btn) {
    if (postClaimBusy) return;
    const isQ = postDialogMode === 'quarter';
    const noCd = isAdminOn('noCooldown');
    const ym = curMonth();
    const qKey = curQuarter(ym);
    const nq = nextQuarterInfo(ym);
    if (isQ) {
      if (!noCd && mem.quarterClaimed === qKey) { toast(t('tQuarterDone', { ym: nq.nextYm })); return; }
    } else {
      if (!noCd && mem.postClaimedMonth === ym) { toast(t('tPostDone')); return; }
    }
    if (!noCd && regularEnvelopeCount() >= MAILBOX_CAP) { toast(t('tCapFull', { cap: MAILBOX_CAP })); return; }

    postClaimBusy = true;
    try {
      const drops = isQ ? rollQuarterDrop() : rollPostDrop();
      const nextYm = R.addMonthsExact(mem.simDate || '2025-01-01', 1, 1).slice(0, 7);
      let totalAdded = 0, totalDropped = 0;
      const acceptedDrops = [];
      for (const d of drops) {
        const isNllEnv = d.type === 'nll';
        const rollLimited = !isNllEnv && Math.random() < (d.type === 'standard' ? 0.20 : 0.40);
        const exp = isNllEnv ? nextYm : (rollLimited ? ((d.type === 'legend' || d.type === 'premium') ? ym : nextYm) : null);
        const { added, dropped } = addEnvelopesWithCap(d.type, 1, exp, rollLimited);
        totalAdded += added;
        totalDropped += dropped;
        if (added > 0) {
          acceptedDrops.push(d);
          if (isNllEnv) mem.stats.nllEnvsFound = (mem.stats.nllEnvsFound || 0) + added;
        }
      }
      if (isQ) {
        mem.quarterClaimed = qKey;
        mem.lastQuarterDrop = acceptedDrops;
        mem.lastQuarterDropQ = qKey;
      } else {
        mem.postClaimedMonth = ym;
        mem.postNext = 0;
        mem.lastPostDrop = acceptedDrops;
        mem.lastPostDropMonth = ym;
      }
      mem.stats.mailClaims++;
      addLog('mail', `${t(isQ ? 'quarterTitle' : 'postTitle')}: ${acceptedDrops.map((x) => envName(x.type)).join(', ')}${totalDropped ? ` [cap -${totalDropped}]` : ''}`);
      save();
      renderPostDropGrid(acceptedDrops, isQ);
      updatePostDialogState();
      renderTop();
      if (route === 'home') renderHome();
      if (route === 'draw' && phase === 'idle') { renderTypeBar(); showEnvelope('preq'); }
      const hasLegend = acceptedDrops.some((d) => d.type === 'legend');
      const hasNll = acceptedDrops.some((d) => d.type === 'nll');
      const hasEpic = acceptedDrops.some((d) => d.type === 'premium' || d.type === 'archive' || d.type === 'nll');
      if (hasLegend && animSpeed !== 'none') FX.launchConfetti('UR');
      else if ((hasEpic || isQ) && animSpeed !== 'none') FX.launchConfetti('SSR');
      if (hasNll) SFX.nllChime();
      else SFX.claim();
      flyTo(btn, $('envChip'), `${hasNll ? '🏄' : isQ ? '🎁' : '📮'} +${totalAdded}`);
      toast(totalDropped > 0
        ? t('tCapPartial', { cap: MAILBOX_CAP, got: totalAdded, drop: totalDropped })
        : hasNll ? t('tNllMailerDrop', { ym: nextYm }) : t(isQ ? 'tQuarterOk' : 'tPostOk'));
      checkTrophies();
    } finally {
      postClaimBusy = false;
    }
  }

  // One-Click Claim All Mail: claims all ready mail sources (Quarterly -> Post Office -> Monthly Standard)
  // while protecting players from cap overflow (stops before burning another pack if remaining slots are too tight).
  async function claimAllMail(btn) {
    if (claimAllMailBusy || mailClaimBusy || postClaimBusy) return;
    const noCd = isAdminOn('noCooldown');
    const ym = curMonth();
    const qKey = curQuarter(ym);
    const mailReady = noCd || mem.mailClaimedMonth !== ym;
    const postReady = noCd || mem.postClaimedMonth !== ym;
    const quarterReady = noCd || mem.quarterClaimed !== qKey;
    if (!mailReady && !postReady && !quarterReady) {
      toast(t('tClaimAllNone'));
      return;
    }
    if (!noCd && regularEnvelopeCount() >= MAILBOX_CAP) {
      toast(t('tCapFull', { cap: MAILBOX_CAP }));
      return;
    }

    claimAllMailBusy = true;
    try {
      const nextYm = R.addMonthsExact(mem.simDate || '2025-01-01', 1, 1).slice(0, 7);
      let totalAdded = 0;
      let totalDropped = 0;
      let claimedSources = 0;
      let deferredSources = 0;
      let hasLegend = false;
      let hasNll = false;
      let hasEpicOrQ = false;
      const byType = {};
      const roomLeft = () => (noCd ? 999 : Math.max(0, MAILBOX_CAP - regularEnvelopeCount()));

      // 1. Quarterly Mega Crate (8 Mixed Specialty — highest value first!)
      if (quarterReady) {
        if (claimedSources === 0 || roomLeft() >= QUARTER_QTY) {
          const drops = rollQuarterDrop();
          const accepted = [];
          for (const d of drops) {
            const isNllEnv = d.type === 'nll';
            const rollLimited = !isNllEnv && Math.random() < (d.type === 'standard' ? 0.20 : 0.40);
            const exp = isNllEnv ? nextYm : (rollLimited ? ((d.type === 'legend' || d.type === 'premium') ? ym : nextYm) : null);
            const { added, dropped } = addEnvelopesWithCap(d.type, 1, exp, rollLimited);
            totalAdded += added;
            totalDropped += dropped;
            if (added > 0) {
              accepted.push(d);
              byType[d.type] = (byType[d.type] || 0) + added;
              if (d.type === 'legend') hasLegend = true;
              if (isNllEnv) { hasNll = true; mem.stats.nllEnvsFound = (mem.stats.nllEnvsFound || 0) + added; }
            }
          }
          mem.quarterClaimed = qKey;
          mem.lastQuarterDrop = accepted;
          mem.lastQuarterDropQ = qKey;
          mem.stats.mailClaims++;
          claimedSources++;
          hasEpicOrQ = true;
        } else {
          deferredSources++;
        }
      }

      // 2. Monthly Post Office (6 Random)
      if (postReady) {
        if (claimedSources === 0 || roomLeft() >= POST_QTY) {
          const drops = rollPostDrop();
          const accepted = [];
          for (const d of drops) {
            const isNllEnv = d.type === 'nll';
            const rollLimited = !isNllEnv && Math.random() < (d.type === 'standard' ? 0.20 : 0.40);
            const exp = isNllEnv ? nextYm : (rollLimited ? ((d.type === 'legend' || d.type === 'premium') ? ym : nextYm) : null);
            const { added, dropped } = addEnvelopesWithCap(d.type, 1, exp, rollLimited);
            totalAdded += added;
            totalDropped += dropped;
            if (added > 0) {
              accepted.push(d);
              byType[d.type] = (byType[d.type] || 0) + added;
              if (d.type === 'legend') hasLegend = true;
              if (isNllEnv) { hasNll = true; hasEpicOrQ = true; mem.stats.nllEnvsFound = (mem.stats.nllEnvsFound || 0) + added; }
              if (d.type === 'premium' || d.type === 'archive') hasEpicOrQ = true;
            }
          }
          mem.postClaimedMonth = ym;
          mem.postNext = 0;
          mem.lastPostDrop = accepted;
          mem.lastPostDropMonth = ym;
          mem.stats.mailClaims++;
          claimedSources++;
        } else {
          deferredSources++;
        }
      }

      // 3. Monthly Mailbox (6 Standard + rare surprise AmEx NLL Mailer)
      if (mailReady) {
        if (claimedSources === 0 || roomLeft() >= MAIL_QTY) {
          for (let i = 0; i < MAIL_QTY; i++) {
            const isBoosted = Math.random() < 0.25;
            const { added, dropped } = addEnvelopesWithCap('standard', 1, isBoosted ? nextYm : null, isBoosted);
            totalAdded += added;
            totalDropped += dropped;
            if (added > 0) byType.standard = (byType.standard || 0) + added;
          }
          if (rollMonthlyNllMailer(nextYm)) {
            totalAdded += 1;
            byType.nll = (byType.nll || 0) + 1;
            hasNll = true;
            hasEpicOrQ = true;
          }
          mem.mailClaimedMonth = ym;
          mem.mailNext = 0;
          mem.stats.mailClaims++;
          claimedSources++;
        } else {
          deferredSources++;
        }
      }

      if (totalAdded <= 0) {
        toast(t('tCapFull', { cap: MAILBOX_CAP }));
        return;
      }

      const detail = TYPE_ORDER
        .filter((k) => byType[k] > 0)
        .map((k) => `${envName(k)} ×${byType[k]}`)
        .join(' · ');

      addLog('mail', `📬 ${t('claimAllMailTitle')} (+${totalAdded}): ${detail}${totalDropped ? ` [cap -${totalDropped}]` : ''}`);
      save();

      if (hasNll) SFX.nllChime();
      else SFX.claim();
      if (hasLegend && animSpeed !== 'none') FX.launchConfetti('UR');
      else if (hasEpicOrQ && animSpeed !== 'none') FX.launchConfetti('SSR');
      if (btn) flyTo(btn, $('envChip'), `${hasNll ? '🏄' : '📬'} +${totalAdded}`);

      renderTop();
      if (route === 'home') renderHome();
      if (route === 'draw' && phase === 'idle') {
        if (!(envCount(selType) > 0)) selType = TYPE_ORDER.find((k) => envCount(k) > 0) || 'standard';
        renderTypeBar();
        showEnvelope('preq');
      }
      tickClaims();

      if (deferredSources > 0) {
        toast(t('tClaimAllPartialKeep', { n: totalAdded, detail, rem: deferredSources }), 6000);
      } else if (totalDropped > 0) {
        toast(t('tClaimAllCapPartial', { n: totalAdded, cap: MAILBOX_CAP, drop: totalDropped, detail }), 6000);
      } else {
        toast((hasNll ? '🏄 ' : '') + t('tClaimAllOk', { n: totalAdded, detail }), 5500);
      }
      checkTrophies();
    } finally {
      claimAllMailBusy = false;
    }
  }

  async function claimDaily(btn) {
    if (dailyClaimBusy) return;
    const noCd = isAdminOn('noCooldown');
    const nLocal = nowMs();
    if (!noCd && (mem.dailyLast === todayStr(nLocal) || nLocal < (mem.dailyNextAt || 0))) return;
    dailyClaimBusy = true;
    try {
      let srvToday = todayStr(nLocal);
      let srvNow = nLocal;
      if (!noCd) {
        const tInfo = ONLINE ? await ONLINE.fetchServerNow(true) : { serverNow: Date.now() };
        srvNow = tInfo.serverNow;
        srvToday = todayStr(srvNow);
        if (mem.dailyLast === srvToday || srvNow < (mem.dailyNextAt || 0) - 1200) {
          addLog('credit', `🚨 ${t('tDailyClockGuard')}`);
          toast(t('tDailyClockGuard'));
          tickClaims();
          return;
        }
      }
      mem.dailyLast = srvToday;
      mem.dailyNextAt = nextLocalMidnightMs(srvNow);
      mem.points += DAILY_PTS;
      addLog('mail', `${t('claimDailyTitle')}`, { dPts: DAILY_PTS });
      save();
      SFX.coin();
      flyTo(btn, $('ptsChip'), `+◆${fmt(DAILY_PTS)}`);
      renderTop();
      renderHome();
    } finally {
      dailyClaimBusy = false;
    }
  }

  /* ---- Monthly Turn Progression + Delayed Rest Advance + Big Calendar Page-Flip ---- */
  function commitMonthAdvance(months = 1, opts = {}) {
    const beforeRep = creditReport();
    const beforeRules = R.evaluateAllRules(beforeRep.ref, mem.accounts, mem.inquiries);
    const adv = advanceMonth(months, opts);
    const afterRep = creditReport();
    const afterRules = R.evaluateAllRules(afterRep.ref, mem.accounts, mem.inquiries);
    const now = nowMs();
    const mailReady = mem.mailClaimedMonth !== adv.newYm;
    const postReady = mem.postClaimedMonth !== adv.newYm;
    const quarterReady = mem.quarterClaimed !== curQuarter(adv.newYm);
    const annivDue = openAccounts().some((a) => {
      const card = BY_ID[a.cardId];
      if (!card || card.af < 49) return false;
      return Math.floor(R.diffDays(mem.simDate || '2025-01-01', a.openDate) / 365) > (a.annivPaid || 0);
    });

    const logTitle = opts.fromJump524
      ? t('item_timeMachine524_name')
      : opts.fromTimeMachine
        ? t('item_timeMachine_name')
        : (opts.fromRest ? t('mflipFromRest') : t('waitEnterNext'));
    const totalGainPts = adv.stipend + (adv.portfolioDiv || 0);
    addLog('credit', `${logTitle} → ${adv.newYm} (${t(adv.rolled.tagKey)} · ${Math.round(afterRep.util * 100)}%${totalGainPts > 0 ? ` · +◆${fmt(totalGainPts)}` : ''})`, { dPts: totalGainPts, dScore: afterRep.score - beforeRep.score });
    save();
    renderTop();
    if (route === 'home') renderHome();
    if (route === 'draw') {
      if (opts.keepOpenPreq && phase === 'preq' && cur && cur.offers?.some((o) => o.status === 'pending')) {
        renderTypeBar();
        const L = buildPreqLetter();
        showLetterDirect(L.el);
        L.activate();
      } else {
        phase = 'idle';
        renderTypeBar();
        showEnvelope('preq');
      }
    }
    if (route === 'market') renderMarket();
    checkTrophies();

    openMonthFlipDialog({
      oldYm: adv.oldYm,
      newYm: adv.newYm,
      months,
      stipend: adv.stipend,
      portfolioDiv: adv.portfolioDiv || 0,
      s0: beforeRep.score,
      s1: afterRep.score,
      u0: Math.round(beforeRep.util * 100),
      u1: Math.round(afterRep.util * 100),
      c524Delta: afterRules.chase524.count - beforeRules.chase524.count,
      c524Now: afterRules.chase524.count,
      mailReady,
      mailCdLeft: 0,
      postReady,
      postCdLeft: 0,
      quarterReady,
      expiredCount: adv.expiredCount,
      builderInfo: adv.builderInfo,
      sockInfo: adv.sockInfo,
      q5Info: adv.q5Info,
      annivDue,
      fromRest: Boolean(opts.fromRest),
      fromTimeMachine: Boolean(opts.fromTimeMachine),
    });
  }

  async function proceedWaitOneMonth() {
    if (restStartBusy) return;
    if (hasActivePreq()) {
      toast(t('tFinishPreqFirst', { n: pendingPreqCount() }));
      return;
    }
    const mw = getMonthWaitInfo(nowMs());
    if (mw.leftMs > 0) {
      toast(t('tWaitLocked', { t: mmss(mw.leftMs) }));
      return;
    }
    restStartBusy = true;
    try {
      let anchorNow = Date.now();
      if (!isAdminOn('noCooldown')) {
        const gate = ONLINE ? await ONLINE.verifyCooldownGate(mw.readyAt) : { allowed: true, serverNow: Date.now() };
        if (!gate.allowed) {
          addLog('credit', `🚨 ${t('tSpeedHack', { t: mmss(gate.remainingMs) })}`);
          toast(t('tSpeedHack', { t: mmss(gate.remainingMs) }));
          tickClaims();
          return;
        }
        anchorNow = gate.serverNow;
      }
      commitMonthAdvance(1, { preserveMailClaims: false, skipped: false, fromRest: false, anchorNow });
    } finally {
      restStartBusy = false;
    }
  }

  function showUnclaimedMailConfirm() {
    const dlg = $('eventDialog');
    if (!dlg || dlg.open) { proceedWaitOneMonth(); return; }
    setEventDismissible(true);
    const ym = curMonth();
    const mailPending = mem.mailClaimedMonth !== ym;
    const postPending = mem.postClaimedMonth !== ym;
    const parts = [];
    if (mailPending) parts.push(t('claimMailTitle'));
    if (postPending) parts.push(t('claimPostTitle'));
    const listStr = parts.join(' + ');
    $('eventDialogBody').innerHTML = `
      <div class="ev-box">
        <p class="eyebrow" style="color:var(--gold)">${esc(t('unclaimedEyebrow'))}</p>
        <h2 id="evTitle">${esc(t('unclaimedTitle'))}</h2>
        <p>${t('unclaimedDesc', { ym: esc(ym), list: esc(listStr) })}</p>
        <div class="ev-actions">
          ${mailPending ? `<button type="button" class="btn" data-um-claim autofocus>${esc(t('btnUnclaimedClaim'))}</button>` : ''}
          ${!mailPending && postPending ? `<button type="button" class="btn" data-um-post autofocus>${esc(t('postBtnClaim'))}</button>` : ''}
          <button type="button" class="btn-ghost" data-um-skip>${esc(t('btnUnclaimedSkip'))}</button>
          <button type="button" class="btn-ghost" data-um-cancel>${esc(t('btnUnclaimedCancel'))}</button>
        </div>
      </div>`;
    $('eventDialogBody').querySelector('[data-um-claim]')?.addEventListener('click', () => {
      dlg.close();
      claimMail($('mailBtn') || $('envChip'));
    });
    $('eventDialogBody').querySelector('[data-um-post]')?.addEventListener('click', () => {
      dlg.close();
      openPostOffice();
    });
    $('eventDialogBody').querySelector('[data-um-skip]')?.addEventListener('click', () => {
      dlg.close();
      proceedWaitOneMonth();
    });
    $('eventDialogBody').querySelector('[data-um-cancel]')?.addEventListener('click', () => dlg.close());
    dlg.showModal();
  }

  function waitOneMonth() {
    if (hasActivePreq()) {
      toast(t('tFinishPreqFirst', { n: pendingPreqCount() }));
      return;
    }
    const mw = getMonthWaitInfo(nowMs());
    if (mw.leftMs > 0) {
      toast(t('tWaitLocked', { t: mmss(mw.leftMs) }));
      return;
    }
    const ym = curMonth();
    if (!isAdminOn('noCooldown') && (mem.mailClaimedMonth !== ym || mem.postClaimedMonth !== ym) && regularEnvelopeCount() < MAILBOX_CAP) {
      showUnclaimedMailConfirm();
      return;
    }
    proceedWaitOneMonth();
  }

  function checkAnniversaryEvent() {
    if ($('eventDialog')?.open) return;
    const ref = mem.simDate || '2025-01-01';
    const due = openAccounts().find((a) => {
      const card = BY_ID[a.cardId];
      if (!card || card.af < 49) return false;
      const years = Math.floor(R.diffDays(ref, a.openDate) / 365);
      return years > (a.annivPaid || 0);
    });
    if (!due) return;
    const card = BY_ID[due.cardId];
    const yearNum = Math.floor(R.diffDays(ref, due.openDate) / 365);
    const feePts = Math.min(2500, card.af);
    // Modest fixed Anniversary Loyalty Perk (~20% of annual fee, min ◆20, rounded to 5) for paying honestly
    const annivPerkPts = Math.max(20, Math.round((feePts * 0.20) / 5) * 5);

    // First-Year Annual Fee Waived perk from creative UR/SSR bonus!
    if (yearNum === 1 && due.firstYearWaived && (due.annivPaid || 0) === 0) {
      due.annivPaid = 1;
      const msg = t('tWaivedAfAnniv', { name: card.name, pts: fmt(feePts) });
      addLog('event', msg);
      save();
      toast(msg);
      setTimeout(checkAnniversaryEvent, ms(300));
      return;
    }

    const dlg = $('eventDialog');
    setEventDismissible(false);
    let retTried = false;
    let oopsMode = false;

    const renderBody = (msgHtml, msgCls, finalDone) => {
      const canPayFee = hasPoints(feePts);
      const rescueCost = feePts + 400;
      const canRescue = hasPoints(rescueCost);
      let actionsHtml = '';
      let insuffHtml = '';
      if (finalDone) {
        actionsHtml = `<button type="button" class="btn" data-ev-close>${esc(t('btnOk'))}</button>`;
      } else if (oopsMode) {
        if (!canRescue) {
          insuffHtml = `<div class="ev-result bad">${t('retRescueInsuff', { total: fmt(rescueCost), have: fmt(mem.points) })}</div>`;
        }
        actionsHtml = `
          ${canRescue ? `<button type="button" class="btn" data-ev-rescue>${esc(t('btnRetRescue'))}</button>` : ''}
          <button type="button" class="btn-ghost" data-ev-oops-accept>${esc(t('btnRetAcceptClose'))}</button>`;
      } else {
        if (!canPayFee) {
          insuffHtml = `<div class="ev-result bad">${t('retInsuffPts', { have: fmt(mem.points), pts: fmt(feePts) })}</div>`;
        }
        actionsHtml = `
          ${!retTried ? `<button type="button" class="btn" data-ev-ret>${esc(t('btnRetAsk'))}</button>` : ''}
          ${canPayFee ? `<button type="button" class="btn-ghost" data-ev-pay>${esc(t('btnRetPay', { pts: fmt(feePts), perk: fmt(annivPerkPts) }))}</button>` : ''}
          <button type="button" class="${canPayFee ? 'btn-ghost' : 'btn'}" data-ev-close-card>${esc(t('btnRetClose'))}</button>`;
      }

      const prevGreed = (mem.issuerGreed && mem.issuerGreed[card.issuer]) || 0;
      const riskKey = prevGreed === 0 ? 'low' : (prevGreed === 1 ? 'med' : 'high');
      const riskHint = prevGreed === 0
        ? t('retRiskHint0', { issuer: card.issuer })
        : t('retRiskHintN', { issuer: card.issuer, n: prevGreed });
      const warnHtml = (!retTried && !finalDone) ? `
        <div class="ev-warn risk-${riskKey}">
          <div class="ev-warn-top">${esc(t('retGankWarn'))}</div>
          <div class="ev-warn-meta">
            <span class="ret-risk-badge ${riskKey}">
              <span class="ret-risk-bars" aria-hidden="true"><i></i><i></i><i></i></span>
              ${esc(t('retRiskLbl'))} <b>${esc(t(`retRisk_${riskKey}`))}</b>
            </span>
            <span class="ret-risk-hint">${esc(riskHint)}</span>
          </div>
        </div>` : '';

      $('eventDialogBody').innerHTML = `
        <div class="ev-box">
          <p class="eyebrow">${esc(t('annivEyebrow', { y: yearNum }))}</p>
          <img class="ev-card" src="${esc(card.img)}" alt="${esc(card.name)}">
          <h2 id="evTitle">${esc(t('annivTitle', { name: card.name }))}</h2>
          <div>${t('annivDesc', { y: yearNum, issuer: esc(card.issuer), af: fmt(card.af), pts: fmt(feePts) })}</div>
          ${warnHtml}
          ${msgHtml ? `<div class="ev-result ${msgCls || ''}">${msgHtml}</div>` : ''}
          ${insuffHtml}
          <div class="ev-actions">${actionsHtml}</div>
        </div>`;

      $('eventDialogBody').querySelector('[data-ev-ret]')?.addEventListener('click', () => {
        retTried = true;
        mem.issuerGreed = mem.issuerGreed || {};
        const greed = (mem.issuerGreed[card.issuer] || 0) + 1;
        mem.issuerGreed[card.issuer] = greed;
        // Gank risk starts at 18% and escalates by +7% each time you beg the same issuer!
        const gankProb = Math.min(0.45, 0.18 + (greed - 1) * 0.07);
        const roll = Math.random();

        if (roll < gankProb) {
          mem.stats.retGanks = (mem.stats.retGanks || 0) + 1;
          const gankType = Math.random();
          if (gankType < 0.42) {
            const s0 = creditReport().score;
            const slashPct = 35 + Math.floor(Math.random() * 16);
            const issuerOpen = openAccounts().filter((a) => a.issuer === card.issuer && !a.isCharge);
            issuerOpen.forEach((a) => {
              a.creditLimit = Math.max(500, Math.round((a.creditLimit * (100 - slashPct) / 100) / 100) * 100);
            });
            mem.monthUtilPenalty = (mem.monthUtilPenalty || 0) + 0.16;
            const after = creditReport();
            addLog('event', `🤡 RETENTION GANK (CLD -${slashPct}%) · ${card.issuer} · Util ${Math.round(after.util * 100)}%`, { dScore: after.score - s0 });
            save(); renderTop(); checkTrophies();
            if (route === 'home') renderHome();
            renderBody(t('retGankCld', {
              issuer: esc(card.issuer), pct: slashPct,
              u: Math.round(after.util * 100), s0, s1: after.score,
            }), 'bad', false);
          } else if (gankType < 0.78) {
            const s0 = creditReport().score;
            mem.issuerFreeze = mem.issuerFreeze || {};
            mem.issuerFreeze[card.issuer] = R.addMonthsExact(ref, 2, 1).slice(0, 7);
            mem.monthUtilPenalty = (mem.monthUtilPenalty || 0) + 0.18;
            const after = creditReport();
            addLog('event', `🚨 RETENTION GANK (Audit/Freeze 2m) · ${card.issuer} · Util ${Math.round(after.util * 100)}%`, { dScore: after.score - s0 });
            save(); renderTop(); checkTrophies();
            if (route === 'home') renderHome();
            renderBody(t('retGankAudit', {
              issuer: esc(card.issuer), u: Math.round(after.util * 100), s0, s1: after.score,
            }), 'bad', false);
          } else {
            oopsMode = true;
            addLog('event', `😱 RETENTION GANK (Accidental Cancel!) · ${card.name}`);
            save(); checkTrophies();
            renderBody(t('retGankOops', { issuer: esc(card.issuer) }), 'bad', false);
          }
          return;
        }

        const norm = (roll - gankProb) / (1 - gankProb);
        if (norm < 0.42) {
          const bonus = Math.min(600, Math.max(150, Math.round((feePts * 0.6) / 10) * 10));
          due.annivPaid = yearNum;
          mem.points += bonus;
          mem.stats.retentionWins = (mem.stats.retentionWins || 0) + 1;
          addLog('event', `🙏 RETENTION WIN · ${card.name} (+◆${bonus})`, { dPts: bonus });
          save(); renderTop(); checkTrophies();
          renderBody(t('retWin', { issuer: esc(card.issuer), bonus: fmt(bonus) }), 'ok', true);
        } else if (norm < 0.74) {
          const half = Math.round(feePts * 0.5);
          if (!hasPoints(half)) {
            addLog('event', `RETENTION 50% OFF UNPAID (Insufficient Points) · ${card.name}`);
            save();
            renderBody(t('retHalfInsuff', { half: fmt(half), have: fmt(mem.points) }), 'bad', false);
            return;
          }
          due.annivPaid = yearNum;
          spendPoints(half);
          mem.stats.retentionWins = (mem.stats.retentionWins || 0) + 1;
          addLog('event', `🙏 RETENTION 50% OFF · ${card.name} (-◆${half})`, { dPts: isAdminOn('infPoints') ? 0 : -half });
          save(); renderTop(); checkTrophies();
          renderBody(t('retHalf', { half: fmt(half) }), 'ok', true);
        } else {
          addLog('event', `RETENTION REJECTED · ${card.name}`);
          save();
          renderBody(t('retNo'), 'bad', false);
        }
      });

      $('eventDialogBody').querySelector('[data-ev-rescue]')?.addEventListener('click', () => {
        const total = feePts + 400;
        if (!hasPoints(total)) { toast(t('tNoPts')); return; }
        due.annivPaid = yearNum;
        spendPoints(total);
        oopsMode = false;
        save(); renderTop();
        renderBody(t('retRescued', { total: fmt(total), name: esc(card.name) }), 'ok', true);
      });

      $('eventDialogBody').querySelector('[data-ev-oops-accept]')?.addEventListener('click', () => {
        due.closedDate = ref;
        due.annivPaid = yearNum;
        oopsMode = false;
        save();
        if (route === 'home') renderHome();
        if (route === 'market') renderMarket();
        renderBody(t('retOopsClosed', { name: esc(card.name) }), 'bad', true);
      });

      $('eventDialogBody').querySelector('[data-ev-pay]')?.addEventListener('click', () => {
        if (!hasPoints(feePts)) { toast(t('tNoPts')); return; }
        due.annivPaid = yearNum;
        spendPoints(feePts);
        mem.points += annivPerkPts;
        if (mem.issuerGreed && mem.issuerGreed[card.issuer] > 0) {
          mem.issuerGreed[card.issuer] = Math.max(0, mem.issuerGreed[card.issuer] - 1);
        }
        const netCost = Math.max(0, feePts - annivPerkPts);
        addLog('event', `✨ ANNUAL FEE RENEWED · ${card.name} (-◆${feePts}, Perk +◆${annivPerkPts})`, { dPts: annivPerkPts - feePts });
        save(); renderTop();
        renderBody(t('retPaid', {
          pts: fmt(feePts), perk: fmt(annivPerkPts), net: fmt(netCost),
          issuer: esc(card.issuer), name: esc(card.name),
        }), 'ok', true);
      });

      $('eventDialogBody').querySelector('[data-ev-close-card]')?.addEventListener('click', () => {
        due.closedDate = ref;
        due.annivPaid = yearNum;
        save();
        if (route === 'home') renderHome();
        if (route === 'market') renderMarket();
        renderBody(t('retClosed', { name: esc(card.name) }), '', true);
      });

      $('eventDialogBody').querySelector('[data-ev-close]')?.addEventListener('click', () => {
        closeSheet(dlg);
        if (route === 'home') renderHome();
        if (route === 'market') renderMarket();
        setTimeout(checkAnniversaryEvent, ms(220));
      });
    };

    renderBody('', '', false);
    if (!dlg.open) dlg.showModal();
  }

  function maybeTriggerFREvent(card) {
    if (isAdminOn('ignoreRules')) return;
    if (!['Chase', 'AmEx'].includes(card.issuer)) return;
    const ym = curMonth();
    if (mem.lastFrMonth && R.diffDays(`${ym}-01`, `${mem.lastFrMonth}-01`) < 180) return;
    const ref = mem.simDate || '2025-01-15';
    const issuerCards = openAccounts().filter((a) => a.issuer === card.issuer);
    if (issuerCards.length < 2) return;
    const recent6m = mem.accounts.filter((a) => { const d = R.diffDays(ref, a.openDate); return d >= 0 && d < 180; }).length;
    const rep = creditReport();
    if (!(recent6m >= 5 || rep.score < 660)) return;
    if (Math.random() > 0.14) return;

    mem.lastFrMonth = ym;
    save();
    const isAmex = card.issuer === 'AmEx';
    const dlg = $('eventDialog');
    setEventDismissible(false);
    const renderFR = (msgHtml, msgCls, done) => {
      $('eventDialogBody').innerHTML = `
        <div class="ev-box">
          <p class="eyebrow" style="color:var(--red)">${isAmex ? 'AMEX FINANCIAL REVIEW · 4506-C' : 'CHASE RISK REVIEW · SHUTDOWN'}</p>
          <h2 id="evTitle">${esc(isAmex ? t('frAmexTitle') : t('frChaseTitle'))}</h2>
          <div>${t('frDesc', { score: rep.score, issuer: esc(card.issuer), cnt: issuerCards.length })}</div>
          ${msgHtml ? `<div class="ev-result ${msgCls || ''}">${msgHtml}</div>` : ''}
          <div class="ev-actions">
            ${done
              ? `<button type="button" class="btn" data-ev-close>${esc(t('btnBack'))}</button>`
              : `<button type="button" class="btn" data-ev-tax>${esc(t('btnFrTax'))}</button>
                 <button type="button" class="btn-ghost" data-ev-sac>${esc(t('btnFrSac'))}</button>`}
          </div>
        </div>`;

      $('eventDialogBody').querySelector('[data-ev-tax]')?.addEventListener('click', () => {
        if (Math.random() < 0.68) {
          mem.stats.frSurvived = (mem.stats.frSurvived || 0) + 1;
          mem.points += 300;
          addLog('event', `📑 4506-C FR PASSED · ${card.issuer}`, { dPts: 300 });
          save(); renderTop(); checkTrophies();
          renderFR(t('frPass', { issuer: esc(card.issuer) }), 'ok', true);
        } else {
          const victims = openAccounts().filter((a) => a.issuer === card.issuer).slice(-2);
          victims.forEach((v) => { v.closedDate = ref; });
          mem.stats.shutdowns = (mem.stats.shutdowns || 0) + 1;
          addLog('event', `☠️ SHUTDOWN · ${card.issuer} closed ${victims.map((v) => v.name).join(', ')}`);
          save(); checkTrophies();
          renderFR(t('frKilled', { issuer: esc(card.issuer), cards: victims.map((v) => esc(v.name)).join(', ') }), 'bad', true);
        }
      });

      $('eventDialogBody').querySelector('[data-ev-sac]')?.addEventListener('click', () => {
        const newest = openAccounts().filter((a) => a.issuer === card.issuer).slice(-1)[0];
        if (newest) newest.closedDate = ref;
        mem.stats.frSurvived = (mem.stats.frSurvived || 0) + 1;
        addLog('event', `✂️ FR Voluntarily Closed ${newest ? newest.name : '1 card'}`);
        save(); checkTrophies();
        renderFR(t('frSacDone', { card: newest ? esc(newest.name) : '1 card' }), 'ok', true);
      });

      $('eventDialogBody').querySelector('[data-ev-close]')?.addEventListener('click', () => {
        dlg.close();
        if (route === 'home') renderHome();
      });
    };
    setTimeout(() => {
      if (dlg.open) return;
      renderFR('', '', false);
      dlg.showModal();
    }, 950);
  }

  /* ---------------- DRAW ---------------- */
  let busy = false;
  let burnToken = 0;
  let phase = 'idle';
  let mode = 'preq';
  let selType = 'standard';
  let pullQty = 1;
  let cur = null;
  let pendingLetter = null;

  function renderTypeBar() {
    const ym = curMonth();
    const types = TYPE_ORDER.filter((k) => envCount(k) > 0 || k === selType || k === 'standard');
    $('typeBar').innerHTML = types.map((k) => {
      const T = ENV_TYPES[k];
      const exp = envCount(k) > 0 ? soonestExpForType(k) : null;
      const urgent = exp && exp <= ym;
      const expTag = exp ? `<span class="type-exp ${urgent ? 'urgent' : ''}">${esc(urgent ? t('expPillUrgent') : t('expPillMonth', { ym: exp.slice(5) }))}</span>` : '';
      return `<button type="button" class="type-pill ${k === selType ? 'active' : ''}" data-type="${k}" role="tab" aria-selected="${k === selType}">
        <span class="mini-env ${T.theme}"></span>${esc(envName(k))}<b>×${envCount(k)}</b>${expTag}</button>`;
    }).join('');
  }

  const OPEN_ALL_MAX_ENVS = 30;
  const EVERY_ORDER = ['standard', 'hotel', 'airline', 'business', 'bank', 'archive', 'premium', 'nll', 'jubilee', 'legend', 'refer'];
  let openAllRequested = false;
  let openEveryRequested = false;

  // Single-type batch open preview: opens ONLY the currently selected envelope type (up to 30 envelopes/batch)!
  function previewOpenAllBatch(type = selType) {
    const have = envCount(type);
    const cardPerEnv = ENV_TYPES[type]?.count || 1;
    const envUsed = Math.min(have, OPEN_ALL_MAX_ENVS);
    const cardsCount = envUsed * cardPerEnv;
    return { type, envUsed, cardsCount, remainingEnvs: Math.max(0, have - envUsed) };
  }

  // All-types batch open preview: opens across ALL envelope types in rising prestige order (up to 30 envelopes/batch)!
  function previewOpenEverythingBatch() {
    let envUsed = 0;
    let cardsCount = 0;
    let totalAll = 0;
    let typeCount = 0;
    for (const k of EVERY_ORDER) {
      const have = envCount(k);
      if (have <= 0) continue;
      totalAll += have;
      typeCount++;
      const cardPerEnv = ENV_TYPES[k]?.count || 1;
      const take = Math.min(have, Math.max(0, OPEN_ALL_MAX_ENVS - envUsed));
      envUsed += take;
      cardsCount += take * cardPerEnv;
    }
    return { envUsed, cardsCount, totalAll, typeCount, remainingEnvs: Math.max(0, totalAll - envUsed) };
  }

  function updatePullSwitch() {
    const sw = $('pullSwitch');
    if (mode !== 'preq') { sw.hidden = true; return; }
    const T = ENV_TYPES[selType];
    const have = envCount(selType);
    const ep = previewOpenEverythingBatch();
    const showOpenAll = have >= 2;
    const showOpenEvery = ep.totalAll >= 2 && ep.typeCount >= 2;
    if (!T.allowTen && !showOpenAll && !showOpenEvery) {
      pullQty = 1;
      sw.hidden = true;
      return;
    }
    sw.hidden = false;
    if (!T.allowTen || (pullQty === 10 && have < 10)) pullQty = 1;
    sw.querySelectorAll('.pull-btn[data-qty]').forEach((b) => {
      b.hidden = !T.allowTen;
      if (!T.allowTen) return;
      const q = Number(b.dataset.qty);
      b.classList.toggle('active', q === pullQty);
      if (q === 1) b.textContent = t('pull1');
      if (q === 10) {
        b.classList.toggle('short', have < 10);
        b.textContent = have >= 10 ? t('pull10') : t('pull10Short', { n: 10 - have });
      }
    });
    const oaBtn = $('openAllBtn');
    if (oaBtn) {
      oaBtn.hidden = !showOpenAll;
      if (showOpenAll) {
        const prev = previewOpenAllBatch(selType);
        oaBtn.textContent = prev.remainingEnvs > 0
          ? t('openAllCapBtn', { e: prev.envUsed, c: prev.cardsCount, rem: prev.remainingEnvs })
          : t('openAllBtn', { e: prev.envUsed, c: prev.cardsCount });
      }
    }
    const oeBtn = $('openEveryBtn');
    if (oeBtn) {
      oeBtn.hidden = !showOpenEvery;
      if (showOpenEvery) {
        oeBtn.textContent = ep.remainingEnvs > 0
          ? t('openEveryCapBtn', { e: ep.envUsed, c: ep.cardsCount, rem: ep.remainingEnvs })
          : t('openEveryBtn', { e: ep.envUsed, c: ep.cardsCount });
      }
    }
  }

  function enterDraw() {
    if (!(envCount(selType) > 0)) selType = TYPE_ORDER.find((k) => envCount(k) > 0) || 'standard';
    renderTypeBar();
    $('envScene')?.classList.remove('leaving', 'arriving');
    if (phase === 'opening' || phase === 'parade') {
      // Defensive recovery: settle any interrupted tear/parade straight to its final letter
      openSeq++;
      paradeToken++;
      tearing = false;
      envLaunching = false;
      busy = false;
      prepared = false;
      pendingLetter = null;
      openAllRequested = false;
      openEveryRequested = false;
      resetEnvelopeDom();
      if (mode === 'preq' && cur && cur.offers?.length) {
        cur.offers.forEach((o) => { o.flipped = true; });
        cur.paradeDone = true;
        phase = 'preq';
      } else if (mode === 'decision' && cur && cur.decision) {
        phase = 'result';
      } else {
        phase = 'idle';
      }
    }
    if (phase === 'idle') {
      showEnvelope('preq');
    } else if (phase === 'preq' && cur && cur.offers?.length) {
      // Refresh held Pre-Qual letter so any Time Machine date jump & updated "?" rules show immediately
      for (const o of cur.offers) {
        if (o.status === 'pending' && (mem.simDate || '') > (o.date || '')) o.date = mem.simDate;
      }
      const L = buildPreqLetter();
      showLetterDirect(L.el);
      L.activate();
    } else if (phase === 'decision' && cur && cur.decision) {
      showEnvelope('decision');
    } else if (phase === 'result' && cur && cur.decision) {
      const L = buildResultLetter(false);
      showLetterDirect(L.el);
      L.activate();
    } else {
      phase = 'idle';
      showEnvelope('preq');
    }
  }

  function setFace({ theme, bundle, kicker, title, sub, band, count }) {
    const env = $('envelope');
    env.className = `envelope ${theme || ''} ${bundle ? 'bundle' : ''}`.trim();
    $('efKicker').textContent = kicker;
    $('efTitle').textContent = title;
    $('efSub').textContent = sub;
    $('efBand').textContent = band;
    $('efCount').textContent = count || '';
  }

  function resetEnvelopeDom() {
    tearP = 0;
    lastShredP = 0;
    envLaunching = false;
    prepared = false;
    applyTear(0);
    $('tearPeel').getAnimations().forEach((a) => a.cancel());
    $('envelope').classList.remove('torn', 'env-snap', 'rumble', 'rumble-ur');
    $('envelope').style.removeProperty('--tear-vib');
    const seam = $('tearSeam');
    if (seam) { seam.style.width = '0%'; seam.style.opacity = '0'; }
    $('tear').style.display = '';
    $('envLetter').className = 'env-letter';
    $('envLetter').innerHTML = '';
    $('envGlow').className = 'env-glow';
    $('envGlow').style.opacity = '0';
    $('envGlow').style.removeProperty('--mix-glow');
    $('rays').className = 'rays';
    $('rays').style.removeProperty('--mix-rays');
    $('postmark').className = 'postmark';
    $('envTilt').style.transform = '';
  }

  function showEnvelope(nextMode) {
    mode = nextMode;
    phase = nextMode === 'preq' ? 'idle' : 'decision';
    pendingLetter = null;
    resetEnvelopeDom();
    const scene = $('envScene');
    $('letterScene').hidden = true;
    $('letterScene').innerHTML = '';
    $('drawEmpty').hidden = true;
    if ($('drawResting')) $('drawResting').hidden = true;

    if (mode === 'preq') {
      if (isResting()) {
        scene.hidden = true;
        if ($('drawResting')) {
          $('drawResting').hidden = false;
          const restLeft = Math.max(0, (mem.restUntil || 0) - nowMs());
          const nextYm = R.addMonthsExact(mem.simDate || '2025-01-01', 1, 1).slice(0, 7);
          if ($('restDescLine')) $('restDescLine').textContent = t('restDescNext', { ym: nextYm, t: mmss(restLeft) });
          if ($('restRingT')) $('restRingT').textContent = mmss(restLeft);
          const restTotal = Math.max(1000, mem.restDuration || WAIT_MS);
          if ($('restRingFill')) $('restRingFill').style.strokeDashoffset = String(326.73 * (1 - clamp(restLeft / restTotal, 0, 1)));
        }
        renderTypeBar();
        return;
      }
      if (!(envCount(selType) > 0)) {
        scene.hidden = true;
        $('drawEmpty').hidden = false;
        tickClaims();
        renderTypeBar();
        return;
      }
      updatePullSwitch();
      const T = ENV_TYPES[selType];
      const isTen = Boolean(T.allowTen && pullQty === 10);
      const totalCards = T.count * (isTen ? 10 : 1);
      const refItem = selType === 'refer' ? mem.referInbox[0] : null;
      const refCard = refItem ? BY_ID[refItem.cardId] : null;
      setFace({
        theme: T.theme,
        bundle: isTen,
        kicker: selType === 'refer' ? t('envKickerRef') : selType === 'nll' ? t('envKickerNll') : selType === 'jubilee' ? t('envKickerJubilee') : isTen ? t('envKickerTen') : t('envKickerStd'),
        title: isTen ? `${envTitle(selType)} · ×10` : envTitle(selType),
        sub: selType === 'refer' && refCard
          ? `${refCard.issuer} · ${refCard.name}`
          : selType === 'nll'
            ? t('envSubNll')
            : selType === 'jubilee'
              ? t('envSubJubilee')
              : isTen ? t('envSubTen', { n: totalCards }) : (T.count > 1 ? t('envSubMulti', { n: T.count }) : t('envSubStd')),
        band: selType === 'refer'
          ? t('envBandRef')
          : selType === 'nll'
            ? t('envBandNll')
            : selType === 'jubilee'
              ? t('envBandJubilee')
              : isTen ? t('envBandTen') : t('envBandStd'),
        count: isTen ? '×10' : `×${T.count}`,
      });
      $('envHint').textContent = isTen ? t('hintTen') : t('hintSingle');
      const expBadge = $('envExpBadge');
      if (expBadge) {
        const exp = soonestExpForType(selType);
        expBadge.hidden = !exp;
        if (exp) {
          const urgent = exp <= curMonth();
          expBadge.className = `env-exp-badge ${urgent ? 'urgent' : ''} ${selType === 'nll' ? 'is-nll' : ''}`.trim();
          expBadge.textContent = selType === 'nll'
            ? (urgent ? t('expNllUrgent') : t('expNllMonth', { ym: exp }))
            : (urgent ? t('expUrgent') : t('expMonth', { ym: exp }));
        }
      }
    } else {
      $('pullSwitch').hidden = true;
      if ($('envExpBadge')) $('envExpBadge').hidden = true;
      const o = cur.offers[cur.active];
      setFace({
        theme: ISSUER_THEME[o.card.issuer] || '',
        bundle: false,
        kicker: t('envKickerDecision'),
        title: 'Application Decision',
        sub: o.card.name,
        band: t('envBandDecision'),
        count: '',
      });
      $('pmDate').textContent = o.date;
      $('envHint').textContent = t('hintDecision');
      setTimeout(() => $('postmark').classList.add('show'), ms(780));
    }

    scene.hidden = false;
    $('view-draw').scrollLeft = 0;
    $('stage').scrollLeft = 0;
    scene.classList.remove('leaving', 'arriving');
    void scene.offsetWidth;
    scene.classList.add('arriving');
    syncEnvTiltLoop();
  }

  function pickWeighted(pool, weights, excludeSet) {
    const avail = excludeSet ? pool.filter((c) => !excludeSet.has(c.id)) : pool;
    const use = avail.length ? avail : pool;
    const byTier = {};
    for (const c of use) (byTier[c.rep] = byTier[c.rep] || []).push(c);
    const entries = Object.entries(weights).filter(([k]) => byTier[k]);
    if (!entries.length) return use[Math.floor(Math.random() * use.length)];
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let r = Math.random() * total;
    let tier = entries[0][0];
    for (const [k, w] of entries) { r -= w; if (r <= 0) { tier = k; break; } }
    const list = byTier[tier];
    return list[Math.floor(Math.random() * list.length)];
  }

  function effectiveRollWeights(type, baseWeights) {
    // 1) Admin Sandbox custom pull odds override everything when enabled
    if (isAdminOn('customRates') && mem.adminCfg?.rates) {
      const r = mem.adminCfg.rates;
      const custom = {
        N: Math.max(0, Number(r.N || 0)),
        R: Math.max(0, Number(r.R || 0)),
        SR: Math.max(0, Number(r.SR || 0)),
        SSR: Math.max(0, Number(r.SSR || 0)),
        UR: Math.max(0, Number(r.UR || 0)),
      };
      const sum = custom.N + custom.R + custom.SR + custom.SSR + custom.UR;
      if (sum > 0) return custom;
    }

    // 2) CHEATING code: 50 lucky draws (boosted SSR/UR in normal pools), then 300 silent UR-nerfed draws!
    const w = { ...baseWeights };
    if ((mem.cheatLuckLeft || 0) > 0) {
      mem.cheatLuckLeft = Math.max(0, (mem.cheatLuckLeft || 0) - 1);
      if (type !== 'legend' && type !== 'premium' && (w.N || 0) > 0) {
        const ssrAdd = Number(((w.SSR || 0) * 0.75).toFixed(2));
        const urAdd = Number(((w.UR || 0) * 1.6).toFixed(2));
        w.SSR = (w.SSR || 0) + ssrAdd;
        w.UR = (w.UR || 0) + urAdd;
        w.N = Math.max(2, (w.N || 0) - ssrAdd - urAdd);
      }
      return w;
    }
    if ((mem.cheatDebtLeft || 0) > 0) {
      mem.cheatDebtLeft = Math.max(0, (mem.cheatDebtLeft || 0) - 1);
      if ((w.UR || 0) > 0) {
        const mult = (type === 'legend' || type === 'premium') ? 0.40 : 0.30;
        const nextUr = Number((w.UR * mult).toFixed(3));
        const cut = w.UR - nextUr;
        w.UR = nextUr;
        if ((w.N || 0) > 0) w.N += cut;
        else if ((w.SSR || 0) > 0) w.SSR += cut;
      }
      return w;
    }
    return w;
  }

  function drawPackCards(type, qty, boostedOffer = false) {
    const T = ENV_TYPES[type];
    const baseWeights = boostedOffer
      ? {
        ...T.weights,
        N: Math.max(0, (T.weights.N || 0) - 8),
        SR: (T.weights.SR || 0) + 4,
        SSR: (T.weights.SSR || 0) + 3,
        UR: (T.weights.UR || 0) + 2,
      }
      : T.weights;
    const pickedCards = [];
    const bankNames = new Set();

    for (let p = 0; p < qty; p++) {
      let pool;
      if (T.randomBank) {
        const bank = RANDOM_BANKS[Math.floor(Math.random() * RANDOM_BANKS.length)];
        bankNames.add(bank);
        pool = CARDS.filter((c) => c.issuer === bank);
      } else {
        pool = CARDS.filter(T.pool);
      }
      const packSeen = new Set();
      for (let i = 0; i < T.count; i++) {
        const weights = effectiveRollWeights(type, baseWeights);
        const card = pickWeighted(pool, weights, packSeen);
        if (card) { packSeen.add(card.id); pickedCards.push(card); }
      }
    }

    let pityTriggered = false;
    if (qty >= 10 && !pickedCards.some((c) => TIER_RANK[c.rep] >= TIER_RANK.SR)) {
      const fullPool = CARDS.filter(T.pool);
      const srPlus = fullPool.filter((c) => TIER_RANK[c.rep] >= TIER_RANK.SR);
      if (srPlus.length) {
        pickedCards[pickedCards.length - 1] = pickWeighted(srPlus, PITY_W, null);
        pityTriggered = true;
      }
    }

    const baseDate = mem.simDate || '2025-01-01';
    const baseYM = baseDate.slice(0, 7);
    const baseDay = Number(baseDate.slice(8, 10)) || 1;
    let hasDummyInPack = false;
    const offers = pickedCards.map((card, idx) => {
      const day = Math.min(28, baseDay + idx);
      const date = `${baseYM}-${String(day).padStart(2, '0')}`;
      const dummyCard = DUMMY ? DUMMY.maybeRollDummy(card, type, { hasDummyInPack }) : null;
      if (dummyCard) {
        hasDummyInPack = true;
        return {
          card: dummyCard,
          date,
          isNew: false,
          blackStar: false,
          isNll: false,
          wildNll: false,
          ...DUMMY.makeDummyOfferProps(dummyCard),
          status: 'pending',
          flipped: false,
          referMeta: null,
        };
      }
      const isNew = !mem.seen.includes(card.id);
      const blackStar = rollBlackStar(card, boostedOffer);
      const isNll = rollWildNll(card, boostedOffer, type);
      const wildNll = Boolean(isNll && type !== 'nll');
      return { card, date, isNew, blackStar, isNll, wildNll, status: 'pending', flipped: false, referMeta: null };
    });
    return { offers, bankLabel: T.randomBank ? [...bankNames][0] : null, pityTriggered };
  }

  function letterWidth(sizeMode) {
    const stageW = $('stage').clientWidth - 32;
    const max = sizeMode === 'xl' ? 1100 : sizeMode === 'wide' ? 940 : 560;
    return Math.max(300, Math.min(max, stageW));
  }

  // Compute rainbow / proportional mixed-tier envelope glow & sunbeams based on what's inside!
  function applyEnvelopeSpectrum(tiers, isDecline = false) {
    const glowEl = $('envGlow');
    const raysEl = $('rays');
    if (!glowEl || !raysEl) return { bestTier: 'N', isMixed: false, moteColors: ['#C4C9D4'] };
    glowEl.className = 'env-glow';
    glowEl.style.removeProperty('--mix-glow');
    raysEl.className = 'rays';
    raysEl.style.removeProperty('--mix-rays');

    if (isDecline) {
      setGlow('#E0563F');
      return { bestTier: 'DENY', isMixed: false, moteColors: ['#E0563F', '#FCA5A5'] };
    }
    const list = Array.isArray(tiers) && tiers.length ? tiers : ['N'];
    const bestTier = list.reduce((b, x) => ((TIER_RANK[x] || 0) > (TIER_RANK[b] || 0) ? x : b), 'N');
    setGlow(TIER_GLOW[bestTier] || '#E8C35A');

    if (bestTier === 'UR') {
      glowEl.classList.add('ur-prism');
      raysEl.classList.add('ur-prism');
      return {
        bestTier: 'UR',
        isMixed: true,
        moteColors: ['#FF4D8D', '#FFAE42', '#FFE45E', '#4ADE80', '#38BDF8', '#A78BFA', '#F472B6', '#FFFFFF'],
      };
    }

    const counts = {};
    for (const x of list) counts[x] = (counts[x] || 0) + 1;
    const present = ['SSR', 'SR', 'R', 'N'].filter((k) => counts[k] > 0);
    const total = list.length;

    if (total > 1 && present.length >= 2) {
      // Proportional mixed-light aurora + alternating multi-tier sunbeams!
      const glowStops = [];
      let acc = 0;
      present.forEach((k) => {
        const c = TIER_GLOW[k];
        const p0 = Math.round((acc / total) * 100);
        acc += counts[k];
        const p1 = Math.round((acc / total) * 100);
        glowStops.push(`${c} ${p0}%`, `${c} ${p1}%`);
      });
      glowEl.style.setProperty('--mix-glow', `linear-gradient(90deg, ${glowStops.join(', ')})`);
      glowEl.classList.add('mixed-glow');

      const rayStep = Math.max(8, Math.round(60 / present.length));
      const rayStops = [];
      present.forEach((k, idx) => {
        const a0 = idx * rayStep;
        const a1 = a0 + Math.round(rayStep * 0.48);
        const a2 = (idx + 1) * rayStep;
        rayStops.push(`color-mix(in srgb, ${TIER_GLOW[k]} 44%, transparent) ${a0}deg ${a1}deg`, `transparent ${a1}deg ${a2}deg`);
      });
      raysEl.style.setProperty('--mix-rays', `repeating-conic-gradient(from 0deg, ${rayStops.join(', ')})`);
      raysEl.classList.add('mixed-glow');

      const moteColors = [];
      for (const k of present) {
        const n = Math.max(1, Math.min(4, counts[k]));
        for (let j = 0; j < n; j++) moteColors.push(TIER_GLOW[k]);
      }
      moteColors.push('#FFFFFF');
      return { bestTier, isMixed: true, moteColors };
    }

    if (bestTier === 'SSR') {
      glowEl.classList.add('ssr-gold');
      raysEl.classList.add('ssr-gold');
      return { bestTier: 'SSR', isMixed: false, moteColors: ['#F0C75E', '#FFF3C4', '#D9A84E', '#FFFFFF'] };
    }
    return { bestTier, isMixed: false, moteColors: [TIER_GLOW[bestTier] || '#C4C9D4', '#FFFFFF'] };
  }

  // Single-type batch open: consumes ONLY `type` envelopes (up to 30 envelopes per batch).
  // For Standard mail: strict per-10 SR+ pity (Math.floor(envUsed / 10)); remainder <10 receives no pity!
  function buildOpenAllBatch(type = selType) {
    const offers = [];
    let totalEnvs = 0;
    let nonStdEnvs = 0;
    let legendEnvs = 0;
    let anyBoosted = false;

    const baseDate = mem.simDate || '2025-01-01';
    const baseYM = baseDate.slice(0, 7);
    const baseDay = Number(baseDate.slice(8, 10)) || 1;
    const nextDate = () => `${baseYM}-${String(Math.min(28, baseDay + Math.floor(offers.length / 2))).padStart(2, '0')}`;

    while (envCount(type) > 0 && totalEnvs < OPEN_ALL_MAX_ENVS) {
      if (type === 'refer') {
        const refItem = mem.referInbox.shift();
        const refCard = refItem && BY_ID[refItem.cardId];
        if (!refCard) break;
        offers.push({
          card: refCard,
          date: nextDate(),
          isNew: !mem.seen.includes(refCard.id),
          blackStar: rollBlackStar(refCard, false),
          isNll: false,
          wildNll: false,
          status: 'pending',
          flipped: false,
          referMeta: refItem,
        });
        totalEnvs++;
        continue;
      }
      mem.envelopes[type] -= 1;
      const boosted = consumeTimedOffers(type, 1) > 0;
      if (boosted) anyBoosted = true;
      totalEnvs++;
      if (type === 'legend') legendEnvs++;
      if (type !== 'standard') nonStdEnvs++;

      const drawn = drawPackCards(type, 1, boosted);
      for (const o of drawn.offers) {
        o.date = nextDate();
        offers.push(o);
      }
    }

    // Strict per-10 Standard SR+ pity: ONLY complete blocks of 10 standard envelopes get SR+ pity!
    const pityBlocks = type === 'standard' ? Math.floor(totalEnvs / 10) : 0;
    let pityTriggered = false;
    if (pityBlocks > 0) {
      const srPlusPool = CARDS.filter((c) => TIER_RANK[c.rep] >= TIER_RANK.SR);
      for (let b = 0; b < pityBlocks; b++) {
        const startIdx = b * 10;
        const endIdx = startIdx + 10;
        const hasSrPlus = offers.slice(startIdx, endIdx).some((o) => !o.isDummy && TIER_RANK[o.card.rep] >= TIER_RANK.SR);
        if (!hasSrPlus && srPlusPool.length) {
          const newCard = pickWeighted(srPlusPool, PITY_W, null);
          if (newCard) {
            offers[endIdx - 1].card = newCard;
            offers[endIdx - 1].isDummy = false;
            delete offers[endIdx - 1].shredPts;
            delete offers[endIdx - 1].keepPts;
            offers[endIdx - 1].isNew = !mem.seen.includes(newCard.id);
            offers[endIdx - 1].blackStar = rollBlackStar(newCard, anyBoosted);
            offers[endIdx - 1].isNll = rollWildNll(newCard, anyBoosted, type);
            offers[endIdx - 1].wildNll = Boolean(offers[endIdx - 1].isNll && type !== 'nll');
            pityTriggered = true;
          }
        }
      }
    }

    return {
      type,
      offers,
      totalEnvs,
      nonStdEnvs,
      legendEnvs,
      pityBlocks,
      pityTriggered,
      anyBoosted,
    };
  }

  // All-types batch open: consumes envelopes across ALL types in rising prestige order (up to 30 envelopes/batch).
  // Preserves strict per-10 Standard SR+ pity ONLY on complete blocks of 10 standard envelopes!
  function buildOpenEverythingBatch() {
    const offers = [];
    let totalEnvs = 0;
    let stdEnvs = 0;
    let nonStdEnvs = 0;
    let legendEnvs = 0;
    let anyBoosted = false;
    const stdIndices = [];

    const baseDate = mem.simDate || '2025-01-01';
    const baseYM = baseDate.slice(0, 7);
    const baseDay = Number(baseDate.slice(8, 10)) || 1;
    const nextDate = () => `${baseYM}-${String(Math.min(28, baseDay + Math.floor(offers.length / 2))).padStart(2, '0')}`;

    for (const k of EVERY_ORDER) {
      if (totalEnvs >= OPEN_ALL_MAX_ENVS) break;
      while (envCount(k) > 0 && totalEnvs < OPEN_ALL_MAX_ENVS) {
        if (k === 'refer') {
          const refItem = mem.referInbox.shift();
          const refCard = refItem && BY_ID[refItem.cardId];
          if (!refCard) break;
          offers.push({
            card: refCard,
            date: nextDate(),
            isNew: !mem.seen.includes(refCard.id),
            blackStar: rollBlackStar(refCard, false),
            isNll: false,
            wildNll: false,
            status: 'pending',
            flipped: false,
            referMeta: refItem,
            envType: k,
          });
          totalEnvs++;
          continue;
        }
        mem.envelopes[k] -= 1;
        const boosted = consumeTimedOffers(k, 1) > 0;
        if (boosted) anyBoosted = true;
        totalEnvs++;
        if (k === 'standard') stdEnvs++;
        else nonStdEnvs++;
        if (k === 'legend') legendEnvs++;

        const drawn = drawPackCards(k, 1, boosted);
        for (const o of drawn.offers) {
          o.date = nextDate();
          o.envType = k;
          if (k === 'standard') stdIndices.push(offers.length);
          offers.push(o);
        }
      }
    }

    const pityBlocks = Math.floor(stdEnvs / 10);
    let pityTriggered = false;
    if (pityBlocks > 0) {
      const srPlusPool = CARDS.filter((c) => TIER_RANK[c.rep] >= TIER_RANK.SR);
      for (let b = 0; b < pityBlocks; b++) {
        const blockIdx = stdIndices.slice(b * 10, (b + 1) * 10);
        if (blockIdx.length < 10) break;
        const hasSrPlus = blockIdx.some((idx) => !offers[idx].isDummy && TIER_RANK[offers[idx].card.rep] >= TIER_RANK.SR);
        if (!hasSrPlus && srPlusPool.length) {
          const newCard = pickWeighted(srPlusPool, PITY_W, null);
          if (newCard) {
            const lastIdx = blockIdx[blockIdx.length - 1];
            offers[lastIdx].card = newCard;
            offers[lastIdx].isDummy = false;
            delete offers[lastIdx].shredPts;
            delete offers[lastIdx].keepPts;
            offers[lastIdx].isNew = !mem.seen.includes(newCard.id);
            offers[lastIdx].blackStar = rollBlackStar(newCard, anyBoosted);
            offers[lastIdx].isNll = rollWildNll(newCard, anyBoosted, 'standard');
            offers[lastIdx].wildNll = Boolean(offers[lastIdx].isNll);
            pityTriggered = true;
          }
        }
      }
    }

    return {
      offers,
      totalEnvs,
      nonStdEnvs,
      legendEnvs,
      pityBlocks,
      pityTriggered,
      anyBoosted,
    };
  }

  function prepareOpen() {
    if (mode === 'preq') {
      const doOpenEvery = openEveryRequested;
      const doOpenAll = !doOpenEvery && openAllRequested;
      openEveryRequested = false;
      openAllRequested = false;

      if (doOpenEvery) {
        if (totalEnvelopes() <= 0) return false;
      } else if (doOpenAll) {
        if (envCount(selType) <= 0) return false;
      } else {
        const T = ENV_TYPES[selType];
        const qtyCheck = (T.allowTen && pullQty === 10 && envCount(selType) >= 10) ? 10 : 1;
        if (envCount(selType) < qtyCheck) return false;
      }

      if (mem.stats.opened > 0) {
        const curYM = curMonth();
        const curDay = Number((mem.simDate || '2025-01-01').slice(8, 10)) || 1;
        const nextDay = Math.min(28, curDay + 1 + Math.floor(Math.random() * 2));
        mem.simDate = `${curYM}-${String(nextDay).padStart(2, '0')}`;
        mem.lastAppDate = mem.simDate;
      }
      mem.openedMonth = curMonth();
      ensureMonthCycleAnchor(nowMs());

      let offers, bankLabel = null, pityTriggered = false, boostedOffer = false, qty = 1, pityBlocks = 0;
      if (doOpenEvery || doOpenAll) {
        const batch = doOpenEvery ? buildOpenEverythingBatch() : buildOpenAllBatch(selType);
        if (!batch.offers.length) return false;
        offers = batch.offers;
        qty = batch.totalEnvs;
        pityBlocks = batch.pityBlocks;
        pityTriggered = batch.pityTriggered;
        boostedOffer = batch.anyBoosted;
        mem.openedThisMonth = (mem.openedThisMonth || 0) + batch.totalEnvs;
        mem.stats.opened += batch.totalEnvs;
        mem.stats.tenPulls += batch.pityBlocks;
        mem.stats.legendOpened += batch.legendEnvs;
        mem.stats.packsOpened += batch.nonStdEnvs;
        cur = { type: selType, isOpenAll: true, isOpenEvery: doOpenEvery, qty, pityBlocks, offers, bankLabel: null, pityTriggered, boostedOffer, active: 0, decision: null, batchApprovedUids: [] };
      } else {
        const T = ENV_TYPES[selType];
        qty = (T.allowTen && pullQty === 10 && envCount(selType) >= 10) ? 10 : 1;
        mem.openedThisMonth = (mem.openedThisMonth || 0) + (selType === 'refer' ? 1 : qty);
        if (selType === 'refer') {
          const refItem = mem.referInbox.shift();
          const refCard = refItem && BY_ID[refItem.cardId];
          if (!refCard) return false;
          offers = [{
            card: refCard,
            date: mem.simDate || '2025-01-01',
            isNew: !mem.seen.includes(refCard.id),
            blackStar: rollBlackStar(refCard, false),
            isNll: false,
            wildNll: false,
            status: 'pending',
            flipped: false,
            referMeta: refItem,
          }];
          mem.stats.opened += 1;
        } else {
          mem.envelopes[selType] -= qty;
          boostedOffer = consumeTimedOffers(selType, qty) > 0;
          mem.stats.opened += qty;
          if (qty === 10) mem.stats.tenPulls++;
          if (selType === 'legend') mem.stats.legendOpened += qty;
          if (selType !== 'standard') mem.stats.packsOpened += qty;
          const drawn = drawPackCards(selType, qty, boostedOffer);
          offers = drawn.offers;
          bankLabel = drawn.bankLabel;
          pityTriggered = drawn.pityTriggered;
        }
        cur = { type: selType, isOpenAll: false, qty, pityBlocks: qty >= 10 ? 1 : 0, offers, bankLabel, pityTriggered, boostedOffer, active: 0, decision: null, batchApprovedUids: [] };
      }

      let newCount = 0;
      for (const o of offers) {
        if (o.isDummy) {
          mem.stats.dummySeen = (mem.stats.dummySeen || 0) + 1;
          continue;
        }
        if (!mem.seen.includes(o.card.id)) { mem.seen.push(o.card.id); newCount++; }
        mem.recent = [o.card.id, ...mem.recent.filter((x) => x !== o.card.id)].slice(0, 12);
      }
      if (newCount > 0) {
        const bonusPts = newCount * NEW_CARD_BONUS;
        mem.points += bonusPts;
        cur.newBonusPts = bonusPts;
        cur.newCount = newCount;
      }
      const logLabel = cur.isOpenEvery
        ? t('openEveryHeadName', { e: qty })
        : cur.isOpenAll
          ? t('openAllHeadName', { name: envName(cur.type), e: qty })
          : `${envName(selType)} ×${qty}${bankLabel ? ` (${bankLabel})` : ''}`;
      const offerDisplayName = (x) => (x.isDummy && DUMMY ? DUMMY.getName(x.card) : x.card.name);
      addLog('draw', `${logLabel}: ${offers.slice(0, 3).map(offerDisplayName).join(', ')}${offers.length > 3 ? ` +${offers.length - 3}` : ''}`, { dPts: cur.newBonusPts || 0 });

      trackScore();
      save();
      maybeReportQualifiedPlay();
      renderTop();
      renderTypeBar();
      tickClaims();

      const spec = applyEnvelopeSpectrum(offers.map((o) => o.card.rep), false);
      const hasNllInPack = selType === 'nll' || offers.some((o) => o.isNll);
      cur.bestTier = spec.bestTier;
      cur.isMixed = spec.isMixed;
      cur.moteColors = (hasNllInPack && spec.bestTier !== 'UR')
        ? ['#18B884', '#38BDF8', '#F0C75E', ...(spec.moteColors || ['#FFFFFF'])]
        : spec.moteColors;
      cur.hot = spec.bestTier === 'UR' || spec.bestTier === 'SSR' || selType === 'nll';
      const wantParade = offers.length > 1 && (cur.isOpenAll || cur.qty > 1) && animSpeed !== 'none' && !prefersReducedMotion();
      cur.useParade = wantParade;
      cur.paradeDone = !wantParade;
      if (wantParade) {
        if (cur.qty > 1) $('envelope').classList.add('bundle');
        pendingLetter = buildBatchParadeLetter();
      } else {
        if (offers.length > 1 && (cur.isOpenAll || cur.qty > 1)) {
          offers.forEach((o) => { o.flipped = true; });
        }
        pendingLetter = buildPreqLetter();
      }
    } else {
      const d = cur.decision;
      const spec = applyEnvelopeSpectrum(d.approved ? [d.tier] : [], !d.approved);
      cur.bestTier = spec.bestTier;
      cur.isMixed = spec.isMixed;
      cur.moteColors = spec.moteColors;
      cur.hot = d.approved && (d.tier === 'UR' || d.tier === 'SSR');
      pendingLetter = buildResultLetter(false);
    }
    placeInEnvelope(pendingLetter.el, pendingLetter.size);
    phase = 'opening';
    return true;
  }

  function placeInEnvelope(el, sizeMode) {
    const holder = $('envLetter');
    const W = letterWidth(sizeMode);
    el.style.width = `${W}px`;
    holder.innerHTML = '';
    holder.appendChild(el);
    const k = holder.clientWidth / W;
    el.style.transform = `scale(${k})`;
  }

  /* ---- Real-Time High-Impact 3D Tear Strip Physics ---- */
  let tearP = 0, lastShredP = 0, envLaunching = false, tearing = false, startX = 0, baseP = 0, moved = false, prepared = false;
  let paradeToken = 0;
  let openSeq = 0;

  function settleDrawOnLeave() {
    openSeq++;
    const hadInFlight = phase === 'opening' || phase === 'parade' || tearing || envLaunching;
    if (!hadInFlight) {
      openAllRequested = false;
      openEveryRequested = false;
      return;
    }
    paradeToken++;
    tearing = false;
    envLaunching = false;
    busy = false;
    prepared = false;
    pendingLetter = null;
    openAllRequested = false;
    openEveryRequested = false;
    resetEnvelopeDom();
    $('envScene')?.classList.remove('leaving', 'arriving');
    if (mode === 'preq' && cur && cur.offers?.length) {
      cur.offers.forEach((o) => { o.flipped = true; });
      cur.paradeDone = true;
      phase = 'preq';
      checkTrophies();
    } else if (mode === 'decision' && cur && cur.decision) {
      phase = 'result';
      checkTrophies();
    } else {
      phase = 'idle';
    }
  }

  function envelopePaperColor() {
    try {
      const c = getComputedStyle($('envelope')).getPropertyValue('--paper').trim();
      return c || '#F3EFE4';
    } catch (_) {
      return '#F3EFE4';
    }
  }

  let tearEnvRect = null;
  let tearPaperCol = '';

  function applyTear(p) {
    const remain = $('tearRemain');
    const peel = $('tearPeel');
    const seam = $('tearSeam');
    const env = $('envelope');
    remain.style.clipPath = `inset(0 0 0 ${p * 100}%)`;
    peel.style.clipPath = `inset(0 ${(1 - p) * 100}% 0 0)`;
    peel.style.transformOrigin = `${p * 100}% 100%`;
    peel.style.transform = p > 0
      ? `translate3d(${(p * 15).toFixed(1)}px, ${(-p * 18).toFixed(1)}px, ${(p * 24).toFixed(1)}px) rotateX(${(p * 34).toFixed(1)}deg) rotateY(${(-p * 20).toFixed(1)}deg) rotateZ(${(-(3 + p * 15)).toFixed(1)}deg)`
      : '';
    if (seam) {
      seam.style.width = `${(p * 100).toFixed(2)}%`;
      seam.style.opacity = p > 0.01 ? String(Math.min(1, 0.25 + p * 0.9)) : '0';
    }
    // Tactile perforation micro-shudder while ripping through paper teeth
    if (p > 0.04 && p < 0.98 && animSpeed !== 'none' && !prefersReducedMotion()) {
      const vib = Math.sin(p * 52) * (1 - p * 0.32) * 1.5;
      env.style.setProperty('--tear-vib', `${vib.toFixed(2)}px`);
      if (p - lastShredP >= 0.085 && FX.spawnTearShreds) {
        lastShredP = p;
        SFX.tearTick(p);
        const r = tearEnvRect || env.getBoundingClientRect();
        if (r.width > 0) {
          const sx = r.left + r.width * clamp(p, 0.05, 0.96);
          const sy = r.top + r.height * 0.135;
          const accent = (cur?.moteColors && cur.moteColors[0]) || '#E8C35A';
          FX.spawnTearShreds(sx, sy, tearPaperCol || envelopePaperColor(), accent, 3);
        }
      }
    } else {
      env.style.setProperty('--tear-vib', '0px');
    }
    $('envGlow').style.opacity = String(Math.min(0.95, p * 1.05));
  }

  function setTear(p) {
    if (p <= tearP) return;
    if (!prepared) {
      if (!prepareOpen()) { nope(); tearing = false; return; }
      prepared = true;
      try { navigator.vibrate?.(10); } catch (_) {}
    }
    tearP = p;
    applyTear(p);
  }

  function nope() {
    const env = $('envelope');
    env.classList.add('nope');
    setTimeout(() => env.classList.remove('nope'), 500);
    SFX.nope();
    toast(t('tNoEnv'));
  }

  function bindTear() {
    const env = $('envelope');
    env.addEventListener('pointerdown', (e) => {
      if (busy || (phase === 'opening' && tearP >= 1)) return;
      if (!(phase === 'idle' || phase === 'decision' || phase === 'opening')) return;
      tearing = true; moved = false; startX = e.clientX; baseP = tearP;
      tearEnvRect = env.getBoundingClientRect();
      tearPaperCol = envelopePaperColor();
      env.setPointerCapture(e.pointerId);
    });
    env.addEventListener('pointermove', (e) => {
      if (!tearing) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6) moved = true;
      if (!moved) return;
      const w = tearEnvRect?.width || env.getBoundingClientRect().width;
      setTear(clamp(baseP + dx / (w * 0.72), 0, 1));
      if (tearP >= 0.78) { tearing = false; tearEnvRect = null; finishTear(); }
    });
    const up = () => {
      if (!tearing) return;
      tearing = false;
      tearEnvRect = null;
      if (!moved) autoTear();
      else if (tearP > 0.42) finishTear();
    };
    env.addEventListener('pointerup', up);
    env.addEventListener('pointercancel', () => { tearing = false; tearEnvRect = null; });
    env.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); autoTear(); } });
  }

  // Force-weighted rip curve: crisp grip bite -> tension pull -> explosive snap-through!
  function ripEase(rawK) {
    const k = clamp(rawK, 0, 1);
    if (k < 0.20) {
      const u = k / 0.20;
      return 0.14 * (1 - Math.pow(1 - u, 2.2));
    }
    if (k < 0.72) {
      const u = (k - 0.20) / 0.52;
      return 0.14 + 0.48 * Math.pow(u, 1.35);
    }
    const u = (k - 0.72) / 0.28;
    return 0.62 + 0.38 * (1 - Math.pow(1 - u, 2.6));
  }

  function animateTearTo(target, dur, mySeq = openSeq) {
    const scaled = ms(dur);
    if (scaled <= 0 || prefersReducedMotion()) {
      if (mySeq === openSeq && route === 'draw') setTear(target);
      return Promise.resolve();
    }
    return new Promise((res) => {
      const from = tearP;
      let t0 = null;
      const step = (now) => {
        if (mySeq !== openSeq || route !== 'draw') return res();
        if (t0 === null) t0 = now;
        const k = clamp((now - t0) / scaled, 0, 1);
        const e = from < 0.15 ? ripEase(k) : (1 - Math.pow(1 - k, 2.8));
        const nextP = from + (target - from) * e;
        if (nextP > tearP) setTear(nextP);
        if (mySeq !== openSeq || route !== 'draw') return res();
        if (k > 0 && !prepared) return res();
        if (k < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
  }

  async function autoTear() {
    if (busy || route !== 'draw' || !(phase === 'idle' || phase === 'decision' || phase === 'opening')) {
      openAllRequested = false;
      openEveryRequested = false;
      return;
    }
    const mySeq = ++openSeq;
    busy = true;
    try {
      if (!prepared) {
        if (!prepareOpen()) {
          openAllRequested = false;
          openEveryRequested = false;
          nope();
          return;
        }
        prepared = true;
        try { navigator.vibrate?.(10); } catch (_) {}
      }
      await animateTearTo(1, 380, mySeq);
      if (mySeq !== openSeq || route !== 'draw' || !prepared) return;
    } finally {
      if (!prepared) {
        openAllRequested = false;
        openEveryRequested = false;
      }
      if (mySeq === openSeq) busy = false;
    }
    if (mySeq === openSeq && route === 'draw' && prepared) {
      finishTear(mySeq);
    }
  }

  async function finishTear(existingSeq = null) {
    if (busy && tearP < 1) return;
    const mySeq = existingSeq !== null ? existingSeq : ++openSeq;
    busy = true;
    try {
      if (tearP < 1) await animateTearTo(1, 115, mySeq);
      if (mySeq !== openSeq || route !== 'draw' || !prepared || !pendingLetter) return;

      const env = $('envelope');
      const peel = $('tearPeel');
      const seam = $('tearSeam');
      $('tearRemain').style.clipPath = 'inset(0 0 0 100%)';
      env.style.setProperty('--tear-vib', '0px');
      const isNarrow = window.innerWidth <= 640;
      if (isNarrow && window.scrollY > 8) window.scrollTo({ top: 0, behavior: 'smooth' });

      const isUR = cur.bestTier === 'UR';
      const isSSR = cur.bestTier === 'SSR';
      const useMotion = animSpeed !== 'none' && !prefersReducedMotion();

      // 1) IMMEDIATE SNAP BREAKTHROUGH (zero dead pause — all forces fire simultaneously!)
      env.classList.add('torn');
      SFX.tearSnap(cur.bestTier);
      try { navigator.vibrate?.(isUR ? [18, 22, 34] : [14, 18, 22]); } catch (_) {}

      if (useMotion) {
        // Spring recoil kickback on envelope body!
        env.classList.remove('env-snap');
        void env.offsetWidth;
        env.classList.add('env-snap');

        // Whip torn paper strip violently up-and-away WITHOUT blocking the reveal!
        const peelAnim = peel.animate([
          { transform: peel.style.transform || 'none', opacity: 1 },
          { transform: isNarrow
            ? 'translate3d(72px, -110px, 44px) rotateX(40deg) rotateY(-30deg) rotateZ(-36deg) scale(0.84)'
            : 'translate3d(124px, -165px, 60px) rotateX(48deg) rotateY(-38deg) rotateZ(-46deg) scale(0.82)',
            opacity: 0 },
        ], { duration: ms(280), easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)', fill: 'forwards' });
        peelAnim.finished.then(() => { if (mySeq === openSeq) $('tear').style.display = 'none'; }).catch(() => {});

        // Pressurized paper shreds + rarity energy burst right out of the ripped slit!
        if (FX.launchTearBurst) {
          FX.launchTearBurst(env.getBoundingClientRect(), cur.moteColors, cur.bestTier, envelopePaperColor());
        }

        $('envGlow').style.opacity = isUR ? '1' : '0.96';
        $('envGlow').classList.add('pulse');
        if (isUR || isSSR || cur.isMixed || cur.bestTier === 'SR') $('rays').classList.add('on');

        if (isUR || isSSR) {
          // Charged seismic tremor right before launching a gold/rainbow pull!
          env.classList.add(isUR ? 'rumble-ur' : 'rumble');
          await wait(isUR ? 560 : 400);
          env.classList.remove('rumble', 'rumble-ur');
        } else {
          // Crisp single-beat recoil snap into launch (zero sluggish pause!)
          await wait(140);
        }
        if (mySeq !== openSeq || route !== 'draw' || !pendingLetter) return;
      } else {
        $('tear').style.display = 'none';
      }

      if (seam) seam.style.opacity = '0';

      // 2) CONTINUOUS VELOCITY LAUNCH -> SEAMLESS HANDOFF (no mid-air stop!)
      envLaunching = true;
      $('envLetter').classList.add('out');
      if (useMotion) await wait(isUR ? 300 : 240);
      if (mySeq !== openSeq || route !== 'draw' || !pendingLetter) return;

      const pl = pendingLetter;
      await flipOut(pl.el, mySeq);
      if (mySeq !== openSeq || route !== 'draw') return;
      envLaunching = false;
      prepared = false;
      pendingLetter = null;
      busy = false;
      pl.activate();
    } finally {
      if (mySeq === openSeq) {
        envLaunching = false;
        busy = false;
      }
    }
  }

  async function flipOut(el, mySeq = openSeq) {
    const mountDirect = () => {
      const scene = $('letterScene');
      scene.innerHTML = '';
      scene.hidden = false;
      el.style.transform = '';
      el.style.width = '';
      el.style.transformOrigin = '';
      scene.appendChild(el);
      $('envScene').hidden = true;
      $('envScene').classList.remove('leaving');
      $('rays').classList.remove('on');
      syncEnvTiltLoop();
    };
    if (animSpeed === 'none' || prefersReducedMotion() || route !== 'draw' || mySeq !== openSeq) {
      if (mySeq === openSeq) mountDirect();
      return;
    }
    const env = $('envelope');
    const rectA = el.getBoundingClientRect();
    const W = parseFloat(el.style.width);
    const k = W > 0 ? rectA.width / W : 0;
    if (rectA.width < 10 || !Number.isFinite(k) || k <= 0) {
      mountDirect();
      return;
    }
    const topBarBottom = document.querySelector('.top')?.getBoundingClientRect().bottom || 64;
    const safeStartTop = Math.max(topBarBottom + 8, rectA.top);
    const frontTop = env.querySelector('.env-front').getBoundingClientRect().top;
    const visH = Math.max(40, frontTop - safeStartTop);

    const scene = $('letterScene');
    scene.innerHTML = '';
    scene.hidden = false;
    el.style.transform = '';
    scene.appendChild(el);
    const rectB = el.getBoundingClientRect();
    const insetB = Math.max(0, rectB.height - visH / k);

    $('envScene').classList.add('leaving');
    el.style.transformOrigin = '0 0';
    try {
      await el.animate([
        { transform: `translate3d(${rectA.left - rectB.left}px, ${safeStartTop - rectB.top}px, 0) scale(${k})`, clipPath: `inset(0px 0px ${insetB}px 0px)` },
        { transform: `translate3d(${(rectA.left - rectB.left) * 0.14}px, ${Math.max(-12, (safeStartTop - rectB.top) * 0.22 - 10)}px, 0) scale(${k + (1 - k) * 0.78})`, clipPath: `inset(0px 0px ${insetB * 0.28}px 0px)`, offset: 0.48 },
        { transform: 'translate3d(0px, 0px, 0) scale(1)', clipPath: 'inset(0px 0px 0px 0px)' },
      ], { duration: ms(560), easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }).finished;
    } catch (_) {}
    if (mySeq !== openSeq) return;
    el.style.width = '';
    el.style.transformOrigin = '';
    $('envScene').hidden = true;
    $('envScene').classList.remove('leaving');
    $('rays').classList.remove('on');
    syncEnvTiltLoop();
    if (window.scrollY > 12) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showLetterDirect(el) {
    const scene = $('letterScene');
    scene.innerHTML = '';
    scene.hidden = false;
    $('envScene').hidden = true;
    syncEnvTiltLoop();
    el.classList.add('unfold');
    scene.appendChild(el);
    if (window.scrollY > 12) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------- Sequential One-by-One Batch Reveal Parade -> Grand Final Summary ---------------- */
  function buildBatchParadeLetter() {
    const n = cur.offers.length;
    const typeLabel = envName(cur.type);
    const titleStr = cur.isOpenEvery
      ? t('openEveryHeadName', { e: cur.qty })
      : cur.isOpenAll
        ? t('openAllHeadName', { name: typeLabel, e: cur.qty })
        : `${typeLabel} · ×${cur.qty}`;
    const el = document.createElement('article');
    el.className = 'letter parade-shell';
    el.innerHTML = `
      <header class="parade-head">
        <div class="parade-title-wrap">
          <span class="parade-kicker">${esc(titleStr)}</span>
          <b class="parade-counter" data-parade-cnt>1 / ${n}</b>
        </div>
        <button type="button" class="parade-skip-btn" data-parade-skip>${esc(t('paradeSkip'))}</button>
      </header>
      <div class="parade-dots" data-parade-dots aria-hidden="true">
        ${cur.offers.map((_, idx) => `<i class="p-dot" data-pdot="${idx}"></i>`).join('')}
      </div>
      <div class="parade-body">
        <div class="parade-spotlight" data-parade-spot role="button" tabindex="0" aria-label="${esc(t('paradeTapNext'))}"></div>
        <p class="parade-tap-hint" data-parade-hint>${esc(t('paradeTapNext'))}</p>
      </div>
      <footer class="parade-tray">
        <div class="parade-tally" data-parade-tally></div>
        <div class="parade-thumbs" data-parade-thumbs></div>
      </footer>`;

    const finishToSummary = () => {
      paradeToken++;
      if (!cur || !cur.offers) return;
      cur.offers.forEach((o) => { o.flipped = true; });
      cur.paradeDone = true;
      checkTrophies();
      const L = buildPreqLetter();
      showLetterDirect(L.el);
      L.activate();
    };

    const activate = () => {
      if (route !== 'draw') {
        if (cur && cur.offers?.length) {
          cur.offers.forEach((o) => { o.flipped = true; });
          cur.paradeDone = true;
          phase = 'preq';
        }
        return;
      }
      phase = 'parade';
      const myToken = ++paradeToken;
      const spot = el.querySelector('[data-parade-spot]');
      const cntEl = el.querySelector('[data-parade-cnt]');
      const tallyEl = el.querySelector('[data-parade-tally]');
      const thumbsEl = el.querySelector('[data-parade-thumbs]');
      const skipBtn = el.querySelector('[data-parade-skip]');
      let advanceNow = null;

      skipBtn.addEventListener('click', () => finishToSummary());
      const triggerAdvance = () => { if (advanceNow) advanceNow(); };
      spot.addEventListener('click', triggerAdvance);
      spot.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerAdvance(); }
      });

      const sleepOrTap = (baseMs) => new Promise((res) => {
        let done = false;
        const finish = () => { if (done) return; done = true; advanceNow = null; clearTimeout(tid); res(); };
        advanceNow = finish;
        const tid = setTimeout(finish, ms(baseMs));
      });

      const counts = { UR: 0, SSR: 0, SR: 0, R: 0, N: 0 };
      let dummyCount = 0;
      const updateTally = () => {
        const order = ['UR', 'SSR', 'SR', 'R', 'N'].filter((k) => counts[k] > 0);
        tallyEl.innerHTML = order.map((k) => `<span class="tier tier-${k} sm">${k} ×${counts[k]}</span>`).join('')
          + (dummyCount > 0 ? `<span class="tag-dummy sm">🪪 ${esc(t('tierDummy'))} ×${dummyCount}</span>` : '');
      };

      (async () => {
        for (let i = 0; i < cur.offers.length; i++) {
          if (paradeToken !== myToken || !el.isConnected || route !== 'draw') return;
          const o = cur.offers[i];
          const c = o.card;
          const rep = c.rep;
          const isDummy = Boolean(o.isDummy);
          const dispName = isDummy && DUMMY ? DUMMY.getName(c) : c.name;
          if (cntEl) cntEl.textContent = `${i + 1} / ${n}`;
          const dot = el.querySelector(`[data-pdot="${i}"]`);
          if (dot) dot.classList.add('active');

          spot.innerHTML = `
            <div class="parade-card-wrap parade-enter ${o.isNll ? 'is-nll' : ''} ${isDummy ? 'is-dummy' : ''}">
              <div class="card-stage ${rep === 'UR' ? 'is-ur' : ''} ${o.isNll ? 'is-nll' : ''} ${isDummy ? 'is-dummy' : ''}" style="--tc:${isDummy ? '#E69B38' : TIER_GLOW[rep]}">
                <div class="flip">
                  <div class="face cardback"><img src="assets/usccg-bank-logo-white.png" alt=""><span>USCCG BANK</span></div>
                  <div class="face front"><img src="${esc(c.img)}" alt="${esc(dispName)}">${isDummy ? '<span class="dummy-glue" aria-hidden="true"><i></i><i></i></span>' : ''}<div class="sheen"></div></div>
                </div>
                <div class="burst"></div>
              </div>
              <div class="parade-meta hidden">
                <div class="tier-row">
                  ${isDummy
                    ? `<span class="tier tier-DUMMY">${esc(t('tierDummy'))}</span><span class="tag-dummy-void">SPECIMEN · VOID</span>`
                    : `<span class="tier tier-${rep}">${rep}</span>${statusTag(c)}${o.isNew ? '<span class="tag-new">NEW</span>' : ''}${o.blackStar ? `<span class="tag-blackstar">★ ${esc(t('tagBlackStar'))}</span>` : ''}${o.isNll ? `<span class="tag-nll">🏄 ${esc(t('tagNll'))}</span>` : ''}`}
                  <span class="parade-issuer">${esc(c.issuer)}</span>
                </div>
                <h2 class="parade-name">${esc(dispName)}</h2>
                <div class="parade-stats">
                  ${isDummy && DUMMY
                    ? `<span><small>${esc(t('figAf'))}</small><b>${esc(t('dummyAfVal'))}</b></span>
                       <span><small>${esc(t('dummyFigClaim'))}</small><b>${esc(DUMMY.getFakeLine(c))}</b></span>
                       <span><small>${esc(t('dummyFigGlue'))}</small><b>${esc(DUMMY.getGlue(c))}</b></span>`
                    : `<span><small>${esc(t('figAf'))}</small><b>${c.af ? '$' + c.af : '$0'}</b></span>
                       <span><small>${esc(t('figCur'))}</small><b>${esc(fmtOffer(c.currentOffer))}</b></span>
                       <span><small>${esc(t('figAth'))}</small><b>${esc(fmtOffer(c.athOffer))}</b></span>`}
                </div>
              </div>
            </div>`;

          const flipEl = spot.querySelector('.flip');
          const stageEl = spot.querySelector('.card-stage');
          const metaEl = spot.querySelector('.parade-meta');

          // Crisp fly-in then brisk 3D card flip (never slow-motion!)
          await sleepOrTap(160);
          if (paradeToken !== myToken || !el.isConnected) return;
          if (flipEl) flipEl.classList.add('flipped');
          o.flipped = true;
          if (isDummy) SFX.plasticFlip();
          else {
            SFX.cardFlip(rep);
            if (o.isNll && rep !== 'UR') SFX.nllChime();
          }

          await sleepOrTap(230);
          if (paradeToken !== myToken || !el.isConnected) return;
          if (stageEl) stageEl.classList.add('revealed');
          if (metaEl) metaEl.classList.remove('hidden');

          if (isDummy) dummyCount++;
          else counts[rep] = (counts[rep] || 0) + 1;
          updateTally();
          if (dot) {
            dot.classList.remove('active');
            dot.classList.add('done', isDummy ? 't-DUMMY' : `t-${rep}`);
          }
          if (thumbsEl) {
            const th = document.createElement('span');
            th.className = `p-thumb ${isDummy ? 't-DUMMY' : `t-${rep}`} ${o.isNll ? 'is-nll' : ''}`.trim();
            th.title = o.isNll ? `${dispName} (NLL)` : dispName;
            th.innerHTML = `<img src="${esc(c.img)}" alt="">`;
            thumbsEl.appendChild(th);
            thumbsEl.scrollLeft = thumbsEl.scrollWidth;
          }

          if (!isDummy && (rep === 'UR' || rep === 'SSR')) {
            slam(rep);
            FX.launchConfetti(rep);
          } else if (o.isNll && animSpeed !== 'none') {
            FX.launchConfetti('SR');
          }

          // Longer UR spotlight HOLD time (plus brief extra beat when a surprise NLL or plastic dummy appears!)
          const baseHold = rep === 'UR' ? 2450 : rep === 'SSR' ? 1350 : rep === 'SR' ? 760 : isDummy ? 920 : 540;
          const holdMs = o.isNll ? Math.max(baseHold, 1200) : baseHold;
          await sleepOrTap(holdMs);
          if (paradeToken !== myToken || !el.isConnected) return;

          if (i < cur.offers.length - 1) {
            const cardWrap = spot.querySelector('.parade-card-wrap');
            if (cardWrap) cardWrap.classList.add('parade-exit');
            await wait(140);
          }
        }
        if (paradeToken === myToken && el.isConnected) {
          finishToSummary();
        }
      })();
    };
    return { el, size: 'normal', activate };
  }

  /* ---------------- Pre-Q Letter ---------------- */
  const statusTag = (c) => (c.status === 'discontinued' ? `<span class="tag-mute">${esc(t('tagDiscontinued'))}</span>` : c.status === 'pc_only' ? `<span class="tag-mute">${esc(t('tagPcOnly'))}</span>` : '');
  const head = (right) => `
    <header class="lt-head">
      <span class="lt-brand"><img src="assets/usccg-bank-logo.png" alt="">USCCG Bank</span>
      <span class="lt-date">${right}</span>
    </header>`;

  function buildPreqLetter() {
    const n = cur.offers.length;
    const multi = n > 1;
    const isMany = n > 3;
    const isBatch = Boolean(multi && (cur.isOpenAll || cur.qty > 1));
    const size = isMany ? 'xl' : multi ? 'wide' : 'normal';
    const el = document.createElement('article');
    el.className = `letter ${isMany ? 'xl' : multi ? 'wide' : ''}`.trim();

    const pending = cur.offers.filter((o) => o.status === 'pending').length;
    const gridCls = isMany ? 'many' : `n${n}`;
    const bankPrefix = cur.bankLabel ? `${cur.bankLabel} · ` : '';
    const typeLabel = envName(cur.type);
    const headRight = cur.isOpenEvery
      ? `${esc(t('openEveryHeadName', { e: cur.qty }))} · <b>${esc(t('cardsQty', { n }))}</b>`
      : cur.isOpenAll
        ? `${esc(t('openAllHeadName', { name: typeLabel, e: cur.qty }))} · <b>${esc(t('cardsQty', { n }))}</b>`
        : multi
          ? `${esc(bankPrefix)}${esc(typeLabel)} · <b>${esc(t('cardsQty', { n }))}</b>`
          : `${esc(t('appDateLbl'))} <b>${esc(cur.offers[0].date)}</b>`;
    const hasUnflipped = cur.offers.some((o) => !o.flipped);
    const remEnvAfterBatch = cur.isOpenEvery ? totalEnvelopes() : envCount(cur.type);
    const canContinueBatch = Boolean(cur.isOpenAll && remEnvAfterBatch >= 1);
    const nextBatchEnvs = Math.min(OPEN_ALL_MAX_ENVS, remEnvAfterBatch);
    const nextBatchBtnHtml = canContinueBatch
      ? (cur.isOpenEvery
        ? `<button type="button" class="batch-next-btn" data-openevery-next>${esc(remEnvAfterBatch > nextBatchEnvs ? t('openEveryNextPage', { next: nextBatchEnvs, rem: remEnvAfterBatch }) : t('openEveryNextPageExact', { next: nextBatchEnvs }))}</button>`
        : `<button type="button" class="batch-next-btn" data-openall-next>${esc(remEnvAfterBatch > nextBatchEnvs ? t('openAllNextPage', { next: nextBatchEnvs, rem: remEnvAfterBatch }) : t('openAllNextPageExact', { next: nextBatchEnvs }))}</button>`)
      : '';
    const kicker = cur.isOpenEvery
      ? (cur.pityBlocks > 0 ? t('openEveryKickerPity', { n, p: cur.pityBlocks }) : t('openEveryKicker', { n }))
      : cur.isOpenAll
        ? (cur.pityBlocks > 0 ? t('openAllKickerPity', { name: typeLabel, n, p: cur.pityBlocks }) : t('openAllKicker', { name: typeLabel, n }))
        : cur.type === 'refer'
          ? t('preqKickerRef')
          : cur.type === 'nll'
            ? t('preqKickerNll')
            : cur.qty === 10
              ? t('preqKickerTen', { n })
              : multi ? t('preqKickerMulti', { n }) : t('preqKickerSingle');

    // Tier tally banner for multi-envelope Grand Summary!
    let batchSummaryHtml = '';
    const pendingDummies = cur.offers.filter((o) => o.isDummy && o.status === 'pending').length;
    if (isBatch) {
      const counts = { UR: 0, SSR: 0, SR: 0, R: 0, N: 0 };
      let nllCount = 0;
      let dummyCount = 0;
      for (const o of cur.offers) {
        if (o.isDummy) { dummyCount++; continue; }
        counts[o.card.rep] = (counts[o.card.rep] || 0) + 1;
        if (o.isNll) nllCount++;
      }
      const pills = ['UR', 'SSR', 'SR', 'R', 'N']
        .filter((k) => counts[k] > 0)
        .map((k) => `<span class="tier tier-${k}">${k} ×${counts[k]}</span>`)
        .join('')
        + (nllCount > 0 ? `<span class="tag-nll">🏄 NLL ×${nllCount}</span>` : '')
        + (dummyCount > 0 ? `<span class="tag-dummy">🪪 ${esc(t('tierDummy'))} ×${dummyCount}</span>` : '');
      const newPill = cur.newCount
        ? `<span class="bs-new">${esc(t('paradeNewBadge', { n: cur.newCount }))}${cur.newBonusPts ? ` · +◆${fmt(cur.newBonusPts)}` : ''}</span>`
        : '';
      batchSummaryHtml = `
        <div class="batch-summary">
          <div class="bs-top">
            <b class="bs-title">${esc(t('paradeSummaryTitle'))} · ${esc(t('cardsQty', { n }))}</b>
            ${newPill}
          </div>
          <div class="bs-pills">${pills}</div>
        </div>`;
    }

    const rookieTipHtml = (!isMany && GUIDE && cur?.offers?.length)
      ? GUIDE.renderPreqAdvisorHtml(
        cur.offers,
        R.evaluateAllRules(effectiveOfferDate(cur.offers[0]), mem.accounts, mem.inquiries),
      )
      : '';

    el.innerHTML = `
      ${head(headRight)}
      <div class="preq">
        ${(!isBatch || cur.pityBlocks > 0) ? `<p class="lt-kicker">${esc(kicker)}</p>` : ''}
        ${cur.boostedOffer ? `<span class="preq-boost-pill">${esc(t('preqBoostTag'))}</span>` : ''}
        ${batchSummaryHtml}
        ${rookieTipHtml}
        ${(isMany || canContinueBatch || pendingDummies >= 2) ? `
          <div class="preq-bar">
            <span class="preq-bar-note">${esc(t('preqBarNote'))}${!isBatch && cur.newBonusPts ? esc(t('preqNewBonus', { pts: fmt(cur.newBonusPts) })) : ''}${canContinueBatch ? ` · <b>${esc(cur.isOpenEvery ? t('openEveryRemNote', { rem: remEnvAfterBatch }) : t('openAllRemNote', { name: typeLabel, rem: remEnvAfterBatch }))}</b>` : ''}</span>
            <div class="preq-bar-actions">
              ${pendingDummies >= 2 ? `<button type="button" class="dummy-shred-all-btn" data-shred-all-dummies>✂️ ${esc(t('btnShredAllDummies', { n: pendingDummies }))}</button>` : ''}
              ${hasUnflipped ? `<button type="button" class="flip-all-btn" data-flipall>${esc(t('flipAll'))}</button>` : ''}
              ${nextBatchBtnHtml}
            </div>
          </div>` : ''}
        <div class="offers ${gridCls}">
          ${cur.offers.map((o, i) => {
            const c = o.card;
            if (o.isDummy) {
              const dName = DUMMY ? DUMMY.getName(c) : c.name;
              const dTagline = DUMMY ? DUMMY.getTagline(c) : '';
              const dFake = DUMMY ? DUMMY.getFakeLine(c) : 'VOID';
              const dGlue = DUMMY ? DUMMY.getGlue(c) : '';
              const dAction = o.status === 'pending'
                ? `<div class="dummy-actions">
                     <button type="button" class="btn-dummy-shred" data-dummy-shred="${i}">✂️ ${esc(t('btnDummyShred', { pts: o.shredPts }))}</button>
                     <button type="button" class="btn-dummy-keep" data-dummy-keep="${i}">🤏 ${esc(t('btnDummyKeep', { pts: o.keepPts }))}</button>
                   </div>`
                : o.status === 'shredded'
                  ? `<span class="offer-status dummy-done">✂️ ${esc(t('statusDummyShred', { pts: o.shredPts }))}</span>`
                  : `<span class="offer-status dummy-kept">🪪 ${esc(t('statusDummyKept', { pts: o.keepPts }))}</span>`;
              return `
              <div class="offer is-dummy" data-i="${i}">
                <div class="card-stage is-dummy ${o.flipped ? 'revealed' : ''} ${o.status === 'shredded' ? 'is-shredded' : ''} ${o.status === 'kept' ? 'glue-peeled' : ''}" style="--tc:#E69B38">
                  <div class="flip ${o.flipped ? 'flipped' : ''}" data-flip="${i}" role="button" tabindex="0" aria-label="${esc(dName)}">
                    <div class="face cardback"><img src="assets/usccg-bank-logo-white.png" alt="" decoding="async"><span>USCCG BANK</span></div>
                    <div class="face front"><img src="${esc(c.img)}" alt="${esc(dName)}" ${isMany ? 'loading="lazy" ' : ''}decoding="async"><span class="dummy-glue" aria-hidden="true"><i></i><i></i></span><span class="dummy-shred-cuts" aria-hidden="true"><i></i><i></i><i></i></span><div class="sheen"></div><span class="c3d-edge-hint" aria-hidden="true">↻</span></div>
                  </div>
                  <div class="burst"></div>
                </div>
                <div class="reveal-info ${o.flipped ? '' : 'hidden'}">
                  <div class="tier-row"><span class="tier tier-DUMMY">${esc(t('tierDummy'))}</span><span class="tag-dummy-void">SPECIMEN</span></div>
                  ${multi ? `<h2 class="lt-name" title="${esc(dTagline)}">${esc(dName)}</h2>` : `<h1 class="lt-name">${esc(dName)}</h1>`}
                  ${!isMany && dTagline ? `<p class="forum-note dummy-note">${esc(dTagline)}</p>` : ''}
                  <div class="figs">
                    <div><small>${esc(t('figAf'))}</small><b>${esc(t('dummyAfVal'))}</b></div>
                    <div class="fig-cur"><small>${esc(t('dummyFigClaim'))}</small><b>${esc(dFake)}</b></div>
                    <div class="fig-ath"><small>${esc(t('dummyFigGlue'))}</small><b>${esc(dGlue)}</b></div>
                  </div>
                  ${multi ? `<p class="offer-date"><b>${esc(o.date)}</b> · <span>${esc(t('dummyNoImpact'))}</span></p>` : ''}
                  ${dAction}
                </div>
              </div>`;
            }
            const bldLocked = Boolean(mem.creditBuilder?.active && (c.af >= 95 || c.rep === 'UR' || c.rep === 'SSR'));
            const helpPop = `
              <span class="elig-help">
                <button type="button" class="elig-q" data-elig-q="${i}" aria-expanded="false" aria-controls="eligPop_${i}" aria-label="${esc(t('eligCheckAria'))}">?</button>
                <div class="elig-pop" id="eligPop_${i}" data-elig-lazy="${i}" role="tooltip"></div>
              </span>`;
            const action = o.status === 'pending'
              ? (bldLocked
                ? `<div class="apply-row"><button type="button" class="btn ${multi ? 'sm' : ''} bld-locked" disabled>${esc(t('btnApply'))}</button>${helpPop}</div><span class="bld-lock-hint">${esc(t('bldApplyHint'))}</span>`
                : `<div class="apply-row"><button type="button" class="btn ${multi ? 'sm' : ''}" data-apply="${i}">${esc(t('btnApply'))}</button>${helpPop}</div>`)
              : o.status === 'approved' ? `<span class="offer-status ok">${esc(t('statusOk'))}</span>`
                : o.status === 'withdrawn' ? `<span class="offer-status wd">${esc(t('statusWithdrawn'))}</span>` : `<span class="offer-status no">${esc(t('statusNo'))}</span>`;
            const noteStr = I18N.cardTag(c);
            const effDate = effectiveOfferDate(o);
            const ruleOpts = offerRuleOpts(o);
            const isMddReady = Boolean(
              o.status === 'pending' && !o.blackStar && c.issuer === 'Chase'
              && R.canChaseMDD && R.canChaseMDD(effDate, mem.accounts, ruleOpts)
              && !R.evaluateAllRules(effDate, mem.accounts, mem.inquiries).chase230.blocked
            );
            const amexPreview = (o.status === 'pending' && c.issuer === 'AmEx')
              ? R.checkCardEligibility(c, effDate, mem.accounts, mem.inquiries, ruleOpts)
              : null;
            let specialBadge = '';
            if (o.blackStar) {
              specialBadge = `<span class="tag-blackstar" title="${esc(t('blackStarTip'))}">★ ${esc(t('tagBlackStar'))}</span>`;
            } else if (isMddReady) {
              specialBadge = `<span class="tag-mdd" title="${esc(t('mddTagTip'))}">🧙 ${esc(t('tagMdd'))}</span>`;
            } else if (o.isNll) {
              const bypassChip = amexPreview && amexPreview.nllBypassed
                ? `<span class="tag-nll-bypass">${esc(t('tagNllBypass'))}</span>`
                : '';
              specialBadge = `<span class="tag-nll" title="${esc(t('nllTagTip'))}">🏄 ${esc(t('tagNll'))}</span>${bypassChip}`;
            } else if (amexPreview && amexPreview.ruleCode === 'AMEX_LL') {
              specialBadge = `<span class="tag-ll" title="${esc(amexPreview.detail)}">🔒 ${esc(t('tagAmexLl'))}</span>`;
            } else if (amexPreview && amexPreview.ruleCode === 'AMEX_FAMILY_LL') {
              specialBadge = `<span class="tag-ll" title="${esc(amexPreview.detail)}">🔒 ${esc(t('tagAmexFamily'))}</span>`;
            }
            return `
            <div class="offer ${o.isNll ? 'is-nll' : ''}" data-i="${i}">
              <div class="card-stage ${o.flipped ? 'revealed' : ''} ${c.rep === 'UR' ? 'is-ur' : ''} ${o.isNll ? 'is-nll' : ''}" style="--tc:${TIER_GLOW[c.rep]}">
                <div class="flip ${o.flipped ? 'flipped' : ''}" data-flip="${i}" role="button" tabindex="0" aria-label="${esc(c.name)}">
                  <div class="face cardback"><img src="assets/usccg-bank-logo-white.png" alt="" decoding="async"><span>USCCG BANK</span></div>
                  <div class="face front"><img src="${esc(c.img)}" alt="${esc(c.name)}" ${isMany ? 'loading="lazy" ' : ''}decoding="async"><div class="sheen"></div><span class="c3d-edge-hint" aria-hidden="true">↻</span></div>
                </div>
                <div class="burst"></div>
              </div>
              <div class="reveal-info ${o.flipped ? '' : 'hidden'}">
                <div class="tier-row"><span class="tier tier-${c.rep}">${c.rep}</span>${statusTag(c)}${o.isNew ? '<span class="tag-new">NEW</span>' : ''}${specialBadge}</div>
                ${multi ? `<h2 class="lt-name">${esc(c.name)}</h2>` : `<h1 class="lt-name">${esc(c.name)}</h1>`}
                ${!multi && noteStr ? `<p class="forum-note">${esc(noteStr)}</p>` : ''}
                <div class="figs">
                  <div><small>${esc(t('figAf'))}</small><b>${c.af ? '$' + c.af : '$0'}</b></div>
                  <div class="fig-cur"><small>${esc(t('figCur'))}</small><b>${esc(fmtOffer(c.currentOffer))}</b></div>
                  <div class="fig-ath"><small>${esc(t('figAth'))}</small><b>${esc(fmtOffer(c.athOffer))}</b></div>
                </div>
                ${multi ? `<p class="offer-date"><b>${esc(o.date)}</b> · <a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(t('detailsLink'))}</a></p>` : ''}
                ${action}
              </div>
            </div>`;
          }).join('')}
        </div>
        ${!isMany ? `<p class="flip-hint">${hasUnflipped ? esc(t('flipHint')) : ''}</p>` : ''}
        <div class="links">
          ${!multi && !cur.offers[0].isDummy ? `<a href="${esc(cur.offers[0].card.url)}" target="_blank" rel="noopener noreferrer">${esc(t('cardDetailsLink'))}</a>` : ''}
          ${!multi && cur.offers[0].isDummy && DUMMY ? `<span class="dummy-foot-note">${esc(t('dummyNoImpact'))} · ${esc(DUMMY.getUse(cur.offers[0].card))}</span>` : ''}
          ${nextBatchBtnHtml}
          <button type="button" data-skip>${esc(pending ? (multi ? t('skipBatch') : t('skipSingle')) : t('nextEnv'))}</button>
        </div>
      </div>`;

    const activate = () => {
      phase = 'preq';
      GUIDE?.syncCoach?.(false);
      el.querySelectorAll('[data-apply]').forEach((b) => b.addEventListener('click', () => apply(Number(b.dataset.apply))));
      el.querySelectorAll('[data-dummy-shred]').forEach((b) => b.addEventListener('click', () => handleDummyAction(el, Number(b.dataset.dummyShred), 'shred', b)));
      el.querySelectorAll('[data-dummy-keep]').forEach((b) => b.addEventListener('click', () => handleDummyAction(el, Number(b.dataset.dummyKeep), 'keep', b)));
      el.querySelector('[data-shred-all-dummies]')?.addEventListener('click', (ev) => shredAllDummies(el, ev.currentTarget));
      el.querySelector('[data-skip]').addEventListener('click', () => { if (!busy) again(); });
      const launchNextBatch = (isEvery) => {
        if (busy || route !== 'draw') return;
        const keepType = cur?.type || selType;
        el.querySelectorAll('[data-openevery-next], [data-openall-next]').forEach((b) => { b.disabled = true; });
        if (isEvery) {
          if (totalEnvelopes() <= 0) { again(); return; }
          selType = EVERY_ORDER.find((k) => envCount(k) > 0) || TYPE_ORDER.find((k) => envCount(k) > 0) || 'standard';
        } else {
          if (envCount(keepType) <= 0) { again(); return; }
          selType = keepType;
        }
        again();
        if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' });
        $('envScene')?.classList.remove('arriving');
        if (isEvery) {
          const ep = previewOpenEverythingBatch();
          if (ep.envUsed > 1) $('envelope').classList.add('bundle');
          openEveryRequested = true;
        } else {
          selType = keepType;
          const prev = previewOpenAllBatch(keepType);
          if (prev.envUsed > 1) $('envelope').classList.add('bundle');
          openAllRequested = true;
        }
        autoTear();
      };
      el.querySelectorAll('[data-openevery-next]').forEach((b) => b.addEventListener('click', () => launchNextBatch(true)));
      el.querySelectorAll('[data-openall-next]').forEach((b) => b.addEventListener('click', () => launchNextBatch(false)));
      el.querySelectorAll('[data-flip]').forEach((f) => f.addEventListener('click', () => {
        const idx = Number(f.dataset.flip);
        const offer = cur?.offers?.[idx];
        if (!offer) return;
        if (!offer.flipped) {
          flipOffer(el, idx, false);
        } else {
          // Already revealed -> toggle realistic 3D physical card back inspection!
          const cb = f.querySelector('.cardback');
          if (cb && !cb.querySelector('.c3d-back-body')) {
            cb.innerHTML = cardBackInnerHtml(offer.card, { kind: 'preq', offerDate: offer.date, isNll: offer.isNll });
          }
          f.style.transition = '';
          f.style.transform = '';
          const lockMs = prefersReducedMotion() ? 0 : ms(880);
          clearTimeout(Number(f.dataset.flipTid || 0));
          if (lockMs > 0) {
            f.dataset.flipping = '1';
            f.dataset.flipTid = String(setTimeout(() => { delete f.dataset.flipping; }, lockMs));
          } else {
            delete f.dataset.flipping;
          }
          f.classList.toggle('inspect-back');
        }
      }));
      const flipAllBtn = el.querySelector('[data-flipall]');
      if (flipAllBtn) {
        flipAllBtn.addEventListener('click', () => {
          flipAllBtn.remove();
          const stp = n > 14 ? 32 : 60;
          cur.offers.forEach((o, i) => { if (!o.flipped) setTimeout(() => flipOffer(el, i, true), i * stp); });
        });
      }
      el.querySelectorAll('.card-stage').forEach(bindTilt3d);

      if (cur.newBonusPts && !cur.newAwarded) {
        cur.newAwarded = true;
        if (!isMany) toast(t('tNewDex', { n: cur.newCount, pts: fmt(cur.newBonusPts) }));
      }

      if (!hasUnflipped) {
        checkTrophies();
        return;
      }

      const startDelay = ms(isMany ? 320 : 520);
      if (animSpeed === 'none' || prefersReducedMotion()) {
        cur.offers.forEach((o, i) => { if (!o.flipped) flipOffer(el, i, isMany); });
      } else if (!isMany) {
        // Sequential pacing on 1-3 card packs so UR/SSR cards get an unhurried spotlight!
        (async () => {
          await wait(520);
          for (let i = 0; i < cur.offers.length; i++) {
            if (!el.isConnected) return;
            if (!cur.offers[i].flipped) {
              await flipOffer(el, i, false);
              if (i < cur.offers.length - 1) {
                const rep = cur.offers[i].card.rep;
                await wait(rep === 'UR' ? 1950 : rep === 'SSR' ? 880 : 280);
              }
            }
          }
        })();
      } else {
        const stepDelay = ms(n > 12 ? Math.max(46, Math.round(1650 / n)) : 185);
        cur.offers.forEach((o, i) => {
          if (!o.flipped) {
            setTimeout(() => flipOffer(el, i, true), startDelay + i * stepDelay);
          }
        });
      }
    };
    return { el, size, activate };
  }

  let bestSlamTier = '';
  async function flipOffer(el, i, quiet) {
    if (!cur || !Array.isArray(cur.offers)) return;
    const o = cur.offers[i];
    if (!o || o.flipped || !el.isConnected) return;
    o.flipped = true;
    const box = el.querySelector(`.offer[data-i="${i}"]`);
    if (!box) return;
    const flipNode = box.querySelector('.flip');
    flipNode.style.transition = '';
    flipNode.style.transform = '';
    const lockMs = prefersReducedMotion() ? 0 : ms(880);
    clearTimeout(Number(flipNode.dataset.flipTid || 0));
    if (lockMs > 0) {
      flipNode.dataset.flipping = '1';
      flipNode.dataset.flipTid = String(setTimeout(() => { delete flipNode.dataset.flipping; }, lockMs));
    } else {
      delete flipNode.dataset.flipping;
    }
    flipNode.classList.add('flipped');
    const rep = o.card.rep;
    if (o.isDummy) SFX.plasticFlip();
    else {
      SFX.cardFlip(rep);
      if (o.isNll && !quiet && rep !== 'UR') SFX.nllChime();
    }
    await wait(340);
    if (!el.isConnected || !cur || !Array.isArray(cur.offers) || route !== 'draw') return;
    box.querySelector('.card-stage')?.classList.add('revealed');
    if (animSpeed !== 'none' && (rep === 'UR' || rep === 'SSR')) {
      const shouldSlam = rep === 'UR' || (!quiet || (TIER_RANK[rep] > (TIER_RANK[bestSlamTier] || 0)));
      if (shouldSlam) {
        bestSlamTier = rep;
        slam(rep);
        FX.launchConfetti(rep);
      }
    } else if (o.isNll && !quiet && animSpeed !== 'none') {
      FX.launchConfetti('SR');
    }
    await wait(rep === 'UR' ? 320 : rep === 'SSR' ? 240 : 160);
    if (!el.isConnected || !cur || !Array.isArray(cur.offers)) return;
    box.querySelector('.reveal-info')?.classList.remove('hidden');
    if (cur.offers.every((x) => x.flipped)) {
      bestSlamTier = '';
      const h = el.querySelector('.flip-hint'); if (h) h.textContent = '';
      const fa = el.querySelector('[data-flipall]'); if (fa) fa.remove();
      checkTrophies();
    }
  }

  function slam(tier) {
    const el = $('tierSlam');
    const fl = $('flash');
    el.className = `tier-slam ${tier}`;
    el.textContent = tier;
    fl.className = `flash ${tier === 'UR' ? 'rainbow' : tier === 'SSR' ? 'gold' : ''}`;
    void el.offsetWidth;
    el.classList.add('go');
    fl.classList.add('go');
  }

  function handleDummyAction(letterEl, i, action, btn) {
    if (!cur || !Array.isArray(cur.offers)) return;
    const o = cur.offers[i];
    if (!o || !o.isDummy || o.status !== 'pending') return;
    const isShred = action === 'shred';
    const pts = isShred ? (o.shredPts || 180) : (o.keepPts || 110);
    o.status = isShred ? 'shredded' : 'kept';
    mem.points += pts;
    if (isShred) mem.stats.dummyShredded = (mem.stats.dummyShredded || 0) + 1;
    else mem.stats.dummyKept = (mem.stats.dummyKept || 0) + 1;
    const dName = DUMMY ? DUMMY.getName(o.card) : o.card.name;
    addLog('draw', isShred ? t('logDummyShred', { name: dName, pts }) : t('logDummyKeep', { name: dName, pts }), { dPts: pts });

    const box = letterEl?.querySelector(`.offer[data-i="${i}"]`);
    if (box) {
      const stage = box.querySelector('.card-stage');
      if (stage) {
        stage.classList.toggle('is-shredded', isShred);
        stage.classList.toggle('glue-peeled', !isShred);
      }
      const actWrap = box.querySelector('.dummy-actions');
      if (actWrap) {
        actWrap.outerHTML = isShred
          ? `<span class="offer-status dummy-done">✂️ ${esc(t('statusDummyShred', { pts }))}</span>`
          : `<span class="offer-status dummy-kept">🪪 ${esc(t('statusDummyKept', { pts }))}</span>`;
      }
    }
    if (isShred) SFX.plasticShred();
    else SFX.plasticPeel();
    if (btn) flyTo(btn, $('ptsChip'), `+◆${fmt(pts)}`);
    toast(isShred ? t('tDummyShred', { name: dName, pts }) : t('tDummyKeep', { name: dName, pts }));

    const remPending = cur.offers.filter((x) => x.status === 'pending').length;
    const skipBtn = letterEl?.querySelector('[data-skip]');
    if (skipBtn && remPending === 0) skipBtn.textContent = t('nextEnv');
    const remDummies = cur.offers.filter((x) => x.isDummy && x.status === 'pending').length;
    const bulkBtn = letterEl?.querySelector('[data-shred-all-dummies]');
    if (bulkBtn) {
      if (remDummies < 2) bulkBtn.remove();
      else bulkBtn.textContent = `✂️ ${t('btnShredAllDummies', { n: remDummies })}`;
    }
    save();
    renderTop();
    checkTrophies();
  }

  function shredAllDummies(letterEl, btn) {
    if (!cur || !Array.isArray(cur.offers)) return;
    let count = 0;
    let totalPts = 0;
    cur.offers.forEach((o, i) => {
      if (!o.isDummy || o.status !== 'pending') return;
      const pts = o.shredPts || 180;
      o.status = 'shredded';
      count++;
      totalPts += pts;
      mem.stats.dummyShredded = (mem.stats.dummyShredded || 0) + 1;
      const box = letterEl?.querySelector(`.offer[data-i="${i}"]`);
      if (box) {
        box.querySelector('.card-stage')?.classList.add('is-shredded');
        const actWrap = box.querySelector('.dummy-actions');
        if (actWrap) actWrap.outerHTML = `<span class="offer-status dummy-done">✂️ ${esc(t('statusDummyShred', { pts }))}</span>`;
      }
    });
    if (!count) return;
    mem.points += totalPts;
    SFX.plasticShred();
    if (btn) { flyTo(btn, $('ptsChip'), `+◆${fmt(totalPts)}`); btn.remove(); }
    addLog('draw', t('logDummyShredAll', { n: count, pts: fmt(totalPts) }), { dPts: totalPts });
    toast(t('tDummyShredAll', { n: count, pts: fmt(totalPts) }));
    const remPending = cur.offers.filter((x) => x.status === 'pending').length;
    const skipBtn = letterEl?.querySelector('[data-skip]');
    if (skipBtn && remPending === 0) skipBtn.textContent = t('nextEnv');
    save();
    renderTop();
    checkTrophies();
  }

  /* ---------------- 3D Physical Flippable Credit Card Model ---------------- */
  function cardBackInnerHtml(card, info = {}) {
    if (card && card.isDummy) {
      const dName = DUMMY ? DUMMY.getName(card) : card.name;
      const dRows = [
        { k: t('dummyBackMat'), v: t('dummyBackMatVal') },
        { k: t('dummyFigGlue'), v: DUMMY ? DUMMY.getGlue(card) : 'Glue ×2' },
        { k: t('dummyBackImpact'), v: t('dummyNoImpact'), wide: true },
        { k: t('dummyBackUse'), v: DUMMY ? DUMMY.getUse(card) : 'Coaster', wide: true },
      ];
      return `
        <div class="c3d-back-body cb-dummy">
          <div class="c3d-magstripe dummy-mag" aria-hidden="true"><span>NO MAGNETIC STRIPE · PRINTED SPECIMEN</span></div>
          <div class="c3d-sig-row">
            <div class="c3d-sig-strip"><span>VOID · NOT A CREDIT CARD</span></div>
            <div class="c3d-cvv"><small>CVV</small><b>000</b></div>
          </div>
          <div class="c3d-meta-grid">
            ${dRows.map((r) => `<div class="c3d-m${r.wide ? ' wide' : ''}"><small>${esc(r.k)}</small><b>${esc(r.v)}</b></div>`).join('')}
          </div>
          <div class="c3d-back-foot">
            <span class="c3d-bf-bank">${esc(card.issuer)} · ${esc(dName)}</span>
          </div>
          <div class="c3d-sheen" aria-hidden="true"></div>
        </div>`;
    }
    const rep = card.rep || 'N';
    const isMetal = rep === 'UR' || rep === 'SSR' || card.af >= 250;
    const themeCls = rep === 'UR' ? 'cb-ur' : (isMetal ? 'cb-metal' : rep === 'SR' || rep === 'R' ? 'cb-navy' : 'cb-silver');
    const cvvNum = String((card.rank || 1) * 137 % 899 + 100);
    const rows = [];

    if (info.kind === 'held' && info.account) {
      const a = info.account;
      const refDate = mem.simDate || '2025-01-15';
      const heldMo = Math.max(0, Math.floor(R.diffDays(refDate, a.openDate) / 30));
      const g = calcAppGrade(card.rep, a.bonusTier || 'R');
      rows.push({ k: t('cardBackOpenDate'), v: a.openDate || '—' });
      rows.push({ k: t('cardBackLimit'), v: a.creditLimit ? '$' + fmt(a.creditLimit) : t('ledgerNoLimit') });
      rows.push({ k: t('cardBackBonus'), v: `${a.bonusHero || fmtOffer(card.currentOffer)} (${g.title})` });
      rows.push({ k: t('cardBackAf'), v: card.af ? '$' + card.af : '$0' });
      rows.push({ k: t('cardBackTenure'), v: a.closedDate ? t('cardBackClosed', { d: a.closedDate.slice(0, 7) }) : t('cardBackHeldMonths', { m: heldMo }) });
      rows.push({ k: a.lastUsedDate ? t('cardBackLastUse') : t('cardBackStatus'), v: a.lastUsedDate || (a.closedDate ? t('dexRecClosed') : t('cardBackActive')) });
    } else if (info.kind === 'approved' && info.decision) {
      const d = info.decision;
      const g = calcAppGrade(card.rep, d.tier || 'R');
      rows.push({ k: t('cardBackOpenDate'), v: info.openDate || mem.simDate || '—' });
      rows.push({ k: t('cardBackLimit'), v: d.limit ? '$' + fmt(d.limit) : t('ledgerNoLimit') });
      rows.push({ k: t('cardBackBonus'), v: `${d.bonus?.hero || fmtOffer(card.currentOffer)} (${g.title})`, wide: true });
      rows.push({ k: t('cardBackAf'), v: card.af ? '$' + card.af : '$0' });
      rows.push({ k: t('cardBackStatus'), v: t('cardBackActive') });
    } else if (info.kind === 'preq') {
      rows.push({ k: t('cardBackAppDate'), v: info.offerDate || mem.simDate || '—' });
      rows.push({ k: t('cardBackAf'), v: card.af ? '$' + card.af : '$0' });
      if (info.isNll) rows.push({ k: 'NLL', v: t('cardBackNll'), wide: true });
      rows.push({ k: t('cardBackCurAth'), v: `${fmtOffer(card.currentOffer)} / ${fmtOffer(card.athOffer)}`, wide: true });
    } else {
      // Dex preview (unowned)
      rows.push({ k: t('cardBackStatus'), v: t('cardBackNotHeld'), wide: true });
      rows.push({ k: t('cardBackAf'), v: card.af ? '$' + card.af : '$0' });
      rows.push({ k: t('figAth'), v: fmtOffer(card.athOffer) });
      rows.push({ k: t('figCur'), v: fmtOffer(card.currentOffer), wide: true });
    }

    return `
      <div class="c3d-back-body ${themeCls}">
        <div class="c3d-magstripe" aria-hidden="true"></div>
        <div class="c3d-sig-row">
          <div class="c3d-sig-strip"><span>USCCG Cardmember</span></div>
          <div class="c3d-cvv"><small>${esc(rep)}</small><b>${cvvNum}</b></div>
        </div>
        <div class="c3d-meta-grid">
          ${rows.slice(0, 6).map((r) => `<div class="c3d-m${r.wide ? ' wide' : ''}"><small>${esc(r.k)}</small><b>${esc(r.v)}</b></div>`).join('')}
        </div>
        <div class="c3d-back-foot">
          <span class="c3d-bf-bank">${esc(card.issuer)} · ${esc(card.name)}</span>
          <span class="c3d-holo-seal" aria-hidden="true"></span>
        </div>
        <div class="c3d-sheen" aria-hidden="true"></div>
      </div>`;
  }

  function build3dCardHtml(card, info = {}, opts = {}) {
    const isUR = card.rep === 'UR' || opts.urGlow;
    const isCompact = Boolean(opts.compact);
    return `
      <div class="c3d-wrap ${isCompact ? 'compact' : ''} ${isUR ? 'is-ur' : ''}" data-c3d-wrap>
        <div class="c3d-stage" data-c3d-stage role="button" tabindex="0" aria-pressed="false" aria-label="${esc(t('cardFlipHint'))}">
          <div class="c3d-body" data-c3d-body>
            <div class="c3d-edge c3d-e-top" aria-hidden="true"></div>
            <div class="c3d-edge c3d-e-bottom" aria-hidden="true"></div>
            <div class="c3d-edge c3d-e-left" aria-hidden="true"></div>
            <div class="c3d-edge c3d-e-right" aria-hidden="true"></div>
            <div class="c3d-face c3d-front">
              <img class="c3d-img" src="${esc(card.img)}" alt="${esc(card.name)}">
              <div class="c3d-sheen" aria-hidden="true"></div>
              ${isUR ? '<div class="ur-sheen" aria-hidden="true"></div>' : ''}
            </div>
            <div class="c3d-face c3d-back">
              ${cardBackInnerHtml(card, info)}
            </div>
          </div>
        </div>
        <button type="button" class="c3d-flip-btn" data-c3d-btn>
          <span class="c3d-flip-ic" aria-hidden="true">↻</span>
          <span data-c3d-lbl>${esc(t('cardFlipHint'))}</span>
        </button>
      </div>`;
  }

  function bindCard3D(root) {
    if (!root) return;
    root.querySelectorAll('[data-c3d-wrap]').forEach((wrap) => {
      if (wrap.dataset.c3dBound) return;
      wrap.dataset.c3dBound = '1';
      const stage = wrap.querySelector('[data-c3d-stage]');
      const body = wrap.querySelector('[data-c3d-body]');
      const btn = wrap.querySelector('[data-c3d-btn]');
      const lbl = wrap.querySelector('[data-c3d-lbl]');
      if (!stage || !body) return;

      let flipped = false;
      let tiltX = 0, tiltY = 0;

      const applyTransform = (fast = false) => {
        const baseY = flipped ? 180 : 0;
        body.style.transition = fast
          ? 'transform 0.14s ease-out'
          : `transform calc(0.66s * var(--anim-scale, 1)) cubic-bezier(0.22, 1.08, 0.36, 1)`;
        body.style.transform = `rotateY(${(baseY + tiltY).toFixed(2)}deg) rotateX(${tiltX.toFixed(2)}deg)`;
      };

      const toggleFlip = () => {
        flipped = !flipped;
        tiltX = 0;
        tiltY = 0;
        SFX.card3dFlip();
        wrap.classList.toggle('is-flipped', flipped);
        stage.setAttribute('aria-pressed', String(flipped));
        if (lbl) lbl.textContent = flipped ? t('cardFlipFront') : t('cardFlipHint');
        applyTransform(false);
      };

      stage.addEventListener('click', toggleFlip);
      stage.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFlip(); }
      });
      if (btn) btn.addEventListener('click', toggleFlip);

      const onMove = (clientX, clientY) => {
        if (animSpeed === 'none' || prefersReducedMotion()) return;
        const r = stage.getBoundingClientRect();
        if (r.width < 10) return;
        const nx = clamp((clientX - r.left) / r.width - 0.5, -0.5, 0.5);
        const ny = clamp((clientY - r.top) / r.height - 0.5, -0.5, 0.5);
        tiltY = nx * 22;
        tiltX = -ny * 16;
        wrap.style.setProperty('--cx', `${(50 + nx * 90).toFixed(1)}%`);
        wrap.style.setProperty('--cy', `${(50 + ny * 90).toFixed(1)}%`);
        applyTransform(true);
      };

      stage.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        onMove(e.clientX, e.clientY);
      }, { passive: true });
      stage.addEventListener('pointerleave', () => {
        tiltX = 0;
        tiltY = 0;
        wrap.style.setProperty('--cx', '50%');
        wrap.style.setProperty('--cy', '42%');
        applyTransform(false);
      });
    });
  }

  function bindTilt3d(stage) {
    const flip = stage.querySelector('.flip');
    stage.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || animSpeed === 'none' || prefersReducedMotion()) return;
      if (!flip.classList.contains('flipped') || flip.dataset.flipping) return;
      const r = stage.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      const base = flip.classList.contains('inspect-back') ? 360 : 180;
      flip.style.transition = 'transform 0.15s ease-out';
      flip.style.transform = `rotateY(${base + x * 16}deg) rotateX(${-y * 12}deg)`;
    }, { passive: true });
    stage.addEventListener('pointerleave', () => { flip.style.transition = ''; flip.style.transform = ''; });
  }

  /* ---------------- Dynamic Floating Welcome Bonuses ---------------- */
  function randRange(min, max) { return min + Math.random() * (max - min); }
  function snapStep(val, step) { return Math.round(val / step) * step; }

  function rollCreativePerks(card, tier) {
    if (tier !== 'UR' && tier !== 'SSR') return { perkLabel: '', firstYearWaived: false, perkPts: 0, perkVal: 0 };
    if (tier === 'SSR' && Math.random() > 0.45) return { perkLabel: '', firstYearWaived: false, perkPts: 0, perkVal: 0 };

    const isUR = tier === 'UR';
    const cats = Array.isArray(card.cats) ? card.cats : [];
    const pool = [];
    if (card.af > 0) {
      pool.push({
        id: 'waiveAf',
        label: () => t('perkWaiveAf', { af: fmt(card.af) }),
        firstYearWaived: true,
        pts: 0,
        val: card.af,
      });
    }
    pool.push({
      id: 'extraPts',
      make: () => {
        const pts = isUR ? (200 + Math.floor(Math.random() * 6) * 50) : (100 + Math.floor(Math.random() * 4) * 40);
        return { label: t('perkExtraPts', { pts: fmt(pts) }), firstYearWaived: false, pts, val: Math.round(pts * 0.5) };
      },
    });
    if (cats.includes('travel') || cats.includes('airline') || cats.includes('hotel') || card.af >= 95) {
      pool.push({
        id: 'credit',
        make: () => {
          const choices = isUR ? [300, 350, 400, 500] : [150, 200, 250];
          const amt = choices[Math.floor(Math.random() * choices.length)];
          return { label: t('perkCredit', { amt: fmt(amt) }), firstYearWaived: false, pts: isUR ? 200 : 100, val: amt };
        },
      });
    }
    if (cats.includes('hotel')) {
      pool.push({
        id: 'fn',
        make: () => {
          const n = isUR ? (2 + Math.floor(Math.random() * 2)) : 1;
          return { label: t('perkFn', { n }), firstYearWaived: false, pts: n * 100, val: n * 350 };
        },
      });
    }
    if (cats.includes('airline') || card.af >= 250) {
      pool.push({
        id: 'lounge',
        make: () => ({ label: t('perkLounge'), firstYearWaived: false, pts: isUR ? 220 : 120, val: 350 }),
      });
    }
    if (card.bonusBase?.kind === 'pts') {
      pool.push({
        id: 'transfer',
        make: () => ({ label: t('perkTransfer'), firstYearWaived: false, pts: isUR ? 240 : 120, val: 300 }),
      });
    }
    pool.push({
      id: 'promo10x',
      make: () => ({ label: t('perkPromo10x'), firstYearWaived: false, pts: isUR ? 200 : 100, val: 250 }),
    });
    pool.push({
      id: 'au',
      make: () => ({ label: t('perkAu'), firstYearWaived: false, pts: isUR ? 180 : 100, val: 280 }),
    });

    const pickCount = (isUR && Math.random() < 0.35 && pool.length >= 2) ? 2 : 1;
    const shuffled = pool.slice().sort(() => Math.random() - 0.5);
    const chosen = shuffled.slice(0, pickCount).map((entry) => (
      entry.make ? entry.make() : { label: entry.label(), firstYearWaived: entry.firstYearWaived, pts: entry.pts, val: entry.val }
    ));

    return {
      perkLabel: chosen.map((x) => x.label).join(' · '),
      firstYearWaived: chosen.some((x) => x.firstYearWaived),
      perkPts: chosen.reduce((s, x) => s + (x.pts || 0), 0),
      perkVal: chosen.reduce((s, x) => s + (x.val || 0), 0),
    };
  }

  function rollFloatingBonus(card, tier) {
    if (tier === 'N') {
      return { hero: t('noBonusHero'), sub: t('noBonusSub'), val: 0, pctOver: 0, athLabel: fmtOffer(card.athOffer), perkLabel: '', firstYearWaived: false, perkPts: 0 };
    }
    const base = card.bonusBase;
    const perks = rollCreativePerks(card, tier);
    if (!base) {
      const fb = (card.applyTiers && (card.applyTiers[tier] || card.applyTiers.R))
        || { hero: fmtOffer(card.athOffer) || t('noBonusHero'), sub: fmtOffer(card.spend || ''), val: 0 };
      return { ...fb, val: (fb.val || 0) + perks.perkVal, pctOver: 0, athLabel: fmtOffer(card.athOffer), perkLabel: perks.perkLabel, firstYearWaived: perks.firstYearWaived, perkPts: perks.perkPts };
    }

    const ath = base.athAmount;
    const athLabel = fmtOffer(base.athLabel);
    const spend = fmtOffer(card.spend || '$3k / 3月');

    if (base.kind === 'pts') {
      const unit = fmtOffer(base.unit);
      let amt;
      if (tier === 'R') {
        const hi = Math.max(5, ath - (ath >= 30 ? 15 : 5));
        const lo = Math.max(5, Math.min(hi, snapStep(ath * 0.42, 5)));
        amt = clamp(snapStep(ath * randRange(0.42, 0.65), 5), lo, hi);
      } else if (tier === 'SR') {
        const hi = Math.max(5, ath - 5);
        const lo = Math.max(5, Math.min(hi, snapStep(ath * 0.70, 5)));
        amt = clamp(snapStep(ath * randRange(0.70, 0.92), 5), lo, hi);
      } else if (tier === 'SSR') {
        amt = Math.random() < 0.45 ? ath : snapStep(ath * randRange(0.95, 1.15), 5);
        amt = Math.max(Math.min(ath, Math.max(5, ath - 5)), amt);
      } else {
        const minUR = Math.max(ath + 15, Math.ceil((ath * 1.30) / 5) * 5);
        amt = Math.max(minUR, snapStep(ath * randRange(1.30, 1.85), 5));
      }
      const val = Math.max(60, Math.round(amt * 10 * base.cpp)) + perks.perkVal;
      const pctOver = Math.round(((amt - ath) / ath) * 100);
      const sub = tier === 'UR'
        ? t('subUR', { ath: athLabel, pct: pctOver, val: fmt(val) })
        : tier === 'SSR'
          ? (amt > ath ? t('subSSRBoost', { ath: athLabel, val: fmt(val) }) : t('subSSR', { ath: athLabel, val: fmt(val) }))
          : t(tier === 'SR' ? 'subSR' : 'subR', { spend, val: fmt(val) });
      return { hero: `${amt}k ${unit}`, sub, val, pctOver, athLabel, perkLabel: perks.perkLabel, firstYearWaived: perks.firstYearWaived, perkPts: perks.perkPts };
    }

    if (base.kind === 'fn') {
      let amt;
      if (tier === 'R') amt = 1 + Math.floor(Math.random() * Math.max(1, Math.floor(ath * 0.5)));
      else if (tier === 'SR') { const lo = Math.max(1, ath - 2), hi = Math.max(1, ath - 1); amt = lo + Math.floor(Math.random() * (hi - lo + 1)); }
      else if (tier === 'SSR') amt = Math.random() < 0.65 ? ath : ath + 1;
      else { const lo = ath + 2, hi = ath + Math.max(3, Math.ceil(ath * 0.85)); amt = lo + Math.floor(Math.random() * (hi - lo + 1)); }
      const val = Math.max(200, Math.round(amt * base.cpp)) + perks.perkVal;
      const pctOver = Math.round(((amt - ath) / ath) * 100);
      const sub = tier === 'UR'
        ? t('subUR', { ath: athLabel, pct: pctOver, val: fmt(val) })
        : tier === 'SSR'
          ? (amt > ath ? t('subSSRBoost', { ath: athLabel, val: fmt(val) }) : t('subSSR', { ath: athLabel, val: fmt(val) }))
          : t(tier === 'SR' ? 'subSR' : 'subR', { spend, val: fmt(val) });
      return { hero: fmtOffer(`${amt} 晚房券`), sub, val, pctOver, athLabel, perkLabel: perks.perkLabel, firstYearWaived: perks.firstYearWaived, perkPts: perks.perkPts };
    }

    let amt;
    if (tier === 'R') {
      const hi = Math.max(50, ath - 50);
      amt = clamp(snapStep(ath * randRange(0.42, 0.65), 25), 50, hi);
    } else if (tier === 'SR') {
      const hi = Math.max(75, ath - 25);
      const lo = Math.max(75, Math.min(hi, snapStep(ath * 0.70, 25)));
      amt = clamp(snapStep(ath * randRange(0.70, 0.92), 25), lo, hi);
    } else if (tier === 'SSR') {
      amt = Math.random() < 0.50 ? ath : snapStep(ath * randRange(1.0, 1.15), 25);
    } else {
      const minUR = Math.max(ath + 100, Math.ceil((ath * 1.35) / 25) * 25);
      amt = Math.max(minUR, snapStep(ath * randRange(1.35, 1.90), 25));
    }
    const val = Math.max(50, amt) + perks.perkVal;
    const pctOver = Math.round(((amt - ath) / ath) * 100);
    const sub = tier === 'UR'
      ? t('subUR', { ath: athLabel, pct: pctOver, val: fmt(val) })
      : tier === 'SSR'
        ? (base.noBonusCard ? t('subSSRTarget', { val: fmt(val) }) : t('subSSR', { ath: athLabel, val: fmt(val) }))
        : t(tier === 'SR' ? 'subSR' : 'subR', { spend, val: fmt(val) });
    return { hero: `$${fmt(amt)}`, sub, val, pctOver, athLabel, perkLabel: perks.perkLabel, firstYearWaived: perks.firstYearWaived, perkPts: perks.perkPts };
  }

  /* ---------------- Apply ---------------- */
  function rollBonusTier(elig, boosted = false, afterRecon = false, isNll = false) {
    if (!isNll && elig && elig.popupRisk && Math.random() < 0.72) return 'N';
    const r = Math.random();
    if (isNll) {
      // Targeted AmEx NLL Offer: 0% Pop-Up ($0) chance, strong SR/SSR bonus odds!
      if (afterRecon) {
        return r < 0.30 ? 'R' : r < 0.78 ? 'SR' : r < 0.97 ? 'SSR' : 'UR';
      }
      return r < 0.20 ? 'R' : r < 0.72 ? 'SR' : r < 0.95 ? 'SSR' : 'UR';
    }
    // Approved only after a declined-then-Recon review: SR+ / UR bonus odds are lower
    if (afterRecon) {
      const tb = boosted ? [0.10, 0.48, 0.81, 0.97] : [0.20, 0.66, 0.895, 0.985];
      return r < tb[0] ? 'N' : r < tb[1] ? 'R' : r < tb[2] ? 'SR' : r < tb[3] ? 'SSR' : 'UR';
    }
    if (boosted) {
      // Boosted Limited-Time Offer: elevated SR/SSR, rarer UR (4%)
      if (r < 0.08) return 'N';
      if (r < 0.43) return 'R';
      if (r < 0.78) return 'SR';
      if (r < 0.96) return 'SSR';
      return 'UR';
    }
    // Standard bonus odds: UR lowered to 2%
    if (r < 0.16) return 'N';
    if (r < 0.61) return 'R';
    if (r < 0.87) return 'SR';
    if (r < 0.98) return 'SSR';
    return 'UR';
  }
  function rollLimit(card) {
    if (card.isCharge) return { limit: 0, floorEgg: false };
    if ((card.issuer === 'US Bank' || card.issuer === 'Capital One') && Math.random() < 0.14) {
      return { limit: 500, floorEgg: true };
    }
    const base = card.af >= 350 ? 15000 : card.af >= 95 ? 8000 : 3000;
    const step = card.af >= 350 ? 2500 : 1000;
    return { limit: base + Math.floor(Math.random() * 9) * step, floorEgg: false };
  }
  function recordApproval(uid, card, date, elig, forcedTier, forcedBonus, fromRefer = false, approvalOpts = {}) {
    const eggs = [];
    const isNllOffer = Boolean(approvalOpts.isNll || (elig && elig.nllActive));
    const stealthBypass = Boolean(approvalOpts.stealthBypass);
    const nllBrokeLock = Boolean((elig && elig.nllBypassed) || stealthBypass);
    const effectiveElig = (isNllOffer || stealthBypass) && elig ? { ...elig, popupRisk: false } : elig;

    let tier = forcedTier || rollBonusTier(effectiveElig, Boolean(cur && cur.boostedOffer), false, isNllOffer || stealthBypass);
    if (!forcedTier && nllBrokeLock && TIER_RANK[tier] < TIER_RANK.SR) tier = 'SR';
    if (elig && elig.nllBypassed) {
      eggs.push({ kind: 'nll', key: 'eggNll' });
      mem.stats.nllWins = (mem.stats.nllWins || 0) + 1;
      mem.stats.nllBypassed = (mem.stats.nllBypassed || 0) + 1;
    } else if (isNllOffer && card.issuer === 'AmEx') {
      eggs.push({ kind: 'nll', key: 'eggNllOffer' });
      mem.stats.nllWins = (mem.stats.nllWins || 0) + 1;
    } else if (stealthBypass) {
      eggs.push({ kind: 'gold', key: 'eggNllStealth' });
      mem.stats.nllWins = (mem.stats.nllWins || 0) + 1;
      mem.stats.nllBypassed = (mem.stats.nllBypassed || 0) + 1;
    }
    const bonus = forcedBonus || rollFloatingBonus(card, tier);
    const { limit, floorEgg } = rollLimit(card);
    if (floorEgg) {
      eggs.push({ kind: 'red', key: 'eggFloor' });
      mem.stats.floorLimits = (mem.stats.floorLimits || 0) + 1;
    }
    let extraPts = bonus.perkPts || 0;
    if (elig && elig.blackStarBypass) {
      eggs.push({ kind: 'gold', key: 'eggBlackStar' });
      mem.stats.blackStarWins = (mem.stats.blackStarWins || 0) + 1;
    }
    if (elig && elig.mddBypass) {
      extraPts += 250;
      eggs.push({ kind: 'gold', key: 'eggMddTrue' });
      mem.stats.mddWins = (mem.stats.mddWins || 0) + 1;
    } else if ((card.issuer === 'Chase' || card.issuer === 'Citi') && mem.accounts.some((a) => a.issuer === card.issuer && Math.abs(R.diffDays(date, a.openDate)) <= 5) && Math.random() < 0.25) {
      extraPts += 250;
      eggs.push({ kind: 'gold', key: 'eggMdd' });
      mem.stats.mddWins = (mem.stats.mddWins || 0) + 1;
    }
    if (cur) {
      if (!Array.isArray(cur.batchApprovedUids)) cur.batchApprovedUids = [];
      if (uid && !cur.batchApprovedUids.includes(uid)) cur.batchApprovedUids.push(uid);
    }

    mem.accounts.push({
      uid, cardId: card.id, name: card.name, issuer: card.issuer, segment: card.segment,
      isCharge: Boolean(card.isCharge), openDate: date, closedDate: null, creditLimit: limit,
      paid: false, annivPaid: 0, bonusTier: tier, bonusHero: bonus.hero, bonusVal: bonus.val,
      bonusSub: bonus.sub || '', bonusPerk: bonus.perkLabel || '', firstYearWaived: Boolean(bonus.firstYearWaived),
      fromRefer: Boolean(fromRefer), fromNll: Boolean(isNllOffer || stealthBypass),
      lastUsedDate: date, activeMonthsSinceUse: 0, nextUseDueIn: 3 + Math.floor(Math.random() * 3), needsUse: false, missedUseReminders: 0,
      img: card.img, rep: card.rep,
    });
    if (!mem.everOwned.includes(card.id)) mem.everOwned.push(card.id);
    if (!mem.seen.includes(card.id)) mem.seen.push(card.id);
    mem.stats.approvedTotal++;
    mem.stats.totalBonus += bonus.val || 0;
    if (tier === 'UR') mem.stats.beyond++;
    if (tier === 'N') mem.stats.popup++;
    if (REDEEM) REDEEM.syncWalletFromAccounts(mem, BY_ID, R.diffDays);
    updateRuleStats();
    if (!fromRefer && card.rep === 'UR') {
      maybeActivateInviteReward(card.id);
    }
    return { approved: true, approvedCard: card, tier, bonus, limit, eggs, extraPts, uid, elig, awarded: false };
  }

  function showAmexPopupChoice(card, elig = null) {
    return new Promise((resolve) => {
      const dlg = $('eventDialog');
      setEventDismissible(true);
      const rc = elig?.ruleCode;
      const descHtml = rc === 'AMEX_FAMILY_LL'
        ? t('pujDescFamily', { name: esc(card.name), blocker: esc(elig?.blockerName || 'AmEx') })
        : rc === 'AMEX_PUJ'
          ? t('pujDescVel', { name: esc(card.name), why: esc(elig?.pujWhy || '') })
          : t('pujDescLl', { name: esc(card.name) });
      $('eventDialogBody').innerHTML = `
        <div class="ev-box">
          <p class="eyebrow" style="color:var(--red)">${esc(t('pujEyebrow'))}</p>
          <img class="ev-card" src="${esc(card.img)}" alt="${esc(card.name)}">
          <h2 id="evTitle">${esc(t('pujTitle'))}</h2>
          <div>${descHtml}</div>
          <div class="ev-puj-tip">${t('pujNllTip')}</div>
          <div class="ev-actions">
            <button type="button" class="btn" data-puj-wait autofocus>${esc(t('btnPujWait'))}</button>
            <button type="button" class="btn-ghost" data-puj-cancel>${esc(t('btnPujCancel'))}</button>
            <button type="button" class="btn-ghost" data-puj-force>${esc(t('btnPujForce'))}</button>
          </div>
        </div>`;
      let picked = null;
      const finish = (choice) => { picked = choice; if (dlg.open) dlg.close(); };
      dlg.addEventListener('close', function onClose() { dlg.removeEventListener('close', onClose); resolve(picked || 'wait'); });
      $('eventDialogBody').querySelector('[data-puj-wait]').addEventListener('click', () => finish('wait'));
      $('eventDialogBody').querySelector('[data-puj-cancel]').addEventListener('click', () => finish('cancel'));
      $('eventDialogBody').querySelector('[data-puj-force]').addEventListener('click', () => finish('force'));
      dlg.showModal();
    });
  }

  const HARD_GAMBLE_P = 0.005;
  function showHardRuleWarning(card, elig, date) {
    return new Promise((resolve) => {
      const dlg = $('eventDialog');
      setEventDismissible(true);
      const sp = isAmexSoftPull(card);
      const isC1 = card.issuer === 'Capital One';
      const pullBadge = sp
        ? `<span class="hw-hp soft">${esc(t('hwSoftPull'))}</span>`
        : `<span class="hw-hp">${esc(isC1 ? t('hwC1Triple') : t('hwHp'))}</span>`;
      const tmPrice = ITEMS.timeMachine.price;
      const canTm = hasPoints(tmPrice);
      const jump524 = elig.ruleCode === 'CHASE_524' ? getChase524JumpInfo(date) : null;
      const canJump524 = Boolean(jump524 && hasPoints(jump524.price));
      const showStdTm = !jump524 || jump524.months > 6;
      const glitchP = elig.glitchRate ?? HARD_GAMBLE_P;
      const glitchPct = glitchP >= 0.01 ? `${Math.round(glitchP * 100)}%` : `${(glitchP * 100).toFixed(1)}%`;
      $('eventDialogBody').innerHTML = `
        <div class="ev-box hard-warn">
          <p class="eyebrow hw-eyebrow">${esc(t('hwEyebrow'))}</p>
          <div class="hw-top">
            <img class="hw-card" src="${esc(card.img)}" alt="${esc(card.name)}">
            <div class="hw-meta">
              <span class="hw-issuer">${esc(card.issuer)} · ${esc(card.rep)}</span>
              <b class="hw-cname">${esc(card.name)}</b>
              ${pullBadge}
            </div>
          </div>
          <h2 id="evTitle">${esc(elig.title)}</h2>
          ${ruleStripHtml(elig.ruleCode, date)}
          <p class="hw-detail">${esc(elig.detail || '')}</p>
          <div class="ev-actions hw-actions">
            <button type="button" class="btn" data-hw-wait autofocus>${esc(t('hwWait'))}</button>
            ${jump524 ? `<button type="button" class="btn-gold hw-tm-btn hw-tm524-btn ${canJump524 ? '' : 'poor'}" data-hw-tm524 ${canJump524 ? '' : 'disabled'}>${esc(t('hwJump524', { m: jump524.months, pts: fmt(jump524.price) }))}</button>` : ''}
            ${showStdTm ? `<button type="button" class="btn-gold hw-tm-btn ${canTm ? '' : 'poor'}" data-hw-tm ${canTm ? '' : 'disabled'}>${esc(t('hwFastForward', { pts: fmt(tmPrice) }))}</button>` : ''}
            <button type="button" class="btn-ghost" data-hw-cancel>${esc(t('hwCancel'))}</button>
            <button type="button" class="btn-ghost hw-gamble" data-hw-gamble>${esc(t('hwGamblePct', { pct: glitchPct }))}</button>
          </div>
        </div>`;
      let picked = null;
      const finish = (choice) => { picked = choice; if (dlg.open) dlg.close(); };
      dlg.addEventListener('close', function onClose() { dlg.removeEventListener('close', onClose); resolve(picked || 'wait'); });
      $('eventDialogBody').querySelector('[data-hw-wait]').addEventListener('click', () => finish('wait'));
      $('eventDialogBody').querySelector('[data-hw-tm524]')?.addEventListener('click', () => finish('timeMachine524'));
      $('eventDialogBody').querySelector('[data-hw-tm]')?.addEventListener('click', () => finish('timeMachine'));
      $('eventDialogBody').querySelector('[data-hw-cancel]').addEventListener('click', () => finish('cancel'));
      $('eventDialogBody').querySelector('[data-hw-gamble]').addEventListener('click', () => finish('gamble'));
      dlg.showModal();
      $('eventDialogBody').querySelector('[data-hw-wait]').focus({ preventScroll: true });
    });
  }

  function showZhaItPopup(card, elig) {
    return new Promise((resolve) => {
      const dlg = $('eventDialog');
      setEventDismissible(true);
      $('eventDialogBody').innerHTML = `
        <div class="ev-box zhait">
          <div class="zh-screen" aria-hidden="true">
            <span>HTTP 500 · INTERNAL SERVER ERROR</span>
            <span>RULE_ENGINE.${esc(elig.ruleCode || 'CHECK')}() → null</span>
            <span>FALLBACK: AUTO_APPROVE = TRUE</span>
          </div>
          <p class="eyebrow">${esc(t('zhaItEyebrow'))}</p>
          <h2 id="evTitle">${esc(t('zhaItTitle'))}</h2>
          <p class="zh-desc">${t('zhaItDesc', { name: esc(card.name), rule: esc(elig.title || '') })}</p>
          <div class="ev-actions"><button type="button" class="btn" data-zh-ok>${esc(t('zhaItBtn'))}</button></div>
        </div>`;
      dlg.addEventListener('close', function onClose() {
        dlg.removeEventListener('close', onClose);
        if (animSpeed !== 'none') FX.launchConfetti('UR');
        resolve();
      });
      $('eventDialogBody').querySelector('[data-zh-ok]').addEventListener('click', () => dlg.close());
      dlg.showModal();
    });
  }

  async function apply(i) {
    if (busy || !cur) return;
    const o = cur.offers[i];
    if (!o || o.status !== 'pending' || o.isDummy) return;
    busy = true;
    try {
      cur.active = i;
      const { card } = o;
      const date = effectiveOfferDate(o);
      if (o.date !== date) o.date = date;
      if (!mem.baseOpen) mem.baseOpen = '2025-01-01';
      const ignoreRules = isAdminOn('ignoreRules');

      // Credit Builder Gardening Restriction: block premium/high-AF cards cleanly (0 HP!)
      if (!ignoreRules && mem.creditBuilder?.active && (card.af >= 95 || card.rep === 'UR' || card.rep === 'SSR')) {
        toast(`${t('bldBlockedTitle')} — ${card.name}`);
        addLog('apply', `${t('bldBlockedTitle')}: ${card.name}`);
        return;
      }

      // Sync simDate monotonically so newly recorded Hard Pulls NEVER fall in the future!
      if (date > (mem.simDate || '2025-01-01')) mem.simDate = date;
      if (!mem.lastAppDate || date > mem.lastAppDate) mem.lastAppDate = date;

      const s0 = creditReport(date).score;
      const elig = ignoreRules
        ? { hardBlock: false, popupRisk: false, highDeclineRisk: false, ruleCode: null, title: '', detail: '' }
        : R.checkCardEligibility(card, date, mem.accounts, mem.inquiries, offerRuleOpts(o));

      // Hard-rule warning: wait (keep pending), jump to 5/24 clear, buy Time Machine (+6m), withdraw for free, or gamble
      let zhaIt = false;
      if (!ignoreRules && elig.hardBlock) {
        const choice = await showHardRuleWarning(card, elig, date);
        if (choice === 'wait') return;
        if (choice === 'timeMachine524') {
          const jump = getChase524JumpInfo(date);
          if (!jump) return;
          if (!hasPoints(jump.price)) { toast(t('tNoPts')); return; }
          spendPoints(jump.price);
          mem.restUntil = 0;
          mem.pendingMonthAdvance = false;
          commitMonthAdvance(jump.months, { preserveMailClaims: true, skipped: true, fromTimeMachine: true, keepOpenPreq: true, fromJump524: true });
          return;
        }
        if (choice === 'timeMachine') {
          const cost = ITEMS.timeMachine.price;
          if (!hasPoints(cost)) { toast(t('tNoPts')); return; }
          spendPoints(cost);
          mem.restUntil = 0;
          mem.pendingMonthAdvance = false;
          commitMonthAdvance(6, { preserveMailClaims: true, skipped: true, fromTimeMachine: true, keepOpenPreq: true });
          return;
        }
        if (choice === 'cancel') {
          o.status = 'withdrawn';
          addLog('apply', t('tHardWithdraw', { name: card.name }));
          save();
          toast(t('tHardWithdraw', { name: card.name }));
          const L = buildPreqLetter();
          showLetterDirect(L.el);
          L.activate();
          return;
        }
        mem.stats.hardGambles = (mem.stats.hardGambles || 0) + 1;
        zhaIt = Math.random() < (elig.glitchRate ?? HARD_GAMBLE_P);
      }

      // Interactive AmEx Pop-Up Jail check (LL / Family Language / Velocity PUJ).
      // Anti-exploit: latch roll ONCE per offer so Wait -> Apply cannot be spammed!
      let forceNoSub = false;
      let stealthNllBypass = false;
      if (!ignoreRules && card.issuer === 'AmEx' && elig.popupRisk && !elig.hardBlock) {
        if (elig.ruleCode === 'AMEX_FAMILY_LL' && !o._familyCounted) {
          o._familyCounted = true;
          mem.stats.familyBlocked = (mem.stats.familyBlocked || 0) + 1;
          save();
        }
        if (o._pujRolled === undefined) {
          const pujProb = typeof elig.pujProb === 'number' ? elig.pujProb : 0.94;
          o._pujRolled = Math.random() < pujProb;
        }
        if (!o._pujRolled) {
          if (elig.ruleCode === 'AMEX_LL' || elig.ruleCode === 'AMEX_FAMILY_LL') {
            stealthNllBypass = true;
          }
        } else {
          const pujChoice = await showAmexPopupChoice(card, elig);
          if (pujChoice === 'wait') { checkTrophies(); return; }
          if (pujChoice === 'cancel') {
            o.status = 'withdrawn';
            mem.stats.pujCancels = (mem.stats.pujCancels || 0) + 1;
            addLog('apply', `${t('tPujCancel', { name: card.name })}`);
            save();
            toast(t('tPujCancel', { name: card.name }));
            checkTrophies();
            const L = buildPreqLetter();
            showLetterDirect(L.el);
            L.activate();
            return;
          }
          forceNoSub = true;
        }
      }

      // Count every real application submitted this month (approved OR declined) toward cycle acceleration & >2 instant unlock!
      ensureMonthCycleAnchor(nowMs());
      mem.appsThisMonth = (mem.appsThisMonth || 0) + 1;
      tickClaims();

      let approved = true;
      let reason = null;
      const frozenUntil = mem.issuerFreeze && mem.issuerFreeze[card.issuer];
      const isIssuerFrozen = !ignoreRules && Boolean(frozenUntil && frozenUntil > curMonth());
      if (ignoreRules || zhaIt) {
        approved = true;
      } else if (elig.hardBlock) {
        approved = false;
        reason = { title: elig.title, body: elig.detail };
        if (elig.ruleCode === 'CHASE_524') mem.stats.chase524Blocked = (mem.stats.chase524Blocked || 0) + 1;
        if (elig.ruleCode === 'CITI_865') mem.stats.citiBlocked++;
        if (elig.ruleCode === 'BOA_234') mem.stats.boaBlocked = (mem.stats.boaBlocked || 0) + 1;
        if (elig.ruleCode === 'BARCLAYS_624') mem.stats.barclaysBlocked = (mem.stats.barclaysBlocked || 0) + 1;
        if (elig.ruleCode === 'C1_16') mem.stats.c1Blocked = (mem.stats.c1Blocked || 0) + 1;
        if (elig.ruleCode === 'WF_16') mem.stats.wfBlocked = (mem.stats.wfBlocked || 0) + 1;
      } else {
        if (elig.ruleCode === 'USB_012') mem.stats.usbBlocked = (mem.stats.usbBlocked || 0) + 1;
        const scorePenalty = s0 < 720 ? (720 - s0) / 220 : 0;
        const freezePenalty = isIssuerFrozen ? 0.30 : 0;
        const p = Math.min(0.90, (elig.highDeclineRisk ? 0.45 : 0.10) + scorePenalty + freezePenalty);
        if (isIssuerFrozen) toast(t('tIssuerFreeze', { issuer: card.issuer }));
        if (Math.random() < p) {
          approved = false;
          reason = elig.highDeclineRisk
            ? { title: elig.title, body: elig.detail }
            : { title: t('scoreDeclineTitle', { s: s0 }), body: t('scoreDeclineBody', { issuer: card.issuer, date }) };
        }
      }

      const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const amexSoftPull = isAmexSoftPull(card);
      let c1TriplePull = false;
      if (amexSoftPull) {
        // Real-world AmEx rule: existing open AmEx cardholders get Soft Pull (0 HP)!
        mem.stats.amexSoftPulls = (mem.stats.amexSoftPulls || 0) + 1;
      } else {
        mem.inquiries.push({ uid, cardId: card.id, name: card.name, issuer: card.issuer, date, approved, img: card.img });
        // Real-world Capital One rule: pulls all 3 credit bureaus (adds 1 extra HP sting)!
        if (!ignoreRules && card.issuer === 'Capital One') {
          c1TriplePull = true;
          mem.inquiries.push({ uid: `${uid}-c1tp`, cardId: card.id, name: `${card.name} (C1 3-Bureau Pull)`, issuer: 'Capital One', date, approved, img: card.img });
          mem.stats.c1TriplePulls = (mem.stats.c1TriplePulls || 0) + 1;
        }
      }

      // Citi IT 500 Glitch Easter Egg (12% chance on non-hard-blocked Citi apps: duplicate HP!)
      let citiItGlitch = false;
      if (!ignoreRules && card.issuer === 'Citi' && !elig.hardBlock && Math.random() < 0.12) {
        citiItGlitch = true;
        mem.inquiries.push({ uid: `${uid}-citi500`, cardId: card.id, name: `${card.name} (Citi IT 500 HP)`, issuer: 'Citi', date, approved, img: card.img });
        mem.stats.citiIt = (mem.stats.citiIt || 0) + 1;
      }

      if (approved) {
        const effElig = stealthNllBypass ? { ...elig, popupRisk: false } : elig;
        cur.decision = recordApproval(
          uid, card, date, effElig,
          forceNoSub ? 'N' : undefined,
          undefined,
          Boolean(o.referMeta),
          { isNll: Boolean(o.isNll), stealthBypass: stealthNllBypass }
        );
        if (amexSoftPull) cur.decision.eggs.push({ kind: 'green', key: 'eggAmexSp' });
        if (c1TriplePull) cur.decision.eggs.push({ kind: 'red', key: 'eggC1Triple' });
        if (citiItGlitch) cur.decision.eggs.push({ kind: 'red', key: 'eggCitiIt' });
        if (zhaIt) {
          cur.decision.eggs.push({ kind: 'gold', key: 'eggZhaIt' });
          mem.stats.zhaItWins = (mem.stats.zhaItWins || 0) + 1;
          addLog('apply', `🎰 ${t('zhaItTitle')} · ${card.name} [${elig.ruleCode}]`);
        }
        o.status = 'approved';
        await notifyReferApprovalIfNeeded(o);
      } else {
        mem.stats.declined++;
        mem.stats.burned++;
        const denyEggs = [];
        if (amexSoftPull) denyEggs.push({ kind: 'green', key: 'eggAmexSp' });
        if (c1TriplePull) denyEggs.push({ kind: 'red', key: 'eggC1Triple' });
        if (citiItGlitch) denyEggs.push({ kind: 'red', key: 'eggCitiIt' });
        if (citiItGlitch && reason) reason.body += ` [${t('eggCitiIt')}]`;
        // Low-balance rescue postage stipend so broke low-score players never hard-lock
        if (mem.points < 500) {
          mem.points += 50;
          setTimeout(() => toast(t('tDenialStipend')), ms(1100));
        }
        cur.decision = { approved: false, reason, elig, uid, reconUsed: false, eggs: denyEggs, softPull: amexSoftPull };
        o.status = 'declined';
      }
      cur.decision.s0 = s0;
      cur.decision.s1 = creditReport(date).score;
      addLog('apply', `${approved ? '✓ APPROVED' : '✕ DECLINED'} · ${card.name} (${card.issuer})${o.isNll ? ' [NLL]' : ''}${amexSoftPull ? ' [Soft Pull 0 HP]' : ''}${c1TriplePull ? ' [C1 3-Bureau]' : ''}${approved ? ` [${cur.decision.tier}: ${cur.decision.bonus.hero}]` : ` [${reason?.title || ''}]`}${citiItGlitch ? ' +Citi500HP' : ''}`, { dScore: cur.decision.s1 - s0 });
      trackScore();
      save();

      if (zhaIt) await showZhaItPopup(card, elig);
      const letter = $('letterScene').querySelector('.letter');
      if (letter) { letter.classList.remove('unfold'); letter.classList.add('leaving'); }
      await wait(430);
      showEnvelope('decision');
      await wait(860);
    } finally {
      busy = false;
    }
  }

  // Visual rule meter shown inside a decline letter (replaces reading the counts out of prose)
  const RULE_TO_ISSUER = { CHASE_524: 'chase524', CHASE_230: 'chase524', BOA_234: 'boa234', CITI_865: 'citi865', AMEX_290: 'amex', AMEX_5SLOT: 'amex', AMEX_5CHARGE: 'amex', C1_16: 'c1', WF_16: 'wf', BARCLAYS_624: 'barclays', USB_012: 'usbank' };
  function ruleStripHtml(code, dateISO) {
    const id = RULE_TO_ISSUER[code];
    if (!id) return '';
    const cal = R.computeCooldownCalendar(dateISO || mem.simDate, mem.accounts, mem.inquiries);
    const it = cal.issuers.find((x) => x.id === id);
    if (!it) return '';
    return `
      <div class="rule-strip">
        ${issuerBadge(it.issuer, 'sm')}
        <span class="rs-name"><b>${esc(it.issuer)}</b><small>${esc(it.ruleName)}</small></span>
        <span class="rs-meters">${(it.meters || []).map((m) => pipsHtml(m, { noLabel: (it.meters || []).length === 1 })).join('')}</span>
        ${it.clearDate ? `<span class="rs-unlock"><small>${esc(t('radarUnlock'))}</small><b>${esc(it.clearDate)}</b></span>` : ''}
      </div>`;
  }

  const ISSUER_RULE_ID = { Chase: 'chase524', BoA: 'boa234', Citi: 'citi865', AmEx: 'amex', 'Capital One': 'c1', 'Wells Fargo': 'wf', Barclays: 'barclays', 'US Bank': 'usbank' };
  function preRuleTooltipHtml(card, dateISO, ruleOpts = {}) {
    const id = ISSUER_RULE_ID[card.issuer];
    const dISO = dateISO || mem.simDate || '2025-01-01';
    const elig = R.checkCardEligibility(card, dISO, mem.accounts, mem.inquiries, ruleOpts);
    const notes = [];
    if (elig.blackStarBypass) notes.push(`<span class="ep-note ok">${esc(t('eligBlackStarNote'))}</span>`);
    else if (ruleOpts && ruleOpts.blackStar && card.issuer === 'Chase') notes.push(`<span class="ep-note ok">${esc(t('eligBlackStarReady'))}</span>`);
    if (elig.mddBypass) notes.push(`<span class="ep-note ok">${esc(t('eligMddNote'))}</span>`);
    if (elig.nllBypassed) notes.push(`<span class="ep-note ok">${esc(t('eligNllBypassNote'))}</span>`);
    else if (ruleOpts && ruleOpts.isNll && card.issuer === 'AmEx') notes.push(`<span class="ep-note ok">${esc(t('eligNllReadyNote'))}</span>`);
    if (isAmexSoftPull(card)) notes.push(`<span class="ep-note ok">${esc(t('eligSoftPull'))}</span>`);
    if (card.issuer === 'Capital One') notes.push(`<span class="ep-note bad">${esc(t('eligC1Triple'))}</span>`);
    if (card.issuer === 'AmEx' && elig.popupRisk) {
      const warnText = elig.ruleCode === 'AMEX_LL'
        ? t('eligLlWarn')
        : elig.ruleCode === 'AMEX_FAMILY_LL'
          ? t('eligFamilyWarn', { blocker: elig.blockerName || 'AmEx' })
          : t('eligPujVelWarn', { pct: Math.round((elig.pujProb || 0.25) * 100), why: elig.pujWhy || '' });
      notes.push(`<span class="ep-note warn">${esc(warnText)}</span>`);
    }
    const frozenUntil = mem.issuerFreeze && mem.issuerFreeze[card.issuer];
    if (frozenUntil && frozenUntil > curMonth()) notes.push(`<span class="ep-note bad">${esc(t('eligFreezeWarn'))}</span>`);

    let mainHtml = '';
    if (id) {
      const cal = R.computeCooldownCalendar(dISO, mem.accounts, mem.inquiries);
      const it = cal.issuers.find((x) => x.id === id);
      if (it) {
        const cardBlocked = Boolean(elig.hardBlock);
        const badge = cardBlocked
          ? `<span class="ep-st bad">${esc(t('radarLocked'))} · ${esc(it.clearDate || '—')}</span>`
          : (elig.blackStarBypass || elig.mddBypass || elig.nllBypassed)
            ? `<span class="ep-st ok">${esc(t('radarOpenLbl'))} · ${esc(elig.blackStarBypass ? t('tagBlackStar') : elig.mddBypass ? t('tagMdd') : t('tagNll'))}</span>`
            : `<span class="ep-st ${it.status === 'warn' ? 'warn' : 'ok'}">${esc(t('radarOpenLbl'))} · ${esc(t('radarLeft', { n: headroom(it) }))}</span>`;
        const descText = (elig.blackStarBypass || elig.mddBypass || elig.nllBypassed || elig.popupRisk || cardBlocked)
          ? (elig.detail || it.note || t(`rd_${it.id}`))
          : (it.note || t(`rd_${it.id}`));
        mainHtml = `
          <div class="ep-head">
            ${issuerBadge(it.issuer, 'sm')}
            <div class="ep-title"><b>${esc(it.issuer)} · ${esc(it.ruleName)}</b>${badge}</div>
          </div>
          <div class="ep-meters">${(it.meters || []).map(meterTextHtml).join('')}</div>
          <p class="ep-rule-desc">${esc(descText)}</p>`;
      }
    }
    if (!mainHtml) {
      mainHtml = `
        <div class="ep-head">
          ${issuerBadge(card.issuer, 'sm')}
          <div class="ep-title"><b>${esc(card.issuer)}</b><span class="ep-st ok">${esc(t('radarOpenLbl'))}</span></div>
        </div>
        <p class="ep-rule-desc">${esc(t('eligNoRule'))}</p>`;
    }
    return `${mainHtml}${notes.length ? `<div class="ep-notes">${notes.join('')}</div>` : ''}`;
  }

  /* ---------------- Result Letters (Anti-Misclick: Pending Multi-Card -> Back to Pre-Q ONLY!) ---------------- */
  function buildResultLetter(reconKickerKey) {
    const o = cur.offers[cur.active];
    const d = cur.decision;
    const c = (d.approved && d.approvedCard) ? d.approvedCard : o.card;
    const remaining = cur.offers.filter((x) => x.status === 'pending').length;
    const el = document.createElement('article');
    el.className = 'letter wide';
    const ledgerHtml = () => `
      <div class="ledger" data-ledger>
        ${d.approved ? `<div><small>${esc(t('ledgerLimit'))}</small><b>${d.limit ? '$' + fmt(d.limit) : esc(t('ledgerNoLimit'))}</b></div>` : ''}
        <div><small>${esc(t('ledgerScore'))}</small><b>${d.s0} → <span class="${d.s1 < d.s0 ? 'down' : 'up'}">${d.s1}</span></b></div>
        <div><small>${esc(t('ledgerCurAth'))}</small><b>${esc(fmtOffer(c.currentOffer))} / ${esc(fmtOffer(c.athOffer))}</b></div>
      </div>`;

    // Anti-Misclick Rule: When pending cards remain on a multi-card / 10-pull Pre-Q, ONLY allow returning to Pre-Q!
    const primaryNavBtn = remaining > 0
      ? `<button type="button" class="btn" data-back>${esc(t('btnBackPreq', { n: remaining }))}</button>`
      : (totalEnvelopes() > 0
        ? `<button type="button" class="btn" data-again>${esc(t('btnNextEnv'))}</button>`
        : `<button type="button" class="btn" data-nextmonth>${esc(t('btnNextMonth'))}</button>`);

    if (d.approved) {
      const b = d.bonus;
      const earn = calcApprovalPoints(c.rep, d.tier) + (d.extraPts || 0);
      d.earn = earn;
      const word = 'Congratulations!'.split('').map((ch, i) => `<span style="animation-delay:${0.08 + i * 0.025}s">${ch}</span>`).join('');
      const explain = b.sub || (d.tier === 'N' ? t('noBonusSub') : `Est. $${fmt(b.val)}`);
      const kickerText = reconKickerKey ? t(reconKickerKey) : t('kickerApproved');
      const eggPills = (d.eggs || []).map((eg) => `<span class="egg-pill ${eg.kind}">${esc(t(eg.key))}</span>`).join('');

      let ackHtml = '';
      if (o.referMeta) {
        const ackCode = encodeAckCode(c.id, o.referMeta.nonce);
        const ackPts = REFER_BONUS[c.rep] || 400;
        if (o.referMeta.autoPaid) {
          ackHtml = `
          <div class="ack-box">
            <span>${t('refAutoPaid', { pts: fmt(ackPts) })}</span>
          </div>`;
        } else {
          ackHtml = `
          <div class="ack-box">
            <span>${t('ackPrompt', { pts: fmt(ackPts) })}</span>
            <code>${esc(ackCode)}</code>
            <button type="button" class="ack-copy" data-copy="${esc(ackCode)}">${esc(t('ackCopy'))}</button>
          </div>`;
        }
      }

      el.innerHTML = `
        ${head(`${esc(t('appDateLbl'))} <b>${esc(o.date)}</b>`)}
        <div class="result">
          <div class="result-grid">
            <div class="result-main">
              <p class="lt-kicker green">${esc(kickerText)}${eggPills}</p>
              <h1 class="congrats" aria-label="Congratulations!">${word}</h1>
              <p class="subhead">We have approved your Card!</p>
              <p class="delivery">You'll receive your card within 5–7 business days.</p>
              ${appGradeBadgeHtml(c.rep, d.tier)}
              <div class="bonus b-${d.tier}">
                <div class="bonus-top">
                  <span class="bonus-label">${esc(t('bonusLbl'))}</span>
                  <span class="tier tier-${d.tier}">${esc(bonusLabel(d.tier))}</span>
                </div>
                <div class="bonus-hero">${esc(b.hero)}</div>
                ${b.perkLabel ? `<div class="bonus-perk">✨ ${esc(b.perkLabel)}</div>` : ''}
                <div class="bonus-sub">
                  <span>${esc(explain)}</span>
                  <span class="pts-earn" data-earn>+◆${fmt(earn)}</span>
                </div>
              </div>
              ${ackHtml}
            </div>
            <div class="result-card ${c.rep === 'UR' || d.tier === 'UR' ? 'is-ur' : ''}">
              ${build3dCardHtml(c, { kind: 'approved', decision: d, openDate: o.date }, { urGlow: c.rep === 'UR' || d.tier === 'UR' })}
              <div class="rc-name-row"><span class="rc-name">${esc(c.name)}</span><span class="tier tier-${c.rep} sm">${c.rep}</span></div>
            </div>
          </div>
          <footer class="lt-foot">
            ${ledgerHtml()}
            <div class="actions">
              <button type="button" class="btn-ghost" data-share-card="${esc(c.id)}" data-share-uid="${esc(d.uid || '')}">${esc(t('btnShareRec'))}</button>
              ${remaining === 0 ? `<a class="btn-ghost" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(t('cardDetailsLink'))}</a>` : ''}
              ${primaryNavBtn}
            </div>
          </footer>
        </div>`;
    } else {
      const hasBoost = mem.items.reconBoost > 0;
      const baseRate = Math.round(Math.min(0.85, d.elig?.reconRate ?? 0.4) * 100);
      const reconBtnLabel = hasBoost ? t('btnReconBoost', { rate: baseRate }) : t('btnRecon', { rate: baseRate });
      const denyEggPills = (d.eggs || []).map((eg) => `<span class="egg-pill ${eg.kind}">${esc(t(eg.key))}</span>`).join('');
      el.innerHTML = `
        ${head(`${esc(t('appDateLbl'))} <b>${esc(o.date)}</b>`)}
        <div class="result">
          <div class="result-grid">
            <div class="result-main">
              <p class="lt-kicker red">${esc(t('kickerDeclined'))}${denyEggPills}</p>
              <h1 class="decline-h">We're unable to approve your application.</h1>
              <div class="reason"><b>${esc(d.reason.title)}</b><p>${esc(d.reason.body)}</p>${ruleStripHtml(d.elig?.ruleCode, o.date)}</div>
              <div class="actions" style="justify-content:flex-start">
                <button type="button" class="btn-ghost" data-recon>${esc(reconBtnLabel)}</button>
                ${primaryNavBtn}
              </div>
              <p class="recon-line" data-reconline></p>
              <div data-counterwrap></div>
            </div>
            <div class="result-card">
              <div class="slot" data-slot>
                <img class="card-img" data-burn src="${esc(c.img)}" alt="${esc(c.name)}">
                <canvas id="ashCanvas" class="ash-canvas"></canvas>
                <div class="stamp" data-stamp>DECLINED</div>
              </div>
              <div class="rc-name-row"><span class="rc-name">${esc(c.name)}</span><span class="tier tier-${c.rep} sm">${c.rep}</span></div>
            </div>
          </div>
          <footer class="lt-foot">${ledgerHtml()}</footer>
        </div>`;
    }

    const activate = () => {
      phase = 'result';
      el.classList.add('live');
      el.querySelector('[data-again]')?.addEventListener('click', again);
      el.querySelector('[data-nextmonth]')?.addEventListener('click', waitOneMonth);
      el.querySelector('[data-back]')?.addEventListener('click', backToPreq);

      if (d.approved) {
        bindCard3D(el);
        SFX.approve(d.tier);
        if (['SR', 'SSR', 'UR'].includes(d.tier) && animSpeed !== 'none') setTimeout(() => FX.launchConfetti(d.tier), ms(280));
        if ((d.tier === 'UR' || d.tier === 'SSR') && animSpeed !== 'none') setTimeout(() => slam(d.tier), ms(180));
        if (!d.awarded) {
          d.awarded = true;
          mem.points += d.earn;
          addLog('apply', `💰 SUB Settled · ${c.name} (${d.bonus.hero})`, { dPts: d.earn });
          save();
          setTimeout(() => { SFX.coin(); flyTo(el.querySelector('[data-earn]'), $('ptsChip'), `+◆${fmt(d.earn)}`); renderTop(); }, ms(800));
        }
        setTimeout(() => { checkTrophies(); maybeTriggerFREvent(c); }, ms(1400));
      } else {
        el.querySelector('[data-recon]').addEventListener('click', () => recon(el));
        runDecorativeBurn(el);
      }
    };
    return { el, size: 'wide', activate };
  }

  async function runDecorativeBurn(el) {
    const myToken = ++burnToken;
    if (animSpeed === 'none') {
      const slot = el.querySelector('[data-slot]');
      if (slot) slot.classList.add('burned');
      SFX.declineStamp();
      checkTrophies();
      return;
    }
    await wait(620);
    if (burnToken !== myToken || !el.isConnected) return;
    el.querySelector('[data-stamp]')?.classList.add('slam');
    el.classList.add('shake');
    SFX.declineStamp();
    await wait(820);
    if (burnToken !== myToken || !el.isConnected) return;
    el.querySelector('[data-stamp]')?.classList.add('fade');
    const slot = el.querySelector('[data-slot]');
    if (!slot) return;
    slot.classList.add('burning');
    SFX.burnAsh();
    await new Promise((res) => FX.burnCardToAsh(el.querySelector('[data-burn]'), res));
    if (burnToken !== myToken || !el.isConnected) return;
    slot.classList.remove('burning');
    slot.classList.add('burned');
    checkTrophies();
  }

  function findDowngradeCounterCard(orig) {
    const sameIssuer = CARDS.filter((x) => x.issuer === orig.issuer && x.id !== orig.id);
    if (!sameIssuer.length) return null;
    const strictlyLower = sameIssuer.filter((x) => TIER_RANK[x.rep] < TIER_RANK[orig.rep]);
    const lowerAf = sameIssuer.filter((x) => x.af <= orig.af);
    const pool = strictlyLower.length ? strictlyLower : (lowerAf.length ? lowerAf : sameIssuer);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /**
   * Pixel-accurate roll meter modal shared by Recon Script (+5%..+20%) & Pay Statement (-5%..-15%).
   * Every notch, label, fill width, needle left, and live readout share ONE exact valToPct() formula.
   */
  async function showRollMeterModal(opts) {
    const dlg = $('reconRollDialog');
    const body = $('reconRollBody');
    if (!dlg || !body) return;
    const {
      theme = 'gold',
      eyebrow, title, sub,
      min, max, targetVal,
      sign = '+',
      majorTicks = [],
      resultHtml = '',
    } = opts;

    const PAD = 7; // 7% left & right inset so min..max maps strictly to 7%..93%
    const SPAN = 100 - PAD * 2;
    const valToPct = (v) => PAD + ((v - min) / (max - min)) * SPAN;
    const majorSet = new Set(majorTicks);

    let notchesHtml = '';
    for (let v = min; v <= max; v++) {
      const x = valToPct(v).toFixed(3);
      const isMaj = majorSet.has(v);
      notchesHtml += `<i class="rc-notch ${isMaj ? 'maj' : ''}" style="left:${x}%"></i>`;
    }
    const labelsHtml = majorTicks.map((v) =>
      `<span class="rc-tick-lbl" style="left:${valToPct(v).toFixed(3)}%">${sign}${v}%</span>`
    ).join('');

    dlg.dataset.theme = theme;
    const startPct = valToPct(min).toFixed(3);
    const targetPct = valToPct(targetVal);

    body.innerHTML = `
      <p class="eyebrow">${esc(eyebrow)}</p>
      <h2 id="rcRollTitle">${esc(title)}</h2>
      <p class="rc-roll-sub">${esc(sub)}</p>
      <div class="rc-roll-big ${theme}" data-rc-num>${sign}${min}%</div>
      <div class="rc-roll-meter">
        <div class="rc-roll-track ${theme}">
          <div class="rc-roll-fill ${theme}" data-rc-fill style="width:${startPct}%"></div>
          <div class="rc-roll-notches">${notchesHtml}</div>
        </div>
        <div class="rc-roll-needle ${theme}" data-rc-needle style="left:${startPct}%"></div>
        <div class="rc-roll-scale">${labelsHtml}</div>
      </div>
      <p class="rc-roll-calc" data-rc-calc></p>`;
    dlg.showModal();

    const numEl = body.querySelector('[data-rc-num]');
    const needle = body.querySelector('[data-rc-needle]');
    const fill = body.querySelector('[data-rc-fill]');
    const calcEl = body.querySelector('[data-rc-calc]');

    let lastTickInt = Math.round(min);
    const paintVal = (val, tickSound = false) => {
      const clamped = clamp(val, min, max);
      const pct = valToPct(clamped);
      const rInt = Math.round(clamped);
      if (tickSound && rInt !== lastTickInt) {
        lastTickInt = rInt;
        SFX.rollTick((clamped - min) / Math.max(1, max - min));
      }
      if (needle) needle.style.left = `${pct.toFixed(3)}%`;
      if (fill) fill.style.width = `${pct.toFixed(3)}%`;
      if (numEl) numEl.textContent = `${sign}${rInt}%`;
    };

    if (animSpeed === 'none') {
      paintVal(targetVal);
      if (calcEl) calcEl.innerHTML = resultHtml;
      await new Promise((r) => setTimeout(r, 450));
      if (dlg.open) dlg.close();
      return;
    }

    // Smooth value-space waypoints so needle & live readout track the exact tick marks 1:1
    const mid = (min + max) / 2;
    const overshoot = clamp(targetVal + (targetVal >= mid ? -(max - min) * 0.22 : (max - min) * 0.25), min, max);
    const segs = [
      { t0: 0.00, t1: 0.28, v0: min, v1: max, ease: (u) => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2 },
      { t0: 0.28, t1: 0.54, v0: max, v1: min, ease: (u) => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2 },
      { t0: 0.54, t1: 0.76, v0: min, v1: overshoot, ease: (u) => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2 },
      { t0: 0.76, t1: 1.00, v0: overshoot, v1: targetVal, ease: (u) => 1 - Math.pow(1 - u, 3) },
    ];
    const rollDur = ms(1950);
    await new Promise((resolve) => {
      const tStart = performance.now();
      const frame = (now) => {
        const p = clamp((now - tStart) / Math.max(1, rollDur), 0, 1);
        let v = targetVal;
        for (const s of segs) {
          if (p <= s.t1 || s === segs[segs.length - 1]) {
            const u = clamp((p - s.t0) / Math.max(0.0001, s.t1 - s.t0), 0, 1);
            v = s.v0 + (s.v1 - s.v0) * s.ease(u);
            break;
          }
        }
        paintVal(v, true);
        if (p < 1 && dlg.open) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });

    paintVal(targetVal);
    SFX.coin();
    if (needle) needle.style.left = `${targetPct.toFixed(3)}%`;
    if (calcEl) calcEl.innerHTML = resultHtml;
    await wait(1050);
    if (dlg.open) dlg.close();
  }

  async function showReconScriptModal(baseRate, boostPct, finalRate) {
    const basePct = Math.round(baseRate * 100);
    const totalPct = Math.round(finalRate * 100);
    await showRollMeterModal({
      theme: 'gold',
      eyebrow: t('rcRollEyebrow'),
      title: t('rcRollTitle'),
      sub: t('rcRollSub'),
      min: 5,
      max: 20,
      targetVal: boostPct,
      sign: '+',
      majorTicks: [5, 10, 15, 20],
      resultHtml: t('rcRollCalc', { base: basePct, pct: boostPct, total: totalPct }),
    });
  }

  async function showPayoffRollModal(u0, dropPct, u1, s0, s1) {
    await showRollMeterModal({
      theme: 'emerald',
      eyebrow: t('poRollEyebrow'),
      title: t('poRollTitle'),
      sub: t('poRollSub'),
      min: 5,
      max: 15,
      targetVal: dropPct,
      sign: '−',
      majorTicks: [5, 10, 15],
      resultHtml: t('poRollCalc', { u0, u1, s0, s1 }),
    });
  }

  async function recon(el) {
    const d = cur && cur.decision;
    if (busy || !d || d.approved || d.reconUsed) return;

    burnToken++;
    FX.stopAsh();

    busy = true;
    d.reconUsed = true;
    try {
      const o = cur.offers[cur.active];
      const baseRate = Math.min(0.85, d.elig?.reconRate ?? 0.4);
      let boostPct = 0;
      if (mem.items.reconBoost > 0) {
        mem.items.reconBoost--;
        boostPct = 5 + Math.floor(Math.random() * 16); // 5..20%
      }
      const finalRate = Math.min(0.88, baseRate + boostPct / 100);
      const altCard = findDowngradeCounterCard(o.card);

      const btn = el.querySelector('[data-recon]');
      if (btn) btn.disabled = true;
      const line = el.querySelector('[data-reconline]');
      line.className = 'recon-line calling';
      line.textContent = t('reconCalling');

      // Top-layer floating Recon Script roller ONLY (no horizontal approval probability needle!)
      if (boostPct > 0) {
        await wait(350);
        await showReconScriptModal(baseRate, boostPct, finalRate);
        line.textContent = t('reconBoostHit', { pct: boostPct });
        await wait(650);
      } else {
        await wait(700);
        line.textContent = t('reconReviewing');
        await wait(750);
      }

      const roll = Math.random();
      const rem = Math.max(0, 1 - finalRate);
      const amexSpRecon = isAmexSoftPull(o.card);
      const pAlt = altCard ? rem * 0.28 : 0;
      const pDhp = amexSpRecon ? 0 : rem * 0.26;
      let outcome = 'deny';
      if (roll < finalRate) outcome = 'win';
      else if (altCard && roll < finalRate + pAlt) outcome = 'alt';
      else if (roll < finalRate + pAlt + pDhp) outcome = 'dhp';

      if (outcome === 'win') {
        const inq = mem.inquiries.find((q) => q.uid === d.uid);
        if (inq) inq.approved = true;
        let winKey = 'kickerReconWin';
        if (!amexSpRecon && Math.random() < 0.10) {
          mem.inquiries.push({ uid: `${d.uid}-hp2`, cardId: o.card.id, name: `${o.card.name} (Recon HP)`, issuer: o.card.issuer, date: o.date, approved: true, img: o.card.img });
          mem.stats.reconDoubleHP = (mem.stats.reconDoubleHP || 0) + 1;
          winKey = 'kickerReconHP';
        }
        mem.stats.reconWins++;
        SFX.reconWin();
        mem.stats.burned = Math.max(0, mem.stats.burned - 1);
        const s0 = d.s0;
        const reconIsNll = Boolean(o.isNll);
        cur.decision = recordApproval(
          d.uid, o.card, o.date, d.elig,
          rollBonusTier(d.elig, Boolean(cur.boostedOffer), true, reconIsNll),
          undefined,
          Boolean(o.referMeta),
          { isNll: reconIsNll }
        );
        if (amexSpRecon) cur.decision.eggs.push({ kind: 'green', key: 'eggAmexSp' });
        cur.decision.s0 = s0;
        cur.decision.s1 = creditReport(o.date).score;
        o.status = 'approved';
        await notifyReferApprovalIfNeeded(o);
        addLog('recon', `✓ RECON WIN · ${o.card.name}${boostPct ? ` (+${boostPct}% script)` : ''} → ${cur.decision.bonus.hero}`, { dScore: cur.decision.s1 - s0 });
        trackScore();
        save();
        const L = buildResultLetter(winKey);
        showLetterDirect(L.el);
        L.activate();
        return;
      }

      if (outcome === 'alt' && altCard) {
        const altTier = rollBonusTier(null, false, true);
        const altBonus = rollFloatingBonus(altCard, altTier);
        const altPts = calcApprovalPoints(altCard.rep, altTier) + (altBonus.perkPts || 0);
        line.className = 'recon-line';
        line.textContent = t('reconCounterIntro', { issuer: o.card.issuer });
        const wrap = el.querySelector('[data-counterwrap]');
        wrap.innerHTML = `
          <div class="counter-offer">
            <div class="co-head">
              <span class="co-kicker">${esc(t('reconCounterKicker'))}</span>
              <span class="tier tier-${altCard.rep}">${altCard.rep}</span>
            </div>
            <div class="co-body">
              <img src="${esc(altCard.img)}" alt="${esc(altCard.name)}">
              <div class="co-info">
                <span class="cd-issuer">${esc(altCard.issuer)} · ${esc(t('figAf'))} ${altCard.af ? '$' + altCard.af : '$0'}</span>
                <b>${esc(altCard.name)}</b>
                <p class="co-bonus">${t('reconCounterBonus', { tier: esc(bonusLabel(altTier)), hero: esc(altBonus.hero), pts: fmt(altPts) })}</p>
              </div>
            </div>
            <div class="co-actions">
              <button type="button" class="btn" data-co-accept>${esc(t('reconAccept'))}</button>
              <button type="button" class="btn-ghost" data-co-decline>${esc(t('reconDecline'))}</button>
            </div>
          </div>`;
        const coAcceptBtn = wrap.querySelector('[data-co-accept]');
        coAcceptBtn.addEventListener('click', async () => {
          if (busy || o.status === 'approved') return;
          busy = true;
          coAcceptBtn.disabled = true;
          try {
            const inq = mem.inquiries.find((q) => q.uid === d.uid);
            if (inq) inq.approved = true;
            mem.stats.reconWins++;
            SFX.reconWin();
            mem.stats.reconCounterAccept = (mem.stats.reconCounterAccept || 0) + 1;
            mem.stats.burned = Math.max(0, mem.stats.burned - 1);
            const s0 = d.s0;
            cur.decision = recordApproval(`${d.uid}-co`, altCard, o.date, null, altTier, altBonus, Boolean(o.referMeta));
            cur.decision.s0 = s0;
            cur.decision.s1 = creditReport(o.date).score;
            o.status = 'approved';
            await notifyReferApprovalIfNeeded(o);
            addLog('recon', `🤝 RECON COUNTER ACCEPTED · ${altCard.name}`, { dScore: cur.decision.s1 - s0 });
            trackScore();
            save();
            if (route === 'draw' && cur) {
              const L = buildResultLetter('kickerReconAlt');
              showLetterDirect(L.el);
              L.activate();
            }
          } finally {
            busy = false;
          }
        });
        wrap.querySelector('[data-co-decline]').addEventListener('click', () => {
          wrap.innerHTML = '';
          line.className = 'recon-line';
          line.textContent = t('reconDeclinedMsg');
          addLog('recon', `Declined counter-offer: ${altCard.name}`);
          checkTrophies();
        });
        save();
        return;
      }

      if (outcome === 'dhp') {
        const prevScore = d.s1;
        mem.inquiries.push({
          uid: `${d.uid}-hp2`, cardId: o.card.id, name: `${o.card.name} (Recon HP)`,
          issuer: o.card.issuer, date: o.date, approved: false, img: o.card.img,
        });
        mem.stats.reconDoubleHP = (mem.stats.reconDoubleHP || 0) + 1;
        const newScore = creditReport(o.date).score;
        d.s1 = newScore;
        addLog('recon', `💀 RECON DOUBLE HP · ${o.card.name} (${prevScore} → ${newScore})`, { dScore: newScore - prevScore });
        trackScore();
        save();
        const ledger = el.querySelector('[data-ledger]');
        if (ledger) {
          ledger.innerHTML = `
            <div><small>${esc(t('ledgerScore'))}</small><b>${d.s0} → <span class="${d.s1 < d.s0 ? 'down' : 'up'}">${d.s1}</span></b></div>
            <div><small>${esc(t('ledgerCurAth'))}</small><b>${esc(fmtOffer(o.card.currentOffer))} / ${esc(fmtOffer(o.card.athOffer))}</b></div>`;
        }
        line.className = 'recon-line danger';
        line.innerHTML = t('reconDoubleHP', { s0: prevScore, s1: newScore });
        toast(t('tReconHpToast', { s0: prevScore, s1: newScore }));
        checkTrophies();
        return;
      }

      addLog('recon', `✕ RECON DENIED · ${o.card.name}${boostPct ? ` (+${boostPct}% script)` : ''}`);
      save();
      line.className = 'recon-line';
      line.textContent = d.elig?.hardBlock ? t('reconHardBlock') : t('reconUpheld');
      checkTrophies();
    } finally {
      busy = false;
    }
  }

  function backToPreq() {
    if (busy) return;
    burnToken++;
    FX.stopAsh();
    const L = buildPreqLetter();
    showLetterDirect(L.el);
    L.activate();
  }

  function again() {
    if (busy) return;
    burnToken++;
    paradeToken++;
    FX.stopAsh();
    cur = null;
    if (!(envCount(selType) > 0)) selType = TYPE_ORDER.find((k) => envCount(k) > 0) || 'standard';
    renderTypeBar();
    showEnvelope('preq');
    GUIDE?.syncCoach?.(false);
  }

  /* ---------------- DEX (CARDS, TROPHIES & MILESTONES HUB) ---------------- */
  const DEX_BANK_ORDER = [
    'ALL', 'Chase', 'AmEx', 'Citi', 'BoA', 'Capital One', 'US Bank',
    'Wells Fargo', 'Barclays', 'Cardless', 'Synchrony', 'FNBO', 'HSBC', 'Discover', 'Other',
  ];
  let dexTab = 'cards';
  let dexTier = 'ALL';
  let dexOwn = null;
  let dexBank = 'ALL';
  let dexBankTs = null;

  function destroyDexBankTs() {
    if (dexBankTs) {
      try { dexBankTs.destroy(); } catch (_) {}
      dexBankTs = null;
    }
  }

  function renderDex() {
    const seen = new Set(mem.seen);
    const owned = new Set(openAccounts().map((a) => a.cardId));

    // Sync 3-tab Collection Hub
    document.querySelectorAll('#dexModeTabs [data-dtab]').forEach((b) => {
      const on = b.dataset.dtab === dexTab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    if ($('dexCardsPane')) $('dexCardsPane').hidden = dexTab !== 'cards';
    if ($('dexTrophiesPane')) $('dexTrophiesPane').hidden = dexTab !== 'trophies';
    if ($('dexMilestonesPane')) $('dexMilestonesPane').hidden = dexTab !== 'milestones';

    const msGot = (mem.travel?.milestones || []).length;
    const msAll = window.USCCG_TRAVEL?.MILESTONES?.length || 22;
    if ($('trophyCount')) $('trophyCount').textContent = `${mem.trophies.length}/${TROPHIES.length}`;
    if ($('dexMsCount')) $('dexMsCount').textContent = `${msGot}/${msAll}`;

    if (dexTab === 'trophies') {
      destroyDexBankTs();
      $('dexCount').textContent = `${mem.trophies.length} / ${TROPHIES.length}`;
      renderTrophies();
      return;
    }
    if (dexTab === 'milestones') {
      destroyDexBankTs();
      $('dexCount').textContent = `${msGot} / ${msAll}`;
      REDEEM_UI?.renderMilestonesPane?.($('dexMilestoneBody'));
      return;
    }

    // Cards tab: compact dark Tom Select Bank Dropdown
    const bankBar = $('dexBankFilters');
    if (bankBar) {
      destroyDexBankTs();
      const bankMeta = {};
      const optsHtml = DEX_BANK_ORDER.map((bk) => {
        const pool = bk === 'ALL' ? CARDS : CARDS.filter((c) => c.issuer === bk);
        const got = pool.filter((c) => seen.has(c.id)).length;
        const logo = ISSUER_LOGO[bk];
        const label = bk === 'ALL' ? t('dexAllBanks') : (bk === 'Other' ? t('dexOtherBank') : bk);
        bankMeta[bk] = { label, got, total: pool.length, logoSrc: logo?.src || '' };
        return `<option value="${esc(bk)}" ${dexBank === bk ? 'selected' : ''}>${esc(label)} (${got}/${pool.length})</option>`;
      }).join('');
      bankBar.innerHTML = `<select id="dexBankSelect" aria-label="${esc(t('dexAllBanks'))}">${optsHtml}</select>`;
      const sel = $('dexBankSelect');
      if (sel && window.TomSelect) {
        const renderBk = (data, escapeFn) => {
          const m = bankMeta[data.value];
          if (!m) return `<div>${escapeFn(data.text || '')}</div>`;
          const ic = m.logoSrc ? `<span class="db-ic"><img src="${escapeFn(m.logoSrc)}" alt=""></span>` : '';
          return `<div class="dex-bk-opt">${ic}<span class="dex-bk-name">${escapeFn(m.label)}</span><span class="db-cnt">${m.got}/${m.total}</span></div>`;
        };
        dexBankTs = new window.TomSelect(sel, {
          dropdownParent: 'body',
          dropdownClass: 'ts-dropdown dex-bk-drop',
          controlInput: null,
          maxOptions: 30,
          render: { option: renderBk, item: renderBk },
          onChange: (val) => {
            if (val && val !== dexBank) {
              dexBank = val;
              renderDex();
            }
          },
        });
      } else if (sel) {
        sel.addEventListener('change', () => {
          dexBank = sel.value || 'ALL';
          renderDex();
        });
      }
    }

    const scopeCards = dexBank === 'ALL' ? CARDS : CARDS.filter((c) => c.issuer === dexBank);
    const scopeSeen = scopeCards.filter((c) => seen.has(c.id)).length;
    const bankPrefix = dexBank === 'ALL' ? '' : `${dexBank === 'Other' ? t('dexOtherBank') : dexBank} · `;
    $('dexCount').textContent = `${bankPrefix}${scopeSeen} / ${scopeCards.length}`;
    $('dexBars').innerHTML = TIERS.map((k) => {
      const all = scopeCards.filter((c) => c.rep === k).length;
      const got = scopeCards.filter((c) => c.rep === k && seen.has(c.id)).length;
      return `<div class="db db-${k}" style="--bc:${TIER_GLOW[k]}"><small><span>${k}</span><b>${got}/${all}</b></small><div><i style="width:${all ? (got / all) * 100 : 0}%"></i></div></div>`;
    }).join('');
    const list = scopeCards.filter((c) => {
      if (dexTier !== 'ALL' && c.rep !== dexTier) return false;
      if (dexOwn === 'seen' && !seen.has(c.id)) return false;
      if (dexOwn === 'owned' && !owned.has(c.id)) return false;
      return true;
    });
    $('dexGrid').innerHTML = list.map((c) => {
      const s = seen.has(c.id);
      return `<div class="dx ${s ? '' : 'locked'}" ${s ? `data-card="${esc(c.id)}" role="button" tabindex="0"` : ''} style="--tc:${TIER_GLOW[c.rep]}">
        <div class="dx-art">${s ? `<img src="${esc(c.img)}" alt="" loading="lazy" decoding="async">` : ''}${owned.has(c.id) ? '<span class="dx-own">✓</span>' : ''}</div>
        <div class="dx-meta">${s ? `<span class="tier tier-${c.rep}">${c.rep}</span>` : ''}<span>${s ? esc(c.name) : '???'}</span></div>
      </div>`;
    }).join('') || `<p class="empty-line">${esc(t('emptyLine'))}</p>`;
  }

  /* ---------------- Zero-Server Card Referral System ---------------- */
  const CARD_INDEX = Object.fromEntries(CARDS.map((c, idx) => [c.id, idx]));

  function refChecksum(prefix, idxStr, nonce) {
    const s = `${prefix}:${idxStr}:${nonce}:USCCG2026`;
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ((h >>> 0) % 46656).toString(36).toUpperCase().padStart(3, '0');
  }
  function encodeReferCode(cardId) {
    const idx = CARD_INDEX[cardId];
    if (idx === undefined) return null;
    const idxStr = idx.toString(36).toUpperCase().padStart(2, '0');
    const nonce = Math.floor(Math.random() * 1679616).toString(36).toUpperCase().padStart(4, '0');
    return `REF-${idxStr}-${nonce}-${refChecksum('REF', idxStr, nonce)}`;
  }
  function getMyReferCode(cardId, deferSave = false) {
    if (!mem.myReferCodes || typeof mem.myReferCodes !== 'object') mem.myReferCodes = {};
    let code = mem.myReferCodes[cardId];
    if (!code || !decodeReferCode(code)) {
      code = encodeReferCode(cardId);
      if (code) {
        mem.myReferCodes[cardId] = code;
        if (!deferSave) save();
      }
    }
    return code;
  }
  function decodeReferCode(raw) {
    const m = String(raw || '').toUpperCase().match(/\bREF-([0-9A-Z]{2,3})-([0-9A-Z]{4})-([0-9A-Z]{3})\b/);
    if (!m) return null;
    const [, idxStr, nonce, chk] = m;
    if (refChecksum('REF', idxStr, nonce) !== chk) return null;
    const card = CARDS[parseInt(idxStr, 36)];
    return card ? { code: m[0], cardId: card.id, card, nonce } : null;
  }
  function encodeAckCode(cardId, nonce) {
    const idx = CARD_INDEX[cardId];
    if (idx === undefined) return null;
    const idxStr = idx.toString(36).toUpperCase().padStart(2, '0');
    const n = String(nonce || '0000').toUpperCase().slice(0, 4).padStart(4, '0');
    return `ACK-${idxStr}-${n}-${refChecksum('ACK', idxStr, n)}`;
  }
  function decodeAckCode(raw) {
    const m = String(raw || '').toUpperCase().match(/\bACK-([0-9A-Z]{2,3})-([0-9A-Z]{4})-([0-9A-Z]{3})\b/);
    if (!m) return null;
    const [, idxStr, nonce, chk] = m;
    if (refChecksum('ACK', idxStr, nonce) !== chk) return null;
    const card = CARDS[parseInt(idxStr, 36)];
    return card ? { code: m[0], cardId: card.id, card, nonce } : null;
  }
  function makeReferUrl(code) { return `${location.origin}${location.pathname}?ref=${encodeURIComponent(code)}#draw`; }

  function copyText(text, okMsg) {
    const msg = okMsg || t('tCopied');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(msg)).catch(() => fallbackCopy(text, msg));
    } else fallbackCopy(text, msg);
  }
  function fallbackCopy(text, msg) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(msg); } catch (_) { toast(text); }
    ta.remove();
  }

  function ensureReferMonth() {
    const ym = curMonth();
    if (mem.referMonth !== ym) {
      mem.referMonth = ym;
      mem.referMonthCount = 0;
    }
  }

  async function notifyReferApprovalIfNeeded(o) {
    if (mem.adminMode) return;
    if (!o || !o.referMeta || !o.referMeta.code || !ONLINE) return;
    try {
      const res = await ONLINE.approveRefer(o.referMeta.code, mem.saveId);
      if (res && res.ok && res.notified) {
        o.referMeta.autoPaid = true;
      }
    } catch (_) {}
  }

  /* ---------------- Friend Invite Program (10-Pull Starter -> 5 Legend Envelopes on Non-Refer UR!) ---------------- */
  const INV_ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const INV_RE = /^INV-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;

  function generateInviteCode() {
    const seg = () => Array.from({ length: 4 }, () => INV_ALPHA[Math.floor(Math.random() * INV_ALPHA.length)]).join('');
    return `INV-${seg()}-${seg()}`;
  }

  function getMyInviteCode() {
    if (!mem.myInviteCode || !INV_RE.test(mem.myInviteCode)) {
      mem.myInviteCode = generateInviteCode();
      save();
    }
    return mem.myInviteCode;
  }

  function makeInviteUrl(code) {
    const base = location.origin && location.origin !== 'null'
      ? `${location.origin}${location.pathname}`
      : 'https://usccgbank.skytrace.uk/';
    return `${base}?inv=${encodeURIComponent(code)}`;
  }

  function extractInviteCode(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    try {
      if (/^https?:\/\//i.test(s) || s.includes('inv=')) {
        const u = new URL(s.startsWith('http') ? s : `https://x.local/${s.replace(/^\?/, '?')}`);
        const v = String(u.searchParams.get('inv') || '').trim().toUpperCase();
        if (INV_RE.test(v)) return v;
      }
    } catch (_) {}
    const up = s.toUpperCase();
    const m = up.match(/INV-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}/);
    return m ? m[0] : null;
  }

  function findNonReferUrCard() {
    const hit = (mem.accounts || []).find((a) => a && !a.fromRefer && BY_ID[a.cardId]?.rep === 'UR');
    return hit ? hit.cardId : null;
  }

  async function ensureInviteRegistered() {
    if (!ONLINE || sessionLocked || getOfflineSeal()) return;
    const code = getMyInviteCode();
    try {
      const res = await ONLINE.registerInvite(code, mem.saveId);
      if (res && res.ok) {
        if (res.code && res.code !== mem.myInviteCode) {
          mem.myInviteCode = res.code;
        }
        if (res.stats) mem.inviteStats = res.stats;
        save();
        if (route === 'market' && mtab === 'refer') renderMarket();
      }
    } catch (_) {}
  }

  async function maybeActivateInviteReward(preferredCardId) {
    if (mem.adminMode) return false;
    if (!mem.invitedByCode || mem.inviteUrActivated) return false;
    const urId = preferredCardId || findNonReferUrCard();
    if (!urId) return false;
    if (ONLINE && ONLINE.isOnline()) {
      try {
        const res = await ONLINE.activateInvite(mem.saveId, urId);
        if (res && !res.offline && res.ok && res.activated) {
          mem.inviteUrActivated = true;
          save();
          addLog('market', `🌈 Invite UR Milestone Activated (${BY_ID[urId]?.name || urId})`);
          setTimeout(() => toast(t('invUrActivated')), ms(900));
          return true;
        }
      } catch (_) {}
      return false;
    }
    // Offline fallback (localhost testing)
    mem.inviteUrActivated = true;
    save();
    addLog('market', `🌈 Invite UR Milestone Activated (${BY_ID[urId]?.name || urId})`);
    return true;
  }

  async function redeemInviteCode(invCode, fromUrl) {
    const fb = $('referFeedback');
    const setFb = (msg, cls) => {
      if (fb) { fb.textContent = msg; fb.className = `refer-hint ${cls || ''}`.trim(); }
      toast(msg);
    };
    const code = String(invCode || '').trim().toUpperCase();
    if (!INV_RE.test(code)) { setFb(t('invErrNotFound'), 'err'); return false; }
    if (code === mem.myInviteCode) { setFb(t('invErrSelf'), 'err'); return false; }
    if (mem.invitedByCode) { setFb(t('invErrClaimed'), 'err'); return false; }

    if (ONLINE) {
      const res = await ONLINE.redeemInvite(code, mem.saveId);
      if (!res.offline && !res.ok) {
        if (res.status === 'cloned' || res.status === 'desynced' || res.status === 'transferred') {
          lockSession(res.status);
          return false;
        }
        if (res.status === 'self_invite') { setFb(t('invErrSelf'), 'err'); return false; }
        if (res.status === 'already_claimed') { setFb(t('invErrClaimed'), 'err'); return false; }
        if (res.status === 'rate_limited') { setFb(t('invErrRate'), 'err'); return false; }
        setFb(t('invErrNotFound'), 'err');
        return false;
      }
    }

    // Grant 10 Standard envelopes directly (bypasses 30-cap so welcome 10-pull is guaranteed!)
    mem.invitedByCode = code;
    mem.envelopes.standard = (mem.envelopes.standard || 0) + 10;
    addLog('mail', `🎁 Friend Invite Redeemed (${code}) · +10 Standard Envelopes`);
    selType = 'standard';
    pullQty = 10;
    save();
    renderTop();
    if (route === 'home') renderHome();
    if (route === 'draw' && phase === 'idle') { renderTypeBar(); showEnvelope('preq'); }
    if (route === 'market') renderMarket();

    // If invitee already owns a non-refer UR card, immediately activate inviter's 5 Legend reward!
    const alreadyUr = findNonReferUrCard();
    if (alreadyUr) {
      await maybeActivateInviteReward(alreadyUr);
      setFb(t('invOkRedeemActivated'), 'ok');
    } else {
      setFb(t('invOkRedeem'), 'ok');
    }
    if (animSpeed !== 'none') FX.launchConfetti('SSR');
    if (fromUrl) { try { history.replaceState(null, '', `${location.pathname}#draw`); } catch (_) {} }
    return true;
  }

  /* ---------------- Reward / Promo Codes (WELCOME, LEELE, CHEATING, ADMINXMAS) ---------------- */
  const PROMO_CODES = new Set(['WELCOME', 'LEELE', 'CHEATING', 'ADMINXMAS']);

  function showAdminConfirmModal(feedbackEl) {
    const dlg = $('eventDialog');
    if (!dlg) return;
    if (dlg.open) dlg.close();
    setEventDismissible(true);
    $('eventDialogBody').innerHTML = `
      <div class="ev-box">
        <p class="eyebrow" style="color:var(--red)">${esc(t('admWarnEyebrow'))}</p>
        <h2 id="evTitle">${esc(t('admWarnTitle'))}</h2>
        <p>${esc(t('admWarnLead'))}</p>
        <div class="ev-admin-warn">${t('admWarnBody')}</div>
        <div class="ev-actions">
          <button type="button" class="btn-ghost" data-adm-cancel autofocus>${esc(t('admWarnCancel'))}</button>
          <button type="button" class="btn-admin-danger" data-adm-confirm>${esc(t('admWarnConfirm'))}</button>
        </div>
      </div>`;
    $('eventDialogBody').querySelector('[data-adm-cancel]')?.addEventListener('click', () => {
      dlg.close();
      if (!$('dataDialog')?.open) openDataDialog();
      setTimeout(() => {
        const sec = $('xferExportSec');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    });
    $('eventDialogBody').querySelector('[data-adm-confirm]')?.addEventListener('click', () => {
      dlg.close();
      mem.adminMode = true;
      mem.adminCfg = { ...defaultAdminCfg(), ...(mem.adminCfg || {}) };
      mem.redeemedPromos = Array.isArray(mem.redeemedPromos) ? mem.redeemedPromos : [];
      if (!mem.redeemedPromos.includes('ADMINXMAS')) mem.redeemedPromos.push('ADMINXMAS');
      addLog('system', '🎄 ADMINXMAS Sandbox Mode Permanently Enabled');
      save();
      if (feedbackEl) {
        feedbackEl.textContent = t('admActivatedToast');
        feedbackEl.className = 'refer-hint ok';
      }
      toast(t('admActivatedToast'));
      if (animSpeed !== 'none') FX.launchConfetti('UR');
      refreshAllUI();
      if ($('dataDialog')?.open) {
        renderDataDialog();
        $('dataDialog').scrollTop = 0;
      } else {
        openDataDialog();
      }
    });
    dlg.showModal();
  }

  async function redeemPromoCode(rawInput, feedbackEl, strictUnknown = false) {
    const code = String(rawInput || '').trim().toUpperCase();
    const setFb = (msg, cls) => {
      if (feedbackEl) { feedbackEl.textContent = msg; feedbackEl.className = `refer-hint ${cls || ''}`.trim(); }
      toast(msg);
    };
    if (!code) {
      if (strictUnknown) setFb(t('promoErrEmpty'), 'err');
      return { handled: false, ok: false };
    }
    if (!PROMO_CODES.has(code)) {
      // Allow typing unlocked server-gated milestone codes directly into Settings / Refer input!
      if (/^[A-Z0-9]{4,24}$/.test(code) && ONLINE && ONLINE.isOnline()) {
        const msRes = await claimMilestoneCode(code, feedbackEl, null);
        if (msRes.handled) return msRes;
      }
      if (strictUnknown) setFb(t('promoErrUnknown'), 'err');
      return { handled: false, ok: false };
    }

    mem.redeemedPromos = Array.isArray(mem.redeemedPromos) ? mem.redeemedPromos : [];

    if (code === 'ADMINXMAS') {
      if (mem.adminMode) {
        setFb(t('promoAlreadyAdmin'), 'ok');
        return { handled: true, ok: true };
      }
      showAdminConfirmModal(feedbackEl);
      return { handled: true, ok: true, pendingConfirm: true };
    }

    if (mem.redeemedPromos.includes(code)) {
      setFb(t('promoErrDup', { code }), 'err');
      return { handled: true, ok: false };
    }

    mem.redeemedPromos.push(code);
    let okMsg = '';
    if (code === 'WELCOME') {
      mem.points += 10000;
      mem.envelopes.legend = (mem.envelopes.legend || 0) + 1;
      addLog('mail', '🎁 Promo Redeemed: WELCOME (+◆10,000, +1 Legend)', { dPts: 10000 });
      save();
      okMsg = t('promoOkWelcome');
      SFX.coin();
      if (animSpeed !== 'none') FX.launchConfetti('SSR');
    } else if (code === 'LEELE') {
      mem.envelopes.legend = (mem.envelopes.legend || 0) + 5;
      addLog('mail', '🌈 Promo Redeemed: LEELE (+5 Legend)');
      save();
      okMsg = t('promoOkLeele');
      SFX.claim();
      if (animSpeed !== 'none') FX.launchConfetti('UR');
    } else if (code === 'CHEATING') {
      mem.cheatLuckLeft = 50;
      mem.cheatDebtLeft = 300;
      addLog('event', '😈 Promo Redeemed: CHEATING');
      save();
      okMsg = t('promoOkCheating');
      SFX.claim();
      if (animSpeed !== 'none') FX.launchConfetti('SR');
    }

    renderTop();
    if (route === 'home') renderHome();
    if (route === 'draw' && phase === 'idle') { renderTypeBar(); showEnvelope('preq'); }
    if (route === 'market') renderMarket();
    if ($('dataDialog')?.open) {
      renderDataDialog();
      const freshFb = $('promoFeedback');
      if (freshFb && okMsg) { freshFb.textContent = okMsg; freshFb.className = 'refer-hint ok'; }
    }
    if (feedbackEl && feedbackEl.isConnected && okMsg) {
      feedbackEl.textContent = okMsg;
      feedbackEl.className = 'refer-hint ok';
    }
    if (okMsg) toast(okMsg);
    checkTrophies();
    return { handled: true, ok: true };
  }

  async function redeemReferInput(rawInput, fromUrl) {
    ensureReferMonth();
    const text = String(rawInput || '').trim();
    const fb = $('referFeedback');
    const setFb = (msg, cls) => {
      if (fb) { fb.textContent = msg; fb.className = `refer-hint ${cls || ''}`.trim(); }
      toast(msg);
    };
    if (!text) { setFb(t('refErrEmpty'), 'err'); return false; }

    // Check Reward / Promo Codes FIRST (WELCOME / LEELE / CHEATING / ADMINXMAS / unlocked milestone codes)
    const promo = await redeemPromoCode(text, fb, false);
    if (promo.handled) return promo.ok;

    // Check Friend Invite code (INV-XXXX-XXXX) FIRST — no monthly cap applies!
    const invCode = extractInviteCode(text);
    if (invCode) {
      return redeemInviteCode(invCode, fromUrl);
    }

    if ((mem.referMonthCount || 0) >= REFER_MONTH_CAP) { setFb(t('refErrCap'), 'err'); return false; }

    const ack = decodeAckCode(text);
    if (ack) {
      if (mem.redeemedAcks.includes(ack.code)) { setFb(t('refErrAckDup'), 'err'); return false; }
      const pts = REFER_BONUS[ack.card.rep] || 400;
      mem.redeemedAcks.push(ack.code);
      mem.referMonthCount = (mem.referMonthCount || 0) + 1;
      mem.points += pts;
      mem.stats.refersUsed = (mem.stats.refersUsed || 0) + 1;
      addLog('market', `ACK Redeemed · ${ack.card.name}`, { dPts: pts });
      save(); renderTop();
      setFb(t('refOkAck', { name: ack.card.name, pts: fmt(pts) }), 'ok');
      if (route === 'market') renderMarket();
      checkTrophies();
      return true;
    }

    const ref = decodeReferCode(text);
    if (ref) {
      if (mem.redeemedRefs.includes(ref.code)) { setFb(t('refErrRefDup'), 'err'); return false; }
      if (ONLINE) {
        const res = await ONLINE.redeemRefer(ref.code, ref.cardId, mem.saveId);
        if (!res.offline && !res.ok) {
          if (res.status === 'cloned' || res.status === 'desynced' || res.status === 'transferred') {
            lockSession(res.status);
            return false;
          }
          if (res.status === 'self_refer') { setFb(t('refErrSelf'), 'err'); return false; }
          if (res.status === 'already_redeemed') { setFb(t('refErrUsedOnline'), 'err'); return false; }
          if (res.status === 'rate_limited') { setFb(t('refErrCap'), 'err'); return false; }
          setFb(t('refErrBad'), 'err');
          return false;
        }
      }
      mem.redeemedRefs.push(ref.code);
      mem.referMonthCount = (mem.referMonthCount || 0) + 1;
      mem.referInbox.push({ code: ref.code, cardId: ref.cardId, nonce: ref.nonce });
      mem.stats.refersUsed = (mem.stats.refersUsed || 0) + 1;
      addLog('mail', `REF Redeemed · ${ref.card.name}`);
      selType = 'refer';
      save(); renderTop();
      if (route === 'home') renderHome();
      if (route === 'draw' && phase === 'idle') { renderTypeBar(); showEnvelope('preq'); }
      if (route === 'market') renderMarket();
      setFb(t('refOkRef', { name: ref.card.name }), 'ok');
      if (fromUrl) { try { history.replaceState(null, '', `${location.pathname}#draw`); } catch (_) {} }
      checkTrophies();
      return true;
    }

    setFb(t('refErrBad'), 'err');
    return false;
  }

  function getBestCardRecord(cardId, preferredUid) {
    const all = mem.accounts.filter((a) => a.cardId === cardId);
    if (!all.length) return { best: null, count: 0 };
    if (preferredUid) {
      const exact = all.find((a) => a.uid === preferredUid);
      if (exact) return { best: exact, count: all.length };
    }
    const sorted = all.slice().sort((a, b) => {
      const rt = (TIER_RANK[b.bonusTier] || 0) - (TIER_RANK[a.bonusTier] || 0);
      if (rt !== 0) return rt;
      const rv = (b.bonusVal || 0) - (a.bonusVal || 0);
      if (rv !== 0) return rv;
      return String(b.openDate || '').localeCompare(String(a.openDate || ''));
    });
    return { best: sorted[0], count: all.length };
  }

  async function shareCardRecord(cardId, preferredUid, triggerBtn) {
    const card = BY_ID[cardId];
    if (!card) return;
    const { best } = getBestCardRecord(cardId, preferredUid);
    if (!best) return;
    if (triggerBtn) triggerBtn.classList.add('is-loading');
    try {
      if ($('cardDialog')?.open) $('cardDialog').close();

      const tier = best.bonusTier || 'R';
      const grade = calcAppGrade(card.rep, tier);
      const ficoScore = creditReport().score;
      const bonus = {
        hero: best.bonusHero || fmtOffer(card.currentOffer),
        sub: best.bonusSub || (best.bonusVal > 0 ? `Est. $${fmt(best.bonusVal)}` : ''),
        perkLabel: best.bonusPerk || (best.firstYearWaived ? t('perkWaiveAf', { af: fmt(card.af) }) : ''),
        val: best.bonusVal || 0,
      };
      const dataUrl = await FX.renderApprovalPNG({
        card,
        tier,
        bonus,
        grade,
        creditLimit: best.creditLimit || 0,
        appDate: best.openDate || (mem.simDate || '2025-01-01'),
        refId: `REF #${String(best.uid || '').slice(-6).toUpperCase() || 'USCCG'}`,
        ficoScore,
        lang: I18N.getLang(),
      });
      const shareText = t('shareTextTpl', {
        grade: `${grade.icon} ${grade.title}`,
        date: best.openDate || '',
        name: card.name,
        rep: card.rep,
        tier,
        hero: bonus.hero,
        perk: bonus.perkLabel ? ` (${bonus.perkLabel})` : '',
        limit: best.creditLimit ? `$${fmt(best.creditLimit)}` : t('ledgerNoLimit'),
        fico: ficoScore,
      });

      const dlg = $('eventDialog');
      if (!dlg) return;
      setEventDismissible(true);
      $('eventDialogBody').innerHTML = `
      <div class="ev-box share-box">
        <p class="eyebrow">${esc(t('shareEyebrow'))}</p>
        <h2 id="evTitle">${esc(t('shareTitle'))}</h2>
        <img class="share-poster-img" src="${dataUrl}" alt="${esc(card.name)}">
        <div class="ev-actions">
          <button type="button" class="btn" data-share-dl>${esc(t('btnDownloadPng'))}</button>
          <button type="button" class="btn-ghost" data-share-txt>${esc(t('btnCopyShareText'))}</button>
          <button type="button" class="btn-ghost" data-share-close>${esc(t('btnBack'))}</button>
        </div>
      </div>`;
    $('eventDialogBody').querySelector('[data-share-dl]')?.addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `usccg-bank-${card.id}-${tier}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(t('tShareSaved'));
    });
    $('eventDialogBody').querySelector('[data-share-txt]')?.addEventListener('click', () => {
      copyText(shareText, t('tShareCopied'));
    });
      $('eventDialogBody').querySelector('[data-share-close]')?.addEventListener('click', () => closeSheet(dlg));
      dlg.showModal();
    } finally {
      if (triggerBtn) triggerBtn.classList.remove('is-loading');
    }
  }

  function openCard(id) {
    const c = BY_ID[id];
    if (!c) return;
    activeHeldUid = null;
    const owned = openAccounts().filter((a) => a.cardId === id);
    const { best: bestRec, count: recCount } = getBestCardRecord(id);
    const refCode = owned.length ? getMyReferCode(c.id) : null;
    const refUrl = refCode ? makeReferUrl(refCode) : null;
    const noteStr = I18N.cardTag(c);
    const recHtml = bestRec ? `
      <div class="cd-rec b-${esc(bestRec.bonusTier || 'R')}">
        <div class="cd-rec-head">
          <span>${esc(recCount > 1 ? t('dexRecCount', { n: recCount }) : t('dexRecTitle'))}</span>
          <span class="tier tier-${esc(bestRec.bonusTier || 'R')}">${esc(bonusLabel(bestRec.bonusTier || 'R'))}</span>
        </div>
        ${appGradeBadgeHtml(c.rep, bestRec.bonusTier || 'R', true)}
        <div class="cd-rec-hero">${esc(bestRec.bonusHero || fmtOffer(c.currentOffer))}</div>
        ${bestRec.bonusPerk ? `<div class="cd-rec-perk">✨ ${esc(bestRec.bonusPerk)}</div>` : ''}
        <div class="cd-rec-meta">
          <span>${esc(bestRec.openDate)}</span>
          <span>${bestRec.creditLimit ? '$' + fmt(bestRec.creditLimit) : esc(t('ledgerNoLimit'))}</span>
          <span class="${bestRec.closedDate ? 'muted' : 'ok'}">${esc(t(bestRec.closedDate ? 'dexRecClosed' : 'dexRecHeld'))}</span>
        </div>
        <button type="button" class="btn cd-share-btn" data-share-card="${esc(c.id)}" data-share-uid="${esc(bestRec.uid)}">${esc(t('btnShareRec'))}</button>
      </div>` : '';
    $('cardDialogBody').innerHTML = `
      <div class="cd">
        ${build3dCardHtml(c, bestRec ? { kind: 'held', account: bestRec } : { kind: 'dex' }, { urGlow: c.rep === 'UR' })}
        <div class="tier-row">${issuerBadge(c.issuer, 'xs')}<span class="tier tier-${c.rep}">${c.rep}</span>${statusTag(c)}</div>
        <h2 class="lt-name" id="cdTitle">${esc(c.name)}</h2>
        ${noteStr ? `<p class="forum-note">${esc(noteStr)}</p>` : ''}
        <div class="figs">
          <div><small>${esc(t('figAf'))}</small><b>${c.af ? '$' + c.af : '$0'}</b></div>
          <div><small>${esc(t('figCur'))}</small><b>${esc(fmtOffer(c.currentOffer))}</b></div>
          <div><small>${esc(t('figAth'))}</small><b>${esc(fmtOffer(c.athOffer))}</b></div>
        </div>
        ${recHtml}
        <div class="cd-act-row">
          <a class="btn-ghost" style="height:44px;padding:0 18px;font-size:13.5px" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(t('usccgDetailsLink'))}</a>
          ${owned.some((a) => a.needsUse && c.af === 0) ? `<button type="button" class="btn-gold" style="height:44px;padding:0 18px;font-size:13.5px" data-swipe-card="${esc(owned.find((a) => a.needsUse).uid)}">${esc(t('sockSwipeBtnCard'))}</button>` : ''}
        </div>
        ${owned.length ? `
          <div class="cd-refer-row">
            <button type="button" class="btn-ghost" style="height:38px;padding:0 16px;font-size:12.5px" data-copy="${esc(refUrl)}" data-ref-code="${esc(refCode)}" data-ref-card="${esc(c.id)}" data-ref-pts="${REFER_BONUS[c.rep] || 400}">${esc(t('copyRefLink'))}</button>
            <button type="button" class="btn-ghost" style="height:38px;padding:0 16px;font-size:12.5px" data-copy="${esc(refCode)}" data-ref-code="${esc(refCode)}" data-ref-card="${esc(c.id)}" data-ref-pts="${REFER_BONUS[c.rep] || 400}">${esc(t('copyRefCode', { code: refCode }))}</button>
          </div>` : ''}
      </div>`;
    bindCard3D($('cardDialogBody'));
    if (!$('cardDialog').open) $('cardDialog').showModal();
  }

  /* ---------------- TROPHY ---------------- */
  let trophyFilter = 'all';
  function renderTrophies() {
    if ($('trophyCount')) $('trophyCount').textContent = `${mem.trophies.length}/${TROPHIES.length}`;
    if (route === 'dex' && dexTab === 'trophies' && $('dexCount')) {
      $('dexCount').textContent = `${mem.trophies.length} / ${TROPHIES.length}`;
    }
    const sorted = [...TROPHIES]
      .filter((tr) => {
        const done = mem.trophies.includes(tr.id);
        if (trophyFilter === 'done') return done;
        if (trophyFilter === 'todo') return !done;
        return true;
      })
      .sort((a, b) => Number(mem.trophies.includes(b.id)) - Number(mem.trophies.includes(a.id)));
    $('trophyGrid').innerHTML = sorted.map((tr) => {
      const done = mem.trophies.includes(tr.id);
      const tx = I18N.trophyText(tr);
      const [c, n] = tr.prog();
      const pct = Math.min(100, (c / n) * 100);
      const shown = (tr.id === 'bonus10k' || tr.id === 'highaf')
        ? `$${fmt(Math.min(c, n))} / $${fmt(n)}`
        : tr.id.startsWith('score')
          ? (tr.id === 'score800' ? t('trophyMaxScore', { s: c }) : '')
          : `${Math.min(c, n)} / ${n}`;
      return `<div class="tr ${done ? 'done' : ''}">
        <div class="tr-icon">${tr.icon}</div>
        <div class="tr-body">
          <div class="tr-name">${esc(tx.name)}</div>
          <div class="tr-desc">${esc(tx.desc)}</div>
          <div class="tr-bar"><i style="width:${done ? 100 : pct}%"></i></div>
          <div class="tr-foot"><span>${esc(done ? t('trophyUnlocked') : shown)}</span><span>+◆${fmt(tr.reward)}</span></div>
        </div>
      </div>`;
    }).join('') || `<p class="empty-line">${esc(t('trophyEmpty'))}</p>`;
  }

  /* ---------------- MARKET ---------------- */
  let mtab = 'buy';
  function renderMarket() {
    $('marketBuy').hidden = mtab !== 'buy';
    $('marketSvc').hidden = mtab !== 'svc';
    $('marketRefer').hidden = mtab !== 'refer';
    $('marketSell').hidden = mtab !== 'sell';
    document.querySelectorAll('[data-mtab]').forEach((b) => {
      const on = b.dataset.mtab === mtab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });

    const open = openAccounts().slice().reverse();
    const dueCnt = open.filter((a) => a.needsUse && (BY_ID[a.cardId]?.af || 0) === 0).length;
    if ($('mSellBadge')) {
      $('mSellBadge').hidden = !dueCnt;
      $('mSellBadge').textContent = String(dueCnt);
    }

    if (mtab === 'buy') {
      $('shopEnvelopes').innerHTML = SHOP_ORDER.map((k) => {
        const T = ENV_TYPES[k];
        const tenPrice = Math.round(T.price * 9);
        return `<div class="shop">
          <div class="shop-vis"><div class="mini-env ${T.theme}"></div><span class="shop-qty">${esc(t('shopQty', { n: T.count }))}</span></div>
          <div class="shop-name">${esc(envName(k))}<small>${esc(t('shopOwned', { n: envCount(k) }))}</small></div>
          <p class="shop-desc">${esc(envDesc(k))}</p>
          <div class="shop-buy-row ${T.allowTen ? '' : 'single'}">
            <button type="button" class="buy-btn ${!hasPoints(T.price) ? 'poor' : ''}" data-buy="${k}" data-bqty="1">×1 ◆${fmt(T.price)}</button>
            ${T.allowTen ? `<button type="button" class="buy-btn ten ${!hasPoints(tenPrice) ? 'poor' : ''}" data-buy="${k}" data-bqty="10">×10 ◆${fmt(tenPrice)}</button>` : ''}
          </div>
        </div>`;
      }).join('');
      return;
    }

    if (mtab === 'svc') {
      const rep = creditReport();
      const jump524 = getChase524JumpInfo(rep.ref);
      $('shopItems').innerHTML = Object.entries(ITEMS).map(([k, it]) => {
        const extra = k === 'payoff' ? `<small>${esc(t('svcUtil', { p: Math.round(rep.util * 100) }))}</small>`
          : k === 'reconBoost' && mem.items.reconBoost ? `<small>${esc(t('shopOwned', { n: mem.items.reconBoost }))}</small>`
          : k === 'timeMachine' ? `<small>${esc(rep.ref.slice(0, 7))}</small>` : '';
        const btnHtml = (k === 'timeMachine' && jump524)
          ? `<div class="shop-buy-stack">
               <button type="button" class="buy-btn ${!hasPoints(it.price) ? 'poor' : ''}" data-item="timeMachine">+6${esc(t('uMo'))} · ◆${fmt(it.price)}</button>
               <button type="button" class="buy-btn ten ${!hasPoints(jump524.price) ? 'poor' : ''}" data-item="timeMachine524" title="${esc(t('shopJump524Tip', { m: jump524.months, ym: jump524.targetYm }))}">${esc(t('shopJump524Btn', { m: jump524.months, pts: fmt(jump524.price) }))}</button>
             </div>`
          : `<button type="button" class="buy-btn ${!hasPoints(it.price) ? 'poor' : ''}" data-item="${k}">◆ ${fmt(it.price)}</button>`;
        return `<div class="shop">
          <div class="shop-vis"><span class="shop-medal" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="${it.svg}"/></svg></span></div>
          <div class="shop-name">${esc(t(`item_${k}_name`))}${extra}</div>
          <div class="shop-fx" title="${esc(t(`item_${k}_desc`))}">${t(`item_${k}_fx`).split('|').map((x, i) => `<span class="${i === 0 ? 'hl' : ''}">${esc(x)}</span>`).join('')}</div>
          ${btnHtml}
        </div>`;
      }).join('');
      return;
    }

    if (mtab === 'refer') {
      const invPanel = $('inviteHeroPanel');
      if (invPanel) {
        const invCode = getMyInviteCode();
        const invUrl = makeInviteUrl(invCode);
        const st = mem.inviteStats || { totalInvited: 0, totalActivated: 0, pendingActivation: 0, totalLegendPaid: 0 };
        const boundBanner = mem.invitedByCode
          ? `<div class="inv-bound ${mem.inviteUrActivated ? 'done' : ''}">${esc(t(mem.inviteUrActivated ? 'invBoundDone' : 'invBoundPending'))}</div>`
          : '';
        invPanel.innerHTML = `
          <div class="inv-hero-top">
            <div class="inv-hero-copy">
              <p class="eyebrow">${esc(t('invEyebrow'))}</p>
              <h3>${esc(t('invTitle'))}</h3>
              <p class="refer-desc">${t('invSub')}</p>
            </div>
            <div class="inv-hero-vis" aria-hidden="true">
              <div class="mini-env t-legend inv-me"></div>
              <span class="inv-badge-5">×5</span>
            </div>
          </div>
          <div class="inv-steps">
            <span>${esc(t('invStep1'))}</span>
            <span>${esc(t('invStep2'))}</span>
            <span>${esc(t('invStep3'))}</span>
          </div>
          <div class="inv-actions-row">
            <button type="button" class="btn-gold inv-copy-btn" data-copy="${esc(invUrl)}" data-inv-code="${esc(invCode)}">${esc(t('invBtnCopyLink'))}</button>
            <button type="button" class="btn-line inv-copy-btn" data-copy="${esc(invCode)}" data-inv-code="${esc(invCode)}">${esc(t('invBtnCopyCode', { code: invCode }))}</button>
            <span class="inv-stats">${esc(t('invStatsLine', { inv: st.totalInvited, act: st.totalActivated, leg: st.totalLegendPaid }))}${st.pendingActivation > 0 ? ` · <em>${esc(t('invPendingLine', { p: st.pendingActivation }))}</em>` : ''}</span>
          </div>
          ${boundBanner}`;
      }

      ensureReferMonth();
      if ($('referCapLine')) {
        $('referCapLine').textContent = t('refCapLine', { used: mem.referMonthCount || 0, max: REFER_MONTH_CAP });
      }
      const uniqHeld = [];
      const seenHeld = new Set();
      for (const a of open) {
        if (seenHeld.has(a.cardId)) continue;
        seenHeld.add(a.cardId);
        uniqHeld.push(a);
      }
      const rList = $('referMyList');
      if (rList) {
        const beforeCount = Object.keys(mem.myReferCodes || {}).length;
        rList.innerHTML = uniqHeld.length ? uniqHeld.map((a) => {
          const code = getMyReferCode(a.cardId, true);
          const url = makeReferUrl(code);
          const bonusPts = REFER_BONUS[a.rep] || 400;
          return `
            <div class="refer-card-row">
              <img src="${esc(a.img)}" alt="" loading="lazy" decoding="async">
              <div class="refer-card-info">
                <b>${esc(a.name)}</b>
                <span>${esc(t('refCardSub', { issuer: a.issuer, rep: a.rep, pts: fmt(bonusPts) }))}</span>
              </div>
              <div class="refer-gen-btns">
                <button type="button" class="refer-mini-btn" data-copy="${esc(url)}" data-ref-code="${esc(code)}" data-ref-card="${esc(a.cardId)}" data-ref-pts="${bonusPts}">${esc(t('btnCopyLink'))}</button>
                <button type="button" class="refer-mini-btn" data-copy="${esc(code)}" data-ref-code="${esc(code)}" data-ref-card="${esc(a.cardId)}" data-ref-pts="${bonusPts}">${esc(t('btnCopyCode'))}</button>
              </div>
            </div>`;
        }).join('') : `<p class="empty-line">${esc(t('refMineEmpty'))}</p>`;
        if (Object.keys(mem.myReferCodes || {}).length !== beforeCount) save();
      }
      return;
    }

    const refDate = mem.simDate || '2025-01-15';
    ensureMonthTrackers();
    const portInfo = calcPortfolioDividend(refDate);
    const closesLeft = Math.max(0, MONTHLY_CLOSE_CAP - (mem.closesThisMonth || 0));
    if ($('sellChips')) {
      const multStr = portInfo.synergyMult > 1 ? ` (×${portInfo.synergyMult})` : '';
      $('sellChips').innerHTML = `
        <span class="info-chip hl"><i class="ic-dot ok"></i><span>${esc(t('sellChipDiv', { pts: fmt(portInfo.total), mult: multStr }))}</span></span>
        <span class="info-chip"><i class="ic-dot ${closesLeft === 0 ? 'bad' : 'warn'}"></i><span>${esc(t('sellChipCap', { left: closesLeft, max: MONTHLY_CLOSE_CAP }))}</span></span>
        <span class="info-chip"><i class="ic-dot warn"></i><span>${esc(t('sellChip1'))}</span></span>
        <span class="info-chip"><i class="ic-dot bad"></i><span>${esc(t('sellChip2'))}</span></span>
        <span class="info-chip"><i class="ic-dot bad"></i><span>${esc(t('sellChipChurn'))}</span></span>`;
    }
    const sortedOpen = [...open].sort((a, b) => Number(Boolean(b.needsUse && (BY_ID[b.cardId]?.af || 0) === 0)) - Number(Boolean(a.needsUse && (BY_ID[a.cardId]?.af || 0) === 0)));
    $('sellList').innerHTML = sortedOpen.length ? sortedOpen.map((a) => {
      const card = BY_ID[a.cardId];
      const isZeroAf = Boolean(card && card.af === 0);
      const needsSwipe = Boolean(isZeroAf && a.needsUse);
      const strikes = Math.max(1, Math.min(20, Math.round(Number(a.missedUseReminders || 1))));
      const safeRep = TIER_GLOW[a.rep] ? a.rep : 'R';
      const isClaw = Math.max(0, R.diffDays(refDate, a.openDate)) < 365;
      const afLabel = card && card.af > 0 ? `$${card.af}` : '$0';
      const yld = calcCardMonthlyYield(a, refDate);
      const yieldTag = yld.paused
        ? `<span class="sell-yield paused">${esc(t('heldYieldPaused'))}</span>`
        : `<span class="sell-yield">${esc(t('heldMonthlyYield', { pts: fmt(yld.pts) }))}${yld.mult > 1 ? ` · ${yld.mult}×` : ''}</span>`;
      const needBadge = needsSwipe
        ? `<span class="sell-need ${strikes >= 4 ? 'danger' : ''}">${esc(strikes >= 5 ? t('sockNeedLast') : t('sockNeedStrike', { k: strikes }))}</span>`
        : '';
      return `
      <div class="sell ${needsSwipe ? 'needs-swipe' : ''}" data-held-open="${esc(a.uid)}" role="button" tabindex="0">
        <div class="sell-art-wrap" style="--tc:${TIER_GLOW[safeRep]}">
          <img src="${esc(a.img)}" alt="${esc(a.name)}" loading="lazy" decoding="async">
          <span class="tier tier-${esc(safeRep)} sm sell-tier-pin">${esc(safeRep)}</span>
        </div>
        <div class="sell-sub-pills">
          ${isClaw ? `<span class="sell-claw">${esc(t('sellClawTag'))}</span>` : ''}
          ${yieldTag}
        </div>
        <div class="sell-tile-body">
          <b class="sell-name" title="${esc(a.name)}">${esc(a.name)}</b>
          <div class="sell-meta">
            <span>${esc(a.openDate)}</span>
            <span>AF ${afLabel}</span>
            <span>${a.creditLimit ? '$' + fmt(a.creditLimit) : esc(t('ledgerNoLimit'))}</span>
          </div>
          ${needBadge ? `<div class="sell-tags">${needBadge}</div>` : ''}
        </div>
        ${needsSwipe ? `<button type="button" class="swipe-hot-btn sell-tile-swipe" data-swipe-card="${esc(a.uid)}">${esc(t('sockSwipeBtnCard'))}</button>` : ''}
      </div>`;
    }).join('') : `<p class="empty-line">${esc(t('sellEmpty'))}</p>`;
  }

  let activeHeldUid = null;
  function openHeldCardModal(uid) {
    const a = openAccounts().find((x) => x.uid === uid);
    if (!a) return;
    const c = BY_ID[a.cardId];
    if (!c) return;
    activeHeldUid = uid;
    const refDate = mem.simDate || '2025-01-15';
    ensureMonthTrackers();
    const isZeroAf = c.af === 0;
    const needsSwipe = Boolean(isZeroAf && a.needsUse);
    const strikes = a.missedUseReminders || 1;
    const isClaw = Math.max(0, R.diffDays(refDate, a.openDate)) < 365;
    const pcTargets = getPcTargets(a, refDate);
    const baseP = SELL_PRICE[a.rep] || 40;
    const actualP = isClaw ? Math.max(10, Math.round(baseP * 0.25)) : baseP;
    const yld = calcCardMonthlyYield(a, refDate);
    const isAnchor = isOldestPersonalAnchor(a, refDate);
    const sameBankClosed = recentClosedCount(refDate, a.issuer);
    const closesLeft = Math.max(0, MONTHLY_CLOSE_CAP - (mem.closesThisMonth || 0));
    const refCode = getMyReferCode(c.id);
    const refUrl = refCode ? makeReferUrl(refCode) : null;
    const noteStr = I18N.cardTag(c);
    const waivedBadge = (a.firstYearWaived && (a.annivPaid || 0) === 0 && c.af > 0)
      ? `<span class="sell-waive">${esc(t('waivedAfBadge'))}</span>` : '';
    const needBadge = needsSwipe
      ? `<span class="sell-need ${strikes >= 4 ? 'danger' : ''}">${esc(strikes >= 5 ? t('sockNeedLast') : t('sockNeedStrike', { k: strikes }))}</span>`
      : '';
    const limText = a.creditLimit ? '$' + fmt(a.creditLimit) : '$0';
    const closeWarns = [
      esc(t('heldCloseWarnBox', { lim: limText, pts: fmt(Math.round(yld.base * yld.mult)) })),
    ];
    if (isAnchor) closeWarns.push(esc(t('heldCloseAnchorWarn')));
    if (sameBankClosed >= 1) closeWarns.push(esc(t('heldCloseChurnWarn', { issuer: a.issuer })));

    $('cardDialogBody').innerHTML = `
      <div class="cd held-cd">
        ${build3dCardHtml(c, { kind: 'held', account: a }, { urGlow: c.rep === 'UR' })}
        <div class="tier-row">
          ${issuerBadge(c.issuer, 'xs')}
          <span class="tier tier-${c.rep}">${c.rep}</span>
          ${a.fromNll ? `<span class="tag-nll">🏄 NLL</span>` : ''}
          ${isClaw ? `<span class="sell-claw">${esc(t('sellClawTag'))}</span>` : `<span class="held-clean-pill">${esc(t('heldModalClean'))}</span>`}
          <span class="held-yield-pill ${yld.paused ? 'paused' : ''}">${yld.paused ? esc(t('heldYieldPaused')) : `${esc(t('heldMonthlyYield', { pts: fmt(yld.pts) }))} · ${esc(t('heldTenureMult', { m: yld.monthsHeld, x: yld.mult }))}`}</span>
          ${waivedBadge}
        </div>
        ${needBadge ? `<div style="margin-bottom:8px">${needBadge}</div>` : ''}
        <h2 class="lt-name" id="cdTitle">${esc(c.name)}</h2>
        ${noteStr ? `<p class="forum-note">${esc(noteStr)}</p>` : ''}
        <div class="figs">
          <div><small>${esc(t('figAf'))}</small><b>${c.af ? '$' + c.af : '$0'}</b></div>
          <div><small>${esc(t('ledgerLimit'))}</small><b>${a.creditLimit ? '$' + fmt(a.creditLimit) : esc(t('ledgerNoLimit'))}</b></div>
          <div><small>${esc(t('appDateLbl'))}</small><b>${esc(a.openDate)}</b></div>
        </div>
        <div class="cd-rec b-${esc(a.bonusTier || 'R')}">
          <div class="cd-rec-head">
            <span>${esc(t('dexRecTitle'))}</span>
            <span class="tier tier-${esc(a.bonusTier || 'R')}">${esc(bonusLabel(a.bonusTier || 'R'))}</span>
          </div>
          ${appGradeBadgeHtml(c.rep, a.bonusTier || 'R', true)}
          <div class="cd-rec-hero">${esc(a.bonusHero || fmtOffer(c.currentOffer))}</div>
          ${a.bonusPerk ? `<div class="cd-rec-perk">✨ ${esc(a.bonusPerk)}</div>` : ''}
          <button type="button" class="btn cd-share-btn" data-share-card="${esc(c.id)}" data-share-uid="${esc(a.uid)}">${esc(t('btnShareRec'))}</button>
        </div>
        <div class="held-close-warn">${closeWarns.map((w) => `<span>${w}</span>`).join('')}</div>
        <div class="cd-act-row">
          ${needsSwipe ? `<button type="button" class="btn-gold" style="height:42px;padding:0 18px;font-size:13.5px" data-swipe-card="${esc(a.uid)}">${esc(t('sockSwipeBtnCard'))}</button>` : ''}
          ${pcTargets.length ? `<button type="button" class="btn-ghost" style="height:42px;padding:0 18px;font-size:13.5px" data-pc="${esc(a.uid)}">${esc(t('pcBtn'))}</button>` : ''}
          <button type="button" class="btn-ghost held-close-btn" style="height:42px;padding:0 18px;font-size:13.5px" data-sell="${esc(a.uid)}" ${!isAdminOn('ignoreRules') && closesLeft === 0 ? 'disabled' : ''}>${esc(t('sellCloseBtn', { pts: fmt(actualP) }))}</button>
        </div>
        <div class="cd-refer-row">
          <a class="btn-ghost" style="height:36px;padding:0 14px;font-size:12px" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(t('usccgDetailsLink'))}</a>
          ${refCode ? `<button type="button" class="btn-ghost" style="height:36px;padding:0 14px;font-size:12px" data-copy="${esc(refUrl)}" data-ref-code="${esc(refCode)}" data-ref-card="${esc(c.id)}" data-ref-pts="${REFER_BONUS[c.rep] || 400}">${esc(t('copyRefLink'))}</button>` : ''}
        </div>
      </div>`;
    bindCard3D($('cardDialogBody'));
    if (!$('cardDialog').open) $('cardDialog').showModal();
  }

  function swipeZeroAfCard(uid, btn) {
    const acct = mem.accounts.find((x) => x.uid === uid && !x.closedDate);
    if (!acct) return;
    const wasDue = Boolean(acct.needsUse);
    acct.lastUsedDate = mem.simDate || '2025-01-01';
    acct.activeMonthsSinceUse = 0;
    acct.nextUseDueIn = 3 + Math.floor(Math.random() * 3);
    acct.needsUse = false;
    acct.missedUseReminders = 0;
    mem.stats.sockSwipes = (mem.stats.sockSwipes || 0) + 1;
    const perk = wasDue ? 40 : 0;
    if (perk > 0) mem.points += perk;
    addLog('credit', wasDue ? t('tSockUsedBonus', { name: acct.name }) : t('tSockUsed', { name: acct.name }), perk ? { dPts: perk } : undefined);
    save();
    if (perk > 0 && btn) flyTo(btn, $('ptsChip'), `+◆${perk}`);
    toast(wasDue ? t('tSockUsedBonus', { name: acct.name }) : t('tSockUsed', { name: acct.name }));
    renderTop();
    if (route === 'home') renderHome();
    if (route === 'market') renderMarket();
    if ($('cardDialog')?.open) {
      if (activeHeldUid === uid) openHeldCardModal(uid);
      else openCard(acct.cardId);
    }
    checkTrophies();
  }

  function openProductChangeDialog(uid) {
    const acct = mem.accounts.find((x) => x.uid === uid && !x.closedDate);
    if (!acct) return;
    const curCard = BY_ID[acct.cardId];
    const targets = getPcTargets(acct, mem.simDate || '2025-01-01');
    if (!curCard || !targets.length) return;
    if ($('cardDialog')?.open) $('cardDialog').close();
    const dlg = $('eventDialog');
    setEventDismissible(true);
    $('eventDialogBody').innerHTML = `
      <div class="ev-box pc-box">
        <p class="eyebrow">${esc(t('pcEyebrow'))}</p>
        <h2 id="evTitle">${esc(t('pcTitle', { name: acct.name }))}</h2>
        <p class="pc-desc">${t('pcDesc')}<br><small style="color:var(--ink-3)">${esc(t('pcCapNote'))}</small></p>
        <div class="pc-list">
          ${targets.map((tc) => {
            const isRitz = tc.id === 'chase-ritz-carlton';
            const isUpg = tc.af > curCard.af && (tc.issuer === 'AmEx' || tc.issuer === 'Chase');
            const isDown = tc.af === 0 && curCard.af >= 95;
            const tag = isRitz ? `<em class="pc-tag gold">${esc(t('pcRitzTag'))}</em>`
              : isUpg ? `<em class="pc-tag green">${esc(t('pcUpgTag'))}</em>`
              : isDown ? `<em class="pc-tag blue">${esc(t('pcDownTag'))}</em>` : '';
            return `
              <button type="button" class="pc-opt" data-pc-pick="${esc(tc.id)}">
                <img src="${esc(tc.img)}" alt="${esc(tc.name)}">
                <div class="pc-opt-info">
                  <b>${esc(tc.name)}</b>
                  <span><i class="tier tier-${tc.rep}">${tc.rep}</i> ${tc.af ? '$' + tc.af : '$0'} ${tag}</span>
                </div>
                <span class="pc-go">${esc(t('pcBtnDo'))} →</span>
              </button>`;
          }).join('')}
        </div>
        <div class="ev-actions"><button type="button" class="btn-ghost" data-pc-cancel>${esc(t('pcCancel'))}</button></div>
      </div>`;
    $('eventDialogBody').querySelector('[data-pc-cancel]')?.addEventListener('click', () => dlg.close());
    $('eventDialogBody').querySelectorAll('[data-pc-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        const target = BY_ID[b.dataset.pcPick];
        if (!target) return;
        const oldName = acct.name;
        const isUpgrade = target.af > curCard.af && (target.issuer === 'AmEx' || target.issuer === 'Chase');
        acct.cardId = target.id;
        acct.name = target.name;
        acct.img = target.img;
        acct.rep = target.rep;
        acct.isCharge = Boolean(target.isCharge);
        acct.needsUse = false;
        acct.missedUseReminders = 0;
        acct.activeMonthsSinceUse = 0;
        acct.lastUsedDate = mem.simDate || '2025-01-01';
        if (!mem.seen.includes(target.id)) mem.seen.push(target.id);
        if (!mem.everOwned.includes(target.id)) mem.everOwned.push(target.id);
        mem.stats.productChanges = (mem.stats.productChanges || 0) + 1;
        if (target.id === 'chase-ritz-carlton') mem.stats.ritzPc = (mem.stats.ritzPc || 0) + 1;

        let bonusPts = 0;
        if (isUpgrade && Math.random() < 0.35) {
          bonusPts = 600 + Math.floor(Math.random() * 7) * 100; // 600..1200
          mem.points += bonusPts;
        }
        const msg = bonusPts > 0
          ? t('tPcDoneBonus', { from: oldName, to: target.name, pts: fmt(bonusPts) })
          : t('tPcDone', { from: oldName, to: target.name });
        addLog('credit', `🔄 PC: ${oldName} → ${target.name}${bonusPts ? ` (+◆${fmt(bonusPts)})` : ''}`, bonusPts ? { dPts: bonusPts } : undefined);
        save();
        dlg.close();
        if (bonusPts > 0 && animSpeed !== 'none') FX.launchConfetti('SSR');
        toast(msg);
        renderTop();
        renderMarket();
        if (route === 'home') renderHome();
        checkTrophies();
      });
    });
    dlg.showModal();
  }

  function buyEnvelope(k, qty, btn) {
    const T = ENV_TYPES[k];
    if (!T || T.shopHidden) return;
    if (!isAdminOn('ignoreRules') && mem.creditBuilder?.active && (k === 'premium' || k === 'legend')) {
      toast(t('tBldShopLock'));
      return;
    }
    if (qty > 1 && !T.allowTen) { toast(t('tOnlySingleBuy', { name: envName(k) })); return; }
    if (!isAdminOn('noCooldown') && regularEnvelopeCount() + qty > MAILBOX_CAP) {
      toast(t('tCapFull', { cap: MAILBOX_CAP }));
      return;
    }
    const cost = qty === 10 ? Math.round(T.price * 9) : T.price;
    if (!hasPoints(cost)) { toast(t('tNoPts')); return; }
    spendPoints(cost);
    addEnvelopesWithCap(k, qty, null);
    addLog('market', `${envName(k)} ×${qty}`, { dPts: isAdminOn('infPoints') ? 0 : -cost });
    save();
    SFX.buy();
    flyTo(btn, $('envChip'), `${T.icon} +${qty}`);
    renderTop();
    renderMarket();
  }

  async function buyItem(k, btn) {
    if (busy) return;
    if (k === 'timeMachine524') {
      const repBefore = creditReport();
      const jump = getChase524JumpInfo(repBefore.ref);
      if (!jump) { toast(t('tAlreadyUnder524')); return; }
      if (!hasPoints(jump.price)) { toast(t('tNoPts')); return; }
      SFX.buy();
      spendPoints(jump.price);
      if ($('calendarDialog')?.open) $('calendarDialog').close();
      mem.restUntil = 0;
      mem.pendingMonthAdvance = false;
      const keepOpenPreq = Boolean(cur && cur.offers && cur.offers.some((o) => o.status === 'pending'));
      commitMonthAdvance(jump.months, { preserveMailClaims: true, skipped: true, fromTimeMachine: true, keepOpenPreq, fromJump524: true });
      return;
    }
    const it = ITEMS[k];
    if (!it) return;
    if (!hasPoints(it.price)) { toast(t('tNoPts')); return; }
    SFX.buy();
    const repBefore = creditReport();
    const before = repBefore.score;

    if (k === 'payoff') {
      if (repBefore.util <= 0.02) { toast(t('tPayoffMin')); return; }
      busy = true;
      try {
        spendPoints(it.price);
        const u0 = Math.round(repBefore.util * 100);
        if (repBefore.util >= 0.70) mem.stats.highUtilSaves = (mem.stats.highUtilSaves || 0) + 1;
        const dropPct = 5 + Math.floor(Math.random() * 11); // 5..15%
        mem.monthPayoffDrop = (mem.monthPayoffDrop || 0) + dropPct / 100;
        const afterRep = creditReport();
        const u1 = Math.round(afterRep.util * 100);
        addLog('credit', t('tPayoff', { d: dropPct, u: u1 }), { dPts: isAdminOn('infPoints') ? 0 : -it.price, dScore: afterRep.score - before });
        save();
        renderTop();
        renderMarket();
        await showPayoffRollModal(u0, dropPct, u1, before, afterRep.score);
        checkTrophies();
      } finally {
        busy = false;
      }
      return;
    } else if (k === 'cli') {
      const pool = openAccounts().filter((a) => !a.isCharge);
      spendPoints(it.price);
      let msg;
      if (pool.length) {
        const a = pool[Math.floor(Math.random() * pool.length)];
        const old = a.creditLimit;
        a.creditLimit = Math.round((old * 1.5) / 500) * 500;
        msg = t('tCliCard', { name: a.name, o: fmt(old), n: fmt(a.creditLimit) });
      } else {
        mem.baseLimitBoost = (mem.baseLimitBoost || 0) + 10000;
        msg = t('tCliBase', { n: fmt(BASE_LIMIT + mem.baseLimitBoost) });
      }
      toast(msg);
      addLog('credit', msg, { dPts: isAdminOn('infPoints') ? 0 : -it.price, dScore: creditReport().score - before });
    } else if (k === 'timeMachine') {
      spendPoints(it.price);
      mem.restUntil = 0;
      mem.pendingMonthAdvance = false;
      const keepOpenPreq = Boolean(cur && cur.offers && cur.offers.some((o) => o.status === 'pending'));
      commitMonthAdvance(6, { preserveMailClaims: true, skipped: true, fromTimeMachine: true, keepOpenPreq });
      return;
    } else if (k === 'reconBoost') {
      spendPoints(it.price);
      mem.items.reconBoost++;
      toast(t('tReconBoost'));
      addLog('market', t('tReconBoost'), { dPts: isAdminOn('infPoints') ? 0 : -it.price });
    }

    const after = creditReport().score;
    if (after !== before) setTimeout(() => toast(t('tScoreDelta', { s0: before, s1: after })), ms(1300));
    save();
    renderTop();
    renderMarket();
    checkTrophies();
  }

  function sellCard(uid, btn) {
    const a = mem.accounts.find((x) => x.uid === uid && !x.closedDate);
    if (!a) return;
    ensureMonthTrackers();
    if (!isAdminOn('ignoreRules') && (mem.closesThisMonth || 0) >= MONTHLY_CLOSE_CAP) {
      toast(t('tCloseCapHit'));
      return;
    }
    const refDate = mem.simDate || mem.lastAppDate || a.openDate;
    const isClaw = Math.max(0, R.diffDays(refDate, a.openDate)) < 365;
    const sameBankPrior = recentClosedCount(refDate, a.issuer);
    const baseP = SELL_PRICE[a.rep] || 40;
    const price = isClaw ? Math.max(10, Math.round(baseP * 0.25)) : baseP;
    const s0 = creditReport().score;
    a.closedDate = refDate;
    mem.closesThisMonth = (mem.closesThisMonth || 0) + 1;
    mem.points += price;
    mem.stats.sold++;
    if (sameBankPrior >= 1) {
      if (!mem.issuerFreeze) mem.issuerFreeze = {};
      const freezeTo = R.addMonthsExact(refDate, 6, 1).slice(0, 7);
      if (!mem.issuerFreeze[a.issuer] || freezeTo > mem.issuerFreeze[a.issuer]) mem.issuerFreeze[a.issuer] = freezeTo;
      toast(t('tChurnFlag', { issuer: a.issuer }));
      addLog('credit', t('tChurnFlag', { issuer: a.issuer }));
    } else if (isClaw) {
      mem.stats.clawbacks = (mem.stats.clawbacks || 0) + 1;
      toast(t('tClawback', { p: fmt(price) }));
    }
    if (isClaw && sameBankPrior >= 1) mem.stats.clawbacks = (mem.stats.clawbacks || 0) + 1;
    const total12m = recentClosedCount(refDate);
    if (total12m >= 3) {
      setTimeout(() => toast(t('tGlobalChurnHit')), ms(1100));
    }
    const s1 = creditReport().score;
    syncTravelWalletAndMilestones(true);
    addLog('market', `${a.name} (${isClaw ? 'Clawback 25%' : 'Closed'})`, { dPts: price, dScore: s1 - s0 });
    save();
    flyTo(btn, $('ptsChip'), `+◆${fmt(price)}`);
    renderTop();
    if ($('cardDialog')?.open) $('cardDialog').close();
    const tile = btn?.closest?.('.sell');
    if (tile) tile.classList.add('gone');
    setTimeout(() => { renderMarket(); if (route === 'home') renderHome(); checkTrophies(); }, ms(tile ? 420 : 120));
  }

  /* ---------------- Offline Transfer Code (Device Handoff) & 3-Step Factory Reset ---------------- */
  let xferConfirming = false;
  let resetStep = 0;

  function clearAllSaveKeys() {
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(GUARD_KEY);
      for (const lk of LEGACY_KEYS) localStorage.removeItem(lk);
    } catch (_) {}
    try { sessionStorage.removeItem(GUARD_KEY); } catch (_) {}
  }

  function getOfflineSeal() {
    try { return JSON.parse(localStorage.getItem(OFFLINE_KEY) || 'null'); } catch (_) { return null; }
  }

  function downloadTxt(filename, content) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  let sessionLocked = false;
  let lastSessionCheckAt = 0;
  let lastRewardsPollAt = 0;
  const SESSION_CHECK_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes
  const REWARDS_POLL_COOLDOWN_MS = 5 * 60 * 1000;   // 5 minutes

  function lockSession(reason) {
    sessionLocked = true;
    const curSeal = getOfflineSeal();
    if (!curSeal || !curSeal.code) {
      try { localStorage.setItem(OFFLINE_KEY, JSON.stringify({ locked: true, reason: reason || 'cloned', at: Date.now() })); } catch (_) {}
    }
    if ($('dataDialog')?.open) $('dataDialog').close();
    renderOfflineScreen();
  }

  async function checkOnlineSession(force = false) {
    if (!ONLINE || sessionLocked || getOfflineSeal()) return false;
    const now = Date.now();
    if (!force && (now - lastSessionCheckAt) < SESSION_CHECK_COOLDOWN_MS) return false;
    lastSessionCheckAt = now;
    const res = await ONLINE.verifySession(mem.saveId);
    if (!res.offline && !res.ok && (res.status === 'cloned' || res.status === 'desynced' || res.status === 'transferred')) {
      lockSession(res.status);
    }
    return !res.offline;
  }

  async function pollReferRewards(force = false, minCooldownMs = REWARDS_POLL_COOLDOWN_MS) {
    if (!ONLINE || sessionLocked || getOfflineSeal()) return;
    const hasCardRefs = Boolean(mem.myReferCodes && Object.keys(mem.myReferCodes).length > 0);
    const hasInvCode = Boolean(mem.myInviteCode);
    if (!hasCardRefs && !hasInvCode && !mem.invitedByCode) return;
    const now = Date.now();
    if (!force && (now - lastRewardsPollAt) < minCooldownMs) return;
    lastRewardsPollAt = now;

    // Retry pending UR invite activation automatically if player already earned a non-refer UR card
    if (mem.invitedByCode && !mem.inviteUrActivated) {
      await maybeActivateInviteReward();
    }

    if (hasCardRefs) {
      const res = await ONLINE.pollReferRewards(mem.saveId);
      if (!res.offline && !res.ok && (res.status === 'cloned' || res.status === 'desynced' || res.status === 'transferred')) {
        lockSession(res.status);
        return;
      }
      if (res && res.ok && Array.isArray(res.rewards) && res.rewards.length) {
        for (const rw of res.rewards) {
          const card = BY_ID[rw.cardId];
          const pts = Math.min(1300, Math.max(0, Number(rw.bonusPts || 400)));
          const decoded = decodeReferCode(rw.code);
          if (decoded) {
            const ack = encodeAckCode(rw.cardId, decoded.nonce);
            if (ack && !mem.redeemedAcks.includes(ack)) mem.redeemedAcks.push(ack);
          }
          mem.points += pts;
          mem.stats.refersUsed = (mem.stats.refersUsed || 0) + 1;
          addLog('market', `Online Refer Reward · ${card ? card.name : rw.cardId}`, { dPts: pts });
          toast(t('refRewardArrived', { name: card ? card.name : rw.cardId, pts: fmt(pts) }));
        }
        save();
        renderTop();
        if (route === 'market') renderMarket();
        checkTrophies();
      }
    }

    if (hasInvCode) {
      const invRes = await ONLINE.pollInviteRewards(mem.saveId);
      if (!invRes.offline && !invRes.ok && (invRes.status === 'cloned' || invRes.status === 'desynced' || invRes.status === 'transferred')) {
        lockSession(invRes.status);
        return;
      }
      if (invRes && invRes.ok) {
        if (invRes.stats) mem.inviteStats = invRes.stats;
        const legQty = Number(invRes.legendEnvelopes || 0);
        if (legQty > 0) {
          // Bypass 30-envelope cap so earned Legend invite rewards are NEVER lost!
          mem.envelopes.legend = (mem.envelopes.legend || 0) + legQty;
          addLog('mail', `🌈 Invite Milestone Reward · +${legQty} Legend Envelopes (${invRes.newlyPaid} friend(s))`);
          toast(t('invRewardArrived', { n: invRes.newlyPaid || Math.round(legQty / 5), leg: legQty }));
          if (animSpeed !== 'none') FX.launchConfetti('UR');
          renderTop();
          if (route === 'home') renderHome();
          if (route === 'draw' && phase === 'idle') { renderTypeBar(); showEnvelope('preq'); }
        }
        save();
        if (route === 'market' && mtab === 'refer') renderMarket();
      }
    }
  }

  function setAppInert(flag) {
    const on = Boolean(flag);
    document.querySelectorAll('header.top, main, nav.dock').forEach((el) => {
      if ('inert' in el) el.inert = on;
      else if (on) el.setAttribute('aria-hidden', 'true');
      else el.removeAttribute('aria-hidden');
    });
  }

  async function exportAndGoOffline() {
    const code = await XFER.encode({ ...mem, stats: { ...mem.stats, xfers: (mem.stats.xfers || 0) + 1 } }, CARDS);
    if (ONLINE) {
      const res = await ONLINE.issueTransfer(mem.saveId, code);
      // Only allow local wipe if server confirmed issuance OR genuine serverless offline preview.
      // Never wipe local save on transient network_error!
      if (!res.ok && !res.pureOffline) {
        if (res.status === 'cloned' || res.status === 'desynced' || res.status === 'transferred') {
          lockSession(res.status);
          return;
        }
        toast(t('xferErrBad'));
        return;
      }
    }
    mem.stats.xfers = (mem.stats.xfers || 0) + 1;
    checkTrophies();
    // Seal this device offline & clear active save immediately!
    clearAllSaveKeys();
    try { localStorage.setItem(OFFLINE_KEY, JSON.stringify({ code, at: Date.now() })); } catch (_) {}
    mem = blank();
    if ($('dataDialog')?.open) $('dataDialog').close();
    copyText(code);
    renderOfflineScreen();
  }

  async function handleImportCode(rawStr, fbEl) {
    try {
      const restored = await XFER.decode(rawStr, CARDS, blank);
      if (ONLINE) {
        const sidArg = restored._hadSaveId ? restored.saveId : '';
        const res = await ONLINE.redeemTransfer(sidArg, rawStr);
        if (!res.offline && !res.ok) {
          const msg = res.status === 'expired' ? t('xferErrExpired') : t('xferErrUsed');
          if (fbEl) { fbEl.textContent = msg; fbEl.className = 'refer-hint err'; }
          toast(msg);
          return false;
        }
        if (res.resolvedSaveId) restored.saveId = res.resolvedSaveId;
      }
      delete restored._hadSaveId;
      restored.stats.xfers = (restored.stats.xfers || 0) + 1;
      sessionLocked = false;
      mem = restored;
      try { localStorage.removeItem(OFFLINE_KEY); } catch (_) {}
      save();
      $('offlineScreen').hidden = true;
      setAppInert(false);
      if ($('dataDialog')?.open) $('dataDialog').close();
      shownPts = mem.points;
      phase = 'idle';
      prepared = false;
      refreshAllUI();
      checkTrophies();
      toast(t('xferOkImport', { seen: mem.seen.length, trophies: mem.trophies.length, pts: fmt(mem.points) }));
      pollReferRewards(true);
      return true;
    } catch (_) {
      if (fbEl) { fbEl.textContent = t('xferErrBad'); fbEl.className = 'refer-hint err'; }
      toast(t('xferErrBad'));
      return false;
    }
  }

  function renderOfflineScreen() {
    const seal = getOfflineSeal();
    if (!seal || (!seal.code && !seal.locked)) { $('offlineScreen').hidden = true; setAppInert(false); return; }
    $('offlineScreen').hidden = false;
    setAppInert(true);
    if (seal.code) {
      $('offlineCard').innerHTML = `
        <p class="eyebrow">${esc(t('offlineEyebrow'))}</p>
        <h1>${esc(t('offlineTitle'))}</h1>
        <p>${esc(t('offlineDesc'))}</p>
        <textarea class="xfer-code-box" id="offlineCodeBox" rows="4" readonly>${esc(seal.code)}</textarea>
        <div class="data-row" style="justify-content:center">
          <button type="button" class="btn-gold" style="height:42px;padding:0 22px;font-size:13.5px" data-copy="${esc(seal.code)}">${esc(t('btnCopyXfer'))}</button>
          <button type="button" class="btn-line" style="height:42px" id="offlineDlBtn">${esc(t('btnDownloadXfer'))}</button>
        </div>
        <div class="offline-import-area">
          <div class="refer-input-row">
            <input type="text" id="offlineImportInput" class="refer-input" placeholder="${esc(t('xferInputPh'))}" autocomplete="off" spellcheck="false">
            <button type="button" class="claim-btn refer-redeem-btn" id="offlineImportBtn">${esc(t('btnImportXfer'))}</button>
          </div>
          <p class="refer-hint" id="offlineImportFb"></p>
          <button type="button" class="panel-link" id="offlineFreshBtn" style="margin-top:4px">${esc(t('btnStartFresh'))}</button>
        </div>`;
      $('offlineDlBtn')?.addEventListener('click', () => downloadTxt(`usccg-bank-transfer-${todayStr()}.txt`, seal.code));
    } else {
      const descKey = seal.reason === 'transferred'
        ? 'lockDescTransferred'
        : (seal.reason === 'desynced' ? 'lockDescDesynced' : 'lockDescCloned');
      $('offlineCard').innerHTML = `
        <p class="eyebrow">${esc(t('lockEyebrow'))}</p>
        <h1>${esc(t('lockTitle'))}</h1>
        <p>${esc(t(descKey))}</p>
        <div class="offline-import-area">
          <div class="refer-input-row">
            <input type="text" id="offlineImportInput" class="refer-input" placeholder="${esc(t('xferInputPh'))}" autocomplete="off" spellcheck="false">
            <button type="button" class="claim-btn refer-redeem-btn" id="offlineImportBtn">${esc(t('btnImportXfer'))}</button>
          </div>
          <p class="refer-hint" id="offlineImportFb"></p>
          <button type="button" class="panel-link" id="offlineFreshBtn" style="margin-top:4px">${esc(t('btnStartFresh'))}</button>
        </div>`;
    }

    $('offlineImportBtn')?.addEventListener('click', () => handleImportCode($('offlineImportInput').value, $('offlineImportFb')));
    $('offlineFreshBtn')?.addEventListener('click', () => {
      try { localStorage.removeItem(OFFLINE_KEY); } catch (_) {}
      clearAllSaveKeys();
      ONLINE?.clearSeqToken();
      sessionLocked = false;
      mem = blank();
      save();
      $('offlineScreen').hidden = true;
      setAppInert(false);
      shownPts = mem.points;
      refreshAllUI();
      go('home');
      checkOnlineSession(true);
    });
  }

  function renderDataDialog() {
    const resetBlock = resetStep === 0
      ? `<div class="data-row"><button type="button" class="btn-danger" id="resetGo1">${esc(t('resetBtn1'))}</button></div>`
      : resetStep === 1
        ? `<div class="reset-step-box">
             <p>${esc(t('resetStep1', { seen: mem.seen.length, trophies: mem.trophies.length }))}</p>
             <div class="data-row">
               <button type="button" class="btn-danger" id="resetGo2">${esc(t('resetBtn2'))}</button>
               <button type="button" class="btn-line" style="height:38px" id="resetCancel">${esc(t('xferCancelBtn'))}</button>
             </div>
           </div>`
        : resetStep === 2
          ? `<div class="reset-step-box">
               <p>${esc(t('resetStep2'))}</p>
               <div class="data-row">
                 <button type="button" class="btn-danger" id="resetGo3">${esc(t('resetBtn3'))}</button>
                 <button type="button" class="btn-line" style="height:38px" id="resetCancel">${esc(t('xferCancelBtn'))}</button>
               </div>
             </div>`
          : `<div class="reset-step-box">
               <p>${esc(t('resetStep3'))}</p>
               <div class="refer-input-row">
                 <input type="text" id="resetWordInput" class="refer-input" placeholder="${esc(t('resetInputPh'))}" autocomplete="off" spellcheck="false">
                 <button type="button" class="btn-danger" id="resetGoFinal" disabled>${esc(t('resetBtnFinal'))}</button>
               </div>
               <div class="data-row"><button type="button" class="btn-line" style="height:36px" id="resetCancel">${esc(t('xferCancelBtn'))}</button></div>
             </div>`;

    const curLang = I18N.getLang();
    const cfg = mem.adminMode ? (mem.adminCfg = { ...defaultAdminCfg(), ...(mem.adminCfg || {}), rates: { ...defaultAdminCfg().rates, ...(mem.adminCfg?.rates || {}) } }) : null;
    const usedPromos = Array.isArray(mem.redeemedPromos) ? mem.redeemedPromos : [];
    const adminSection = mem.adminMode ? `
      <section class="data-sec admin-panel" id="adminConsoleSec">
        <h3>${esc(t('admSecTitle'))}</h3>
        <div class="admin-lock-banner">${esc(t('admLockBanner'))}</div>
        <div class="adm-list">
          <label class="adm-row">
            <span class="adm-row-info"><b>${esc(t('admInfPts'))}</b><small>${esc(t('admInfPtsSub'))}</small></span>
            <span class="adm-row-ctrl"><input type="checkbox" switch class="adm-switch" data-adm-toggle="infPoints" ${cfg.infPoints ? 'checked' : ''}></span>
          </label>
          <div class="adm-row">
            <label class="adm-row-info" for="admSwFreeze"><b>${esc(t('admFreezeSc'))}</b><small>${esc(t('admFreezeScSub'))}</small></label>
            <span class="adm-row-ctrl">
              <input type="number" class="adm-num" id="admScoreInput" min="300" max="850" step="1" value="${clamp(Math.round(Number(cfg.frozenScore) || 850), 300, 850)}" aria-label="Frozen FICO">
              <input type="checkbox" switch id="admSwFreeze" class="adm-switch" data-adm-toggle="freezeScore" ${cfg.freezeScore ? 'checked' : ''}>
            </span>
          </div>
          <label class="adm-row">
            <span class="adm-row-info"><b>${esc(t('admIgnoreRules'))}</b><small>${esc(t('admIgnoreRulesSub'))}</small></span>
            <span class="adm-row-ctrl"><input type="checkbox" switch class="adm-switch" data-adm-toggle="ignoreRules" ${cfg.ignoreRules ? 'checked' : ''}></span>
          </label>
          <label class="adm-row">
            <span class="adm-row-info"><b>${esc(t('admNoCd'))}</b><small>${esc(t('admNoCdSub'))}</small></span>
            <span class="adm-row-ctrl"><input type="checkbox" switch class="adm-switch" data-adm-toggle="noCooldown" ${cfg.noCooldown ? 'checked' : ''}></span>
          </label>
          <label class="adm-row">
            <span class="adm-row-info"><b>${esc(t('admCustomRates'))}</b><small>${esc(t('admCustomRatesSub'))}</small></span>
            <span class="adm-row-ctrl"><input type="checkbox" switch class="adm-switch" data-adm-toggle="customRates" ${cfg.customRates ? 'checked' : ''}></span>
          </label>
        </div>
        <div class="adm-rates-box" ${cfg.customRates ? '' : 'style="opacity:0.58"'}>
          <div class="adm-presets">
            <button type="button" class="adm-preset-btn" data-adm-preset="def">${esc(t('admPresetDef'))}</button>
            <button type="button" class="adm-preset-btn" data-adm-preset="high">${esc(t('admPresetHigh'))}</button>
            <button type="button" class="adm-preset-btn" data-adm-preset="ssr">${esc(t('admPresetSsr'))}</button>
            <button type="button" class="adm-preset-btn" data-adm-preset="ur">${esc(t('admPresetUr'))}</button>
          </div>
          <div class="adm-rates-grid">
            ${['UR', 'SSR', 'SR', 'R', 'N'].map((tier) => `
              <div class="adm-rate-cell">
                <label for="admRate_${tier}">${tier}</label>
                <input type="number" class="adm-num" id="admRate_${tier}" data-adm-rate="${tier}" min="0" max="1000" step="0.5" value="${Number(cfg.rates?.[tier] ?? 0)}">
              </div>`).join('')}
          </div>
        </div>
        <div class="adm-tools">
          <button type="button" class="adm-tool-btn" data-adm-act="pts">${esc(t('admToolPts'))}</button>
          <button type="button" class="adm-tool-btn" data-adm-act="legend">${esc(t('admToolLegend'))}</button>
          <button type="button" class="adm-tool-btn" data-adm-act="nll">${esc(t('admToolNll'))}</button>
          <button type="button" class="adm-tool-btn" data-adm-act="std">${esc(t('admToolStd'))}</button>
          <button type="button" class="adm-tool-btn" data-adm-act="month">${esc(t('admToolMonth'))}</button>
          <button type="button" class="adm-tool-btn" data-adm-act="dex">${esc(t('admToolDex'))}</button>
        </div>
      </section>` : '';

    $('dataDialogBody').innerHTML = `
      <div class="data-head">
        <p class="eyebrow">${esc(t('dataEyebrow'))}</p>
        <h2 id="dataTitle">${esc(t('dataTitle'))}</h2>
      </div>

      ${adminSection}

      <section class="data-sec promo-sec">
        <h3>${esc(t('promoSecTitle'))}</h3>
        <p>${esc(t('promoSecDesc'))}</p>
        <div class="refer-input-row">
          <input type="text" id="promoCodeInput" class="refer-input" placeholder="${esc(t('promoInputPh'))}" autocomplete="off" spellcheck="false">
          <button type="button" class="claim-btn refer-redeem-btn" id="promoRedeemBtn">${esc(t('promoBtn'))}</button>
        </div>
        <p class="refer-hint" id="promoFeedback"></p>
        ${usedPromos.length ? `<div class="promo-tags"><span style="font-size:11px;color:var(--tx-3)">${esc(t('promoUsedLbl'))}</span>${usedPromos.map((c) => `<span class="promo-tag">✓ ${esc(c)}</span>`).join('')}</div>` : ''}
      </section>

      <section class="data-sec inline">
        <h3>${esc(t('langSecTitle'))}</h3>
        <div class="lang-seg" role="group" aria-label="Language">
          <button type="button" class="${curLang === 'zh' ? 'active' : ''}" data-set-lang="zh">中文</button>
          <button type="button" class="${curLang === 'en' ? 'active' : ''}" data-set-lang="en">English</button>
        </div>
      </section>

      <section class="data-sec inline">
        <h3>${esc(t('speedSecTitle'))}</h3>
        <div class="speed-seg" role="group" aria-label="Animation Speed">
          ${['slow', 'normal', 'fast', 'none'].map((sp) => `<button type="button" class="${animSpeed === sp ? 'active' : ''}" data-set-speed="${sp}">${esc(t(`spd_${sp}`))}</button>`).join('')}
        </div>
      </section>

      <section class="data-sec inline">
        <h3>${esc(t('sfxSecTitle'))}</h3>
        <div class="speed-seg" role="group" aria-label="Sound Effects">
          ${(() => {
            const on = typeof SFX.isEnabled === 'function' ? SFX.isEnabled() : true;
            const vol = typeof SFX.getVolume === 'function' ? SFX.getVolume() : 0.68;
            const curSfx = !on ? 'off' : vol <= 0.45 ? 'low' : vol <= 0.80 ? 'med' : 'high';
            return [
              ['off', t('sfxOff')],
              ['low', t('sfxLow')],
              ['med', t('sfxMed')],
              ['high', t('sfxHigh')],
            ].map(([k, lbl]) => `<button type="button" class="${curSfx === k ? 'active' : ''}" data-set-sfx="${k}">${esc(lbl)}</button>`).join('');
          })()}
        </div>
      </section>

      <section class="data-sec inline">
        <h3>${esc(t('guideSecTitle'))}</h3>
        <div class="data-row">
          <button type="button" class="btn-line" style="height:36px;font-size:12.5px" id="settingsOpenGuideBtn">${esc(t('btnOpenGuide'))}</button>
          <button type="button" class="btn-gold" style="height:36px;padding:0 14px;font-size:12.5px" id="settingsStartTourBtn">${esc(t('btnStartRookieTour'))}</button>
        </div>
      </section>

      <section class="data-sec inline">
        <h3>${esc(t('logSecTitle'))}</h3>
        <div class="data-row">
          <button type="button" class="btn-line" style="height:36px;font-size:12.5px" id="settingsExportLogBtn">${esc(t('btnExportLogDirect'))}</button>
          <button type="button" class="panel-link" id="settingsOpenLogBtn" style="padding:0 8px">${esc(t('btnOpenLog'))}</button>
        </div>
      </section>

      ${siteStats && siteStats.ok ? `
      <section class="data-sec inline">
        <h3>${esc(t('statsSecTitle'))}</h3>
        <div class="ss-inline">
          <span>${esc(t('msCount'))} <b>${fmt(siteStats.qualifiedPlayers)}</b></span>
          <span>${esc(t('statsUniq'))} <b>${fmt(siteStats.uniquePlayers)}</b></span>
          <span>${esc(t('statsActive24h'))} <b>${fmt(siteStats.active24h)}</b></span>
        </div>
      </section>` : ''}

      <section class="data-sec" id="xferExportSec">
        <h3>${esc(t('xferExportTitle'))}</h3>
        <p>${t('xferExportDesc')}</p>
        <div class="data-row">
          ${xferConfirming
            ? `<button type="button" class="btn-gold" style="height:40px;padding:0 20px;font-size:13px" id="xferConfirmDo">${esc(t('xferConfirmBtn'))}</button>
               <button type="button" class="btn-line" style="height:40px" id="xferCancel">${esc(t('xferCancelBtn'))}</button>`
            : `<button type="button" class="btn-gold" style="height:40px;padding:0 22px;font-size:13.5px" id="xferStartBtn">${esc(t('btnGenXfer'))}</button>`}
        </div>
      </section>

      <section class="data-sec">
        <h3>${esc(t('xferImportTitle'))}</h3>
        <p>${t('xferImportDesc')}</p>
        <div class="refer-input-row">
          <input type="text" id="xferImportInput" class="refer-input" placeholder="${esc(t('xferInputPh'))}" autocomplete="off" spellcheck="false">
          <button type="button" class="claim-btn refer-redeem-btn" id="xferImportBtn">${esc(t('btnImportXfer'))}</button>
        </div>
        <p class="refer-hint" id="xferImportFb"></p>
      </section>

      <section class="data-sec danger">
        <h3>${esc(t('resetTitle'))}</h3>
        <p>${esc(t('resetDesc'))}</p>
        ${resetBlock}
      </section>`;

    const tryPromo = async () => {
      const inp = $('promoCodeInput');
      const fb = $('promoFeedback');
      if (!inp) return;
      const r = await redeemPromoCode(inp.value, fb, true);
      if (r.ok && !r.pendingConfirm) inp.value = '';
    };
    $('promoRedeemBtn')?.addEventListener('click', tryPromo);
    $('promoCodeInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryPromo(); });

    if (mem.adminMode && mem.adminCfg) {
      $('dataDialogBody').querySelectorAll('[data-adm-toggle]').forEach((el) => {
        el.addEventListener('change', () => {
          const k = el.dataset.admToggle;
          mem.adminCfg[k] = Boolean(el.checked);
          save();
          renderTop();
          if (route === 'home') renderHome();
          if (route === 'market') renderMarket();
          tickClaims();
          if (k === 'customRates') renderDataDialog();
        });
      });
      $('admScoreInput')?.addEventListener('change', (e) => {
        const v = clamp(Math.round(Number(e.target.value) || 850), 300, 850);
        e.target.value = String(v);
        mem.adminCfg.frozenScore = v;
        save();
        if (route === 'home') renderHome();
      });
      $('dataDialogBody').querySelectorAll('[data-adm-rate]').forEach((el) => {
        el.addEventListener('change', () => {
          const tier = el.dataset.admRate;
          const v = Math.max(0, Math.min(1000, Number(el.value) || 0));
          el.value = String(v);
          mem.adminCfg.rates = mem.adminCfg.rates || { ...defaultAdminCfg().rates };
          mem.adminCfg.rates[tier] = v;
          save();
        });
      });
      const PRESETS = {
        def:  { UR: 0.8, SSR: 5.2, SR: 13, R: 37, N: 44 },
        high: { UR: 20,  SSR: 30,  SR: 25, R: 15, N: 10 },
        ssr:  { UR: 35,  SSR: 65,  SR: 0,  R: 0,  N: 0 },
        ur:   { UR: 100, SSR: 0,   SR: 0,  R: 0,  N: 0 },
      };
      $('dataDialogBody').querySelectorAll('[data-adm-preset]').forEach((b) => {
        b.addEventListener('click', () => {
          const p = PRESETS[b.dataset.admPreset];
          if (!p) return;
          mem.adminCfg.customRates = true;
          mem.adminCfg.rates = { ...p };
          save();
          renderDataDialog();
        });
      });
      $('dataDialogBody').querySelectorAll('[data-adm-act]').forEach((b) => {
        b.addEventListener('click', () => {
          const act = b.dataset.admAct;
          if (act === 'pts') {
            mem.points += 100000;
            save(); renderTop();
            toast(t('admToolDonePts'));
          } else if (act === 'legend') {
            mem.envelopes.legend = (mem.envelopes.legend || 0) + 10;
            save(); renderTop();
            if (route === 'home') renderHome();
            if (route === 'draw' && phase === 'idle') { renderTypeBar(); showEnvelope('preq'); }
            toast(t('admToolDoneEnv', { n: 10, name: envName('legend') }));
          } else if (act === 'nll') {
            const nextYm = R.addMonthsExact(mem.simDate || '2025-01-01', 1, 1).slice(0, 7);
            mem.envelopes.nll = (mem.envelopes.nll || 0) + 3;
            mem.timedOffers = mem.timedOffers || [];
            for (let k = 0; k < 3; k++) mem.timedOffers.push({ type: 'nll', expMonth: nextYm, boosted: false });
            save(); renderTop();
            if (route === 'home') renderHome();
            if (route === 'draw' && phase === 'idle') { renderTypeBar(); showEnvelope('preq'); }
            toast(t('admToolDoneEnv', { n: 3, name: envName('nll') }));
          } else if (act === 'std') {
            mem.envelopes.standard = (mem.envelopes.standard || 0) + 10;
            save(); renderTop();
            if (route === 'home') renderHome();
            if (route === 'draw' && phase === 'idle') { renderTypeBar(); showEnvelope('preq'); }
            toast(t('admToolDoneEnv', { n: 10, name: envName('standard') }));
          } else if (act === 'month') {
            $('dataDialog').close();
            commitMonthAdvance(1, { preserveMailClaims: false, skipped: false, fromRest: false, anchorNow: nowMs() });
          } else if (act === 'dex') {
            mem.seen = CARDS.map((c) => c.id);
            save();
            if (route === 'dex') renderDex();
            toast(t('admToolDoneDex'));
          }
        });
      });
    }

    $('dataDialogBody').querySelectorAll('[data-set-lang]').forEach((b) => {
      b.addEventListener('click', () => {
        I18N.setLang(b.dataset.setLang);
        refreshAllUI();
      });
    });
    $('dataDialogBody').querySelectorAll('[data-set-speed]').forEach((b) => {
      b.addEventListener('click', () => {
        applyAnimSpeed(b.dataset.setSpeed);
        addLog('system', `Animation speed → ${b.dataset.setSpeed}`);
        save();
        renderDataDialog();
      });
    });
    $('dataDialogBody').querySelectorAll('[data-set-sfx]').forEach((b) => {
      b.addEventListener('click', () => {
        const mode = b.dataset.setSfx;
        if (mode === 'off') SFX.setEnabled(false);
        else if (mode === 'low') SFX.setVolume(0.35);
        else if (mode === 'med') SFX.setVolume(0.68);
        else SFX.setVolume(1.0);
        syncSfxButton();
        renderDataDialog();
      });
    });
    $('settingsExportLogBtn')?.addEventListener('click', () => {
      downloadTxt(`usccg-bank-log-${todayStr()}.txt`, formatLogsAsText(mem.logs || []) || '(empty)');
      toast(t('tCopied'));
    });
    $('settingsOpenGuideBtn')?.addEventListener('click', () => {
      $('dataDialog').close();
      openGuideDialog(0, 'slides');
    });
    $('settingsStartTourBtn')?.addEventListener('click', () => {
      $('dataDialog').close();
      GUIDE?.startInteractiveTour?.(true);
    });
    $('settingsOpenLogBtn')?.addEventListener('click', () => {
      $('dataDialog').close();
      openLogDialog();
    });
    $('xferStartBtn')?.addEventListener('click', () => { xferConfirming = true; renderDataDialog(); });
    $('xferCancel')?.addEventListener('click', () => { xferConfirming = false; renderDataDialog(); });
    $('xferConfirmDo')?.addEventListener('click', () => { xferConfirming = false; exportAndGoOffline(); });
    $('xferImportBtn')?.addEventListener('click', () => handleImportCode($('xferImportInput').value, $('xferImportFb')));

    $('resetGo1')?.addEventListener('click', () => { resetStep = 1; renderDataDialog(); });
    $('resetGo2')?.addEventListener('click', () => { resetStep = 2; renderDataDialog(); });
    $('resetGo3')?.addEventListener('click', () => { resetStep = 3; renderDataDialog(); });
    $('resetCancel')?.addEventListener('click', () => { resetStep = 0; renderDataDialog(); });
    $('resetWordInput')?.addEventListener('input', (e) => {
      const btn = $('resetGoFinal');
      if (btn) btn.disabled = e.target.value.trim() !== 'RESET';
    });
    $('resetGoFinal')?.addEventListener('click', () => {
      if ($('resetWordInput')?.value.trim() !== 'RESET') return;
      burnToken++;
      FX.stopAsh();
      clearAllSaveKeys();
      GUIDE?.resetAllOnboardingPrefs?.();
      try { localStorage.removeItem(OFFLINE_KEY); } catch (_) {}
      ONLINE?.clearSeqToken();
      sessionLocked = false;
      mem = blank();
      save();
      shownPts = mem.points;
      phase = 'idle';
      prepared = false;
      resetStep = 0;
      $('dataDialog').close();
      toast(t('resetDone'));
      refreshAllUI();
      go('home');
      checkOnlineSession(true);
    });
  }

  function openDataDialog() {
    if (busy) return;
    xferConfirming = false;
    resetStep = 0;
    renderDataDialog();
    $('dataDialog').showModal();
  }

  /* ---------------- Goal-Oriented Onboarding & Career Guide (js/guide.js) ---------------- */
  function maybeShowOnboarding() {
    if (getOfflineSeal() || sessionLocked) return;
    GUIDE?.maybeShowOnboarding?.();
  }

  function openGuideDialog(startStep = 0, tab = 'slides') {
    GUIDE?.openGuideDialog?.(startStep, tab);
  }

  /* ---------------- Issuer Cooldown Calendar ---------------- */
  /* ---------------- Issuer Rule Visuals (shared by Home Radar & Calendar) ---------------- */
  const ISSUER_LOGO = {
    Chase:         { src: 'assets/issuers/chase.svg',       sq: false },
    AmEx:          { src: 'assets/issuers/amex.svg',        sq: true  },
    Citi:          { src: 'assets/issuers/citi.svg',        sq: false },
    BoA:           { src: 'assets/issuers/boa.svg',         sq: false },
    'Capital One': { src: 'assets/issuers/capital-one.svg', sq: false },
    'Wells Fargo': { src: 'assets/issuers/wells-fargo.svg', sq: true  },
    Barclays:      { src: 'assets/issuers/barclays.svg',    sq: false },
    'US Bank':     { src: 'assets/issuers/us-bank.svg',     sq: false },
    Discover:      { src: 'assets/issuers/discover.svg',    sq: false },
    HSBC:          { src: 'assets/issuers/hsbc.svg',        sq: false },
    Synchrony:     { src: 'assets/issuers/synchrony.png',   sq: true  },
    FNBO:          { src: 'assets/issuers/fnbo.png',        sq: true  },
  };
  const issuerBadge = (name, size = '') => {
    const logo = ISSUER_LOGO[name];
    if (logo) {
      return `<span class="ib ib-logo ${logo.sq ? 'sq' : ''} ${size}" title="${esc(name)}" aria-hidden="true"><img src="${logo.src}" alt="${esc(name)}" loading="lazy"></span>`;
    }
    const ab = String(name || '?').slice(0, 2).toUpperCase();
    return `<span class="ib ib-fallback ${size}" aria-hidden="true">${esc(ab)}</span>`;
  };
  const meterLabel = (k) => {
    if (k === 'slot') return t('mSlot');
    if (k === 'cslot') return t('mChargeSlot');
    const mt = /^(\d+)([md])$/.exec(k);
    return mt ? `${mt[1]}${t(mt[2] === 'm' ? 'uMo' : 'uDay')}` : k;
  };
  const meterLevel = (m) => (m.used >= m.cap ? 'bad' : (m.cap > 1 && m.used === m.cap - 1) ? 'warn' : 'ok');
  function pipsHtml(m, opts = {}) {
    const n = Math.max(1, m.cap);
    const filled = Math.min(m.used, n);
    const over = Math.max(0, m.used - n);
    const lv = meterLevel(m);
    const dots = Array.from({ length: n }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('');
    return `<span class="pips lv-${lv} ${opts.big ? 'big' : ''}" title="${esc(meterLabel(m.k))} · ${m.used}/${m.cap}">${opts.noLabel ? '' : `<em>${esc(meterLabel(m.k))}</em>`}<span class="pips-row">${dots}</span>${over ? `<b>+${over}</b>` : ''}</span>`;
  }
  const headroom = (it) => Math.max(0, Math.min(...(it.meters || [{ used: 0, cap: 1 }]).map((m) => m.cap - m.used)));
  const monthsLbl = (n) => (n > 0 ? `${n}<small>${esc(t('radarMo'))}</small>` : `<small class="now">${esc(t('radarNow'))}</small>`);

  // Fractional month offset of an ISO date from the profile date (for timeline positioning)
  const monthOffset = (ref, iso) => R.diffDays(iso, ref) / 30.4375;
  const winMonths = (k) => { const mt = /^(\d+)([md])$/.exec(k); return mt ? (mt[2] === 'm' ? Number(mt[1]) : Number(mt[1]) / 30.4375) : 0; };
  const statusLbl = (it) => t(it.blocked ? 'calStatusDanger' : it.status === 'warn' ? 'calStatusWarn' : 'calStatusOk');
  // "Unlock progress": how far through the blocking window we already are
  function unlockProgress(it, ref) {
    if (!it.blocked || !it.clearDate) return 1;
    const blocking = (it.meters || []).filter((m) => m.used >= m.cap && m.k !== 'slot' && m.k !== 'cslot');
    const win = Math.max(1, ...blocking.map((m) => winMonths(m.k)));
    return clamp(1 - monthOffset(ref, it.clearDate) / win, 0.02, 1);
  }
  function meterTextHtml(m) {
    return `<span class="mt lv-${meterLevel(m)}"><em>${esc(meterLabel(m.k))}</em>${pipsHtml(m, { noLabel: true })}<b>${m.used}/${m.cap}</b></span>`;
  }

  // Home · Update 5/24 locked-issuer alert badge (clicking 5/24 opens the Cooldown Calendar modal)
  function renderRuleList() {
    const cal = R.computeCooldownCalendar(mem.simDate || '2025-01-01', mem.accounts, mem.inquiries);
    const blk = cal.issuers.filter((x) => x.blocked).length;
    if ($('kpi524Badge')) { $('kpi524Badge').textContent = String(blk); $('kpi524Badge').hidden = blk === 0; }
  }

  function renderCalendarDialog() {
    const ref = mem.simDate || '2025-01-01';
    const cal = R.computeCooldownCalendar(ref, mem.accounts, mem.inquiries);
    const blkCnt = cal.issuers.filter((x) => x.blocked).length;
    const okCnt = cal.issuers.length - blkCnt;
    const sorted = cal.issuers.slice().sort((a, b) => {
      if (a.blocked !== b.blocked) return a.blocked ? -1 : 1;
      if (a.blocked) return String(a.clearDate || '9999-99-99').localeCompare(String(b.clearDate || '9999-99-99'));
      return (a.status === 'warn' ? 0 : 1) - (b.status === 'warn' ? 0 : 1);
    });

    const jump524 = cal.rules?.chase524?.blocked ? getChase524JumpInfo(ref) : null;
    const rows = sorted.map((it) => {
      const prog = unlockProgress(it, cal.refDate);
      const jumpBtn = (it.id === 'chase524' && jump524)
        ? `<button type="button" class="cr-jump-btn ${hasPoints(jump524.price) ? '' : 'poor'}" data-item="timeMachine524">${esc(t('calJump524', { m: jump524.months, pts: fmt(jump524.price) }))}</button>`
        : '';
      return `
        <div class="cr st-${it.status}">
          <div class="cr-id">
            ${issuerBadge(it.issuer)}
            <div class="cr-name">
              <b>${esc(it.issuer)} <em>${esc(it.ruleName)}</em></b>
              <small>${esc(t(`rd_${it.id}`))}</small>
            </div>
          </div>
          <div class="cr-meters">${(it.meters || []).map(meterTextHtml).join('')}</div>
          <div class="cr-st">
            <span class="cr-pill">${esc(statusLbl(it))}</span>
            ${it.blocked && it.clearDate ? `
              <b class="cr-when">${it.monthsAway > 0 ? esc(t('rlInMonths', { m: it.monthsAway })) : esc(t('rlThisMonth'))}</b>
              <small>${esc(t('crUnlockOn', { d: it.clearDate }))}</small>
              <span class="cr-prog" title="${Math.round(prog * 100)}%"><i style="width:${(prog * 100).toFixed(1)}%"></i></span>${jumpBtn}`
            : it.blocked
              ? `<b class="cr-when">${esc(statusLbl(it))}</b><small>${esc(it.note || '')}</small>${jumpBtn}`
              : `<b class="cr-when ok">${esc(t('crCanApply'))}</b><small>${esc(t('radarLeft', { n: headroom(it) }))}</small>`}
          </div>
        </div>`;
    }).join('');

    const byMonth = [];
    for (const ev of cal.timeline.slice(0, 30)) {
      let g = byMonth[byMonth.length - 1];
      if (!g || g.month !== ev.month) { g = { month: ev.month, away: ev.monthsAway, items: [] }; byMonth.push(g); }
      g.items.push(ev);
    }

    $('calendarDialogBody').innerHTML = `
      <div class="cal-head">
        <div>
          <p class="eyebrow">${esc(t('calEyebrow'))}</p>
          <h2 id="calTitle">${esc(t('calTitle'))}</h2>
          <p class="cal-asof">${esc(t('calAsOf', { date: cal.refDate }))}</p>
        </div>
        <div class="cal-stats">
          <span class="cal-stat ok"><b>${okCnt}</b><small>${esc(t('radarClear'))}</small></span>
          <span class="cal-stat bad"><b>${blkCnt}</b><small>${esc(t('radarLocked'))}</small></span>
        </div>
      </div>

      <section class="cal-sec">
        <h3>${esc(t('calSecStatus'))}</h3>
        <div class="cr-list">${rows}</div>
      </section>

      <section class="cal-sec">
        <h3>${esc(t('calSecTimeline'))}</h3>
        ${byMonth.length ? `
          <ol class="tl">
            ${byMonth.map((g) => `
              <li class="tl-m">
                <div class="tl-head"><b>${esc(g.month)}</b><span>${g.away > 0 ? esc(t('calMonthsAway', { m: g.away })) : esc(t('radarNow'))}</span></div>
                <ul>
                  ${g.items.map((ev) => `
                    <li class="tl-ev ${ev.critical ? 'unlock' : ''}">
                      <span class="tl-date">${esc(ev.date.slice(5))}</span>
                      ${issuerBadge(ev.issuer, 'sm')}
                      <span class="tl-main">
                        <b>${esc(ev.effect)}</b>
                        <small>${esc(ev.ruleName)} · ${esc(ev.cardName)}</small>
                      </span>
                      ${ev.critical ? `<span class="tl-tag">${esc(t('calLegendUnlock'))}</span>` : ''}
                    </li>`).join('')}
                </ul>
              </li>`).join('')}
          </ol>` : `<p class="empty-line">${esc(t('calTimelineEmpty'))}</p>`}
      </section>`;
  }

  function openCalendarDialog() {
    renderCalendarDialog();
    $('calendarDialog').showModal();
  }

  /* ---------------- USCCG Lounge (waiting board + 4 DOM mini-games) ---------------- */
  function ensureLoungeMonth() {
    const ym = curMonth();
    if (mem.loungeMonth !== ym) {
      mem.loungeMonth = ym;
      mem.loungePts = 0;
      mem.loungeScore = 0;
    }
  }

  const LOUNGE_GAMES = {
    rush:  { reward: 'pts',  len: '30s' },
    swipe: { reward: 'pts',  len: '8×' },
    match: { reward: 'fico', len: '60s' },
    quiz:  { reward: 'fico', len: '5Q' },
  };
  let loungeView = 'menu';
  let loungeInst = null;
  let loungeRun = null;

  function stopArcade() {
    if (loungeInst && typeof loungeInst.destroy === 'function') loungeInst.destroy();
    loungeInst = null;
    loungeRun = null;
  }

  // Live "departures board": everything the player is currently waiting on
  function loungeBoardRows() {
    const curNow = nowMs();
    const ym = curMonth();
    const qKey = curQuarter(ym);
    const rows = [];
    const mailDone = mem.mailClaimedMonth === ym;
    rows.push({ k: t('lgBoardMail'), v: mailDone ? t('lgStDone') : t('lgStReady'), st: mailDone ? 'done' : 'ok' });
    const postDone = mem.postClaimedMonth === ym;
    rows.push({ k: t('lgBoardPost'), v: postDone ? t('lgStDone') : t('lgStReady'), st: postDone ? 'done' : 'ok' });
    const qDone = mem.quarterClaimed === qKey;
    rows.push({ k: t('lgBoardQuarter'), v: qDone ? t('claimedQuarterShort') : t('lgStReady'), st: qDone ? 'done' : 'ok' });
    const dailyReady = mem.dailyLast !== todayStr(curNow) && curNow >= (mem.dailyNextAt || 0);
    rows.push({ k: t('lgBoardDaily'), v: dailyReady ? t('lgStReady') : t('lgStTomorrow'), st: dailyReady ? 'ok' : 'done' });
    const mw = getMonthWaitInfo(curNow);
    rows.push({ k: t('lgBoardMonth'), v: mw.leftMs > 0 ? mmss(mw.leftMs) : t('lgStCanAdvance'), st: mw.leftMs > 0 ? 'wait' : 'ok', isMonthWait: true });
    const cal = R.computeCooldownCalendar(mem.simDate || '2025-01-01', mem.accounts, mem.inquiries);
    const next = cal.timeline.find((e) => e.critical);
    rows.push({ k: next ? next.ruleName : t('lgBoardUnlock'), v: next ? `${next.date}` : t('radarNone'), st: next ? 'wait' : 'ok', sub: next ? (next.monthsAway > 0 ? t('calMonthsAway', { m: next.monthsAway }) : t('radarNow')) : '' });
    return rows;
  }
  function renderLoungeBoard() {
    const el = $('lgBoard');
    if (!el) return;
    if ($('lgClock')) $('lgClock').textContent = mem.simDate || '';
    el.innerHTML = loungeBoardRows().map((r) => `
      <div class="lgb-row st-${r.st}">
        <span class="lgb-k">${esc(r.k)}</span>
        <span class="lgb-v"${r.isMonthWait ? ' data-lg-month-val' : ''}>${esc(r.v)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span>
        <i class="lgb-dot"></i>
      </div>`).join('');
  }

  function loungeCapsHtml() {
    const bar = (cur, max, cls) => `<span class="lgc-bar ${cls}"><i style="width:${Math.round(clamp(max ? cur / max : 0, 0, 1) * 100)}%"></i></span>`;
    return `
      <div class="lgc"><div class="lgc-top"><small>${esc(t('lgCapPts'))}</small><b>◆${fmt(mem.loungePts || 0)}<em>/${fmt(LOUNGE_MAX_PTS)}</em></b></div>${bar(mem.loungePts || 0, LOUNGE_MAX_PTS, 'gold')}</div>
      <div class="lgc"><div class="lgc-top"><small>${esc(t('lgCapSc'))}</small><b>+${mem.loungeScore || 0}<em>/${LOUNGE_MAX_SCORE}</em></b></div>${bar(mem.loungeScore || 0, LOUNGE_MAX_SCORE, 'green')}</div>
      <div class="lgc"><div class="lgc-top"><small>${esc(t('lgCapTot'))}</small><b>+${mem.loungeTotalScore || 0}<em>/${LOUNGE_MAX_TOTAL_SCORE}</em></b></div>${bar(mem.loungeTotalScore || 0, LOUNGE_MAX_TOTAL_SCORE, 'blue')}</div>`;
  }

  function renderLoungeDialog() {
    stopArcade();
    ensureLoungeMonth();
    const L = window.USCCG_LOUNGE;
    const best = mem.loungeBest || {};
    const bestTxt = (k) => {
      const v = best[k];
      if (v === undefined || v === null) return '—';
      return k === 'match' ? t('lgBestMoves', { n: v }) : k === 'quiz' ? `${v}/5` : String(v);
    };
    const inGame = loungeView !== 'menu';
    $('loungeDialogBody').innerHTML = `
      <div class="lounge-head">
        <div>
          <p class="eyebrow">${esc(t('loungeEyebrow'))}</p>
          <h2 id="loungeTitle">${esc(t('loungeTitle'))}</h2>
        </div>
        ${inGame ? `<button type="button" class="lg-back" id="lgBackBtn">← ${esc(t('lgLobby'))}</button>` : ''}
      </div>
      ${inGame ? '' : `
      <div class="lg-top">
        <section class="lg-board-wrap" aria-label="Waiting board">
          <div class="lgb-head"><span>${esc(t('lgBoardTitle'))}</span><span class="lgb-clock" id="lgClock"></span></div>
          <div class="lg-board" id="lgBoard"></div>
        </section>
        <section class="lg-caps2" id="loungeCapEl">${loungeCapsHtml()}</section>
      </div>
      <div class="lg-menu">
        ${L.GAMES.map((k) => `
          <button type="button" class="lg-card g-${k}" data-lgplay="${k}">
            <span class="lg-card-ic" aria-hidden="true">${L.ICON[k]}</span>
            <span class="lg-card-tx">
              <b>${esc(t(`lgGame_${k}`))}</b>
              <small>${esc(t(`lgGameSub_${k}`))}</small>
            </span>
            <span class="lg-card-meta">
              <em class="${LOUNGE_GAMES[k].reward === 'pts' ? 'gold' : 'green'}">${LOUNGE_GAMES[k].reward === 'pts' ? '◆ ' + esc(t('lgRewardPts')) : 'FICO ↑'}</em>
              <span>${esc(LOUNGE_GAMES[k].len)} · ${esc(t('lgBest'))} ${esc(bestTxt(k))}</span>
            </span>
          </button>`).join('')}
      </div>`}
      ${inGame ? `<div class="lg-stage" id="lgStage"></div>` : ''}`;

    if (!inGame) {
      renderLoungeBoard();
      $('loungeDialogBody').querySelectorAll('[data-lgplay]').forEach((b) => b.addEventListener('click', () => {
        loungeView = b.dataset.lgplay;
        renderLoungeDialog();
      }));
      return;
    }
    $('lgBackBtn')?.addEventListener('click', () => { loungeView = 'menu'; renderLoungeDialog(); });
    const pool = mem.seen.map((id) => BY_ID[id]).filter(Boolean);
    const extra = CARDS.filter((c) => c.img && !mem.seen.includes(c.id));
    const cards = pool.length >= 8 ? pool : pool.concat(extra.sort(() => Math.random() - 0.5).slice(0, 8 - pool.length));
    const runToken = Symbol('lounge');
    loungeInst = L.mount(loungeView, $('lgStage'), {
      t, lang: I18N.getLang(), cards,
      onStartPlay: (gameKey) => {
        const startPromise = ONLINE ? ONLINE.fetchServerNow(true) : Promise.resolve({ serverNow: Date.now(), online: false, driftFlag: false });
        loungeRun = { game: gameKey, token: runToken, startLocal: nowMs(), startPromise };
      },
      onEnd: (res) => settleLoungeGame(res, runToken),
    });
  }

  async function settleLoungeGame(res, runToken) {
    // Anti-speed-hack / slow-mo / forged score audit
    const run = loungeRun && loungeRun.token === runToken ? loungeRun : null;
    loungeRun = null;
    let cheatReason = '';
    try {
      const startInfo = run && run.startPromise ? await run.startPromise : { serverNow: run ? run.startLocal : nowMs(), online: false, driftFlag: false };
      const endInfo = ONLINE ? await ONLINE.fetchServerNow(true) : { serverNow: Date.now(), online: false, driftFlag: false };
      const realMs = Math.max(0, endInfo.serverNow - startInfo.serverNow);
      const clientMs = Number(res.clientMs || 0);
      const wallMs = Number(res.wallMs || 0);
      // Catch partial timer hooks where performance.now diverges sharply from wall-clock Date.now
      const dualClockMismatch = clientMs > 3000 && wallMs >= 0 && (clientMs > wallMs * 2.2 + 3000 || wallMs > clientMs * 2.2 + 8000);
      if (endInfo.driftFlag || dualClockMismatch) {
        cheatReason = 'timer_drift';
      } else if (res.game === 'rush') {
        if ((endInfo.online && (realMs < 20000 || realMs > 58000)) || res.paid > 85 || res.score > 400 || res.score < 0) {
          cheatReason = 'rush_bounds';
        }
      } else if (res.game === 'swipe') {
        if ((endInfo.online && (realMs < 4200 || realMs > 120000)) || res.score > 24 || res.perfect > 8 || res.score < 0) {
          cheatReason = 'swipe_bounds';
        }
      } else if (res.game === 'match') {
        if ((res.pairs === 8 && res.moves < 8) || (endInfo.online && (realMs < 2600 || realMs > 85000)) || res.pairs > 8) {
          cheatReason = 'match_bounds';
        }
      } else if (res.game === 'quiz') {
        if ((endInfo.online && (realMs < 2400 || realMs > 110000)) || res.correct > 5 || res.correct < 0) {
          cheatReason = 'quiz_bounds';
        }
      }
    } catch (_) {}

    if (cheatReason) {
      addLog('lounge', `🚨 ${t('tLoungeCheat')} (${res.game}:${cheatReason})`);
      toast(t('tLoungeCheat'));
      const stage = $('lgStage');
      if (stage) {
        stage.innerHTML = `
          <div class="lgx-result">
            <small style="color:var(--red)">${esc(t('lgCheatTitle'))}</small>
            <b class="lgx-gain" style="color:var(--red);font-size:28px">0</b>
            <p class="lgx-cap" style="max-width:440px">${esc(t('lgCheatDesc'))}</p>
            <div class="lgx-actions">
              <button type="button" class="btn-gold" id="lgAgainBtn">${esc(t('lgAgain'))}</button>
              <button type="button" class="btn-line" id="lgLobbyBtn">${esc(t('lgLobby'))}</button>
            </div>
          </div>`;
        $('lgAgainBtn')?.addEventListener('click', () => renderLoungeDialog());
        $('lgLobbyBtn')?.addEventListener('click', () => { loungeView = 'menu'; renderLoungeDialog(); });
      }
      return;
    }

    ensureLoungeMonth();
    mem.stats.loungeGames = (mem.stats.loungeGames || 0) + 1;
    if (!mem.loungeBest) mem.loungeBest = {};
    const best = mem.loungeBest;
    let metric, isBest = false;
    if (res.game === 'match') {
      metric = res.pairs === 8 ? res.moves : null;
      if (metric !== null && (best.match === undefined || metric < best.match)) { best.match = metric; isBest = true; }
    } else {
      metric = res.game === 'quiz' ? res.correct : res.score;
      if (best[res.game] === undefined || metric > best[res.game]) { best[res.game] = metric; isBest = metric > 0; }
    }

    const kind = LOUNGE_GAMES[res.game].reward;
    let raw = 0, gain = 0, capped = false, capMsgKey = '';
    if (kind === 'pts') {
      raw = res.game === 'rush' ? clamp(Math.round(res.score * 1.2), 0, 160) : clamp(res.score * 6, 0, 150);
      const room = Math.max(0, LOUNGE_MAX_PTS - (mem.loungePts || 0));
      gain = Math.min(raw, room);
      capped = raw > 0 && gain < raw;
      if (capped) capMsgKey = 'lgCapFull';
      mem.loungePts = (mem.loungePts || 0) + gain;
      mem.points += gain;
      addLog('lounge', `🎮 ${t(`lgGame_${res.game}`)} · ${metric} → +◆${gain}`, { dPts: gain });
    } else {
      raw = res.game === 'match'
        ? (res.pairs === 8 ? (res.moves <= 14 ? 3 : res.moves <= 20 ? 2 : 1) : 0)
        : (res.correct >= 5 ? 3 : res.correct >= 4 ? 2 : res.correct >= 3 ? 1 : 0);
      const mRoom = Math.max(0, LOUNGE_MAX_SCORE - (mem.loungeScore || 0));
      const tRoom = Math.max(0, LOUNGE_MAX_TOTAL_SCORE - (mem.loungeTotalScore || 0));
      gain = Math.min(raw, mRoom, tRoom);
      capped = raw > 0 && gain < raw;
      if (capped) capMsgKey = (tRoom < raw && tRoom <= mRoom) ? 'lgCapTotFull' : 'lgCapFull';
      mem.loungeScore = (mem.loungeScore || 0) + gain;
      mem.loungeTotalScore = (mem.loungeTotalScore || 0) + gain;
      addLog('lounge', `🎮 ${t(`lgGame_${res.game}`)} · ${metric ?? '-'} → +${gain} FICO`, { dScore: gain });
      trackScore();
    }
    save();
    renderTop();
    if (route === 'home') renderHome();
    checkTrophies();

    const stats = res.game === 'rush'
      ? [[t('lgHudScore'), res.score], [t('lgPaid'), res.paid], [t('lgHudLate'), res.late], [t('lgMaxCombo'), res.maxCombo]]
      : res.game === 'swipe'
        ? [[t('lgHudScore'), `${res.score}/24`], ['PERFECT', res.perfect], [t('lgMiss'), res.miss]]
        : res.game === 'match'
          ? [[t('lgHudPairs'), `${res.pairs}/8`], [t('lgHudMoves'), res.moves], [t('lgHudTime'), `${res.secs}s`]]
          : [[t('lgHudCorrect'), `${res.correct}/${res.total}`]];
    const hint = kind === 'pts' ? '' : res.game === 'match' ? t('lgMatchRule') : t('lgQuizRule');
    const stage = $('lgStage');
    if (!stage) return;
    stage.innerHTML = `
      <div class="lgx-result ${gain > 0 ? 'win' : ''}">
        ${isBest ? `<span class="lgx-best">${esc(t('lgNewBest'))}</span>` : ''}
        <small>${esc(t(kind === 'pts' ? 'lgResultPts' : 'lgResultFico'))}</small>
        <b class="lgx-gain ${kind}">${kind === 'pts' ? `+◆${fmt(gain)}` : `+${gain}`}<em>${kind === 'pts' ? '' : ' FICO'}</em></b>
        ${capped ? `<p class="lgx-cap">${esc(t(capMsgKey || 'lgCapFull'))}</p>` : ''}
        ${!gain && !capped && hint ? `<p class="lgx-cap">${esc(hint)}</p>` : ''}
        <div class="lgx-stats">${stats.map(([k, v]) => `<span><small>${esc(k)}</small><b>${esc(String(v))}</b></span>`).join('')}</div>
        <div class="lgx-actions">
          <button type="button" class="btn-gold" id="lgAgainBtn">${esc(t('lgAgain'))}</button>
          <button type="button" class="btn-line" id="lgLobbyBtn">${esc(t('lgLobby'))}</button>
        </div>
      </div>`;
    if (gain > 0 && animSpeed !== 'none') setTimeout(() => flyTo(stage.querySelector('.lgx-gain'), $('ptsChip'), kind === 'pts' ? `+◆${fmt(gain)}` : `+${gain}`), ms(250));
    $('lgAgainBtn').addEventListener('click', () => renderLoungeDialog());
    $('lgLobbyBtn').addEventListener('click', () => { loungeView = 'menu'; renderLoungeDialog(); });
    $('lgAgainBtn').focus({ preventScroll: true });
  }

  function openLoungeDialog(game) {
    loungeView = game && LOUNGE_GAMES[game] ? game : 'menu';
    renderLoungeDialog();
    $('loungeDialog').showModal();
  }

  /* ---------------- USCCG Credit Builder Card (FICO < 670 Rescue) ---------------- */
  function enrollCreditBuilder(deposit) {
    if (mem.creditBuilder?.active) return;
    const score = creditReport().score;
    if (score >= BUILDER_SCORE_THRESHOLD) return;
    if (deposit > 0 && !hasPoints(deposit)) { toast(t('tNoPts')); return; }
    const s0 = score;
    if (deposit > 0) spendPoints(deposit);
    mem.creditBuilder = {
      active: true,
      deposit,
      limit: deposit > 0 ? 1000 : 300,
      monthsDone: 0,
      startMonth: curMonth(),
    };
    const s1 = creditReport().score;
    addLog('credit', `🛡️ Enrolled USCCG Credit Builder (${deposit > 0 ? `◆${deposit} Secured` : '◆0 Relief'}, $${mem.creditBuilder.limit} limit)`, { dPts: -deposit, dScore: s1 - s0 });
    save();
    renderTop();
    if (route === 'home') renderHome();
    renderBuilderDialog();
    toast(t('tBldStarted'));
  }

  function cancelCreditBuilder() {
    if (!mem.creditBuilder?.active) return;
    const s0 = creditReport().score;
    mem.creditBuilder = null;
    const s1 = creditReport().score;
    addLog('credit', 'Exited USCCG Credit Builder early (deposit/graduation bonus forfeited)', { dScore: s1 - s0 });
    save();
    renderTop();
    if (route === 'home') renderHome();
    renderBuilderDialog();
    toast(t('tBldCanceled'));
  }

  function renderBuilderDialog() {
    const cb = mem.creditBuilder;
    const isAct = Boolean(cb && cb.active);
    const rep = creditReport();
    const inCool = Boolean(mem.builderCoolUntil && curMonth() < mem.builderCoolUntil);
    const md = isAct ? Math.max(0, Math.min(3, Math.floor(Number(cb.monthsDone) || 0))) : 0;
    const isDep = isAct && (Number(cb.deposit) || 0) > 0;
    const cbLim = isAct ? Math.max(0, Math.floor(Number(cb.limit) || 0)) : 0;

    // 3-month projection sparkline (midpoint +15/mo, capped at builder max)
    const base = rep.score;
    const pts = [0, 1, 2, 3].map((i) => (isAct && i <= md ? base - (md - i) * 15 : base + Math.max(0, i - md) * 15));
    const lo = Math.min(...pts) - 10, hi = Math.max(...pts) + 10;
    const W = 220, Hh = 74;
    const xy = pts.map((v, i) => [12 + i * ((W - 24) / 3), 8 + (Hh - 26) * (1 - (v - lo) / Math.max(1, hi - lo))]);
    const path = xy.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    const area = `${path} L${xy[3][0].toFixed(1)} ${Hh - 16} L${xy[0][0].toFixed(1)} ${Hh - 16} Z`;
    const lbls = [t('bldNow'), 'M1', 'M2', `M3`];
    const spark = `
      <svg class="bld-spark" viewBox="0 0 ${W} ${Hh}" aria-hidden="true">
        <defs><linearGradient id="bsg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5FD3A0" stop-opacity=".35"/><stop offset="1" stop-color="#5FD3A0" stop-opacity="0"/></linearGradient></defs>
        <path d="${area}" fill="url(#bsg)"/>
        ${md > 0 ? `<path d="${xy.slice(0, md + 1).map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')}" fill="none" stroke="#5FD3A0" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
        <path d="${xy.slice(md).map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')}" fill="none" stroke="#5FD3A0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="4 4" opacity=".85"/>
        ${xy.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === (isAct ? md : 0) ? 4.5 : 3}" class="${i <= md && isAct ? 'done' : i === 0 ? 'done' : ''}"/>
        <text x="${p[0].toFixed(1)}" y="${Hh - 3}" text-anchor="middle">${esc(lbls[i])}</text>
        <text x="${p[0].toFixed(1)}" y="${(p[1] - 8).toFixed(1)}" text-anchor="middle" class="v">${Math.round(pts[i])}</text>`).join('')}
      </svg>`;

    const plan = (key, dep, lim, reb, grad, primary) => `
      <div class="bld-plan ${primary ? 'primary' : ''}">
        <div class="bp-head"><b>${esc(t(key === 'free' ? 'bldPlanFree' : 'bldPlanDep'))}</b><span class="bp-lim">$${fmt(lim)}</span></div>
        <dl>
          <div><dt>${esc(t('bldRowDep'))}</dt><dd>${dep ? `◆${fmt(dep)}` : '◆0'}</dd></div>
          <div><dt>${esc(t('bldRowReb'))}</dt><dd class="g">+◆${fmt(reb)}</dd></div>
          <div><dt>${esc(t('bldRowGrad'))}</dt><dd class="g">+◆${fmt(grad)}</dd></div>
        </dl>
        <button type="button" class="${primary ? 'btn-gold' : 'btn-line'} bp-btn ${!primary && !hasPoints(dep) ? 'poor' : ''}" id="${key === 'free' ? 'bldFreeBtn' : 'bldDepBtn'}">${esc(t('bldPick'))}</button>
      </div>`;

    let actionArea = '';
    if (isAct) {
      actionArea = `
        <div class="bld-steps">
          ${[1, 2, 3].map((i) => `<div class="bs ${i <= md ? 'done' : i === md + 1 ? 'cur' : ''}"><i>${i <= md ? '✓' : i}</i><span>M${i}</span><small>+◆${fmt(isDep ? 1200 : 900)}</small></div>`).join('<span class="bs-line"></span>')}
          <span class="bs-line"></span>
          <div class="bs grad"><i>🎓</i><span>${esc(t('bldGrad'))}</span><small>+◆${fmt(isDep ? 3000 : 1800)}</small></div>
        </div>
        <button type="button" class="bld-exit" id="bldCancelBtn">${esc(t('bldExit'))}</button>`;
    } else if (inCool) {
      actionArea = `<p class="refer-hint err">${esc(t('bldCoolNote', { ym: mem.builderCoolUntil }))}</p>`;
    } else {
      actionArea = `<div class="bld-plans">${plan('free', 0, 300, 900, 1800, true)}${plan('dep', 500, 1000, 1200, 3000, false)}</div>`;
    }

    $('builderDialogBody').innerHTML = `
      <div class="bld-head">
        <p class="eyebrow">${esc(t('bldEyebrow'))}</p>
        <h2 id="bldTitle">${esc(t('bldTitle'))}</h2>
      </div>
      <div class="bld-hero">
        <div class="bld-card-art">
          <div class="bld-art-top"><span>USCCG SECURED</span><span class="bld-chip"></span></div>
          <div class="bld-art-mid">Credit Builder</div>
          <div class="bld-art-bot"><span>FICO ${Number(rep.score) || 0}</span><span>${isAct ? `${md}/3 · $${fmt(cbLim)}` : '0 HP'}</span></div>
        </div>
        <div class="bld-proj">
          <small>${esc(t('bldProjTitle'))}</small>
          ${spark}
        </div>
      </div>
      <div class="bld-stats">
        <div><b>0</b><small>${esc(t('bldStatHp'))}</small></div>
        <div class="up"><b>+12–18</b><small>${esc(t('bldStatSc'))}</small></div>
        <div class="up"><b>−12%</b><small>${esc(t('bldStatUtil'))}</small></div>
        <div class="gold"><b>◆${isAct ? fmt(isDep ? 1200 : 900) : '900+'}</b><small>${esc(t('bldStatReb'))}</small></div>
      </div>
      <div class="bld-locks">
        <span class="bl-k">${esc(t('bldLocksTitle'))}</span>
        ${['bldLock1', 'bldLock2', 'bldLock3', 'bldLock4'].map((k) => `<span class="bl-chip"><svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>${esc(t(k))}</span>`).join('')}
      </div>
      ${actionArea}`;

    $('bldFreeBtn')?.addEventListener('click', () => enrollCreditBuilder(0));
    $('bldDepBtn')?.addEventListener('click', () => enrollCreditBuilder(500));
    $('bldCancelBtn')?.addEventListener('click', cancelCreditBuilder);
  }

  function openBuilderDialog() {
    renderBuilderDialog();
    $('builderDialog').showModal();
  }

  /* ---------------- Background Audit Log Viewer ---------------- */
  let logFilter = 'all';
  function formatLogsAsText(list) {
    return (list || []).map((x) => {
      const deltas = [
        x.dPts ? `${x.dPts > 0 ? '+' : ''}◆${fmt(x.dPts)}` : '',
        x.dScore ? `FICO ${x.dScore > 0 ? '+' : ''}${x.dScore}` : '',
      ].filter(Boolean).join(' | ');
      return `[${x.sim} ${x.ts}] [${x.cat.toUpperCase()}] ${x.msg}${deltas ? ` (${deltas})` : ''}`;
    }).join('\n');
  }

  function renderLogDialog() {
    const all = mem.logs || [];
    const filtered = all.filter((x) => {
      if (logFilter === 'all') return true;
      if (logFilter === 'apply') return x.cat === 'apply' || x.cat === 'recon' || x.cat === 'draw';
      if (logFilter === 'credit') return x.cat === 'credit';
      if (logFilter === 'market') return x.cat === 'market' || x.cat === 'mail';
      if (logFilter === 'event') return x.cat === 'event' || x.cat === 'system';
      if (logFilter === 'lounge') return x.cat === 'lounge';
      return true;
    });
    const tabs = [
      ['all', t('logAll')], ['apply', t('logApply')], ['credit', t('logCredit')],
      ['market', t('logMarket')], ['event', t('logEvent')], ['lounge', t('logLounge')],
    ];

    $('logDialogBody').innerHTML = `
      <div class="log-head">
        <p class="eyebrow">${esc(t('logEyebrow'))}</p>
        <h2 id="logTitle">${esc(t('logTitle'))} <span class="page-count" style="font-size:14px">${all.length}</span></h2>
        <p class="lounge-sub">${esc(t('logSub'))}</p>
      </div>
      <div class="log-toolbar">
        <div class="log-filters">
          ${tabs.map(([id, lbl]) => `<button type="button" class="f-btn ${logFilter === id ? 'active' : ''}" data-logf="${id}">${esc(lbl)}</button>`).join('')}
        </div>
        <div class="data-row">
          <button type="button" class="btn-line" style="height:32px;padding:0 12px;font-size:12px" id="logCopyBtn">${esc(t('logCopy'))}</button>
          <button type="button" class="btn-line" style="height:32px;padding:0 12px;font-size:12px" id="logExportBtn">${esc(t('logExport'))}</button>
          <button type="button" class="btn-line" style="height:32px;padding:0 12px;font-size:12px" id="logClearBtn">${esc(t('logClear'))}</button>
        </div>
      </div>
      <div class="log-list">
        ${filtered.length ? filtered.map((x) => {
          const dPts = Number(x?.dPts) || 0;
          const dScore = Number(x?.dScore) || 0;
          const catStr = String(x?.cat || 'system').replace(/[^a-z0-9_-]/gi, '').slice(0, 20) || 'system';
          return `
          <div class="log-row">
            <div class="log-meta">
              <span class="log-cat c-${esc(catStr)}">${esc(catStr.toUpperCase())}</span>
              <span>${esc(x?.sim)} · ${esc(x?.ts)}</span>
              ${(dPts || dScore) ? `<span class="log-deltas">
                ${dPts ? `<b class="${dPts > 0 ? 'pos' : 'neg'}">${dPts > 0 ? '+' : ''}◆${fmt(dPts)}</b>` : ''}
                ${dScore ? `<b class="${dScore > 0 ? 'pos' : 'neg'}">FICO ${dScore > 0 ? '+' : ''}${fmt(dScore)}</b>` : ''}
              </span>` : ''}
            </div>
            <div class="log-msg">${esc(x?.msg)}</div>
          </div>`;
        }).join('') : `<p class="empty-line" style="padding:24px 0">${esc(t('logEmpty'))}</p>`}
      </div>`;

    $('logDialogBody').querySelectorAll('[data-logf]').forEach((b) => {
      b.addEventListener('click', () => { logFilter = b.dataset.logf; renderLogDialog(); });
    });
    $('logCopyBtn')?.addEventListener('click', () => copyText(formatLogsAsText(filtered) || '(empty)'));
    $('logExportBtn')?.addEventListener('click', () => downloadTxt(`usccg-bank-log-${todayStr()}.txt`, formatLogsAsText(all) || '(empty)'));
    $('logClearBtn')?.addEventListener('click', () => {
      mem.logs = [];
      save();
      toast(t('logCleared'));
      renderLogDialog();
    });
  }

  function openLogDialog() {
    renderLogDialog();
    $('logDialog').showModal();
  }

  /* ---------------- 3D Physical Envelope Motion & Reflective Plastic Glare Engine ---------------- */
  function bindEnvTilt() {
    const stage = $('stage');
    const tilt = $('envTilt');
    const envEl = $('envelope');
    const shadowEl = $('envShadow');
    if (!stage || !tilt || !envEl) return;

    let ptrActive = false;
    let ptrX = 0; // -0.5 .. +0.5
    let ptrY = 0; // -0.5 .. +0.5
    let curRx = 0, curRy = 0, curRz = 0, curTy = 0;
    let rafId = 0;
    let lastT = 0;

    const updatePointer = (clientX, clientY) => {
      const r = stage.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      ptrX = clamp((clientX - r.left) / r.width - 0.5, -0.5, 0.5);
      ptrY = clamp((clientY - r.top) / r.height - 0.5, -0.5, 0.5);
      ptrActive = true;
    };

    stage.addEventListener('pointermove', (e) => updatePointer(e.clientX, e.clientY), { passive: true });
    stage.addEventListener('pointerdown', (e) => updatePointer(e.clientX, e.clientY), { passive: true });
    stage.addEventListener('pointerleave', () => { ptrActive = false; });
    stage.addEventListener('pointercancel', () => { ptrActive = false; });
    stage.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') ptrActive = false; });

    // Home mailbox stack subtle 3D parallax + plastic window glint
    const homeStack = $('homeStack');
    if (homeStack) {
      homeStack.addEventListener('pointermove', (e) => {
        if (animSpeed === 'none' || prefersReducedMotion()) return;
        const r = homeStack.getBoundingClientRect();
        const nx = clamp((e.clientX - r.left) / Math.max(1, r.width) - 0.5, -0.5, 0.5);
        const ny = clamp((e.clientY - r.top) / Math.max(1, r.height) - 0.5, -0.5, 0.5);
        homeStack.style.setProperty('--hs-rx', `${(-ny * 12).toFixed(2)}deg`);
        homeStack.style.setProperty('--hs-ry', `${(nx * 14).toFixed(2)}deg`);
        homeStack.style.setProperty('--glare-x', `${(50 + nx * 90).toFixed(1)}%`);
        homeStack.style.setProperty('--glare-y', `${(50 + ny * 90).toFixed(1)}%`);
      }, { passive: true });
      homeStack.addEventListener('pointerleave', () => {
        homeStack.style.setProperty('--hs-rx', '0deg');
        homeStack.style.setProperty('--hs-ry', '0deg');
      });
    }

    const resetNeutral = () => {
      tilt.style.transform = '';
      envEl.style.setProperty('--glare-x', '50%');
      envEl.style.setProperty('--glare-y', '45%');
      if (shadowEl) shadowEl.style.transform = '';
      if (homeStack) {
        homeStack.style.setProperty('--hs-rx', '0deg');
        homeStack.style.setProperty('--hs-ry', '0deg');
      }
    };

    const shouldRun = () => {
      if (document.hidden || route !== 'draw') return false;
      const scene = $('envScene');
      if (!scene || scene.hidden) return false;
      return animSpeed !== 'none' && !prefersReducedMotion();
    };

    const tick3D = (nowT) => {
      rafId = 0;
      if (!shouldRun()) {
        if (animSpeed === 'none' || prefersReducedMotion()) resetNeutral();
        lastT = 0;
        return;
      }

      const dt = lastT ? clamp(nowT - lastT, 4, 50) : 16.6667;
      lastT = nowT;
      const tSec = nowT * 0.001;
      // Continuous ambient 3D Lissajous sway when untouched — showcases 3D paper edges & sweeping plastic glare!
      const idleRy = Math.sin(tSec * 0.78) * 9.0 + Math.sin(tSec * 0.31) * 2.5;
      const idleRx = Math.cos(tSec * 0.58) * 5.8;
      const idleTy = Math.sin(tSec * 1.15) * 5.5;

      let targetRx = idleRx;
      let targetRy = idleRy;
      let targetRz = Math.sin(tSec * 0.45) * 0.7;
      let targetTy = idleTy;

      if (envLaunching) {
        // Smooth glide to flat neutral during letter launch — zero snap jump or fighting flipOut!
        targetRx = 0;
        targetRy = 0;
        targetRz = 0;
        targetTy = 8;
      } else if (tearing || phase === 'opening') {
        // Forceful live 3D counter-torque while ripping across perforation!
        const p = clamp(tearP, 0, 1);
        const isTorn = envEl.classList.contains('torn');
        const pullTwist = isTorn ? 0 : (-7 + p * 22);
        const pitchBack = isTorn ? 9.5 : (4.5 + p * 6.5);
        targetRy = pullTwist + (ptrActive ? ptrX * 10 : 0);
        targetRx = pitchBack + (ptrActive ? -ptrY * 8 : 0);
        targetRz = isTorn ? 0 : (-1.2 - p * 2.8);
        targetTy = isTorn ? 5 : (-p * 4.5);
      } else if (ptrActive) {
        // Responsive mouse / touch 3D inspection blended smoothly over subtle float
        targetRy = ptrX * 26 + idleRy * 0.22;
        targetRx = -ptrY * 18 + idleRx * 0.22;
        targetRz = ptrX * 1.6;
        targetTy = idleTy * 0.45;
      }

      const baseSmooth = envLaunching ? 0.30 : (tearing || ptrActive) ? 0.17 : 0.075;
      const smooth = 1 - Math.pow(1 - baseSmooth, dt / 16.6667);
      curRx += (targetRx - curRx) * smooth;
      curRy += (targetRy - curRy) * smooth;
      curRz += (targetRz - curRz) * smooth;
      curTy += (targetTy - curTy) * smooth;

      tilt.style.transform = `translate3d(0, ${curTy.toFixed(2)}px, 0) rotateX(${curRx.toFixed(2)}deg) rotateY(${curRy.toFixed(2)}deg) rotateZ(${curRz.toFixed(2)}deg)`;

      // Drive reflective cellophane window glare & soft directional paper lighting from actual 3D angle!
      const gx = clamp(50 + curRy * 4.6, -25, 125);
      const gy = clamp(50 - curRx * 5.2, -15, 115);
      envEl.style.setProperty('--glare-x', `${gx.toFixed(1)}%`);
      envEl.style.setProperty('--glare-y', `${gy.toFixed(1)}%`);
      envEl.style.setProperty('--tilt-ry', curRy.toFixed(2));
      envEl.style.setProperty('--tilt-rx', curRx.toFixed(2));

      if (shadowEl) {
        const sx = clamp(1 - Math.abs(curRx) * 0.008 - curTy * 0.006, 0.86, 1.06);
        shadowEl.style.transform = `translateX(${(-curRy * 1.45).toFixed(1)}px) scaleX(${sx.toFixed(3)})`;
      }
      rafId = requestAnimationFrame(tick3D);
    };

    syncEnvTiltLoop = () => {
      if (!shouldRun()) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        lastT = 0;
        if (animSpeed === 'none' || prefersReducedMotion()) resetNeutral();
        return;
      }
      if (!rafId) rafId = requestAnimationFrame(tick3D);
    };

    try {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq && typeof mq.addEventListener === 'function') mq.addEventListener('change', syncEnvTiltLoop);
    } catch (_) {}

    syncEnvTiltLoop();
  }

  function markImgLoaded(img) {
    if (!img || img.tagName !== 'IMG') return;
    const wrap = img.closest('.dx-art, .sell-art-wrap, .face.front');
    if (wrap) wrap.classList.add('img-loaded');
    if (img.closest('.rc')) img.classList.add('img-loaded');
  }

  /* ---------------- Boot ---------------- */
  function init() {
    const gf = $('gfontsCss');
    if (gf && gf.media !== 'all') gf.media = 'all';

    document.addEventListener('load', (e) => {
      if (e.target && e.target.tagName === 'IMG') markImgLoaded(e.target);
    }, true);
    document.addEventListener('error', (e) => {
      if (e.target && e.target.tagName === 'IMG') markImgLoaded(e.target);
    }, true);

    applyStaticI18n();
    bindTear();
    bindEnvTilt();

    $('settingsBtn')?.addEventListener('click', openDataDialog);
    $('sfxToggleBtn')?.addEventListener('click', () => {
      SFX.toggle();
      syncSfxButton();
      if ($('dataDialog')?.open) renderDataDialog();
    });
    $('adminBadgeBtn')?.addEventListener('click', openDataDialog);

    // Tactile global delegated UI click/tab sound (skips controls that emit their own dedicated SFX)
    document.addEventListener('click', (e) => {
      const target = e.target && e.target.closest
        ? e.target.closest('button, a, .rc, .dex-card, .adm-switch, [role="tab"]')
        : null;
      if (!target) return;
      if (target.disabled || target.closest('#envelope, .card-stage, .c3d-wrap, #sfxToggleBtn, [data-set-sfx], #mailBtn, #dailyBtn, #postClaimBtn, .ms-claim-btn, [data-buy], [data-item]')) return;
      if (target.matches('.nav a, .dock a, .f-btn, .type-pill, .pull-btn, .adm-switch, [data-set-lang], [data-set-speed], [role="tab"]')) {
        SFX.tab();
      } else {
        SFX.click();
      }
    }, { passive: true });
    $('openCalBtn')?.addEventListener('click', openCalendarDialog);
    $('kpiCardsBtn')?.addEventListener('click', () => { mtab = 'sell'; go('market'); });
    $('kpi524Btn')?.addEventListener('click', openCalendarDialog);
    $('cardDialog')?.addEventListener('close', () => { activeHeldUid = null; });
    $('openLoungeBtn')?.addEventListener('click', () => openLoungeDialog());
    $('restLoungeBtn')?.addEventListener('click', () => openLoungeDialog());
    $('loungeDialog')?.addEventListener('close', stopArcade);
    $('restMarketBtn')?.addEventListener('click', () => { mtab = 'svc'; });
    $('claimAllMailBtn')?.addEventListener('click', (e) => claimAllMail(e.currentTarget));
    $('emptyClaimAllBtn')?.addEventListener('click', (e) => claimAllMail(e.currentTarget));
    $('mailBtn').addEventListener('click', (e) => claimMail(e.currentTarget));
    $('emptyClaimBtn').addEventListener('click', (e) => claimMail(e.currentTarget));
    $('postBtn').addEventListener('click', openPostOffice);
    $('emptyPostBtn').addEventListener('click', openPostOffice);
    $('quarterBtn')?.addEventListener('click', openQuarterCrate);
    $('emptyQuarterBtn')?.addEventListener('click', openQuarterCrate);
    $('postClaimBtn').addEventListener('click', (e) => claimPostOffice(e.currentTarget));
    $('postGoDraw').addEventListener('click', () => { $('postDialog').close(); });
    $('dailyBtn').addEventListener('click', (e) => claimDaily(e.currentTarget));
    $('waitMonthBtn')?.addEventListener('click', waitOneMonth);
    $('emptyNextMonthBtn')?.addEventListener('click', waitOneMonth);

    $('referRedeemBtn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.classList.add('is-loading');
      try {
        if (await redeemReferInput($('referInput').value, false)) $('referInput').value = '';
      } finally {
        btn.classList.remove('is-loading');
      }
    });
    $('referInput')?.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter' && await redeemReferInput($('referInput').value, false)) $('referInput').value = '';
    });

    $('factorTipToggle').addEventListener('click', (e) => {
      showFactorTips = !showFactorTips;
      const btn = e.currentTarget;
      btn.setAttribute('aria-expanded', String(showFactorTips));
      btn.textContent = showFactorTips ? t('rulesHide') : t('rulesShow');
      $('factors').classList.toggle('show-tips', showFactorTips);
    });

    $('typeBar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-type]');
      if (!b || busy || phase !== 'idle') return;
      selType = b.dataset.type;
      renderTypeBar();
      showEnvelope('preq');
    });

    $('pullSwitch').addEventListener('click', (e) => {
      const oe = e.target.closest('[data-open-every]');
      if (oe) {
        if (busy || phase !== 'idle' || totalEnvelopes() <= 0) return;
        const ep = previewOpenEverythingBatch();
        if (ep.envUsed > 1) $('envelope').classList.add('bundle');
        openEveryRequested = true;
        autoTear();
        return;
      }
      const oa = e.target.closest('[data-open-all]');
      if (oa) {
        if (busy || phase !== 'idle' || envCount(selType) <= 0) return;
        const prev = previewOpenAllBatch(selType);
        if (prev.envUsed > 1) $('envelope').classList.add('bundle');
        openAllRequested = true;
        autoTear();
        return;
      }
      const b = e.target.closest('.pull-btn[data-qty]');
      if (!b || busy || phase !== 'idle') return;
      if (!ENV_TYPES[selType].allowTen) { pullQty = 1; toast(t('tOnlyStd10')); return; }
      const q = Number(b.dataset.qty);
      if (q === 10 && envCount(selType) < 10) {
        toast(t('tNeed10', { n: envCount(selType) }));
        return;
      }
      pullQty = q;
      showEnvelope('preq');
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.elig-help.open').forEach((w) => {
          w.classList.remove('open');
          w.querySelector('[data-elig-q]')?.setAttribute('aria-expanded', 'false');
        });
      } else if (e.key === 'Enter' || e.key === ' ') {
        const tgt = e.target;
        if (tgt?.matches?.('[data-held-open]')) {
          e.preventDefault();
          openHeldCardModal(tgt.dataset.heldOpen);
        } else if (tgt?.matches?.('[data-card]') && tgt.tagName !== 'BUTTON' && tgt.tagName !== 'A') {
          e.preventDefault();
          openCard(tgt.dataset.card);
        } else if (tgt?.matches?.('[data-flip]') && tgt.tagName !== 'BUTTON' && tgt.tagName !== 'A') {
          e.preventDefault();
          tgt.click();
        }
      }
    });

    document.addEventListener('click', (e) => {
      const navA = e.target.closest('a[href^="#"]');
      if (navA) {
        const targetRoute = navA.getAttribute('href').slice(1);
        if (['home', 'draw', 'dex', 'trophy', 'market', 'redeem'].includes(targetRoute)) {
          // ALWAYS navigate cleanly so clicking Home / Brand / Dock / Points Chip NEVER gets stuck!
          e.preventDefault();
          go(targetRoute);
          return;
        }
      }
      const eq = e.target.closest('[data-elig-q]');
      if (eq) {
        e.stopPropagation();
        const wrap = eq.closest('.elig-help');
        const wasOpen = wrap.classList.contains('open');
        document.querySelectorAll('.elig-help.open').forEach((w) => {
          w.classList.remove('open');
          w.querySelector('[data-elig-q]')?.setAttribute('aria-expanded', 'false');
        });
        if (!wasOpen) {
          const pop = wrap.querySelector('[data-elig-lazy]');
          if (pop) {
            const idx = Number(pop.dataset.eligLazy);
            const o = cur?.offers?.[idx];
            if (o && o.card) pop.innerHTML = preRuleTooltipHtml(o.card, effectiveOfferDate(o), offerRuleOpts(o));
          }
          wrap.classList.add('open');
          eq.setAttribute('aria-expanded', 'true');
        }
        return;
      }
      if (!e.target.closest('.elig-help')) {
        document.querySelectorAll('.elig-help.open').forEach((w) => {
          w.classList.remove('open');
          w.querySelector('[data-elig-q]')?.setAttribute('aria-expanded', 'false');
        });
      }
      const sh = e.target.closest('[data-share-card]');
      if (sh) { shareCardRecord(sh.dataset.shareCard, sh.dataset.shareUid, sh); return; }
      const cal = e.target.closest('[data-open-cal]');
      if (cal) { openCalendarDialog(); return; }
      const cp = e.target.closest('[data-copy]');
      if (cp) {
        if (cp.dataset.invCode) {
          ensureInviteRegistered();
        }
        if (cp.dataset.refCode && ONLINE) {
          ONLINE.createRefer(cp.dataset.refCode, cp.dataset.refCard, mem.saveId);
        }
        copyText(cp.dataset.copy);
        return;
      }
      const card = e.target.closest('[data-card]');
      if (card) { openCard(card.dataset.card); return; }
      const buy = e.target.closest('[data-buy]');
      if (buy) { buyEnvelope(buy.dataset.buy, Number(buy.dataset.bqty || 1), buy); return; }
      const item = e.target.closest('[data-item]');
      if (item) { buyItem(item.dataset.item, item); return; }
      const sw = e.target.closest('[data-swipe-card]');
      if (sw) { swipeZeroAfCard(sw.dataset.swipeCard, sw); return; }
      const pc = e.target.closest('[data-pc]');
      if (pc) { openProductChangeDialog(pc.dataset.pc); return; }
      const sell = e.target.closest('[data-sell]');
      if (sell) { sellCard(sell.dataset.sell, sell); return; }
      const held = e.target.closest('[data-held-open]');
      if (held) { openHeldCardModal(held.dataset.heldOpen); return; }
      const mt = e.target.closest('[data-mtab]');
      if (mt) {
        const nextTab = mt.dataset.mtab;
        if (nextTab !== mtab) {
          runViewTransition(() => { mtab = nextTab; renderMarket(); }, 'none');
        } else {
          renderMarket();
        }
        if (nextTab === 'refer') {
          ensureInviteRegistered();
          pollReferRewards(false, 20_000);
        }
        return;
      }
      const dt = e.target.closest('[data-dtab]');
      if (dt) {
        const nextDtab = dt.dataset.dtab;
        if (nextDtab && nextDtab !== dexTab) {
          runViewTransition(() => { dexTab = nextDtab; renderDex(); }, 'none');
        } else {
          renderDex();
        }
        return;
      }
      const trf = e.target.closest('[data-tfilter]');
      if (trf) {
        trophyFilter = trf.dataset.tfilter;
        document.querySelectorAll('[data-tfilter]').forEach((b) => {
          const isAct = b === trf;
          b.classList.toggle('active', isAct);
          b.setAttribute('aria-selected', String(isAct));
        });
        renderTrophies();
        return;
      }
      const ft = e.target.closest('#dexFilters [data-tier]');
      if (ft) {
        dexTier = ft.dataset.tier;
        document.querySelectorAll('#dexFilters [data-tier]').forEach((b) => b.classList.toggle('active', b === ft));
        renderDex();
        return;
      }
      const fo = e.target.closest('#dexFilters [data-own]');
      if (fo) {
        dexOwn = dexOwn === fo.dataset.own ? null : fo.dataset.own;
        document.querySelectorAll('#dexFilters [data-own]').forEach((b) => b.classList.toggle('active', b.dataset.own === dexOwn));
        renderDex();
        return;
      }
    });

    $('toast')?.addEventListener('click', hideToast);

    const wireLightDismiss = (dlg, canDismissFn, rvOnBackdrop) => {
      if (!dlg) return;
      dlg.addEventListener('cancel', (e) => {
        if (canDismissFn && !canDismissFn()) { e.preventDefault(); return; }
        if (!supportsTopLayerExit() && animSpeed !== 'none' && !prefersReducedMotion()) {
          e.preventDefault();
          closeSheet(dlg, rvOnBackdrop);
        }
      });
      // Always provide backdrop-tap fallback (mandatory for iOS Safari where closedby is unsupported)
      if (!('closedBy' in HTMLDialogElement.prototype)) {
        const outside = (e) => {
          const r = dlg.getBoundingClientRect();
          return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        let pressedOutside = false;
        dlg.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
        dlg.addEventListener('pointerup', (e) => {
          if (pressedOutside && outside(e) && (!canDismissFn || canDismissFn())) closeSheet(dlg, rvOnBackdrop);
        });
      }
    };

    [$('cardDialog'), $('postDialog'), $('dataDialog'), $('calendarDialog'), $('loungeDialog'), $('builderDialog'), $('logDialog'), $('redeemConfirmDialog')].forEach((dlg) => {
      if (!dlg) return;
      const canSwipe = dlg.id === 'loungeDialog' ? () => loungeView === 'menu' : null;
      dlg.querySelector('[data-close]')?.addEventListener('click', () => closeSheet(dlg));
      wireLightDismiss(dlg, null);
      bindSheetSwipe(dlg, canSwipe);
    });

    const evDlg = $('eventDialog');
    if (evDlg) {
      $('eventCloseBtn')?.addEventListener('click', () => { if (eventDismissible) closeSheet(evDlg); });
      wireLightDismiss(evDlg, () => eventDismissible);
      bindSheetSwipe(evDlg, () => eventDismissible);
    }

    const gDlg = $('guideDialog');
    if (gDlg) {
      wireLightDismiss(gDlg, null, 'backdrop');
      bindSheetSwipe(gDlg, null);
    }

    const mfDlg = $('monthFlipDialog');
    if (mfDlg) {
      mfDlg.addEventListener('close', () => {
        mfDlg.returnValue = '';
        monthFlipDocking = false;
        mfDlg.classList.remove('is-docking');
        if (pendingAnnivAfterFlip) {
          pendingAnnivAfterFlip = false;
          setTimeout(checkAnniversaryEvent, ms(220));
        }
      });
      mfDlg.addEventListener('click', (e) => {
        if (e.target === mfDlg) animateFlipCalToSide(mfDlg);
      });
    }

    // Hydrate lazy "?" rule tooltip on desktop hover / keyboard focus as well as click
    const hydrateEligPop = (target) => {
      const eq = target?.closest?.('[data-elig-q]');
      if (!eq) return;
      const pop = eq.closest('.elig-help')?.querySelector('[data-elig-lazy]');
      if (!pop) return;
      const idx = Number(pop.dataset.eligLazy);
      const o = cur?.offers?.[idx];
      if (o && o.card) pop.innerHTML = preRuleTooltipHtml(o.card, effectiveOfferDate(o), offerRuleOpts(o));
    };
    document.addEventListener('pointerover', (e) => hydrateEligPop(e.target));
    document.addEventListener('focusin', (e) => hydrateEligPop(e.target));

    window.addEventListener('hashchange', () => go(location.hash.slice(1) || 'home', { fromPop: true }));
    window.addEventListener('storage', (e) => {
      if (e.key === OFFLINE_KEY && getOfflineSeal()) renderOfflineScreen();
      if (e.key === KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && typeof parsed._sig === 'string' && /^v[23456]:/.test(parsed._sig) && parsed._sig !== computeSaveSig(parsed, parsed._sig.slice(0, 2))) {
            save();
            toast(t('tTamperWarn'));
          }
        } catch (_) {}
      }
    });
    document.addEventListener('visibilitychange', () => {
      syncEnvTiltLoop();
      if (!document.hidden) {
        checkOnlineSession(false).then((checked) => {
          if (!checked) ONLINE?.fetchServerNow(false).then(() => tickClaims());
          else tickClaims();
          pollReferRewards(false);
        });
      }
    });
    REDEEM_UI?.init({
      getMem: () => mem,
      save,
      renderTop,
      closeSheet,
      addLog,
      toast,
      esc,
      fmt,
      isEn: () => I18N.getLang() === 'en',
      isAdmin: () => Boolean(mem.adminMode),
      isSandbox: () => isAdminOn('infPoints'),
      addPoints: (pts) => { mem.points += Math.max(0, Math.round(Number(pts || 0))); },
      addEnv: (type, qty = 1) => addEnvelopesWithCap(type, qty, null),
      onMilestoneUnlocked: () => syncTravelWalletAndMilestones(true),
    });
    GUIDE?.init({
      cards: CARDS,
      byId: BY_ID,
      getMem: () => mem,
      getSnapshot: () => {
        const rep = creditReport();
        const r = R.evaluateAllRules(rep.ref, mem.accounts, mem.inquiries);
        const now = nowMs();
        const ym = curMonth();
        const qKey = curQuarter(ym);
        const noCd = isAdminOn('noCooldown');
        const mailReady = noCd || mem.mailClaimedMonth !== ym;
        const postReady = noCd || mem.postClaimedMonth !== ym;
        const quarterReady = noCd || mem.quarterClaimed !== qKey;
        const readyMailCount = (mailReady ? MAIL_QTY : 0) + (postReady ? POST_QTY : 0) + (quarterReady ? QUARTER_QTY : 0);
        const hasDailyReady = noCd || (mem.dailyLast !== todayStr(now) && now >= (mem.dailyNextAt || 0));
        const mw = getMonthWaitInfo(now);
        return {
          route,
          phase,
          fico: rep.score,
          chase524: r.chase524.count,
          trophiesTotal: TROPHIES.length,
          hasReadyMail: readyMailCount > 0 && (noCd || regularEnvelopeCount() < MAILBOX_CAP),
          readyMailCount,
          hasDailyReady,
          totalEnvelopes: totalEnvelopes(),
          canAdvanceMonth: mw.leftMs <= 0 && pendingPreqCount() === 0,
        };
      },
      isBlocked: () => Boolean(getOfflineSeal() || sessionLocked),
      isEn: () => I18N.getLang() === 'en',
      setLang: (lng) => {
        I18N.setLang(lng);
        refreshAllUI();
      },
      go,
      openDexTab: (tabName, tierFilter) => {
        dexTab = tabName || 'cards';
        if (tierFilter) dexTier = tierFilter;
        if (route === 'dex') renderDex();
        else go('dex');
      },
      openRedeemTab: (tabName) => {
        REDEEM_UI?.setTab?.(tabName || 'flights');
      },
      openCalendar: () => openCalendarDialog(),
      celebrateTour: () => FX?.launchConfetti?.('SSR'),
      toast,
      esc,
    });
    syncTravelWalletAndMilestones(false);

    setInterval(tickClaims, 1000);
    renderTop();

    const dismissAppLoader = () => {
      const ld = $('appLoader');
      if (!ld) return;
      requestAnimationFrame(() => {
        ld.classList.add('done');
        setTimeout(() => ld.remove(), 420);
      });
    };

    // If this device was sealed offline via Transfer Code or Anti-Clone Lock, keep screen active!
    if (getOfflineSeal()) {
      renderOfflineScreen();
      go('home');
      dismissAppLoader();
      return;
    }

    // Persist saveId & integrity seal cleanly for legacy saves upgrading seamlessly (zero data loss)
    if (pendingTamperAlert) {
      pendingTamperAlert = false;
      addLog('credit', `🚨 ${t('tTamperWarn')}`);
      setTimeout(() => toast(t('tTamperWarn')), 450);
    }
    save();
    checkOnlineSession(true).then(() => {
      tickClaims();
      pollReferRewards(true);
      maybeReportQualifiedPlay().then(() => loadSiteStats());
    });

    const urlParams = new URLSearchParams(location.search);
    const urlInv = urlParams.get('inv');
    if (urlInv) {
      go(location.hash.slice(1) || 'home');
      dismissAppLoader();
      redeemInviteCode(urlInv, true).then((ok) => {
        if (ok) go('draw');
        maybeShowOnboarding();
      });
      return;
    }

    const urlRef = urlParams.get('ref');
    if (urlRef) {
      go(location.hash.slice(1) || 'home');
      dismissAppLoader();
      redeemReferInput(urlRef, true).then((ok) => {
        if (ok) go('draw');
        maybeShowOnboarding();
      });
      return;
    }
    go(location.hash.slice(1) || 'home');
    dismissAppLoader();
    maybeShowOnboarding();
  }

  init();
})();
