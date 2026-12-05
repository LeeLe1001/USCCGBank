import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import { CARD_BONUS_PTS, UR_CARD_IDS } from '../functions/api/_card_bonus.js';
import { readJson, timingSafeStrEq, verifySaveAuth, sha256Hex, resetRateLimitsForTest } from '../functions/api/_util.js';
import { onRequestPost as sessionVerifyPost } from '../functions/api/session/verify.js';
import { onRequestPost as transferIssuePost } from '../functions/api/transfer/issue.js';
import { onRequestPost as transferRedeemPost } from '../functions/api/transfer/redeem.js';
import { onRequestPost as inviteRegisterPost } from '../functions/api/invite/register.js';
import { onRequestPost as inviteRedeemPost } from '../functions/api/invite/redeem.js';
import { onRequestPost as inviteActivatePost } from '../functions/api/invite/activate.js';
import { onRequestPost as referCreatePost } from '../functions/api/refer/create.js';
import { onRequestPost as referRedeemPost } from '../functions/api/refer/redeem.js';
import { onRequestPost as referApprovePost } from '../functions/api/refer/approve.js';
import { onRequestPost as autoGiftsPost } from '../functions/api/stats/auto-gifts.js';
import { onRequestGet as statsGet } from '../functions/api/stats.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function loadBrowserScripts(relPaths) {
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
    Uint8Array,
    Int32Array,
    DataView,
    TextEncoder,
    TextDecoder,
    CompressionStream: globalThis.CompressionStream,
    DecompressionStream: globalThis.DecompressionStream,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    crypto: globalThis.crypto,
    Promise,
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const rel of relPaths) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return ctx;
}

function createSqliteD1() {
  const sqlite = new DatabaseSync(':memory:');
  const schema = fs.readFileSync(path.join(ROOT, 'schema.sql'), 'utf8');
  sqlite.exec(schema);

  function makeStmt(sql, params = []) {
    return {
      sql,
      params,
      bind(...args) {
        return makeStmt(sql, args);
      },
      async first(col) {
        const row = sqlite.prepare(sql).get(...params);
        if (!row) return null;
        return col ? row[col] : row;
      },
      async all() {
        const rows = sqlite.prepare(sql).all(...params);
        return { success: true, results: rows, meta: { changes: 0 } };
      },
      async run() {
        const res = sqlite.prepare(sql).run(...params);
        return {
          success: true,
          results: [],
          meta: {
            changes: Number(res.changes || 0),
            last_row_id: Number(res.lastInsertRowid || 0),
          },
        };
      },
    };
  }

  return {
    sqlite,
    prepare(sql) {
      return makeStmt(sql, []);
    },
    async exec(sql) {
      sqlite.exec(sql);
      return { count: 1 };
    },
    async batch(stmts) {
      const out = [];
      sqlite.exec('BEGIN');
      try {
        for (const s of stmts) {
          const trimmed = s.sql.trim().toUpperCase();
          if (trimmed.startsWith('SELECT')) {
            out.push(await s.all());
          } else {
            out.push(await s.run());
          }
        }
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

function postReq(urlPath, body, ip = '203.0.113.10') {
  return new Request(`https://usccgbank.skytrace.uk${urlPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': ip,
    },
    body: JSON.stringify(body),
  });
}

/* =========================================================================
 * 1. Catalog, Server Bonus Table & Asset Parity
 * ========================================================================= */
test('catalog has 357 cards, zero dead fields, 100% parity with _card_bonus.js and assets/cards/', () => {
  const ctx = loadBrowserScripts(['data/cards.js']);
  const cards = ctx.USCCG_CARDS;
  assert.equal(cards.length, 357);

  const ids = new Set();
  const deadFields = ['applyTiers', 'issuerSlug', 'waived', 'currency', 'athVal', 'beyondOffer', 'beyondVal'];
  const urFromCards = new Set();
  const referencedImgs = new Set();

  for (const c of cards) {
    assert.ok(c.id && !ids.has(c.id), `duplicate or empty card id: ${c.id}`);
    ids.add(c.id);
    assert.ok(c.bonusBase && typeof c.bonusBase === 'object', `missing bonusBase on ${c.id}`);
    assert.equal('athVal' in c.bonusBase, false, `dead bonusBase.athVal on ${c.id}`);
    for (const f of deadFields) {
      assert.equal(f in c, false, `dead field ${f} present on ${c.id}`);
    }
    assert.ok(Object.prototype.hasOwnProperty.call(CARD_BONUS_PTS, c.id), `missing in CARD_BONUS_PTS: ${c.id}`);
    if (c.rep === 'UR') urFromCards.add(c.id);

    const rel = c.img.split('?')[0];
    referencedImgs.add(rel);
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `missing image file: ${rel}`);
  }

  assert.equal(Object.keys(CARD_BONUS_PTS).length, 357);
  assert.deepEqual([...urFromCards].sort(), [...UR_CARD_IDS].sort());
  assert.equal(UR_CARD_IDS.size, 18);

  const onDisk = fs.readdirSync(path.join(ROOT, 'assets/cards')).map((f) => `assets/cards/${f}`);
  const orphans = onDisk.filter((rel) => !referencedImgs.has(rel));
  assert.deepEqual(orphans, [], `orphan card images found: ${orphans.join(', ')}`);
});

/* =========================================================================
 * 2. US Credit Rules (js/rules.js)
 * ========================================================================= */
test('credit rules: WF 1/6, Chase 2/30, AmEx 5+5, Chase 5/24 Black Star & MDD, Barclays 6/24, 5/24 jump', () => {
  const ctx = loadBrowserScripts(['data/cards.js', 'js/rules.js']);
  const R = ctx.USCCG_RULES;
  const toAcct = (c, openDate, extra = {}) => ({
    cardId: c.id,
    name: c.name,
    issuer: c.issuer,
    segment: c.segment,
    isCharge: Boolean(c.isCharge),
    openDate,
    closedDate: null,
    ...extra,
  });

  const chaseCard = ctx.USCCG_CARDS.find((c) => c.id === 'chase-sapphire-preferred')
    || ctx.USCCG_CARDS.find((c) => c.issuer === 'Chase' && c.segment === 'personal' && !R.isChaseCobrand(c));
  const chaseCobrand = ctx.USCCG_CARDS.find((c) => c.id === 'chase-world-of-hyatt')
    || ctx.USCCG_CARDS.find((c) => c.issuer === 'Chase' && R.isChaseCobrand(c));
  const chaseBiz = ctx.USCCG_CARDS.find((c) => c.issuer === 'Chase' && c.segment === 'business');
  const wfPersonal = ctx.USCCG_CARDS.find((c) => c.issuer === 'Wells Fargo' && c.segment === 'personal');
  const wfBiz = ctx.USCCG_CARDS.find((c) => c.issuer === 'Wells Fargo' && c.segment === 'business');
  const amexCredit = ctx.USCCG_CARDS.find((c) => c.issuer === 'AmEx' && !c.isCharge && c.segment === 'personal');
  const amexChargePers = ctx.USCCG_CARDS.find((c) => c.issuer === 'AmEx' && c.isCharge && c.segment === 'personal');
  const amexChargeBiz = ctx.USCCG_CARDS.find((c) => c.issuer === 'AmEx' && c.isCharge && c.segment === 'business');
  const barclaysCard = ctx.USCCG_CARDS.find((c) => c.issuer === 'Barclays' && c.segment === 'personal');

  // Wells Fargo 1/6m: business card must NOT block personal card
  if (wfPersonal && wfBiz) {
    const res = R.checkCardEligibility(wfPersonal, '2026-06-15', [toAcct(wfBiz, '2026-05-01')], []);
    assert.notEqual(res.ruleCode, 'WF_16', 'WF business card should not trigger WF 1/6m');
    const resPersonal = R.checkCardEligibility(wfPersonal, '2026-06-15', [toAcct(wfPersonal, '2026-05-01')], []);
    assert.equal(resPersonal.ruleCode, 'WF_16', 'WF personal card should trigger WF 1/6m');
  }

  // Chase 2/30 must block on 2 Chase cards in 30d and appear folded under Chase in cooldown calendar
  const chaseAccts = [
    toAcct(chaseCard, '2026-06-01'),
    toAcct(chaseBiz, '2026-06-10'),
  ];
  const chaseEval = R.checkCardEligibility(chaseCard, '2026-06-15', chaseAccts, []);
  assert.equal(chaseEval.ruleCode, 'CHASE_230');
  assert.equal(chaseEval.hardBlock, true);
  const cal = R.computeCooldownCalendar('2026-06-15', chaseAccts, []);
  const chaseCal = cal.issuers.find((x) => x.issuer === 'Chase');
  assert.ok(chaseCal, 'Chase entry should exist in cooldown calendar');
  assert.equal(chaseCal.blocked, true, 'Chase calendar entry should reflect chase230 block');
  assert.ok(chaseCal.clearDate, 'Chase 2/30 should supply a clearDate');

  // AmEx 5+5 slots: 5 credit cards + 1 charge card -> blocks 6th credit card, allows charge card
  const amexCreditFull = [
    ...Array.from({ length: 5 }, (_, i) => toAcct(amexCredit, `2024-0${i + 1}-01`)),
    toAcct(amexChargePers, '2025-01-01'),
  ];
  const amexCreditEval = R.checkCardEligibility(amexCredit, '2026-06-15', amexCreditFull, []);
  assert.equal(amexCreditEval.ruleCode, 'AMEX_5SLOT');
  assert.equal(amexCreditEval.hardBlock, true);
  const amexChargeEval = R.checkCardEligibility(amexChargePers, '2026-06-15', amexCreditFull, []);
  assert.notEqual(amexChargeEval.ruleCode, 'AMEX_5SLOT');
  assert.notEqual(amexChargeEval.ruleCode, 'AMEX_5CHARGE');
  const amexCal = R.computeCooldownCalendar('2026-06-15', amexCreditFull, []).issuers.find((x) => x.issuer === 'AmEx');
  assert.equal(amexCal.blocked, true);
  assert.equal(amexCal.clearDate, null, 'AmEx 5-slot block is slot-based with null clearDate');
  assert.equal(amexCal.meters.length, 3, 'AmEx calendar should expose 90d, credit slot, and charge slot meters');

  // AmEx 5+5 slots: 3 personal + 2 business charge cards = 5 charge cards -> blocks 6th charge, allows credit card
  const amexChargeFull = [
    ...Array.from({ length: 3 }, (_, i) => toAcct(amexChargePers, `2024-0${i + 1}-01`)),
    ...Array.from({ length: 2 }, (_, i) => toAcct(amexChargeBiz, `2024-0${i + 4}-01`)),
    toAcct(amexCredit, '2024-07-01'),
  ];
  const amexChargeBlocked = R.checkCardEligibility(amexChargePers, '2026-06-15', amexChargeFull, []);
  assert.equal(amexChargeBlocked.ruleCode, 'AMEX_5CHARGE');
  assert.equal(amexChargeBlocked.hardBlock, true);
  const amexCreditStillOk = R.checkCardEligibility(amexCredit, '2026-06-15', amexChargeFull, []);
  assert.equal(amexCreditStillOk.hardBlock, false);
  // Closing 1 charge card frees the charge slot immediately
  const amexChargeAfterClose = amexChargeFull.map((a, idx) => (idx === 0 ? { ...a, closedDate: '2026-06-01' } : a));
  assert.equal(R.checkCardEligibility(amexChargeBiz, '2026-06-15', amexChargeAfterClose, []).hardBlock, false);

  // Chase 5/24 excludes non-Capital One business cards
  const c524Accts = [
    ...Array.from({ length: 4 }, (_, i) => toAcct(amexCredit, `2025-0${i + 1}-10`)),
    toAcct(chaseBiz, '2025-08-10'),
  ];
  const allR = R.evaluateAllRules('2026-06-15', c524Accts, []);
  assert.equal(allR.chase524.count, 4);
  assert.equal(allR.chase524.blocked, false);

  // Chase 5/24 relief: co-branded vs core Recon/glitch odds + Black Star bypass (still respects 2/30)
  const over524Accts = Array.from({ length: 6 }, (_, i) => toAcct(amexCredit, `2025-0${i + 1}-10`));
  const coreBlocked = R.checkCardEligibility(chaseCard, '2026-06-15', over524Accts, []);
  const cobrandBlocked = R.checkCardEligibility(chaseCobrand, '2026-06-15', over524Accts, []);
  assert.equal(coreBlocked.ruleCode, 'CHASE_524');
  assert.equal(coreBlocked.reconRate, 0.22);
  assert.equal(coreBlocked.glitchRate, 0.03);
  assert.equal(cobrandBlocked.ruleCode, 'CHASE_524');
  assert.equal(cobrandBlocked.reconRate, 0.35);
  assert.equal(cobrandBlocked.glitchRate, 0.06);
  const blackStarOk = R.checkCardEligibility(chaseCobrand, '2026-06-15', over524Accts, [], { blackStar: true });
  assert.equal(blackStarOk.ruleCode, 'CHASE_BLACK_STAR');
  assert.equal(blackStarOk.hardBlock, false);
  assert.equal(blackStarOk.blackStarBypass, true);
  // Black Star still enforces Chase 2/30
  const over524Plus230 = [...over524Accts, toAcct(chaseCard, '2026-06-01'), toAcct(chaseBiz, '2026-06-10')];
  assert.equal(R.checkCardEligibility(chaseCobrand, '2026-06-15', over524Plus230, [], { blackStar: true }).ruleCode, 'CHASE_230');

  // True MDD (4/24 -> 6/24): Chase #1 just approved at 4/24 -> 5/24 enables 2nd Chase app within 5d or same batch
  const mddBase = [
    ...Array.from({ length: 4 }, (_, i) => toAcct(amexCredit, `2025-0${i + 1}-10`)),
    toAcct(chaseCard, '2026-06-14', { uid: 'u-chase-1' }),
  ];
  const mddOk = R.checkCardEligibility(chaseCobrand, '2026-06-15', mddBase, []);
  assert.equal(mddOk.ruleCode, 'CHASE_MDD');
  assert.equal(mddOk.hardBlock, false);
  assert.equal(mddOk.mddBypass, true);
  // Same-batch UID also enables MDD even if dates differ by >5 days
  const mddBatchOk = R.checkCardEligibility(chaseCobrand, '2026-06-25', mddBase, [], { batchApprovedUids: ['u-chase-1'] });
  assert.equal(mddBatchOk.ruleCode, 'CHASE_MDD');
  // Stale 5/24 Chase card (outside 5d and not in same batch) must NOT trigger MDD
  const mddStale = R.checkCardEligibility(chaseCobrand, '2026-07-10', mddBase, []);
  assert.equal(mddStale.ruleCode, 'CHASE_524');
  // Once at 6/24, MDD no longer triggers
  const afterMdd624 = [...mddBase, toAcct(chaseCobrand, '2026-06-15', { uid: 'u-chase-2' })];
  assert.equal(R.checkCardEligibility(chaseCard, '2026-07-20', afterMdd624, []).ruleCode, 'CHASE_524');

  // Barclays 6/24: elevated Recon & IT-glitch bypass odds
  if (barclaysCard) {
    const barcEval = R.checkCardEligibility(barclaysCard, '2026-06-15', over524Accts, []);
    assert.equal(barcEval.ruleCode, 'BARCLAYS_624');
    assert.equal(barcEval.hardBlock, true);
    assert.equal(barcEval.reconRate, 0.38);
    assert.equal(barcEval.glitchRate, 0.10);
  }

  // monthsToClearChase524: guarantees landing on day 01 strictly clears 5/24
  assert.equal(R.monthsToClearChase524('2026-06-15', c524Accts), null);
  const jumpInfo = R.monthsToClearChase524('2026-06-15', [
    toAcct(amexCredit, '2025-01-10'),
    toAcct(amexCredit, '2025-02-10'),
    toAcct(amexCredit, '2025-03-10'),
    toAcct(amexCredit, '2025-04-10'),
    toAcct(amexCredit, '2025-05-10'),
  ]);
  assert.ok(jumpInfo, 'should compute jump months when at 5/24');
  assert.equal(jumpInfo.months, 8, '2025-01-10 drops off after 2027-01-10, so day-01 jump must land on 2027-02-01 (+8m)');
  assert.equal(jumpInfo.targetDate, '2027-02-01');
  assert.equal(R.evaluateAllRules(jumpInfo.targetDate, [
    toAcct(amexCredit, '2025-01-10'),
    toAcct(amexCredit, '2025-02-10'),
    toAcct(amexCredit, '2025-03-10'),
    toAcct(amexCredit, '2025-04-10'),
    toAcct(amexCredit, '2025-05-10'),
  ], []).chase524.blocked, false);
});

test('AmEx LL, Family Language, Dynamic PUJ & NLL bypass (still respects 2/90 and 5+5 slots)', () => {
  const ctx = loadBrowserScripts(['data/cards.js', 'js/rules.js']);
  const R = ctx.USCCG_RULES;
  const byId = Object.fromEntries(ctx.USCCG_CARDS.map((c) => [c.id, c]));
  const toAcct = (c, openDate, extra = {}) => ({
    cardId: c.id,
    name: c.name,
    issuer: c.issuer,
    segment: c.segment,
    isCharge: Boolean(c.isCharge),
    openDate,
    closedDate: null,
    ...extra,
  });

  const amexGreen = byId['amex-green'];
  const amexGold = byId['amex-premier-rewards-gold'];
  const amexPlat = byId['amex-platinum'];
  const amexSchwab = byId['amex-platinum-for-schwab'];
  const amexBizPlat = byId['amex-business-platinum'];
  const amexAspire = byId['amex-hilton-aspire'];
  const amexSurpass = byId['amex-hilton-surpass'];
  const deltaGold = byId['amex-gold-delta-skymiles'];
  const deltaReserve = byId['amex-delta-reserve'];
  const bce = byId['blue-cash-everyday'];
  const bcp = byId['blue-cash-preferred'];

  // 1) Clean beginner: 0% dynamic PUJ, no LL, no Family Language
  const cleanEval = R.checkCardEligibility(amexGold, '2026-06-15', [], []);
  assert.equal(cleanEval.ruleCode, 'PASS');
  assert.equal(Boolean(cleanEval.popupRisk), false);

  // 2) Exact 1/Lifetime (LL) via accounts OR everOwned (e.g. after PC away)
  const llEval = R.checkCardEligibility(amexAspire, '2026-06-15', [toAcct(amexAspire, '2025-01-10')], []);
  assert.equal(llEval.ruleCode, 'AMEX_LL');
  assert.equal(llEval.popupRisk, true);
  assert.equal(llEval.hardBlock, false);

  const llEverOwned = R.checkCardEligibility(amexAspire, '2026-06-15', [], [], { everOwned: ['amex-hilton-aspire'] });
  assert.equal(llEverOwned.ruleCode, 'AMEX_LL');

  // 3) AmEx Family Language: Personal Platinum blocks Gold, Green, and Schwab Plat; climbing UP is allowed!
  const platAccts = [toAcct(amexPlat, '2025-01-10')];
  const goldBlocked = R.checkCardEligibility(amexGold, '2026-06-15', platAccts, []);
  assert.equal(goldBlocked.ruleCode, 'AMEX_FAMILY_LL');
  assert.equal(goldBlocked.blockerId, 'amex-platinum');
  assert.equal(goldBlocked.popupRisk, true);

  assert.equal(R.checkCardEligibility(amexGreen, '2026-06-15', platAccts, []).ruleCode, 'AMEX_FAMILY_LL');
  assert.equal(R.checkCardEligibility(amexSchwab, '2026-06-15', platAccts, []).ruleCode, 'AMEX_FAMILY_LL');
  // Personal Platinum does NOT block Business Platinum
  assert.equal(R.checkCardEligibility(amexBizPlat, '2026-06-15', platAccts, []).ruleCode, 'PASS');
  // Climbing UP (Green -> Gold -> Plat) is NOT blocked by Family Language
  assert.equal(R.checkCardEligibility(amexGold, '2026-06-15', [toAcct(amexGreen, '2025-01-10')], []).ruleCode, 'PASS');
  assert.equal(R.checkCardEligibility(amexPlat, '2026-06-15', [toAcct(amexGold, '2025-01-10')], []).ruleCode, 'PASS');
  // Delta & Blue Cash family ladders block downward, allow upward
  assert.equal(R.checkCardEligibility(deltaGold, '2026-06-15', [toAcct(deltaReserve, '2025-01-10')], []).ruleCode, 'AMEX_FAMILY_LL');
  assert.equal(R.checkCardEligibility(deltaReserve, '2026-06-15', [toAcct(deltaGold, '2025-01-10')], []).ruleCode, 'PASS');
  assert.equal(R.checkCardEligibility(bce, '2026-06-15', [toAcct(bcp, '2025-01-10')], []).ruleCode, 'AMEX_FAMILY_LL');
  // Hilton has NO Family Language (only exact 1/Lifetime)
  assert.equal(R.checkCardEligibility(amexSurpass, '2026-06-15', [toAcct(amexAspire, '2025-01-10')], []).ruleCode, 'PASS');

  // 4) Dynamic Pop-Up Jail (PUJ): triggers on recent AmEx closures or 3+ AmEx cards in 12m
  const closedAmexAccts = [toAcct(amexGreen, '2025-01-10', { closedDate: '2026-02-01' })];
  const pujVel = R.checkCardEligibility(amexAspire, '2026-06-15', closedAmexAccts, []);
  assert.equal(pujVel.ruleCode, 'AMEX_PUJ');
  assert.equal(pujVel.popupRisk, true);
  assert.ok(pujVel.pujProb > 0 && pujVel.pujProb <= 0.65);

  // 5) NLL Bypass: bypasses AMEX_LL, AMEX_FAMILY_LL, AMEX_PUJ, and grants AMEX_NLL_PASS on clean cards
  const nllBypassLl = R.checkCardEligibility(amexAspire, '2026-06-15', [toAcct(amexAspire, '2025-01-10')], [], { isNll: true });
  assert.equal(nllBypassLl.ruleCode, 'AMEX_NLL_BYPASS');
  assert.equal(nllBypassLl.nllBypassed, true);
  assert.equal(nllBypassLl.bypassedRule, 'AMEX_LL');
  assert.equal(nllBypassLl.popupRisk, false);

  const nllBypassFam = R.checkCardEligibility(amexGold, '2026-06-15', platAccts, [], { isNll: true });
  assert.equal(nllBypassFam.ruleCode, 'AMEX_NLL_BYPASS');
  assert.equal(nllBypassFam.bypassedRule, 'AMEX_FAMILY_LL');

  const nllBypassPuj = R.checkCardEligibility(amexAspire, '2026-06-15', closedAmexAccts, [], { isNll: true });
  assert.equal(nllBypassPuj.ruleCode, 'AMEX_NLL_BYPASS');
  assert.equal(nllBypassPuj.bypassedRule, 'AMEX_PUJ');

  const nllFresh = R.checkCardEligibility(amexAspire, '2026-06-15', [], [], { isNll: true });
  assert.equal(nllFresh.ruleCode, 'AMEX_NLL_PASS');
  assert.equal(nllFresh.nllActive, true);
  assert.equal(nllFresh.nllBypassed, false);

  // 6) NLL MUST STILL ENFORCE AmEx hard rules: 2/90, 5 credit slots, and 5 charge slots!
  const amex290Accts = [toAcct(amexAspire, '2026-05-01'), toAcct(amexSurpass, '2026-05-20')];
  assert.equal(R.checkCardEligibility(amexAspire, '2026-06-15', amex290Accts, [], { isNll: true }).ruleCode, 'AMEX_290');
  const amex5Credit = Array.from({ length: 5 }, (_, i) => toAcct(amexAspire, `2024-0${i + 1}-01`));
  assert.equal(R.checkCardEligibility(amexAspire, '2026-06-15', amex5Credit, [], { isNll: true }).ruleCode, 'AMEX_5SLOT');
  const amex5Charge = Array.from({ length: 5 }, (_, i) => toAcct(amexBizPlat, `2024-0${i + 1}-01`));
  assert.equal(R.checkCardEligibility(amexBizPlat, '2026-06-15', amex5Charge, [], { isNll: true }).ruleCode, 'AMEX_5CHARGE');
});

/* =========================================================================
 * 3. Transfer Code Codec v2 + Reordering Resilience + v1 Back-Compat
 * ========================================================================= */
test('transfer.js v2 round-trips all fields, survives card reordering, clamps ints', async () => {
  const ctx = loadBrowserScripts(['data/cards.js', 'js/transfer.js']);
  const T = ctx.USCCG_TRANSFER;
  const cards = ctx.USCCG_CARDS;
  const c0 = cards[0].id;
  const c1 = cards[100].id;
  const c2 = cards[356].id;

  const blankFactory = () => ({
    saveId: '', points: 0, envelopes: {}, pity: 0, pulls: 0,
    referInbox: [], redeemedRefs: [], redeemedAcks: [],
    items: { recon: 0, nll: 0, dispute: 0, payoff: 0, cli: 0, timemachine: 0 },
    accounts: [], inquiries: [], simDate: '2025-01-15', lastAppDate: '2025-01-15',
    baseOpen: '2025-01-15', monthlyUtil: 0.12, monthPayoffDrop: 0, baseLimitBoost: 0,
    mailClaimedMonth: '', postClaimedMonth: '', mailNext: 0, postNext: 0, lastFrMonth: '',
    seen: [], everOwned: [], recent: [], trophies: [], stats: {},
    dailyLast: '', dailyNextAt: 0, openedMonth: '', openedCountMonth: '', openedThisMonth: 0,
    appsMonth: '', appsThisMonth: 0, closesMonth: '', closesThisMonth: 0,
    monthStartedAt: 0, monthBaseDenom: null, monthBaseMonth: '', restUntil: 0, restDuration: 0,
    pendingMonthAdvance: false, loungeMonth: '', loungePts: 0, loungeScore: 0, loungeTotalScore: 0,
    loungeBest: {}, issuerGreed: {}, issuerFreeze: {}, monthUtilPenalty: 0,
    timedOffers: [], creditBuilder: null, builderScoreBonus: 0, builderCoolUntil: '',
    builderHpForgiven: 0, referMonth: '', referMonthCount: 0, myReferCodes: {},
    myInviteCode: null, invitedByCode: null, inviteUrActivated: false,
    inviteStats: null,
    redeemedPromos: [], autoGiftStep50: 0, autoGiftStep100: 0,
    lastPostDropMonth: '', lastQuarterDrop: [], lastQuarterDropQ: '',
    cheatLuckLeft: 0, cheatDebtLeft: 0, logs: [],
  });

  const sample = {
    ...blankFactory(),
    saveId: 'sv_test_12345678',
    points: 12345,
    envelopes: { standard: 7.9, legend: 2, nll: 1 },
    items: { recon: 0, nll: 3.4, dispute: 0, payoff: 0, cli: 0, timemachine: 0 },
    accounts: [{
      cardId: c1, uid: 'u1', openDate: '2025-03-01', closedDate: null,
      creditLimit: 10000, paid: true, annivPaid: 1, bonusTier: 'UR',
      bonusHero: '150k UR', bonusVal: 2400, lastUsedDate: '2025-03-01',
      activeMonthsSinceUse: 1, nextUseDueIn: 4, needsUse: false,
      missedUseReminders: 0, firstYearWaived: true, bonusSub: 'sub', bonusPerk: 'perk',
      fromRefer: true, fromNll: true,
    }],
    seen: [c0, c1, c2],
    everOwned: [c1],
    recent: [c2, c0],
    myReferCodes: { [c1]: 'REF-AB-1234-XYZ' },
    myInviteCode: 'INV-ABCD-EFGH',
    invitedByCode: 'INV-9999-8888',
    inviteUrActivated: true,
    inviteStats: { totalInvited: 4, totalActivated: 3, pendingActivation: 1, totalLegendPaid: 15 },
    openedCountMonth: '2026-06',
    openedThisMonth: 9,
    appsMonth: '2026-06',
    appsThisMonth: 2,
    closesMonth: '2026-06',
    closesThisMonth: 1,
    monthStartedAt: 1700000000000,
    monthBaseDenom: 12,
    monthBaseMonth: '2026-06',
    dailyNextAt: 1700086400000,
    loungeBest: { rush: 42, swipe: 18 },
    restDuration: 300000,
    lastAppDate: '2026-06-10',
    lastPostDropMonth: '2026-06',
    lastQuarterDrop: ['legend', 'premium'],
    lastQuarterDropQ: '2026-Q2',
    autoGiftStep50: 2,
    autoGiftStep100: 1,
  };

  const code = await T.encode(sample, cards);
  assert.ok(code.startsWith('USCCG-XFER-'));

  // Decode against a REVERSED cards catalog — v2 dict must restore exact card IDs!
  const reversedCards = [...cards].reverse();
  const decoded = JSON.parse(JSON.stringify(await T.decode(code, reversedCards, blankFactory)));

  assert.equal(decoded.saveId, 'sv_test_12345678');
  assert.equal(decoded.points, 12345);
  assert.equal(decoded.envelopes.standard, 8); // rounded int
  assert.equal(decoded.envelopes.nll, 1);
  assert.equal(decoded.items.nll, 3);
  assert.deepEqual(decoded.seen, [c0, c1, c2]);
  assert.deepEqual(decoded.recent, [c2, c0]);
  assert.equal(decoded.accounts[0].cardId, c1);
  assert.equal(decoded.accounts[0].fromRefer, true);
  assert.equal(decoded.accounts[0].fromNll, true);
  assert.equal(decoded.myInviteCode, 'INV-ABCD-EFGH');
  assert.equal(decoded.invitedByCode, 'INV-9999-8888');
  assert.equal(decoded.inviteUrActivated, true);
  assert.deepEqual(decoded.inviteStats, { totalInvited: 4, totalActivated: 3, pendingActivation: 1, totalLegendPaid: 15 });
  assert.equal(decoded.openedCountMonth, '2026-06');
  assert.equal(decoded.openedThisMonth, 9);
  assert.equal(decoded.appsThisMonth, 2);
  assert.equal(decoded.closesThisMonth, 1);
  assert.equal(decoded.monthStartedAt, 1700000000000);
  assert.equal(decoded.monthBaseDenom, 12);
  assert.equal(decoded.dailyNextAt, 1700086400000);
  assert.deepEqual(decoded.loungeBest, { rush: 42, swipe: 18 });
  assert.equal(decoded.restDuration, 300000);
  assert.equal(decoded.lastAppDate, '2026-06-10');
  assert.equal(decoded.lastPostDropMonth, '2026-06');
  assert.deepEqual(decoded.lastQuarterDrop, ['legend', 'premium']);
  assert.equal(decoded.lastQuarterDropQ, '2026-Q2');
  assert.equal(decoded.autoGiftStep50, 2);
  assert.equal(decoded.autoGiftStep100, 1);
});

/* =========================================================================
 * 4. Cloudflare API Security & Cross-Device Transfer Flow on Real SQLite
 * ========================================================================= */
test('API _util: streaming readJson enforces byte cap without Content-Length and timingSafeStrEq works', async () => {
  const bigStream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"a":"' + 'x'.repeat(5000) + '"}'));
      controller.close();
    },
  });
  const req = new Request('https://usccgbank.skytrace.uk/api/test', {
    method: 'POST',
    body: bigStream,
    duplex: 'half',
  });
  const res = await readJson(req, 1024);
  assert.deepEqual(res, { __tooLarge: true });

  assert.equal(await timingSafeStrEq('secret-token-123', 'secret-token-123'), true);
  assert.equal(await timingSafeStrEq('secret-token-123', 'secret-token-124'), false);
  assert.equal(await timingSafeStrEq('short', 'much-longer-token'), false);
  assert.equal(await timingSafeStrEq('', ''), false);
});

test('API end-to-end: cross-device transfer preserves invite/activate & refer/approve + auto-gifts baseline', async () => {
  resetRateLimitsForTest();
  const db = createSqliteD1();
  const env = { DB: db, IP_HASH_SALT: 'test-salt-123456' };

  const inviterSave = 'sv_inviter_0001';
  const inviterDev = 'dv_inviter_0001';
  const playerSave = 'sv_player_0002';
  const dev1 = 'dv_player_old01';
  const dev2 = 'dv_player_new02';

  // 1) Register both saves via /api/session/verify
  const rInv = await (await sessionVerifyPost({
    request: postReq('/api/session/verify', { saveId: inviterSave, deviceId: inviterDev }, '198.51.100.1'),
    env,
  })).json();
  assert.equal(rInv.ok, true);
  const invSeq = rInv.seqToken;

  const rP1 = await (await sessionVerifyPost({
    request: postReq('/api/session/verify', { saveId: playerSave, deviceId: dev1 }, '198.51.100.2'),
    env,
  })).json();
  assert.equal(rP1.ok, true);
  const pSeq1 = rP1.seqToken;

  // Verify auth rejects wrong device & wrong token
  const cloned = await verifySaveAuth(db, playerSave, dev2, pSeq1);
  assert.equal(cloned.ok, false);
  assert.equal(cloned.status, 'cloned');

  // 2) Inviter registers invite code & referral code; player redeems BOTH on dev1
  const invCode = 'INV-TEST-2346';
  const rReg = await (await inviteRegisterPost({
    request: postReq('/api/invite/register', {
      code: invCode, saveId: inviterSave, deviceId: inviterDev, seqToken: invSeq,
    }, '198.51.100.1'),
    env,
  })).json();
  assert.equal(rReg.ok, true);

  const rInvRedeem = await (await inviteRedeemPost({
    request: postReq('/api/invite/redeem', {
      code: invCode, inviteeSaveId: playerSave, inviteeDeviceId: dev1, seqToken: pSeq1,
    }, '198.51.100.2'),
    env,
  })).json();
  assert.equal(rInvRedeem.ok, true);

  const urCardId = [...UR_CARD_IDS][0];
  const refCode = 'REF-AB-1234-XYZ';
  const rRefCreate = await (await referCreatePost({
    request: postReq('/api/refer/create', {
      code: refCode, cardId: urCardId, referrerSaveId: inviterSave, referrerDeviceId: inviterDev, seqToken: invSeq,
    }, '198.51.100.1'),
    env,
  })).json();
  assert.equal(rRefCreate.ok, true);

  const rRefRedeem = await (await referRedeemPost({
    request: postReq('/api/refer/redeem', {
      code: refCode, cardId: urCardId, redeemerSaveId: playerSave, redeemerDeviceId: dev1, seqToken: pSeq1,
    }, '198.51.100.2'),
    env,
  })).json();
  assert.equal(rRefRedeem.ok, true);

  // 3) Player transfers save from dev1 -> dev2 via issue + redeem
  const codeHash = await sha256Hex('USCCG-XFER-DEMO-CODE');
  const rIssue = await (await transferIssuePost({
    request: postReq('/api/transfer/issue', {
      saveId: playerSave, deviceId: dev1, seqToken: pSeq1, codeHash,
    }, '198.51.100.2'),
    env,
  })).json();
  assert.equal(rIssue.ok, true);

  const rRedeem = await (await transferRedeemPost({
    request: postReq('/api/transfer/redeem', {
      saveId: playerSave, newDeviceId: dev2, codeHash,
    }, '198.51.100.3'),
    env,
  })).json();
  assert.equal(rRedeem.ok, true);
  const pSeq2 = rRedeem.seqToken;
  assert.ok(pSeq2 && pSeq2 !== pSeq1);

  // Re-using the burned transfer code MUST fail with 409 already_used
  const replayResp = await transferRedeemPost({
    request: postReq('/api/transfer/redeem', {
      saveId: playerSave, newDeviceId: 'dv_attacker_999', codeHash,
    }, '198.51.100.4'),
    env,
  });
  assert.equal(replayResp.status, 409);

  // 4) On dev2 AFTER transfer, both invite/activate and refer/approve MUST succeed (no 403 mismatch!)
  const rAct = await (await inviteActivatePost({
    request: postReq('/api/invite/activate', {
      inviteeSaveId: playerSave, inviteeDeviceId: dev2, seqToken: pSeq2, cardId: urCardId,
    }, '198.51.100.3'),
    env,
  })).json();
  assert.equal(rAct.ok, true);
  assert.equal(rAct.activated, true);

  const rApp = await (await referApprovePost({
    request: postReq('/api/refer/approve', {
      code: refCode, redeemerSaveId: playerSave, redeemerDeviceId: dev2, seqToken: pSeq2,
    }, '198.51.100.3'),
    env,
  })).json();
  assert.equal(rApp.ok, true);
  assert.equal(rApp.notified, true);

  // 5) Milestone auto-gifts: seed 50 qualified players; transferred dev2 passes clientStep50=1 -> baseline persisted
  await autoGiftsPost({
    request: postReq('/api/stats/auto-gifts', {
      saveId: playerSave, deviceId: dev2, seqToken: pSeq2, clientStep50: 0, clientStep100: 0,
    }, '198.51.100.3'),
    env,
  });
  for (let i = 0; i < 50; i++) {
    await db.prepare('INSERT INTO qualified_players (device_id, first_save_id, qualified_at) VALUES (?, ?, ?)')
      .bind(`dv_q_${i}`, `sv_q_${i}`, Date.now()).run();
  }
  const rGiftBaseline = await (await autoGiftsPost({
    request: postReq('/api/stats/auto-gifts', {
      saveId: playerSave, deviceId: dev2, seqToken: pSeq2, clientStep50: 1, clientStep100: 0,
    }, '198.51.100.3'),
    env,
  })).json();
  assert.equal(rGiftBaseline.ok, true);
  assert.deepEqual(rGiftBaseline.granted, { standard: 0, jubilee: 0 });

  // Trying to reset clientStep50=0 on dev2 MUST NOT double-claim!
  const rGiftRetry = await (await autoGiftsPost({
    request: postReq('/api/stats/auto-gifts', {
      saveId: playerSave, deviceId: dev2, seqToken: pSeq2, clientStep50: 0, clientStep100: 0,
    }, '198.51.100.3'),
    env,
  })).json();
  assert.equal(rGiftRetry.ok, true);
  assert.deepEqual(rGiftRetry.granted, { standard: 0, jubilee: 0 });

  // 6) GET /api/stats returns valid aggregated counts
  const statsResp = await statsGet({
    request: new Request('https://usccgbank.skytrace.uk/api/stats'),
    env,
    waitUntil() {},
  });
  assert.equal(statsResp.status, 200);
  const statsJson = await statsResp.json();
  assert.equal(statsJson.ok, true);
  assert.equal(statsJson.qualifiedPlayers, 50);
  assert.equal(statsJson.totalPlays, 2);
  assert.equal(statsJson.uniquePlayers, 2);
  assert.equal(statsJson.active24h, 2);
});

test('API verifySaveAuth: accepts prev_seq_token inside 4s grace window and rejects expired grace token', async () => {
  const db = createSqliteD1();
  const t0 = 1_700_000_000_000;
  await db.prepare(
    'INSERT INTO saves (save_id, bound_device_id, seq_token, prev_seq_token, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind('sv_grace_001', 'dv_grace_001', 'seq-current-token', 'seq-prev-token', t0 - 10_000, t0).run();

  const okCur = await verifySaveAuth(db, 'sv_grace_001', 'dv_grace_001', 'seq-current-token', t0 + 10_000);
  assert.equal(okCur.ok, true);
  assert.equal(okCur.isCurrent, true);

  const okGrace = await verifySaveAuth(db, 'sv_grace_001', 'dv_grace_001', 'seq-prev-token', t0 + 2000);
  assert.equal(okGrace.ok, true);
  assert.equal(okGrace.isGrace, true);

  const expiredGrace = await verifySaveAuth(db, 'sv_grace_001', 'dv_grace_001', 'seq-prev-token', t0 + 5000);
  assert.equal(expiredGrace.ok, false);
  assert.equal(expiredGrace.status, 'desynced');
});

/* =========================================================================
 * 7. Pre-Approved Plastic Dummy Cards (js/dummy.js)
 * ========================================================================= */
test('dummy.js: 8 authentic plastic specimen cards, valid data-URI SVGs, safe drop rules', () => {
  const ctx = loadBrowserScripts(['data/cards.js', 'js/dummy.js']);
  const D = ctx.USCCG_DUMMY;
  assert.ok(D && Array.isArray(D.CARDS));
  assert.equal(D.CARDS.length, 8);

  const realIds = new Set(ctx.USCCG_CARDS.map((c) => c.id));
  for (const d of D.CARDS) {
    assert.equal(d.isDummy, true);
    assert.equal(realIds.has(d.id), false, `dummy id must never collide with real card id: ${d.id}`);
    assert.ok(d.img.startsWith('data:image/svg+xml;charset=utf-8,'), `dummy ${d.id} must use CSP-safe inline SVG data URI`);
    const decoded = decodeURIComponent(d.img.slice('data:image/svg+xml;charset=utf-8,'.length));
    assert.ok(decoded.startsWith('<svg ') && decoded.endsWith('</svg>'), `dummy ${d.id} SVG should be well-formed`);
    const props = D.makeDummyOfferProps(d);
    assert.equal(props.isDummy, true);
    assert.ok(props.shredPts >= 100 && props.keepPts >= 50);
  }

  // Must NEVER replace SR/SSR/UR cards or appear in premium/legend/nll/archive packs
  const urCard = ctx.USCCG_CARDS.find((c) => c.rep === 'UR');
  const srCard = ctx.USCCG_CARDS.find((c) => c.rep === 'SR');
  const c1NCard = ctx.USCCG_CARDS.find((c) => c.issuer === 'Capital One' && (c.rep === 'N' || c.rep === 'R'));
  const origRand = ctx.Math.random;
  try {
    ctx.Math.random = () => 0; // force maximum roll probability
    assert.equal(D.maybeRollDummy(urCard, 'standard'), null, 'UR card must never turn into a plastic dummy');
    assert.equal(D.maybeRollDummy(srCard, 'standard'), null, 'SR card must never turn into a plastic dummy');
    assert.equal(D.maybeRollDummy(c1NCard, 'legend'), null, 'Legend pack must never drop plastic dummies');
    assert.equal(D.maybeRollDummy(c1NCard, 'nll'), null, 'NLL pack must never drop plastic dummies');
    assert.equal(D.maybeRollDummy(c1NCard, 'premium'), null, 'Premium pack must never drop plastic dummies');

    const c1Dummy = D.maybeRollDummy(c1NCard, 'bank', { hasDummyInPack: false });
    assert.ok(c1Dummy && c1Dummy.isDummy, 'C1 bank pack should be able to drop a C1/Credit One plastic dummy');
    assert.ok(['Capital One', 'Credit One'].includes(c1Dummy.issuer));
    assert.equal(D.maybeRollDummy(c1NCard, 'bank', { hasDummyInPack: true }), null, 'Bank pack caps at 1 dummy');
  } finally {
    ctx.Math.random = origRand;
  }
});

/* =========================================================================
 * 8. Points Vault, Wings of the Points Transfer, Award Flights & Hotels
 * ========================================================================= */
test('travel.js & redeem.js: assets exist, transfer gates, Marriott 60k bonus, cashout cap, own/partner awards, 5th/4th night free & no-arbitrage resale', async () => {
  const ctx = loadBrowserScripts(['data/cards.js', 'data/travel.js', 'js/rules.js', 'js/redeem.js', 'js/transfer.js']);
  const T = ctx.USCCG_TRAVEL;
  const E = ctx.USCCG_REDEEM;
  const R = ctx.USCCG_RULES;
  const X = ctx.USCCG_TRANSFER;
  const byId = Object.fromEntries(ctx.USCCG_CARDS.map((c) => [c.id, c]));

  // Every logo & hotel photo referenced in travel.js must exist locally AND zero orphan assets remain
  const usedHotelImgs = new Set();
  const usedBrandLogos = new Set();
  const usedAirlineLogos = new Set();
  for (const c of Object.values(T.CURRENCIES)) {
    if (c.logo) {
      assert.ok(fs.existsSync(path.join(ROOT, c.logo)), `missing currency logo: ${c.logo}`);
      if (c.logo.startsWith('assets/hotel-brands/')) usedBrandLogos.add(c.logo);
      if (c.logo.startsWith('assets/airlines/')) usedAirlineLogos.add(c.logo);
    }
  }
  for (const c of Object.values(T.CARRIERS)) {
    if (c.logo) {
      assert.ok(fs.existsSync(path.join(ROOT, c.logo)), `missing carrier logo: ${c.logo}`);
      if (c.logo.startsWith('assets/airlines/')) usedAirlineLogos.add(c.logo);
    }
  }
  for (const h of T.HOTELS) {
    assert.ok(fs.existsSync(path.join(ROOT, h.img)), `missing hotel photo: ${h.img}`);
    usedHotelImgs.add(h.img);
    assert.ok(['HYATT', 'MARRIOTT', 'HILTON', 'IHG'].includes(h.chain), `unexpected hotel chain: ${h.chain}`);
  }
  assert.equal(T.HOTELS.length, 100, 'expanded flagship hotel catalog should contain 100 properties');
  assert.equal(T.HOTEL_CITIES.length - 1, 28, 'should cover 28 global premier cities');
  assert.ok(T.DESTINATIONS.length >= 64, 'should cover 64+ mainstream global destinations');
  assert.ok(T.DESTINATIONS.every((d) => d.zone !== 'NICHE'), 'zero niche dead-end destinations');
  const diskHotels = fs.readdirSync(path.join(ROOT, 'assets/hotels')).map((f) => `assets/hotels/${f}`);
  assert.deepEqual(diskHotels.filter((f) => !usedHotelImgs.has(f)), [], 'zero orphan hotel photos');
  const diskBrands = fs.readdirSync(path.join(ROOT, 'assets/hotel-brands')).map((f) => `assets/hotel-brands/${f}`);
  assert.deepEqual(diskBrands.filter((f) => !usedBrandLogos.has(f)), [], 'zero orphan hotel brand logos');
  const diskAirlines = fs.readdirSync(path.join(ROOT, 'assets/airlines')).map((f) => `assets/airlines/${f}`);
  assert.deepEqual(diskAirlines.filter((f) => !usedAirlineLogos.has(f)), [], 'zero orphan airline logos');
  assert.ok(T.FLIGHT_AWARDS.some((f) => f.program !== f.operating), 'must include partner awards');
  assert.ok(T.FLIGHT_AWARDS.some((f) => f.program === f.operating), 'must include own-metal awards');

  // Verify 2026 updated charts & transfer partners
  assert.ok(T.TRANSFERS.UR.some((r) => r.to === 'CX' && r.toAmt === 1000), 'Chase UR 1:1 Cathay (Nov 2026)');
  assert.ok(T.TRANSFERS.UR.some((r) => r.to === 'QF' && r.toAmt === 1000), 'Chase UR 1:1 Qantas (Nov 2026)');
  assert.ok(T.TRANSFERS.TYP.some((r) => r.to === 'JL' && r.toAmt === 1000), 'Citi TYP 1:1 JAL (Sep 2026)');
  assert.equal(T.HOTELS.find((h) => h.id === 'waldorf-maldives').rates.standard.pts, 250000);

  // 1) Wallet sync + Chase UR transfer gate (locked without CSP/CSR/CIP; CSP = 4:3 Hyatt, 1:1 UA; CSR = 1:1 Hyatt)
  const mem = {
    saveId: 'sv_travel_test_01',
    simDate: '2026-06-15',
    points: 2000,
    envelopes: { standard: 5 },
    items: { reconBoost: 0 },
    accounts: [
      { uid: 'a1', cardId: 'chase-freedom-flex', openDate: '2025-01-01', closedDate: null, bonusTier: 'SSR', bonusHero: '20k UR', bonusVal: 320 },
      { uid: 'a2', cardId: 'amex-business-platinum', openDate: '2025-01-01', closedDate: null, bonusTier: 'SSR', bonusHero: '250k MR', bonusVal: 4000 },
      { uid: 'a3', cardId: 'chase-marriott-premier-plus', openDate: '2025-01-01', closedDate: null, bonusTier: 'SSR', bonusHero: '3 晚房券', bonusVal: 840 },
    ],
    inquiries: [], seen: [], everOwned: [], recent: [], trophies: [], stats: { totalBonus: 5160 },
    travel: E.blankTravel(),
  };

  E.syncWalletFromAccounts(mem, byId, R.diffDays);
  assert.equal(mem.travel.wallet.UR, 20000);
  assert.equal(mem.travel.wallet.MR, 250000);
  assert.equal(mem.travel.wallet.FN_MARRIOTT, 3);

  // UR transfer must be locked without CSP/CSR/CIP
  const urLocked = E.executeTransfer(mem, 'UR', 'HYATT', 10000, '2026-06');
  assert.equal(urLocked.ok, false);
  assert.equal(urLocked.reason, 'locked');

  // Adding CSP unlocks UR transfer: 1:1 to airlines (UA), but 4:3 (1:0.75) to Hyatt per Oct 2026 rule!
  mem.accounts.push({ uid: 'a4', cardId: 'chase-sapphire-preferred', openDate: '2025-02-01', closedDate: null, bonusTier: 'SSR', bonusHero: '100k UR', bonusVal: 1600 });
  E.syncWalletFromAccounts(mem, byId, R.diffDays);
  assert.equal(mem.travel.wallet.UR, 120000);
  assert.equal(E.computeTransferOutput('UR', 'UA', 40000, mem, '2026-06').baseOut, 40000);
  const urHyattCsp = E.executeTransfer(mem, 'UR', 'HYATT', 40000, '2026-06');
  assert.equal(urHyattCsp.ok, true);
  assert.equal(urHyattCsp.baseOut, 30000, 'CSP alone transfers UR -> Hyatt at 4:3 (40k -> 30k)');
  assert.equal(mem.travel.wallet.UR, 80000);
  assert.equal(mem.travel.wallet.HYATT, 30000);

  // Holding CSR upgrades UR -> Hyatt back to full 1:1!
  const memWithCsr = { accounts: [...mem.accounts, { uid: 'a_csr', cardId: 'chase-sapphire-reserve', openDate: '2025-02-01', closedDate: null }], travel: E.blankTravel() };
  assert.equal(E.computeTransferOutput('UR', 'HYATT', 40000, memWithCsr, '2026-06').baseOut, 40000);

  // 2) Marriott 60,000-pt bonus: UA gets +10k (30k), NH gets +5k (25k), AA gets 0 (20k)
  mem.travel.wallet.MARRIOTT = 200000;
  assert.equal(E.computeTransferOutput('MARRIOTT', 'UA', 60000, mem, '2026-06').totalOut, 30000);
  assert.equal(E.computeTransferOutput('MARRIOTT', 'NH', 60000, mem, '2026-06').totalOut, 25000);
  assert.equal(E.computeTransferOutput('MARRIOTT', 'AA', 60000, mem, '2026-06').totalOut, 20000);

  // 3) AmEx MR Cash Out: 0.6¢ default (no Plat) -> 1.0¢ Biz Plat Checking -> 1.1¢ Schwab Platinum + monthly ◆1,000 hard cap
  const memNoPlat = { accounts: [{ cardId: 'amex-premier-rewards-gold', closedDate: null }], travel: E.blankTravel() };
  const mrBare = E.previewCashout('MR', 100000, memNoPlat, '2026-06');
  assert.equal(mrBare.cpp, 0.6);
  assert.equal(mrBare.usdVal, 600);
  const mrBizPlat = E.previewCashout('MR', 100000, mem, '2026-06');
  assert.equal(mrBizPlat.cpp, 1.0);
  assert.equal(mrBizPlat.usdVal, 1000);
  mem.accounts.push({ uid: 'a5', cardId: 'amex-platinum-for-schwab', openDate: '2025-03-01', closedDate: null, bonusTier: 'R', bonusHero: '80k MR', bonusVal: 1280 });
  const mrSchwab = E.previewCashout('MR', 100000, mem, '2026-06');
  assert.equal(mrSchwab.cpp, 1.1);
  assert.equal(mrSchwab.isSchwab, true);
  const bigCash = E.executeCashout(mem, 'MR', 250000, '2026-06');
  assert.equal(bigCash.ok, true);
  assert.ok(bigCash.gamePts <= T.CASHOUT_CONFIG.monthlyCapPts, 'cashout must obey monthly cap');

  // 4) Partner Award Flight booking (static iconic + dynamic Origin->Destination + Niche handling!)
  mem.travel.wallet.VS = 160000;
  const fltBook = E.bookFlight(mem, 'vs-nh-sfo-hnd-f', 'peak', '2026-06');
  assert.equal(fltBook.ok, true);
  assert.equal(fltBook.collectible.isPartner, true);
  assert.ok(fltBook.collectible.cpp > 5, 'First class award should have high CPP');

  // Dynamic Origin->Destination mainstream search (BOS -> KIX, MIA -> GRU)
  const bosKix = E.searchAwardFlights({ from: 'BOS', to: 'KIX', tierKey: 'peak', simYm: '2026-06' });
  assert.ok(bosKix.quotes.length >= 5, 'BOS -> KIX should generate multiple own & partner options');
  assert.ok(bosKix.quotes.some((q) => q.isPartner) && bosKix.quotes.some((q) => !q.isPartner));
  const dynPartner = bosKix.quotes.find((q) => q.award.id.startsWith('dyn__') && q.isPartner);
  assert.ok(dynPartner, 'should find dynamic partner award on BOS -> KIX');
  mem.travel.wallet[dynPartner.award.program] = 300000;
  const dynBook = E.bookFlight(mem, dynPartner.award.id, 'peak', '2026-06');
  assert.equal(dynBook.ok, true, 'booking a dynamic Origin->Destination route ID must succeed');
  assert.equal(dynBook.collectible.from, 'BOS');
  assert.equal(dynBook.collectible.to, 'KIX');

  const miaGru = E.searchAwardFlights({ from: 'MIA', to: 'GRU', tierKey: 'saver', simYm: '2026-06' });
  assert.ok(miaGru.quotes.length >= 3, 'South America mainstream destination MIA -> GRU should return awards');

  // Dynamic rotating transfer bonuses: across 12 months, some months are off-cycle (0 promos) and some have 1-2 with expiry
  const promoCounts = Array.from({ length: 12 }, (_, idx) => {
    const ym = `2026-${String(idx + 1).padStart(2, '0')}`;
    const list = E.getActiveTransferBonuses(ym);
    for (const b of list) assert.match(b.expiresStr, /^\d{4}-\d{2}-\d{2}$/);
    return list.length;
  });
  assert.ok(promoCounts.includes(0), 'transfer bonuses should occasionally be unavailable / expired');
  assert.ok(promoCounts.some((n) => n >= 1), 'transfer bonuses should be active in rotating months');

  // 5) Hotel booking: Hilton 5th Night Free & IHG 4th Night Free with Chase IHG card
  mem.travel.wallet.HILTON = 1000000;
  const htl5 = E.calcHotelQuote(T.HOTELS.find((h) => h.id === 'waldorf-maldives'), 'standard', 5, mem, '2026-06', false);
  assert.equal(htl5.bonusNight, true);
  assert.equal(htl5.paidNights, 4);
  assert.equal(htl5.totalPts, htl5.nightlyPts * 4);

  const ihgNoCard = E.calcHotelQuote(T.HOTELS.find((h) => h.id === 'regent-hong-kong'), 'standard', 4, mem, '2026-06', false);
  assert.equal(ihgNoCard.bonusNight, false);
  mem.accounts.push({ uid: 'a6', cardId: 'chase-ihg-premier', openDate: '2025-04-01', closedDate: null, bonusTier: 'SR', bonusHero: '140k IHG', bonusVal: 700 });
  const ihgWithCard = E.calcHotelQuote(T.HOTELS.find((h) => h.id === 'regent-hong-kong'), 'standard', 4, mem, '2026-06', false);
  assert.equal(ihgWithCard.bonusNight, true);
  assert.equal(ihgWithCard.paidNights, 3);

  // Book Park Hyatt Kyoto (Peak always available) + test No-Arbitrage Resale
  mem.travel.wallet.HYATT = 100000;
  const kyotoBook = E.bookHotel(mem, 'park-hyatt-kyoto', 'peak', 1, '2026-06', false);
  assert.equal(kyotoBook.ok, true);
  assert.ok(mem.travel.citiesUnlocked.includes('kyoto'));

  const resaleEst = E.calcCollectibleResalePts(kyotoBook.collectible);
  const directUrCash = E.previewCashout('UR', kyotoBook.collectible.ptsSpent, mem, '2026-07');
  assert.ok(resaleEst.gamePts < directUrCash.rawGamePts, 'resale MUST yield strictly less than direct cashout (no arbitrage)');
  const sold = E.sellCollectible(mem, kyotoBook.collectible.id, '2026-07');
  assert.equal(sold.ok, true);
  assert.equal(sold.gamePts, resaleEst.gamePts);

  // 6) Clawback (<365 days close) can push wallet balance NEGATIVE!
  mem.travel.wallet.UR = 10000;
  mem.accounts.find((a) => a.uid === 'a4').closedDate = '2025-08-01'; // held 6 months < 365d
  const cbRes = E.syncWalletFromAccounts(mem, byId, R.diffDays);
  assert.equal(cbRes.wentNegative.length, 1);
  assert.equal(mem.travel.wallet.UR, -90000);

  // 7) Transfer codec v2 round-trips mem.travel cleanly (including negative clawback balance!)
  const code = await X.encode(mem, ctx.USCCG_CARDS);
  const decoded = await X.decode(code, ctx.USCCG_CARDS, () => ({ ...mem, travel: E.blankTravel() }));
  assert.equal(decoded.travel.wallet.UR, -90000);
  assert.ok(decoded.travel.citiesUnlocked.includes('kyoto'));
  assert.equal(decoded.travel.collectibles.length, mem.travel.collectibles.length);
});

test('Level-2 branded portals, date seasons, 7-day calendar, instant-convert ("随用随兑") & voucher metadata', async () => {
  const ctx = loadBrowserScripts(['data/cards.js', 'data/travel.js', 'js/rules.js', 'js/redeem.js', 'js/transfer.js']);
  const T = ctx.USCCG_TRAVEL;
  const E = ctx.USCCG_REDEEM;
  const X = ctx.USCCG_TRANSFER;

  // Branded portal definitions & local hero photos
  assert.equal(T.AIRLINE_PORTALS.length, 20);
  assert.equal(T.AIRLINE_PORTALS.filter((p) => p.featured).length, 12);
  assert.equal(T.HOTEL_PORTALS.length, 4);
  for (const hp of T.HOTEL_PORTALS) {
    assert.ok(fs.existsSync(path.join(ROOT, hp.heroImg)), `missing hotel portal hero: ${hp.heroImg}`);
  }

  // Date-driven seasonal pricing
  assert.equal(E.seasonForDate('2026-04-02', 'JAPAN'), 'peak', 'Sakura season in Japan is Peak');
  assert.equal(E.seasonForDate('2026-05-12', 'JAPAN'), 'saver', 'Mid-May is Saver off-peak');
  assert.equal(E.seasonForDate('2026-07-18', 'EUROPE'), 'peak', 'Mid-July Europe is Peak');
  assert.equal(E.seasonForDate('2026-11-10', 'EUROPE'), 'saver', 'Early Nov Europe is Saver');

  // Empty default portal search returns idle=true cleanly
  const idleSearch = E.searchPortalFlights('NH', { from: '', to: '', date: '2026-05-12', simYm: '2026-05' });
  assert.equal(idleSearch.idle, true);
  assert.equal(idleSearch.quotes.length, 0);
  assert.equal(E.getFlightCalendarStrip('NH', { from: '', to: '' }).length, 0);

  // Level-2 Airline Portal Search + Alliance Partner Fallback + Regional Not-Served + 7-Day Strip
  const cxToKix = E.searchPortalFlights('CX', { from: 'BOS', to: 'KIX', date: '2026-07-18', passengers: 2, simYm: '2026-07' });
  assert.ok(cxToKix.quotes.length >= 1, 'Cathay portal should serve BOS->KIX via oneworld partner');
  assert.equal(cxToKix.quotes[0].passengers, 2);
  assert.equal(cxToKix.quotes[0].miles, cxToKix.quotes[0].milesPerPax * 2);

  const wnToHnd = E.searchPortalFlights('WN', { from: 'SFO', to: 'HND', date: '2026-05-12', simYm: '2026-05' });
  assert.equal(wnToHnd.portalStatus, 'not_served');
  assert.ok(wnToHnd.suggestedPortals.length >= 2);

  const cal = E.getFlightCalendarStrip('NH', { from: 'JFK', to: 'HND', centerDate: '2026-05-12', simYm: '2026-05' });
  assert.equal(cal.length, 7);
  assert.equal(cal[3].selected, true);

  // Instant Convert & Pay ("随用随兑") — Hotel with CSP 4:3 UR -> Hyatt!
  const memHtl = {
    saveId: 'sv_inst_htl',
    simDate: '2026-07-01',
    accounts: [{ uid: 'u_csp', cardId: 'chase-sapphire-preferred', openDate: '2025-01-01', closedDate: null }],
    travel: { ...E.blankTravel(), wallet: { UR: 200000, HYATT: 0 } },
  };
  const pkQuote = E.calcHotelQuote(T.HOTELS.find((h) => h.id === 'park-hyatt-kyoto'), 'peak', 2, memHtl, '2026-07-18', false, 1);
  assert.equal(pkQuote.totalPts, 130000);
  const htlPay = E.getInstantPayOptions(memHtl, 'HYATT', pkQuote.totalPts, '2026-07');
  assert.equal(htlPay.canInstantPay, true);
  const urOpt = htlPay.singleOptions.find((o) => o.fromCur === 'UR');
  assert.ok(urOpt && urOpt.canAfford);
  assert.equal(urOpt.needFromAmt, 174000, 'CSP 4:3 needs 174k UR to yield >=130k Hyatt (174k*0.75 = 130.5k)');

  const bookedHtl = E.bookHotel(memHtl, 'park-hyatt-kyoto', 'peak', 2, '2026-07', false, false, {
    checkIn: '2026-07-18', checkOut: '2026-07-20', guests: 2, rooms: 1, fundingPlan: urOpt,
  });
  assert.equal(bookedHtl.ok, true);
  assert.equal(memHtl.travel.wallet.UR, 26000);
  assert.equal(memHtl.travel.wallet.HYATT, 500);
  assert.ok(bookedHtl.collectible.confirmNo.startsWith('HYA-'));
  assert.equal(bookedHtl.collectible.checkIn, '2026-07-18');
  assert.equal(bookedHtl.collectible.checkOut, '2026-07-20');

  // Instant Convert & Pay ("随用随兑") — Multi-Bank Auto-Combo (UR + MR -> Virgin Atlantic -> ANA First)!
  const memFlt = {
    saveId: 'sv_inst_flt',
    simDate: '2026-07-01',
    accounts: [{ uid: 'u_csr', cardId: 'chase-sapphire-reserve', openDate: '2025-01-01', closedDate: null }],
    travel: { ...E.blankTravel(), wallet: { UR: 80000, MR: 90000, VS: 0 } },
  };
  const fltPay = E.getInstantPayOptions(memFlt, 'VS', 150000, '2026-07');
  assert.equal(fltPay.canInstantPay, true);
  assert.ok(fltPay.comboOption && fltPay.comboOption.transfers.length === 2, 'should build 2-bank combo funding plan');
  const bookedFlt = E.bookFlight(memFlt, 'vs-nh-sfo-hnd-f', 'peak', '2026-07', false, {
    passengers: 1, departDate: '2026-07-18', fundingPlan: fltPay.comboOption,
  });
  assert.equal(bookedFlt.ok, true);
  assert.equal(bookedFlt.collectible.pnr.length, 6);
  assert.ok(bookedFlt.collectible.eTicketNo.includes('-'));
  assert.ok(bookedFlt.collectible.seats.length >= 2);
  assert.equal(bookedFlt.collectible.departDate, '2026-07-18');

  // Codec v2 preserves all Boarding Pass & Hotel Voucher metadata!
  const xferCode = await X.encode(memFlt, ctx.USCCG_CARDS);
  const restored = await X.decode(xferCode, ctx.USCCG_CARDS, () => ({ ...memFlt, travel: E.blankTravel() }));
  assert.equal(restored.travel.collectibles[0].pnr, bookedFlt.collectible.pnr);
  assert.equal(restored.travel.collectibles[0].seats, bookedFlt.collectible.seats);
  assert.equal(restored.travel.collectibles[0].departDate, '2026-07-18');
});

test('app.js autoTear & launchNextBatch survive first-frame rAF timestamp <= performance.now() without stalling', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  const fnStart = src.indexOf('  function ripEase(');
  const fnEnd = src.indexOf('  async function finishTear(', fnStart);
  assert.ok(fnStart > 0 && fnEnd > fnStart, 'ripEase/animateTearTo/autoTear block must exist in js/app.js');
  const tearBlock = src.slice(fnStart, fnEnd);

  // Also ensure launchNextBatch invokes autoTear() directly (no unlocked 140ms setTimeout gap)
  const lnbStart = src.indexOf('      const launchNextBatch = (isEvery) => {');
  const lnbEnd = src.indexOf('      el.querySelectorAll(\'[data-openevery-next]\')', lnbStart);
  assert.ok(lnbStart > 0 && lnbEnd > lnbStart, 'launchNextBatch must exist in js/app.js');
  const lnbBlock = src.slice(lnbStart, lnbEnd);
  assert.ok(!lnbBlock.includes('setTimeout'), 'launchNextBatch should not delay autoTear behind an unlocked setTimeout');
  assert.ok(lnbBlock.includes('autoTear()'), 'launchNextBatch must call autoTear() directly');

  // Execute the actual ripEase / animateTearTo / autoTear implementation under a browser-accurate
  // rAF clock where Frame 1 timestamp is 4ms EARLIER than performance.now() (vsync before timer/click).
  let fakePerfNow = 1000.0;
  const rafFrames = [996.0, 1012.0, 1100.0, 1250.0, 1450.0];
  let frameIdx = 0;
  let prepareCalls = 0;
  let finishCalls = 0;
  let maxTearP = 0;

  const sandbox = {
    performance: { now: () => fakePerfNow },
    navigator: {},
    requestAnimationFrame: (cb) => {
      const ts = rafFrames[Math.min(frameIdx++, rafFrames.length - 1)];
      setImmediate(() => cb(ts));
      return frameIdx;
    },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    ms: (d) => d,
    prefersReducedMotion: () => false,
    prepareOpen: () => { prepareCalls++; sandbox.__onPrepare(); return true; },
    nope: () => { throw new Error('nope() should not be called when envelopes are available'); },
    applyTear: (p) => { if (p > maxTearP) maxTearP = p; },
    finishTear: () => { finishCalls++; },
  };

  const harness = `
    let tearP = 0, prepared = false, busy = false, openSeq = 0, route = 'draw', phase = 'idle';
    let openAllRequested = false, openEveryRequested = true;
    let tearing = false;
    __onPrepare = () => { openAllRequested = false; openEveryRequested = false; phase = 'opening'; };
    function setTear(p) {
      if (p <= tearP) return;
      if (!prepared) {
        if (!prepareOpen()) { nope(); tearing = false; return; }
        prepared = true;
      }
      tearP = p;
      applyTear(p);
    }
    ${tearBlock}
    ({ autoTear, ripEase, state: () => ({ tearP, prepared, busy, phase, openAllRequested, openEveryRequested }) })
  `;
  const api = vm.runInNewContext(harness, sandbox);

  // Verify ripEase clamps negative & >1 inputs safely (never negative or NaN)
  assert.equal(api.ripEase(-0.5), 0);
  assert.equal(api.ripEase(0), 0);
  assert.equal(api.ripEase(1), 1);
  assert.equal(api.ripEase(1.5), 1);

  await api.autoTear();
  const st = api.state();
  assert.equal(prepareCalls, 1, 'prepareOpen must run once');
  assert.equal(finishCalls, 1, 'finishTear must complete even when rAF frame 1 now < performance.now()');
  assert.equal(maxTearP, 1, 'tear progress must reach 1');
  assert.equal(st.busy, false, 'busy must be released before finishTear');
  assert.equal(st.openEveryRequested, false, 'openEveryRequested must be consumed');
});

test('effects.css [data-speed="none"] stops infinite animations to prevent 0.01ms strobe/jitter', () => {
  const css = fs.readFileSync(path.join(ROOT, 'css/effects.css'), 'utf8');
  const start = css.indexOf('/* Animation Speed: None */');
  const end = css.indexOf('/* Consolidated Global Reduced-Motion Policy */', start);
  assert.ok(start > 0 && end > start, 'data-speed="none" block must exist in css/effects.css');
  const block = css.slice(start, end);
  assert.match(block, /animation-iteration-count\s*:\s*1\b/, 'data-speed="none" must clamp animation-iteration-count to 1');
  assert.match(block, /:root\[data-speed="none"\]\s+\.stack\b/, 'data-speed="none" must disable .stack infinite sway');
  assert.match(block, /:root\[data-speed="none"\]\s+\.card-stage\.is-ur\.revealed::before\b/, 'data-speed="none" must disable UR aura infinite pulse');
  assert.match(block, /animation\s*:\s*none\s*;/, 'data-speed="none" must explicitly disable persistent/infinite animations');
});

test('Phase 4 OSS vendors (Lucide, Flatpickr, Tom Select, JsBarcode) and @layer dialogs cascade integrity', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const vendorCss = [...html.matchAll(/href="(vendor\/[^"?]+\.css)/g)].map((m) => m[1]);
  const vendorJs = [...html.matchAll(/src="(vendor\/[^"?]+\.js)/g)].map((m) => m[1]);

  assert.ok(vendorCss.includes('vendor/flatpickr.min.css'), 'flatpickr CSS must be linked');
  assert.ok(vendorCss.includes('vendor/tom-select.min.css'), 'tom-select CSS must be linked');
  for (const rel of [...vendorCss, ...vendorJs]) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 200, `vendor asset missing or empty: ${rel}`);
  }

  for (const rel of vendorCss) {
    const raw = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(raw.trimStart().startsWith('@layer components'), `${rel} must be wrapped in @layer components`);
  }

  // Ensure #redeemConfirmDialog overrides sit inside @layer dialogs (so they beat .sheet-dark in dialogs.css)
  const redeemCss = fs.readFileSync(path.join(ROOT, 'css/view-redeem.css'), 'utf8');
  const redeemDlgIdx = redeemCss.indexOf('@layer dialogs');
  assert.ok(redeemDlgIdx > 0, 'view-redeem.css must have a @layer dialogs block');
  assert.ok(
    redeemCss.indexOf('#redeemConfirmDialog.is-checkout-sheet') > redeemDlgIdx,
    '#redeemConfirmDialog.is-checkout-sheet must be inside @layer dialogs',
  );
  assert.ok(
    redeemCss.indexOf('#redeemConfirmDialog.is-checkout-sheet .sheet-chrome .sheet-close') > redeemDlgIdx,
    'checkout close button override must be inside @layer dialogs',
  );

  const portalCss = fs.readFileSync(path.join(ROOT, 'css/view-portals.css'), 'utf8');
  const portalDlgIdx = portalCss.indexOf('@layer dialogs');
  assert.ok(portalDlgIdx > 0, 'view-portals.css must have a @layer dialogs block');
  assert.ok(
    portalCss.indexOf('#redeemConfirmDialog.is-voucher-sheet') > portalDlgIdx,
    '#redeemConfirmDialog.is-voucher-sheet must be inside @layer dialogs',
  );

  // Verify all 4 vendored JS libraries load cleanly and export their expected globals
  const noopEl = () => ({
    style: {},
    classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    setAttribute() {},
    getAttribute: () => null,
    appendChild() {},
    addEventListener() {},
    querySelectorAll: () => [],
    querySelector: () => null,
  });
  const win = {
    document: {
      createElement: noopEl,
      createElementNS: noopEl,
      querySelectorAll: () => [],
      querySelector: () => null,
      addEventListener() {},
      documentElement: { style: {} },
      head: noopEl(),
      body: noopEl(),
    },
    navigator: { userAgent: 'Mozilla/5.0' },
    location: { href: 'http://127.0.0.1:8765/' },
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false }),
    HTMLElement: function HTMLElement() {},
    Node: { ELEMENT_NODE: 1 },
    Element: function Element() {},
  };
  win.window = win;
  win.self = win;
  win.globalThis = win;
  const ctx = vm.createContext(win);
  for (const rel of vendorJs) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  }
  assert.equal(typeof win.lucide?.createIcons, 'function', 'lucide.createIcons must load');
  assert.equal(typeof win.flatpickr, 'function', 'flatpickr must load');
  assert.ok(win.flatpickr.l10ns?.zh, 'flatpickr zh locale must load');
  assert.equal(typeof win.TomSelect, 'function', 'TomSelect must load');
  assert.equal(typeof win.JsBarcode, 'function', 'JsBarcode must load');
  assert.equal(typeof win.anime, 'function', 'Anime.js must load');
  assert.equal(typeof win.anime.stagger, 'function', 'Anime.js stagger must load');

  // Verify official alliance SVG emblems & modern 2019+ UA logo (not 1993 Saul Bass tulip)
  for (const al of ['star-alliance.svg', 'oneworld.svg', 'skyteam.svg']) {
    const raw = fs.readFileSync(path.join(ROOT, 'assets/alliances', al), 'utf8');
    assert.ok(raw.includes('viewBox='), `alliance logo must have viewBox: ${al}`);
  }
  const uaSvg = fs.readFileSync(path.join(ROOT, 'assets/airlines/ua.svg'), 'utf8');
  assert.ok(!uaSvg.includes('United_Airlines_1993'), 'UA logo must be the modern 2019+ blue globe logo, not 1993');
  assert.ok(uaSvg.includes('viewBox='), 'UA logo must include viewBox');

  // Phase 5 UX & Copy hygiene checks
  assert.ok(html.includes('href="#redeem" class="chip chip-pts-link" id="ptsChip"'), '#ptsChip must route to #redeem');
  assert.ok(html.includes('id="dexModeTabs"') && html.includes('id="dexTrophiesPane"') && html.includes('id="dexMilestonesPane"'), 'Trophies & Milestones must live inside #view-dex');
  assert.ok(!html.includes('id="view-trophy"'), 'standalone #view-trophy must be removed');
  const copyBlob = ['data/travel.js', 'js/redeem.js', 'js/redeem-ui.js', 'js/app.js']
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  for (const banned of ['泥潭顶级反串梗', '血亏警告', '抓本月加赠', '自家 L/R/H 三季表', 'SkyPesos 警告', '每月定闹钟报销', 'BOOKING REF / PNR', 'AWARD CHECKOUT']) {
    assert.ok(!copyBlob.includes(banned), `banned verbose/meme string still present: ${banned}`);
  }
});
