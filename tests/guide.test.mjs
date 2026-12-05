import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function loadGuideContext() {
  const ctx = {
    window: {},
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    JSON,
    RegExp,
    Error,
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const rel of ['data/cards.js', 'data/travel.js', 'js/rules.js', 'js/redeem.js', 'js/guide.js']) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return ctx;
}

test('guide.js Career Ranks progress monotonically from Lv.1 Novice to Lv.6 Grandmaster', () => {
  const ctx = loadGuideContext();
  const G = ctx.USCCG_GUIDE;
  const E = ctx.USCCG_REDEEM;
  const cards = ctx.USCCG_CARDS;
  const urIds = cards.filter((c) => c.rep === 'UR').map((c) => c.id);

  assert.equal(G.CAREER_RANKS.length, 6);

  // 1. Fresh rookie profile -> Lv.1 Novice, 3 clear starter objectives
  const freshMem = {
    accounts: [],
    seen: [],
    trophies: [],
    stats: { opened: 0, approvedTotal: 0, monthsPassed: 0, maxScore: 750 },
    travel: E.blankTravel(),
  };
  const c1 = G.computeCareer(freshMem, {
    cards,
    fico: 750,
    chase524: 0,
    hasReadyMail: true,
    readyMailCount: 20,
    hasDailyReady: true,
  });
  assert.equal(c1.rank.lv, 1);
  assert.equal(c1.nextRank.lv, 2);
  assert.equal(c1.objectives.length, 3);
  assert.equal(c1.objectives[0].id, 'claim_supply');
  assert.equal(c1.objectives[1].id, 'tear_starter');
  assert.equal(c1.objectives[2].id, 'first_approval');

  // 2. 1 approved card + 3 opened envelopes -> Lv.2 5/24 Apprentice
  const lv2Mem = {
    accounts: [{ uid: 'a1', cardId: 'chase-sapphire-preferred', openDate: '2025-01-01', closedDate: null }],
    seen: cards.slice(0, 5).map((c) => c.id),
    trophies: ['first'],
    stats: { opened: 3, approvedTotal: 1, monthsPassed: 0, maxScore: 755 },
    travel: { ...E.blankTravel(), wallet: { UR: 75000 } },
  };
  const c2 = G.computeCareer(lv2Mem, { cards, fico: 755, chase524: 1, canAdvanceMonth: true });
  assert.equal(c2.rank.lv, 2);
  assert.ok(c2.objectives.some((o) => o.id === 'first_redeem'), 'should recommend redeeming ready points');
  assert.ok(c2.objectives.some((o) => o.id === 'golden_524'), 'should remind player of 5/24 golden slots');

  // 3. 5 approved cards + 15 Dex -> Lv.3 Points Strategist
  const lv3Mem = {
    accounts: Array.from({ length: 5 }, (_, i) => ({ uid: `a${i}`, cardId: cards[i].id, openDate: '2025-01-01', closedDate: null })),
    seen: cards.slice(0, 18).map((c) => c.id),
    trophies: ['first', 'five'],
    stats: { opened: 20, approvedTotal: 5, monthsPassed: 2, maxScore: 760 },
    travel: E.blankTravel(),
  };
  assert.equal(G.computeCareer(lv3Mem, { cards, fico: 760, chase524: 5 }).rank.lv, 3);

  // 4. 15 approved + 50 Dex + 1 flight booked -> Lv.4 First-Class Globetrotter
  const lv4Mem = {
    accounts: Array.from({ length: 15 }, (_, i) => ({ uid: `a${i}`, cardId: cards[i].id, openDate: '2025-01-01', closedDate: null })),
    seen: cards.slice(0, 55).map((c) => c.id),
    trophies: Array.from({ length: 8 }, (_, i) => `t${i}`),
    stats: { opened: 65, approvedTotal: 15, monthsPassed: 8, maxScore: 785 },
    travel: { ...E.blankTravel(), stats: { ...E.blankTravel().stats, flightsBooked: 1, bestCppX10: 28 } },
  };
  const c4 = G.computeCareer(lv4Mem, { cards, fico: 785, chase524: 5 });
  assert.equal(c4.rank.lv, 4);
  assert.ok(c4.objectives.some((o) => o.id === 'sweetspot_cpp'), 'should suggest 4.0+ cpp sweet spot');

  // 5. 800 FICO + 120 Dex + 15 Trophies + 3 Cities -> Lv.5 Forum High Roller
  const lv5Mem = {
    accounts: Array.from({ length: 22 }, (_, i) => ({ uid: `a${i}`, cardId: cards[i].id, openDate: '2025-01-01', closedDate: null })),
    seen: cards.slice(0, 130).map((c) => c.id),
    trophies: Array.from({ length: 18 }, (_, i) => `t${i}`),
    stats: { opened: 160, approvedTotal: 22, monthsPassed: 18, maxScore: 812 },
    travel: {
      ...E.blankTravel(),
      citiesUnlocked: ['TYO', 'PAR', 'MLE'],
      stats: { ...E.blankTravel().stats, flightsBooked: 2, hotelsBooked: 3, bestCppX10: 55 },
    },
  };
  assert.equal(G.computeCareer(lv5Mem, { cards, fico: 805, chase524: 3 }).rank.lv, 5);

  // 6. 250+ Dex + 8+ UR + 40+ Trophies + 12+ Milestones -> Lv.6 Grandmaster
  const seenSet = new Set([...urIds.slice(0, 10), ...cards.slice(0, 260).map((c) => c.id)]);
  const lv6Mem = {
    accounts: Array.from({ length: 45 }, (_, i) => ({ uid: `a${i}`, cardId: cards[i].id, openDate: '2025-01-01', closedDate: null })),
    seen: [...seenSet],
    trophies: Array.from({ length: 45 }, (_, i) => `t${i}`),
    stats: { opened: 400, approvedTotal: 45, monthsPassed: 36, maxScore: 835 },
    travel: {
      ...E.blankTravel(),
      citiesUnlocked: ['TYO', 'PAR', 'MLE', 'LON', 'NYC'],
      milestones: Array.from({ length: 14 }, (_, i) => `m${i}`),
      stats: { ...E.blankTravel().stats, flightsBooked: 6, hotelsBooked: 6, bestCppX10: 112 },
    },
  };
  const c6 = G.computeCareer(lv6Mem, { cards, fico: 835, chase524: 2 });
  assert.equal(c6.rank.lv, 6);
  assert.equal(c6.nextRank, null);
  assert.equal(c6.pillars.length, 4);
});

test('guide.js getRookiePreqTip & resolveActiveTourStep give context-aware rookie guidance', () => {
  const ctx = loadGuideContext();
  const G = ctx.USCCG_GUIDE;
  const cards = ctx.USCCG_CARDS;

  const chaseCard = cards.find((c) => c.issuer === 'Chase' && c.rep === 'SSR') || cards.find((c) => c.issuer === 'Chase');
  const amexUr = cards.find((c) => c.issuer !== 'Chase' && c.rep === 'UR');
  const fillerN = cards.find((c) => c.issuer !== 'Chase' && c.rep === 'N');

  const mem1 = { accounts: [{ cardId: 'discover-it' }], stats: { approvedTotal: 1 } };
  const rulesUnder524 = { chase524: { count: 2 } };

  const tipChase = G.getRookiePreqTip([{ card: chaseCard, isDummy: false }], mem1, rulesUnder524, false);
  assert.equal(tipChase.tone, 'gold');
  assert.match(tipChase.text, /5\/24/);

  const tipUr = G.getRookiePreqTip([{ card: amexUr, isDummy: false }], mem1, rulesUnder524, true);
  assert.equal(tipUr.tone, 'good');
  assert.match(tipUr.text, /Redeem/);

  const tipFiller = G.getRookiePreqTip([{ card: fillerN, isDummy: false }], mem1, rulesUnder524, false);
  assert.equal(tipFiller.tone, 'warn');
  assert.match(tipFiller.text, /先不申/);

  // Experienced player (>= 5 approvals) sees no rookie banner clutter
  const memVet = { accounts: Array.from({ length: 5 }, () => ({})), stats: { approvedTotal: 5 } };
  assert.equal(G.getRookiePreqTip([{ card: chaseCard, isDummy: false }], memVet, rulesUnder524, false), null);

  // 5-step interactive tour auto-advances past already completed milestones
  assert.equal(G.resolveActiveTourStep(0, { claimedAnySupply: false, phase: 'idle', openedEnvs: 0, approvedTotal: 0, visitedRedeem: false }), 0);
  assert.equal(G.resolveActiveTourStep(0, { claimedAnySupply: true, phase: 'idle', openedEnvs: 0, approvedTotal: 0, visitedRedeem: false }), 1);
  assert.equal(G.resolveActiveTourStep(0, { claimedAnySupply: true, phase: 'preq', openedEnvs: 1, approvedTotal: 0, visitedRedeem: false }), 2);
  assert.equal(G.resolveActiveTourStep(0, { claimedAnySupply: true, phase: 'idle', openedEnvs: 2, approvedTotal: 1, visitedRedeem: false }), 3);
  assert.equal(G.resolveActiveTourStep(0, { claimedAnySupply: true, phase: 'idle', openedEnvs: 2, approvedTotal: 1, visitedRedeem: true }), 4);
});

test('index.html & CSS wire helpGuideBtn, careerCompass, rookieCoach & reduced-motion spotlight cleanly', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('id="helpGuideBtn"'), 'top bar must expose #helpGuideBtn');
  assert.ok(html.includes('id="careerCompass"'), 'Home view must include #careerCompass');
  assert.ok(html.includes('id="rookieCoach"'), 'body must include #rookieCoach');
  assert.ok(html.includes('css/onboarding.css?v='), 'onboarding.css must be linked');
  assert.ok(html.includes('js/guide.js?v='), 'js/guide.js must be loaded before app.js');

  const fxCss = fs.readFileSync(path.join(ROOT, 'css/effects.css'), 'utf8');
  assert.match(fxCss, /:root\[data-speed="none"\]\s+\[data-tour-spot="1"\]/, 'data-speed="none" must disable infinite spotlight pulse');
});
