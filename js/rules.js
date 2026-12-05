/**
 * USCCG Bank — Real Multi-Bank Rules Engine & Random Application Date Generator
 * Calculates Chase 5/24 (with Black Star & 4/24 MDD), Chase 2/30, BoA 2/3/4,
 * Citi 1/8 & 2/65, AmEx 2/90 & 5+5 Slots (5 Credit + 5 Charge) & 1/Lifetime,
 * Capital One 1/6, Barclays 6/24, and US Bank 0/12 strictly from
 * each card's application date.
 */
(function () {
  'use strict';

  const DAY_MS = 86400000;

  function parseISO(s) {
    const [y, m, d] = String(s || '2025-06-01').split('-').map(Number);
    return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  }

  function formatISO(date) {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDays(isoStr, days) {
    const dt = parseISO(isoStr);
    dt.setUTCDate(dt.getUTCDate() + days);
    return formatISO(dt);
  }

  // Exact calendar-month jump (avoids 30-day drift skipping Feb or stalling on 31-day months)
  function addMonthsExact(isoStr, months, dayOfMonth = 1) {
    const dt = parseISO(isoStr);
    const target = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + months, dayOfMonth));
    return formatISO(target);
  }

  function dropOffDateForMonths(openISO, months) {
    const dt = parseISO(openISO);
    const plus = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + months, dt.getUTCDate() + 1));
    return formatISO(plus);
  }

  function dropOffDateForDays(openISO, days) {
    return addDays(openISO, days);
  }

  function monthsBetween(refISO, futureISO) {
    const a = parseISO(refISO);
    const b = parseISO(futureISO);
    return Math.max(0, (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()));
  }

  function diffDays(laterISO, earlierISO) {
    return Math.round((parseISO(laterISO) - parseISO(earlierISO)) / DAY_MS);
  }

  function isWithinMonths(targetISO, refISO, months) {
    const ref = parseISO(refISO);
    const cutoff = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - months, ref.getUTCDate()));
    const tgt = parseISO(targetISO);
    return tgt >= cutoff && tgt <= ref;
  }

  function isWithinDays(targetISO, refISO, days) {
    const d = diffDays(refISO, targetISO);
    return d >= 0 && d < days;
  }

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Generates a realistic random application date for each new Pre-Q card:
   * - If Bank Memory is empty: picks a random date in 2025-01-01 .. 2026-06-30.
   * - Otherwise: advances forward from the latest recorded application date
   *   by a weighted random interval so short cooldowns (Citi 1/8, Chase 2/30),
   *   medium windows (BoA 2/3/4, Citi 2/65, AmEx 2/90, C1 1/6), and 24-month
   *   5/24 roll-offs all occur naturally without manual time clicking.
   */
  function rollRandomAppDate(lastDateISO) {
    if (!lastDateISO) {
      const start = parseISO('2025-01-01');
      start.setUTCDate(start.getUTCDate() + randInt(0, 540));
      return { date: formatISO(start), deltaDays: null };
    }
    const r = Math.random();
    let delta;
    if (r < 0.22) {
      delta = randInt(1, 7);       // Sprint window: triggers Citi 1/8 & Chase 2/30
    } else if (r < 0.57) {
      delta = randInt(8, 45);      // Active churning: builds 5/24, 2/3/4, 2/65, 2/90
    } else if (r < 0.85) {
      delta = randInt(46, 140);    // Steady cadence: builds 3/12, 1/6, 5/24
    } else {
      delta = randInt(141, 310);   // Cooldown jump: older cards age out naturally
    }
    return { date: addDays(lastDateISO, delta), deltaDays: delta };
  }

  // Personal cards + Capital One business cards count toward Chase 5/24
  function countsFor524(acct) {
    if (acct.segment === 'personal') return true;
    if (acct.segment === 'business' && acct.issuer === 'Capital One') return true;
    return false;
  }

  // Chase co-branded cards (Amazon, UA, Hyatt, IHG, Marriott, Southwest, Aeroplan, Avios, Disney, etc.)
  // Core Chase families (Sapphire, Freedom, Ink, Slate, J.P. Morgan) are NOT co-branded.
  const CHASE_CORE_RE = /^(chase-(sapphire|freedom|ink|slate)|jp-morgan-)/;
  function isChaseCobrand(card) {
    if (!card || card.issuer !== 'Chase') return false;
    return !CHASE_CORE_RE.test(String(card.id || ''));
  }

  // True MDD (Modified Double Dip — "4冲6"):
  // At exactly 5/24, if a Chase 5/24-counting card was just approved within ±5 days
  // (or in the same Pre-Q batch) before hitting credit bureaus, a 2nd Chase app can bypass 5/24.
  function canChaseMDD(appDateISO, accounts, opts) {
    const ref = appDateISO || '2025-06-01';
    const allAccts = accounts || [];
    const accts524 = allAccts.filter((a) => countsFor524(a) && isWithinMonths(a.openDate, ref, 24));
    if (accts524.length !== 5) return false;
    const batchUids = opts && Array.isArray(opts.batchApprovedUids) && opts.batchApprovedUids.length
      ? new Set(opts.batchApprovedUids)
      : null;
    return accts524.some((a) => {
      if (a.issuer !== 'Chase') return false;
      if (batchUids && a.uid && batchUids.has(a.uid)) return true;
      return Math.abs(diffDays(ref, a.openDate)) <= 5;
    });
  }

  // Exact integer calendar months (jumping to day 01 via addMonthsExact) needed to drop under Chase 5/24
  function monthsToClearChase524(refDateISO, accounts) {
    const ref = refDateISO || '2025-01-01';
    const allAccts = accounts || [];
    const cur524 = allAccts.filter((a) => countsFor524(a) && isWithinMonths(a.openDate, ref, 24));
    if (cur524.length < 5) return null;
    for (let m = 1; m <= 25; m++) {
      const targetDate = addMonthsExact(ref, m, 1);
      const rem = allAccts.filter((a) => countsFor524(a) && isWithinMonths(a.openDate, targetDate, 24));
      if (rem.length < 5) {
        return { months: m, targetDate, targetYm: targetDate.slice(0, 7), afterCount: rem.length };
      }
    }
    return null;
  }

  /**
   * Authentic AmEx Family Language ladders (Personal MR Charge, Delta Personal,
   * Blue Cash, EveryDay). Having held a higher tier blocks welcome bonus on lower
   * tiers (and Personal Platinum flavors share family language with each other).
   * Hilton cards intentionally have NO family language (only exact 1/Lifetime).
   */
  const AMEX_FAMILY_LADDERS = [
    {
      id: 'mr_personal',
      zh: 'MR 个人签账系列（Green → Gold → Platinum）',
      en: 'Personal MR Charge family (Green → Gold → Platinum)',
      tiers: [
        ['amex-green'],
        ['amex-premier-rewards-gold', 'amex-gold', 'amex-gold-for-ameriprise'],
        ['amex-platinum', 'amex-platinum-for-schwab', 'amex-platinum-for-morgan-stanley', 'amex-platinum-for-goldman-sachs', 'amex-platinum-for-ameriprise', 'amex-platinum-for-mercedes-benz'],
      ],
      sameTierBlockAt: 2,
    },
    {
      id: 'delta_personal',
      zh: 'Delta 个人航司系列（Blue → Gold → Platinum → Reserve）',
      en: 'Delta Personal family (Blue → Gold → Platinum → Reserve)',
      tiers: [
        ['amex-blue-delta-skymiles'],
        ['amex-gold-delta-skymiles'],
        ['amex-platinum-delta-skymiles'],
        ['amex-delta-reserve'],
      ],
    },
    {
      id: 'blue_cash',
      zh: 'Blue Cash 返现系列（BCE → BCP）',
      en: 'Blue Cash family (BCE → BCP)',
      tiers: [
        ['blue-cash-everyday'],
        ['blue-cash-preferred', 'amex-blue-cash-preferred-for-morgan-stanley'],
      ],
    },
    {
      id: 'everyday',
      zh: 'EveryDay 系列（ED → EDP）',
      en: 'EveryDay family (ED → EDP)',
      tiers: [
        ['amex-everyday'],
        ['amex-everyday-preferred'],
      ],
    },
  ];

  function resolveCardDisplayName(cardId, accounts) {
    const acct = (accounts || []).find((a) => a.cardId === cardId && a.name);
    if (acct) return acct.name;
    const cat = Array.isArray(window.USCCG_CARDS) ? window.USCCG_CARDS.find((c) => c.id === cardId) : null;
    return cat ? cat.name : cardId;
  }

  function checkAmexFamilyBlock(card, accounts, everOwned) {
    if (!card || card.issuer !== 'AmEx') return null;
    const ownedIds = new Set((accounts || []).map((a) => a.cardId));
    if (Array.isArray(everOwned)) {
      for (const id of everOwned) ownedIds.add(id);
    }
    if (!ownedIds.size) return null;

    for (const ladder of AMEX_FAMILY_LADDERS) {
      let tierIdx = -1;
      for (let t = 0; t < ladder.tiers.length; t++) {
        if (ladder.tiers[t].includes(card.id)) {
          tierIdx = t;
          break;
        }
      }
      if (tierIdx < 0) continue;
      for (let t = ladder.tiers.length - 1; t >= tierIdx; t--) {
        if (t === tierIdx && (ladder.sameTierBlockAt == null || tierIdx < ladder.sameTierBlockAt)) continue;
        for (const id of ladder.tiers[t]) {
          if (id === card.id) continue;
          if (ownedIds.has(id)) {
            return {
              familyId: ladder.id,
              familyZh: ladder.zh,
              familyEn: ladder.en,
              blockerId: id,
              blockerName: resolveCardDisplayName(id, accounts),
              sameTier: t === tierIdx,
            };
          }
        }
      }
    }
    return null;
  }

  function computeAmexPujRisk(appDateISO, accounts, opts = {}) {
    const ref = appDateISO || '2025-06-01';
    const allAccts = accounts || [];
    const recentClosedAmex = allAccts.filter((a) => a.issuer === 'AmEx' && a.closedDate && isWithinMonths(a.closedDate, ref, 12)).length;
    const recentOpenedAmex12m = allAccts.filter((a) => a.issuer === 'AmEx' && isWithinMonths(a.openDate, ref, 12)).length;
    const amexGreed = Number(opts?.amexGreed || 0);
    const amexFrozen = Boolean(opts?.amexFrozen);

    let prob = 0;
    const reasonsZh = [];
    const reasonsEn = [];
    if (recentClosedAmex > 0) {
      prob += recentClosedAmex * 0.28;
      reasonsZh.push(`近 12 月有关卡记录（${recentClosedAmex} 张 AmEx）`);
      reasonsEn.push(`${recentClosedAmex} AmEx closure(s) in last 12m`);
    }
    if (recentOpenedAmex12m >= 3) {
      prob += 0.18 + (recentOpenedAmex12m - 3) * 0.10;
      reasonsZh.push(`近 12 月开卡密集（${recentOpenedAmex12m} 张 AmEx）`);
      reasonsEn.push(`high AmEx velocity (${recentOpenedAmex12m} in 12m)`);
    }
    if (amexGreed >= 2) {
      prob += 0.15;
      reasonsZh.push(`多次向 AmEx 化缘 Retention`);
      reasonsEn.push(`frequent AmEx retention requests`);
    }
    if (amexFrozen) {
      prob += 0.18;
      reasonsZh.push(`AmEx 账户巡检关注中`);
      reasonsEn.push(`active AmEx account review`);
    }
    prob = Math.min(0.65, Number(prob.toFixed(2)));
    return { prob, recentClosedAmex, recentOpenedAmex12m, reasonsZh, reasonsEn };
  }

  // Product Category Tabs (Clean Flagship Bank Navigation)
  const CATEGORIES = [
    { id: 'all',          name: '全部卡片', en: 'All Cards',     theme: '',                   filter: () => true },
    { id: 'premium',      name: '高端卡',   en: 'Premium',       theme: 'theme-premium',      filter: (c) => c.cats.includes('premium') },
    { id: 'airline',      name: '航司卡',   en: 'Airlines',      theme: 'theme-airline',      filter: (c) => c.cats.includes('airline') },
    { id: 'hotel',        name: '酒店卡',   en: 'Hotels',        theme: 'theme-hotel',        filter: (c) => c.cats.includes('hotel') },
    { id: 'business',     name: '商业卡',   en: 'Business',      theme: 'theme-business',     filter: (c) => c.segment === 'business' },
    { id: 'entry',        name: '零年费',   en: 'No Annual Fee', theme: '',                   filter: (c) => c.af === 0 },
    { id: 'discontinued', name: '绝版典藏', en: 'Discontinued',  theme: 'theme-discontinued', filter: (c) => c.status !== 'active' },
  ];

  // Issuer Filter Dropdown
  const BANKS = [
    { id: 'ALL',         name: '全部银行',       en: 'All Issuers', filter: () => true },
    { id: 'Chase',       name: 'Chase 大通',     en: 'Chase',       filter: (c) => c.issuer === 'Chase' },
    { id: 'AmEx',        name: 'AmEx 运通',      en: 'AmEx',        filter: (c) => c.issuer === 'AmEx' },
    { id: 'Citi',        name: 'Citi 花旗',      en: 'Citi',        filter: (c) => c.issuer === 'Citi' },
    { id: 'Capital One', name: 'Capital One',    en: 'Capital One', filter: (c) => c.issuer === 'Capital One' },
    { id: 'BoA',         name: 'Bank of America',en: 'BoA',         filter: (c) => c.issuer === 'BoA' },
    { id: 'US Bank',     name: 'US Bank',        en: 'US Bank',     filter: (c) => c.issuer === 'US Bank' },
    { id: 'Barclays',    name: 'Barclays 巴克莱', en: 'Barclays',   filter: (c) => c.issuer === 'Barclays' },
    { id: 'Wells Fargo', name: 'Wells Fargo',    en: 'Wells Fargo', filter: (c) => c.issuer === 'Wells Fargo' },
    { id: 'OTHER',       name: '其他银行与联名',   en: 'Other Banks', filter: (c) => !['Chase','AmEx','Citi','Capital One','BoA','US Bank','Barclays','Wells Fargo'].includes(c.issuer) },
  ];

  const REP_LABELS = {
    UR:  { zh: '泥潭长持真神 / 传奇', en: 'Forum Legend (T0)' },
    SSR: { zh: '一线主力 / 经典强卡', en: 'Flagship Keeper (T1)' },
    SR:  { zh: '实用工具 / 场景好卡', en: 'Solid Utility (T2)' },
    R:   { zh: '常规卡 / 过渡卡',     en: 'Standard Card (T3)' },
    N:   { zh: '抽屉吃灰 / 劝退卡',   en: 'Drawer / Skip (T4)' },
  };

  /**
   * Computes all 8 major US bank rules as of `refDateISO`.
   */
  function evaluateAllRules(refDateISO, accounts, inquiries) {
    const ref = refDateISO || '2025-06-01';
    const allAccts = accounts || [];
    const allInq = inquiries || [];
    const openAccts = allAccts.filter((a) => !a.closedDate);

    // 1. Chase 5/24
    const accts524 = allAccts.filter((a) => countsFor524(a) && isWithinMonths(a.openDate, ref, 24));
    const count524 = accts524.length;

    // 2. Chase 2/30 (apps/approvals in 30 days)
    const chaseApps30 = allInq.filter((q) => q.issuer === 'Chase' && isWithinDays(q.date, ref, 30));
    const chaseAccts30 = allAccts.filter((a) => a.issuer === 'Chase' && isWithinDays(a.openDate, ref, 30));
    const chase30Count = Math.max(chaseApps30.length, chaseAccts30.length);

    // 3. BoA 2/3/4
    const boa2m = allAccts.filter((a) => a.issuer === 'BoA' && isWithinMonths(a.openDate, ref, 2)).length;
    const boa12m = allAccts.filter((a) => a.issuer === 'BoA' && isWithinMonths(a.openDate, ref, 12)).length;
    const boa24m = allAccts.filter((a) => a.issuer === 'BoA' && isWithinMonths(a.openDate, ref, 24)).length;

    // 4. Citi 1/8 & 2/65 (all Citi applications including declined!)
    const citi8 = allInq.filter((q) => q.issuer === 'Citi' && isWithinDays(q.date, ref, 8));
    const citi65 = allInq.filter((q) => q.issuer === 'Citi' && isWithinDays(q.date, ref, 65));

    // 5. AmEx 2/90 & 5+5 Slots (5 Credit + 5 Charge, personal & business combined)
    const amexCredit90 = allAccts.filter((a) => a.issuer === 'AmEx' && !a.isCharge && isWithinDays(a.openDate, ref, 90)).length;
    const amexOpenCredit = openAccts.filter((a) => a.issuer === 'AmEx' && !a.isCharge).length;
    const amexOpenCharge = openAccts.filter((a) => a.issuer === 'AmEx' && a.isCharge).length;

    // 6. Capital One 1/6
    const c1_6m = allAccts.filter((a) => a.issuer === 'Capital One' && isWithinMonths(a.openDate, ref, 6));

    // 7. Barclays 6/24
    const personal24 = allAccts.filter((a) => a.segment === 'personal' && isWithinMonths(a.openDate, ref, 24)).length;

    // 8. US Bank 0/12
    const accts12 = allAccts.filter((a) => a.segment === 'personal' && isWithinMonths(a.openDate, ref, 12)).length;

    // 9. Wells Fargo 1/6 (6 months between WF personal cards)
    const wf_6m = allAccts.filter((a) => a.issuer === 'Wells Fargo' && a.segment === 'personal' && isWithinMonths(a.openDate, ref, 6));

    return {
      refDate: ref,
      chase524: {
        count: count524,
        limit: 5,
        blocked: count524 >= 5,
        status: count524 >= 5 ? 'danger' : count524 === 4 ? 'warn' : 'ok',
        cards: accts524,
        desc: count524 >= 5
          ? `过去 24 个月内已开 ${count524} 张个人卡，触发 Chase 5/24 限制（商业卡不计入）`
          : `过去 24 个月内 ${count524}/5 张个人卡，还可申 ${5 - count524} 张占槽卡`,
      },
      chase230: {
        count: chase30Count,
        limit: 2,
        blocked: chase30Count >= 2,
        status: chase30Count >= 2 ? 'danger' : chase30Count === 1 ? 'warn' : 'ok',
        desc: `近 30 天内申请 Chase ${chase30Count}/2 张（含未批记录）`,
      },
      boa234: {
        m2: boa2m, m12: boa12m, m24: boa24m,
        blocked: boa2m >= 2 || boa12m >= 3 || boa24m >= 4,
        status: (boa2m >= 2 || boa12m >= 3 || boa24m >= 4) ? 'danger' : (boa2m === 1 || boa12m === 2 || boa24m === 3) ? 'warn' : 'ok',
        desc: `2月内 ${boa2m}/2 · 12月内 ${boa12m}/3 · 24月内 ${boa24m}/4 张 BoA 批卡`,
      },
      citi865: {
        d8: citi8.length,
        d65: citi65.length,
        last8Date: citi8.length ? citi8[citi8.length - 1].date : null,
        last65Date: citi65.length ? citi65[citi65.length - 1].date : null,
        blocked: citi8.length >= 1 || citi65.length >= 2,
        status: (citi8.length >= 1 || citi65.length >= 2) ? 'danger' : citi65.length === 1 ? 'warn' : 'ok',
        desc: citi8.length >= 1
          ? `近 8 天内已申 Citi（${citi8[citi8.length - 1].date}），触发 1/8 冷却`
          : citi65.length >= 2
            ? `近 65 天内已申 ${citi65.length} 张 Citi，触发 2/65 冷却`
            : `近 8 天 ${citi8.length}/1 · 近 65 天 ${citi65.length}/2（含拒批）`,
      },
      amex: {
        d90: amexCredit90,
        slots: amexOpenCredit,
        chargeSlots: amexOpenCharge,
        blocked90: amexCredit90 >= 2,
        blockedSlot: amexOpenCredit >= 5,
        blockedCharge: amexOpenCharge >= 5,
        status: (amexCredit90 >= 2 || amexOpenCredit >= 5 || amexOpenCharge >= 5)
          ? 'danger'
          : (amexCredit90 === 1 || amexOpenCredit === 4 || amexOpenCharge === 4) ? 'warn' : 'ok',
        desc: `90 天信用卡 ${amexCredit90}/2 · 信用卡槽 ${amexOpenCredit}/5 · 签账卡槽 ${amexOpenCharge}/5（个+商合并）`,
      },
      c1: {
        m6: c1_6m.length,
        lastDate: c1_6m.length ? c1_6m[c1_6m.length - 1].openDate : null,
        blocked: c1_6m.length >= 1,
        status: c1_6m.length >= 1 ? 'danger' : 'ok',
        desc: c1_6m.length >= 1
          ? `6 个月内已批 Capital One（${c1_6m[c1_6m.length - 1].openDate}），触发 1/6 规则`
          : '近 6 个月内 0/1 张 Capital One 批卡',
      },
      barclays: {
        count: personal24,
        limit: 6,
        blocked: personal24 >= 6,
        status: personal24 >= 6 ? 'danger' : personal24 >= 4 ? 'warn' : 'ok',
        desc: `24 个月内新开个人卡 ${personal24}/6 张（Barclays 6/24 敏感）`,
      },
      usbank: {
        count: accts12,
        blocked: accts12 >= 2,
        status: accts12 >= 2 ? 'danger' : accts12 === 1 ? 'warn' : 'ok',
        desc: `12 个月内新开个人卡 ${accts12} 张（US Bank 偏好 0/12–1/12）`,
      },
      wf: {
        m6: wf_6m.length,
        lastDate: wf_6m.length ? wf_6m[wf_6m.length - 1].openDate : null,
        blocked: wf_6m.length >= 1,
        status: wf_6m.length >= 1 ? 'danger' : 'ok',
        desc: wf_6m.length >= 1
          ? `6 个月内已批 Wells Fargo（${wf_6m[wf_6m.length - 1].openDate}），触发 1/6 冷却`
          : '近 6 个月内 0/1 张 Wells Fargo 批卡',
      },
    };
  }

  function isEn() {
    return Boolean(window.USCCG_I18N && window.USCCG_I18N.getLang() === 'en');
  }

  /**
   * Evaluates eligibility of `card` when applying on its random `appDateISO`.
   * Hard bank rules ALWAYS evaluate first (including for discontinued cards!).
   */
  function checkCardEligibility(card, appDateISO, accounts, inquiries, opts = {}) {
    const en = isEn();
    const r = evaluateAllRules(appDateISO, accounts, inquiries);
    const heldEver = (accounts || []).some((a) => a.cardId === card.id);
    const heldOpen = (accounts || []).some((a) => a.cardId === card.id && !a.closedDate);

    // 1. Chase 5/24 (with Black Star Targeted Offer & True 4/24 MDD) & Chase 2/30
    let chaseBypass = null;
    if (card.issuer === 'Chase') {
      if (r.chase524.blocked) {
        if (opts && opts.blackStar) {
          chaseBypass = 'blackStar';
        } else if (!r.chase230.blocked && canChaseMDD(appDateISO, accounts, opts)) {
          chaseBypass = 'mdd';
        } else {
          const latest = r.chase524.cards[r.chase524.cards.length - 1];
          const cobrand = isChaseCobrand(card);
          return {
            status: 'danger',
            hardBlock: true,
            ruleCode: 'CHASE_524',
            cobrand,
            title: en
              ? `Chase 5/24 Rule Triggered (${r.chase524.count}/5)`
              : `触发 Chase 5/24 规则（当前 ${r.chase524.count}/5）`,
            detail: en
              ? `As of ${appDateISO}, you opened ${r.chase524.count} personal cards in the last 24 months (most recent on ${latest ? latest.openDate : appDateISO}).${cobrand ? ' Co-branded Chase cards have higher Recon & IT-glitch bypass odds.' : ''}`
              : `截至申请日 ${appDateISO}，过去 24 个月内已有 ${r.chase524.count} 张计入 5/24 的个人卡（最近一张开卡于 ${latest ? latest.openDate : appDateISO}）。${cobrand ? '联名卡 Recon 翻盘与渣 IT 放行率略高。' : ''}`,
            reconRate: cobrand ? 0.35 : 0.22,
            glitchRate: cobrand ? 0.06 : 0.03,
          };
        }
      }
      if (r.chase230.blocked) {
        return {
          status: 'danger',
          hardBlock: true,
          ruleCode: 'CHASE_230',
          title: en
            ? `Chase 2/30 Rule Triggered (${r.chase230.count} apps in 30d)`
            : `触发 Chase 2/30 规则（近 30 天已申 ${r.chase230.count} 张）`,
          detail: en
            ? `As of ${appDateISO}, you already submitted ${r.chase230.count} Chase applications within 30 days.`
            : `截至 ${appDateISO}，近 30 天内已有 ${r.chase230.count} 次 Chase 申请记录，超额将直接拒批。`,
          reconRate: 0.18,
          glitchRate: 0.005,
        };
      }
      if (chaseBypass === 'blackStar') {
        return {
          status: 'ok',
          hardBlock: false,
          blackStarBypass: true,
          ruleCode: 'CHASE_BLACK_STAR',
          title: en
            ? `★ Black Star Pre-Approved · Bypasses 5/24 (${r.chase524.count}/5)`
            : `★ 黑星定向预批 · 豁免 Chase 5/24（当前 ${r.chase524.count}/5）`,
          detail: en
            ? `Targeted Black Star offer ignores Chase 5/24 for this application (2/30 still applies).`
            : `本张卡刷出黑星定向预批 Offer，可直接无视 5/24 申请（仍受 2/30 限制）。`,
          reconRate: 0.55,
        };
      }
      if (chaseBypass === 'mdd') {
        return {
          status: 'ok',
          hardBlock: false,
          mddBypass: true,
          ruleCode: 'CHASE_MDD',
          title: en
            ? `🧙 MDD Window Active · 4→6 Bypasses 5/24`
            : `🧙 真·MDD 窗口激活 · 4 冲 6 绕过 5/24`,
          detail: en
            ? `You just hit 5/24 on a Chase card in this window — apply for your 2nd Chase card before it reports!`
            : `你刚刚在同批/近期通过 Chase 卡升至 5/24，在新卡上报信用局前连申第 2 张可卡 bug 破 5/24！`,
          reconRate: 0.52,
        };
      }
    }

    // 2. Citi 1/8 & 2/65
    if (card.issuer === 'Citi' && r.citi865.blocked) {
      const is18 = r.citi865.d8 >= 1;
      const gap = is18 && r.citi865.last8Date ? diffDays(appDateISO, r.citi865.last8Date) : null;
      return {
        status: 'danger',
        hardBlock: true,
        ruleCode: 'CITI_865',
        title: en
          ? (is18 ? `Citi 1/8 Rule Triggered (${gap}d since last app)` : `Citi 2/65 Rule Triggered (${r.citi865.d65} apps in 65d)`)
          : (is18 ? `触发 Citi 1/8 规则（距上次仅 ${gap} 天）` : `触发 Citi 2/65 规则（65 天内已申 ${r.citi865.d65} 张）`),
        detail: en
          ? (is18
            ? `Citi allows max 1 application per 8 days (including denials). Last app: ${r.citi865.last8Date}; applied ${appDateISO}.`
            : `Citi allows max 2 applications per 65 days (including denials). ${r.citi865.d65} apps found in window.`)
          : (is18
            ? `Citi 规定每 8 天最多申请 1 张（含拒批）。上次申请日期为 ${r.citi865.last8Date}，本次随机申请日为 ${appDateISO}。`
            : `Citi 规定每 65 天最多申请 2 张（含拒批），过去 65 天内已有 ${r.citi865.d65} 次申请记录。`),
        reconRate: 0.12,
      };
    }

    // 3. BoA 2/3/4
    if (card.issuer === 'BoA' && r.boa234.blocked) {
      return {
        status: 'danger',
        hardBlock: true,
        ruleCode: 'BOA_234',
        title: en
          ? `BoA 2/3/4 Rule Triggered (${r.boa234.m2}/${r.boa234.m12}/${r.boa234.m24})`
          : `触发 BoA 2/3/4 规则（${r.boa234.m2}/${r.boa234.m12}/${r.boa234.m24}）`,
        detail: en
          ? `Bank of America caps approvals at 2 per 2m, 3 per 12m, and 4 per 24m. Limit reached.`
          : `BoA 限制 2 个月最多 2 张、12 个月最多 3 张、24 个月最多 4 张。当前已达上限。`,
        reconRate: 0.15,
      };
    }

    // 4. AmEx 2/90, 5+5 Slots (5 Credit + 5 Charge), 1/Lifetime, Family Language, PUJ & NLL Bypass
    if (card.issuer === 'AmEx') {
      const hasNll = Boolean(opts && opts.isNll);
      const nllHardNoteZh = hasNll ? '（即使持有 NLL 链接，2/90 与 5+5 卡槽仍属于系统硬限制）' : '';
      const nllHardNoteEn = hasNll ? ' (Note: Even NLL offers cannot bypass AmEx 2/90 or 5+5 slot limits.)' : '';
      if (!card.isCharge && r.amex.blocked90) {
        return {
          status: 'danger',
          hardBlock: true,
          ruleCode: 'AMEX_290',
          title: en
            ? `AmEx 2/90 Rule Triggered (${r.amex.d90} credit cards in 90d)`
            : `触发 AmEx 2/90 规则（90 天内已批 ${r.amex.d90} 张信用卡）`,
          detail: en
            ? `AmEx allows max 2 credit cards per 90 days (Charge cards exempt from 2/90).${nllHardNoteEn}`
            : `AmEx 限制 90 天内最多获批 2 张信用卡（Charge 签账卡不受 2/90 限制）。${nllHardNoteZh}`,
          reconRate: 0.12,
          glitchRate: 0.005,
        };
      }
      if (!card.isCharge && r.amex.blockedSlot) {
        return {
          status: 'danger',
          hardBlock: true,
          ruleCode: 'AMEX_5SLOT',
          title: en
            ? `AmEx 5-Credit-Card Slot Limit (${r.amex.slots}/5)`
            : `触发 AmEx 5 信用卡槽上限（当前持有 ${r.amex.slots}/5 张）`,
          detail: en
            ? `You already hold 5 open AmEx credit cards (personal + business combined, 5+5 rule). Close an existing credit card in Market or try Recon.${nllHardNoteEn}`
            : `你已持有 5 张未关的 AmEx 信用卡（个+商合并，5+5 规则），需去市场关卡腾位，或通过 Recon 关旧换新。${nllHardNoteZh}`,
          reconRate: 0.35,
          glitchRate: 0.005,
        };
      }
      if (card.isCharge && r.amex.blockedCharge) {
        return {
          status: 'danger',
          hardBlock: true,
          ruleCode: 'AMEX_5CHARGE',
          title: en
            ? `AmEx 5-Charge-Card Slot Limit (${r.amex.chargeSlots}/5)`
            : `触发 AmEx 5 签账卡槽上限（当前持有 ${r.amex.chargeSlots}/5 张）`,
          detail: en
            ? `You already hold 5 open AmEx charge cards (personal + business combined, 5+5 rule). Close a charge card in Market or try Recon.${nllHardNoteEn}`
            : `你已持有 5 张未关的 AmEx 签账卡（个人+商业合并，5+5 规则），需去市场关一张签账卡腾位，或通过 Recon 关旧换新。${nllHardNoteZh}`,
          reconRate: 0.35,
          glitchRate: 0.005,
        };
      }

      const heldEverAmex = heldEver || (Array.isArray(opts && opts.everOwned) && opts.everOwned.includes(card.id));
      const familyBlock = heldEverAmex ? null : checkAmexFamilyBlock(card, accounts, opts && opts.everOwned);
      const pujInfo = (!heldEverAmex && !familyBlock) ? computeAmexPujRisk(appDateISO, accounts, opts) : null;

      if (hasNll) {
        const bypassedRule = heldEverAmex
          ? 'AMEX_LL'
          : familyBlock
            ? 'AMEX_FAMILY_LL'
            : (pujInfo && pujInfo.prob > 0 ? 'AMEX_PUJ' : null);
        if (bypassedRule) {
          return {
            status: 'ok',
            hardBlock: false,
            popupRisk: false,
            nllActive: true,
            nllBypassed: true,
            bypassedRule,
            bypassedBlocker: familyBlock ? familyBlock.blockerName : null,
            ruleCode: 'AMEX_NLL_BYPASS',
            title: en
              ? (bypassedRule === 'AMEX_LL'
                ? '🏄 NLL Active · Bypasses AmEx 1/Lifetime'
                : bypassedRule === 'AMEX_FAMILY_LL'
                  ? '🏄 NLL Active · Bypasses AmEx Family Language'
                  : '🏄 NLL Active · Immune to AmEx Pop-Up Jail')
              : (bypassedRule === 'AMEX_LL'
                ? '🏄 NLL 破限生效 · 无视 AmEx 终身一次（1/Lifetime）'
                : bypassedRule === 'AMEX_FAMILY_LL'
                  ? '🏄 NLL 破限生效 · 无视 AmEx 同系列限制'
                  : '🏄 NLL 破限生效 · 免疫 AmEx 弹窗监狱'),
            detail: en
              ? (bypassedRule === 'AMEX_FAMILY_LL'
                ? `No Lifetime Language offer bypasses your prior ${familyBlock.blockerName} family restriction — full SR+ welcome bonus unlocked!`
                : 'No Lifetime Language offer bypasses Lifetime / Pop-Up restrictions — full SR+ welcome bonus unlocked!')
              : (bypassedRule === 'AMEX_FAMILY_LL'
                ? `无终身限制（NLL）定向链接已自动绕过已持 ${familyBlock.blockerName} 引发的同系列限制，直接锁定 SR+ 真实开卡奖！`
                : '无终身限制（NLL）定向链接已自动绕过终身一次与弹窗监狱，直接锁定 SR+ 真实开卡奖！'),
            reconRate: 0.56,
          };
        }
        return {
          status: 'ok',
          hardBlock: false,
          popupRisk: false,
          nllActive: true,
          nllBypassed: false,
          ruleCode: 'AMEX_NLL_PASS',
          title: en
            ? '🏄 AmEx NLL Targeted Offer · Pop-Up Immune'
            : '🏄 AmEx NLL 定向链接 · 免疫弹窗并提升开卡奖档位',
          detail: en
            ? `No Lifetime Language offer guarantees welcome bonus eligibility (0% Pop-Up Jail, boosted bonus odds).${card.isCharge ? ` Charge ${r.amex.chargeSlots}/5.` : ` Credit ${r.amex.slots}/5.`}`
            : `NLL 无终身限制链接：0% 弹窗风险并提升开卡奖档位（仍受 2/90 与 5+5 卡槽校验）。`,
          reconRate: 0.56,
        };
      }

      if (heldEverAmex) {
        return {
          status: 'warn',
          hardBlock: false,
          ruleCode: 'AMEX_LL',
          popupRisk: true,
          pujProb: 0.94,
          popupReason: 'll',
          title: en ? 'AmEx 1/Lifetime (LL) · Pop-Up Jail' : '触发 AmEx 1/Lifetime（终身一次限制）· 将弹窗无开卡奖',
          detail: en
            ? 'Prior ownership of this exact AmEx card detected — standard links trigger Pop-Up Jail ($0 SUB) unless you hit an NLL offer.'
            : '银行记忆显示你曾持有该卡，常规含 LL 条款链接极高概率触发弹窗（$0 开卡奖），需刷出 NLL 链接破限。',
          reconRate: 0.45,
        };
      }
      if (familyBlock) {
        return {
          status: 'warn',
          hardBlock: false,
          ruleCode: 'AMEX_FAMILY_LL',
          popupRisk: true,
          pujProb: 0.94,
          popupReason: 'family',
          blockerId: familyBlock.blockerId,
          blockerName: familyBlock.blockerName,
          familyId: familyBlock.familyId,
          familyName: en ? familyBlock.familyEn : familyBlock.familyZh,
          title: en
            ? `AmEx Family Language · Blocked by ${familyBlock.blockerName}`
            : `触发 AmEx 同系列限制（曾持 ${familyBlock.blockerName}）`,
          detail: en
            ? `AmEx Family Language (${familyBlock.familyEn}) blocks welcome bonuses when applying downward or across Platinum variants — only an NLL offer bypasses it.`
            : `AmEx 同系列条款（${familyBlock.familyZh}）：已持更高阶/同级白金卡后常规申请本卡将触发弹窗（$0 开卡奖），仅 NLL 链接可破限。`,
          reconRate: 0.45,
        };
      }
      if (pujInfo && pujInfo.prob > 0) {
        const pct = Math.round(pujInfo.prob * 100);
        const why = (en ? pujInfo.reasonsEn : pujInfo.reasonsZh).join(en ? '; ' : '、');
        return {
          status: 'warn',
          hardBlock: false,
          ruleCode: 'AMEX_PUJ',
          popupRisk: true,
          pujProb: pujInfo.prob,
          popupReason: 'velocity',
          pujWhy: why,
          title: en
            ? `AmEx Pop-Up Jail Risk (~${pct}%)`
            : `AmEx 弹窗监狱风险预警（约 ${pct}%）`,
          detail: en
            ? `Elevated Pop-Up Jail risk (${why}). An NLL offer grants full immunity.`
            : `因${why}，常规申请存在约 ${pct}% 弹窗无开卡奖风险（刷到 NLL 链接可完全免疫）。`,
          reconRate: 0.48,
        };
      }
    }

    // 5. Capital One 1/6
    if (card.issuer === 'Capital One' && r.c1.blocked) {
      return {
        status: 'danger',
        hardBlock: true,
        ruleCode: 'C1_16',
        title: en
          ? `Capital One 1/6 Rule Triggered (Last: ${r.c1.lastDate})`
          : `触发 Capital One 1/6 规则（上次批卡 ${r.c1.lastDate}）`,
        detail: en
          ? `Capital One restricts approvals to 1 card per 6 months. Applied on ${appDateISO} within cooldown.`
          : `Capital One 通常限制每 6 个月最多获批 1 张新卡，本次申请日 ${appDateISO} 处于冷却期内。`,
        reconRate: 0.10,
      };
    }

    // 6. Barclays 6/24 (YMMV: elevated Recon & IT-glitch bypass odds)
    if (card.issuer === 'Barclays' && r.barclays.blocked) {
      return {
        status: 'danger',
        hardBlock: true,
        ruleCode: 'BARCLAYS_624',
        title: en
          ? `Barclays 6/24 Rule Triggered (${r.barclays.count} cards in 24m)`
          : `触发 Barclays 6/24 规则（24 个月内 ${r.barclays.count} 张新卡）`,
        detail: en
          ? `Barclays flags 6+ personal accounts in 24 months, though 6/24 is famously YMMV — higher Recon & IT-glitch odds apply.`
          : `Barclays 对 24 个月内 ≥6 张个人卡敏感，但现实执行偏玄学（YMMV），Recon 翻盘与渣 IT 放行率较高。`,
        reconRate: 0.38,
        glitchRate: 0.10,
      };
    }

    // 7. US Bank 0/12 Sensitivity
    if (card.issuer === 'US Bank' && r.usbank.blocked) {
      return {
        status: 'warn',
        hardBlock: false,
        highDeclineRisk: true,
        ruleCode: 'USB_012',
        title: en
          ? `US Bank 0/12 Velocity Alert (${r.usbank.count} cards in 12m)`
          : `US Bank 0/12 严格风控预警（近 12 月新开 ${r.usbank.count} 张）`,
        detail: en
          ? `US Bank strongly prefers 0/12–1/12 new accounts; elevated risk of manual denial.`
          : `US Bank 极其看重近 12 个月新账户数量，拒批风险偏高，拒后可尝试 Recon。`,
        reconRate: 0.40,
      };
    }

    // 8. Wells Fargo 1/6
    if (card.issuer === 'Wells Fargo' && r.wf.blocked) {
      return {
        status: 'danger',
        hardBlock: true,
        ruleCode: 'WF_16',
        title: en
          ? `Wells Fargo 1/6 Rule Triggered (Last: ${r.wf.lastDate})`
          : `触发 Wells Fargo 1/6 规则（上次批卡 ${r.wf.lastDate}）`,
        detail: en
          ? `Wells Fargo restricts approvals to 1 new card per 6 months. Applied on ${appDateISO} within cooldown.`
          : `Wells Fargo 通常限制每 6 个月最多获批 1 张新卡，本次申请日 ${appDateISO} 处于冷却期内。`,
        reconRate: 0.18,
      };
    }

    // Soft Informational Checks (after hard rules!)
    if (card.status === 'pc_only') {
      return {
        status: 'warn',
        hardBlock: false,
        ruleCode: 'PC_ONLY',
        title: en ? 'Product Change Only · Simulated App Allowed' : '仅限老卡转卡获取（Product Change）· 仍可模拟直申',
        detail: en ? `Bank rules passed (Chase 5/24: ${r.chase524.count}/5).` : `银行规则校验通过（当前 Chase 5/24 为 ${r.chase524.count}/5）。`,
        reconRate: 0.50,
      };
    }
    if (card.status === 'discontinued') {
      return {
        status: 'warn',
        hardBlock: false,
        ruleCode: 'DISCONTINUED',
        title: en ? 'Vault Archive Card · Rules Passed' : '绝版档案模拟申请 · 当前各行规则校验通过',
        detail: en ? `${card.issuer} rules passed (5/24: ${r.chase524.count}/5).` : `已通过 ${card.issuer} 规则校验（当前 5/24 为 ${r.chase524.count}/5），可模拟重温神车。`,
        reconRate: 0.50,
      };
    }
    if (heldOpen) {
      return {
        status: 'warn',
        hardBlock: false,
        ruleCode: 'DUP_CARD',
        title: en ? 'Duplicate Card Application' : '卡包中已持有该卡 · 再次申请将尝试多持',
        detail: en ? `Bank rules passed (5/24: ${r.chase524.count}/5).` : `当前各行硬规则校验通过（5/24 为 ${r.chase524.count}/5）。`,
        reconRate: 0.45,
      };
    }

    return {
      status: 'ok',
      hardBlock: false,
      ruleCode: 'PASS',
      title: en ? `Eligible for ${card.issuer}` : `实时规则校验通过 · 符合 ${card.issuer} 申卡要求`,
      detail: en
        ? `Chase 5/24: ${r.chase524.count}/5${card.segment === 'business' && card.issuer !== 'Capital One' ? ' · Business exempt from 5/24' : ''}${card.issuer === 'AmEx' && card.isCharge ? ` · AmEx Charge ${r.amex.chargeSlots}/5 (2/90 exempt)` : ''}${card.issuer === 'Chase' && opts && opts.blackStar ? ' · ★ Black Star Offer' : ''}`
        : `当前 Chase 5/24 为 ${r.chase524.count}/5${card.segment === 'business' && card.issuer !== 'Capital One' ? ' · 商业卡不占 5/24' : ''}${card.issuer === 'AmEx' && card.isCharge ? ` · AmEx 签账卡槽 ${r.amex.chargeSlots}/5（不占 2/90）` : ''}${card.issuer === 'Chase' && opts && opts.blackStar ? ' · ★ 黑星定向预批' : ''}`,
      reconRate: 0.52,
    };
  }

  /**
   * Computes exact Issuer Cooldown Calendar:
   * For every bank rule, finds current count, whether blocked, exact roll-off date/month
   * when blocked status clears OR oldest slot drops off, plus a unified chronological timeline.
   */
  function computeCooldownCalendar(refDateISO, accounts, inquiries) {
    const en = isEn();
    const ref = refDateISO || '2025-01-15';
    const allAccts = (accounts || []).slice().sort((a, b) => String(a.openDate).localeCompare(String(b.openDate)));
    const allInq = (inquiries || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const r = evaluateAllRules(ref, allAccts, allInq);
    const timeline = [];

    const addEvent = (date, issuer, ruleName, cardName, openDate, effectZh, effectEn, critical, tag) => {
      if (!date) return;
      timeline.push({
        tag: tag || null,
        date,
        month: date.slice(0, 7),
        monthsAway: monthsBetween(ref, date),
        issuer,
        ruleName,
        cardName,
        openDate,
        effect: en ? effectEn : effectZh,
        critical: Boolean(critical),
      });
    };

    // 1. Chase 5/24
    const accts524 = allAccts.filter((a) => countsFor524(a) && isWithinMonths(a.openDate, ref, 24));
    const c524Count = accts524.length;
    const c524ClearIdx = c524Count >= 5 ? (c524Count - 5) : -1;
    const c524ClearAcct = c524ClearIdx >= 0 ? accts524[c524ClearIdx] : null;
    const c524ClearDate = c524ClearAcct ? dropOffDateForMonths(c524ClearAcct.openDate, 24) : null;
    const c524NextAcct = accts524[0] || null;
    const c524NextDate = c524NextAcct ? dropOffDateForMonths(c524NextAcct.openDate, 24) : null;
    accts524.forEach((a, idx) => {
      const d = dropOffDateForMonths(a.openDate, 24);
      const after = c524Count - (idx + 1);
      const isCrit = c524Count >= 5 && idx === c524ClearIdx;
      addEvent(
        d, 'Chase', 'Chase 5/24', a.name, a.openDate,
        isCrit ? `出 5/24 解禁（降至 ${after}/24）` : `5/24 槽位释放（降至 ${after}/24）`,
        isCrit ? `Drops under 5/24 (${after}/24 — Unblocked!)` : `5/24 slot drops off (${after}/24)`,
        isCrit,
        `${after}/24`
      );
    });

    // 2. Chase 2/30
    const chase30Inq = allInq.filter((q) => q.issuer === 'Chase' && isWithinDays(q.date, ref, 30));
    const chase30Accts = allAccts.filter((a) => a.issuer === 'Chase' && isWithinDays(a.openDate, ref, 30));
    const chase30List = chase30Inq.length >= chase30Accts.length
      ? chase30Inq.map((q) => ({ name: q.name, date: q.date }))
      : chase30Accts.map((a) => ({ name: a.name, date: a.openDate }));
    const c230ClearItem = chase30List.length >= 2 ? chase30List[chase30List.length - 2] : null;
    const c230ClearDate = c230ClearItem ? dropOffDateForDays(c230ClearItem.date, 30) : null;
    if (c230ClearItem) {
      addEvent(c230ClearDate, 'Chase', 'Chase 2/30', c230ClearItem.name, c230ClearItem.date, '解除 Chase 2/30 冷却', 'Chase 2/30 cooldown clears', true);
    }

    // 3. BoA 2/3/4
    const boa2 = allAccts.filter((a) => a.issuer === 'BoA' && isWithinMonths(a.openDate, ref, 2));
    const boa12 = allAccts.filter((a) => a.issuer === 'BoA' && isWithinMonths(a.openDate, ref, 12));
    const boa24 = allAccts.filter((a) => a.issuer === 'BoA' && isWithinMonths(a.openDate, ref, 24));
    const boaBlockDates = [];
    if (boa2.length >= 2) {
      const a = boa2[boa2.length - 2];
      const d = dropOffDateForMonths(a.openDate, 2);
      boaBlockDates.push(d);
      addEvent(d, 'BoA', 'BoA 2/2m', a.name, a.openDate, '解除 BoA 2/2 月限制', 'BoA 2/2m clears', true);
    }
    if (boa12.length >= 3) {
      const a = boa12[boa12.length - 3];
      const d = dropOffDateForMonths(a.openDate, 12);
      boaBlockDates.push(d);
      addEvent(d, 'BoA', 'BoA 3/12m', a.name, a.openDate, '解除 BoA 3/12 月限制', 'BoA 3/12m clears', true);
    }
    if (boa24.length >= 4) {
      const a = boa24[boa24.length - 4];
      const d = dropOffDateForMonths(a.openDate, 24);
      boaBlockDates.push(d);
      addEvent(d, 'BoA', 'BoA 4/24m', a.name, a.openDate, '解除 BoA 4/24 月限制', 'BoA 4/24m clears', true);
    }
    const boaClearDate = boaBlockDates.length ? boaBlockDates.sort().slice(-1)[0] : null;
    const boaNextDate = boa24.length ? dropOffDateForMonths(boa24[0].openDate, 24) : null;
    if (!boaBlockDates.length && boa24.length) {
      addEvent(boaNextDate, 'BoA', 'BoA 2/3/4', boa24[0].name, boa24[0].openDate, '最老 BoA 卡出 24 月窗口', 'Oldest BoA card ages out of 24m', false);
    }

    // 4. Citi 1/8 & 2/65
    const citi8 = allInq.filter((q) => q.issuer === 'Citi' && isWithinDays(q.date, ref, 8));
    const citi65 = allInq.filter((q) => q.issuer === 'Citi' && isWithinDays(q.date, ref, 65));
    const citiBlockDates = [];
    if (citi8.length >= 1) {
      const q = citi8[citi8.length - 1];
      const d = dropOffDateForDays(q.date, 8);
      citiBlockDates.push(d);
      addEvent(d, 'Citi', 'Citi 1/8', q.name, q.date, '解除 Citi 1/8 天冷却', 'Citi 1/8d cooldown clears', true);
    }
    if (citi65.length >= 2) {
      const q = citi65[citi65.length - 2];
      const d = dropOffDateForDays(q.date, 65);
      citiBlockDates.push(d);
      addEvent(d, 'Citi', 'Citi 2/65', q.name, q.date, '解除 Citi 2/65 天冷却', 'Citi 2/65d cooldown clears', true);
    }
    const citiClearDate = citiBlockDates.length ? citiBlockDates.sort().slice(-1)[0] : null;
    const citiNextDate = citi65.length ? dropOffDateForDays(citi65[0].date, 65) : null;

    // 5. AmEx 2/90 & 5-Slot
    const amex90 = allAccts.filter((a) => a.issuer === 'AmEx' && !a.isCharge && isWithinDays(a.openDate, ref, 90));
    const amex90ClearAcct = amex90.length >= 2 ? amex90[amex90.length - 2] : null;
    const amex90ClearDate = amex90ClearAcct ? dropOffDateForDays(amex90ClearAcct.openDate, 90) : null;
    if (amex90ClearAcct) {
      addEvent(amex90ClearDate, 'AmEx', 'AmEx 2/90', amex90ClearAcct.name, amex90ClearAcct.openDate, '解除 AmEx 2/90 冷却', 'AmEx 2/90d cooldown clears', true);
    }

    // 6. Capital One 1/6
    const c1_6m = allAccts.filter((a) => a.issuer === 'Capital One' && isWithinMonths(a.openDate, ref, 6));
    const c1ClearAcct = c1_6m.length >= 1 ? c1_6m[c1_6m.length - 1] : null;
    const c1ClearDate = c1ClearAcct ? dropOffDateForMonths(c1ClearAcct.openDate, 6) : null;
    if (c1ClearAcct) {
      addEvent(c1ClearDate, 'Capital One', 'C1 1/6', c1ClearAcct.name, c1ClearAcct.openDate, '解除 Capital One 1/6 冷却', 'Capital One 1/6m clears', true);
    }

    // 7. Wells Fargo 1/6
    const wf_6m = allAccts.filter((a) => a.issuer === 'Wells Fargo' && isWithinMonths(a.openDate, ref, 6));
    const wfClearAcct = wf_6m.length >= 1 ? wf_6m[wf_6m.length - 1] : null;
    const wfClearDate = wfClearAcct ? dropOffDateForMonths(wfClearAcct.openDate, 6) : null;
    if (wfClearAcct) {
      addEvent(wfClearDate, 'Wells Fargo', 'WF 1/6', wfClearAcct.name, wfClearAcct.openDate, '解除 Wells Fargo 1/6 冷却', 'Wells Fargo 1/6m clears', true);
    }

    // 8. Barclays 6/24
    const p24 = allAccts.filter((a) => a.segment === 'personal' && isWithinMonths(a.openDate, ref, 24));
    const barcClearAcct = p24.length >= 6 ? p24[p24.length - 6] : null;
    const barcClearDate = barcClearAcct ? dropOffDateForMonths(barcClearAcct.openDate, 24) : null;
    if (barcClearAcct) {
      addEvent(barcClearDate, 'Barclays', 'Barclays 6/24', barcClearAcct.name, barcClearAcct.openDate, '出 Barclays 6/24 解禁（降至 5/24）', 'Drops under Barclays 6/24 (5/24)', true, '5/24');
    }

    // 9. US Bank 0/12
    const p12 = allAccts.filter((a) => a.segment === 'personal' && isWithinMonths(a.openDate, ref, 12));
    const usbSafeAcct = p12.length >= 2 ? p12[p12.length - 2] : null;
    const usbZeroAcct = p12.length >= 1 ? p12[p12.length - 1] : null;
    const usbSafeDate = usbSafeAcct ? dropOffDateForMonths(usbSafeAcct.openDate, 12) : null;
    const usbZeroDate = usbZeroAcct ? dropOffDateForMonths(usbZeroAcct.openDate, 12) : null;
    if (usbSafeAcct) {
      addEvent(usbSafeDate, 'US Bank', 'US Bank 0/12', usbSafeAcct.name, usbSafeAcct.openDate, 'US Bank 降至 1/12 安全区间', 'US Bank drops to 1/12 safe zone', true, '1/12');
    } else if (usbZeroAcct) {
      addEvent(usbZeroDate, 'US Bank', 'US Bank 0/12', usbZeroAcct.name, usbZeroAcct.openDate, 'US Bank 回归 0/12 完美状态', 'US Bank returns to 0/12', false, '0/12');
    }

    const chaseBlocked = r.chase524.blocked || r.chase230.blocked;
    const chaseClearDates = [
      r.chase524.blocked ? c524ClearDate : null,
      r.chase230.blocked ? c230ClearDate : null,
    ].filter(Boolean).sort();
    const chaseClearDate = chaseClearDates.length ? chaseClearDates[chaseClearDates.length - 1] : null;
    const chaseStatus = chaseBlocked ? 'danger' : (r.chase524.status === 'warn' || r.chase230.status === 'warn' ? 'warn' : 'ok');

    const issuers = [
      {
        id: 'chase524', issuer: 'Chase', ruleName: '5/24 & 2/30',
        status: chaseStatus, blocked: chaseBlocked,
        metric: `${c524Count}/5 · ${r.chase230.count}/2`,
        meters: [{ k: '24m', used: c524Count, cap: 5 }, { k: '30d', used: r.chase230.count, cap: 2 }],
        clearDate: chaseClearDate,
        clearMonth: chaseClearDate ? chaseClearDate.slice(0, 7) : null,
        nextDate: c524NextDate || c230ClearDate,
        nextMonth: (c524NextDate || c230ClearDate) ? (c524NextDate || c230ClearDate).slice(0, 7) : null,
        nextCard: (c524ClearAcct || c230ClearItem || c524NextAcct)?.name || null,
        monthsAway: chaseClearDate ? monthsBetween(ref, chaseClearDate) : (c524NextDate ? monthsBetween(ref, c524NextDate) : 0),
        note: r.chase524.blocked
          ? (en ? `Drops to 4/24 in ${c524ClearDate.slice(0, 7)} (${c524ClearAcct.name})` : `将于 ${c524ClearDate.slice(0, 7)} 出 5/24（${c524ClearAcct.name} 满 24 月）`)
          : r.chase230.blocked
            ? (en ? `Chase 2/30 clears on ${c230ClearDate}` : `Chase 2/30 冷却将于 ${c230ClearDate} 解除`)
            : c524NextDate
              ? (en ? `Open (${5 - c524Count} slots left) · oldest drops ${c524NextDate.slice(0, 7)}` : `可申（剩 ${5 - c524Count} 槽）· 最老卡 ${c524NextDate.slice(0, 7)} 出槽`)
              : (en ? 'Wide open — 0/24' : '畅通无阻 · 当前 0/24'),
      },
      {
        id: 'boa234', issuer: 'BoA', ruleName: '2/3/4',
        status: r.boa234.status, blocked: r.boa234.blocked,
        metric: `${r.boa234.m2}/${r.boa234.m12}/${r.boa234.m24}`,
        meters: [{ k: '2m', used: r.boa234.m2, cap: 2 }, { k: '12m', used: r.boa234.m12, cap: 3 }, { k: '24m', used: r.boa234.m24, cap: 4 }],
        clearDate: boaClearDate,
        clearMonth: boaClearDate ? boaClearDate.slice(0, 7) : null,
        nextDate: boaNextDate,
        nextMonth: boaNextDate ? boaNextDate.slice(0, 7) : null,
        nextCard: boa24[0]?.name || null,
        monthsAway: boaClearDate ? monthsBetween(ref, boaClearDate) : (boaNextDate ? monthsBetween(ref, boaNextDate) : 0),
        note: r.boa234.blocked
          ? (en ? `Unblocks in ${boaClearDate.slice(0, 7)} (${boaClearDate})` : `将于 ${boaClearDate.slice(0, 7)} 解禁（${boaClearDate}）`)
          : boaNextDate
            ? (en ? `Eligible · oldest BoA rolls off ${boaNextDate.slice(0, 7)}` : `可申 · 最老 BoA 卡 ${boaNextDate.slice(0, 7)} 出 24 月`)
            : (en ? 'Eligible — 0/0/0' : '可申 · 当前 0/0/0'),
      },
      {
        id: 'citi865', issuer: 'Citi', ruleName: '1/8 & 2/65',
        status: r.citi865.status, blocked: r.citi865.blocked,
        metric: `${r.citi865.d8}/1 · ${r.citi865.d65}/2`,
        meters: [{ k: '8d', used: r.citi865.d8, cap: 1 }, { k: '65d', used: r.citi865.d65, cap: 2 }],
        clearDate: citiClearDate,
        clearMonth: citiClearDate ? citiClearDate.slice(0, 7) : null,
        nextDate: citiNextDate,
        nextMonth: citiNextDate ? citiNextDate.slice(0, 7) : null,
        nextCard: citi65[0]?.name || null,
        monthsAway: citiClearDate ? monthsBetween(ref, citiClearDate) : 0,
        note: r.citi865.blocked
          ? (en ? `Clears on ${citiClearDate}` : `将于 ${citiClearDate} 解禁冷却`)
          : (en ? 'Eligible — no active Citi cooldown' : '可申 · 无 Citi 申请冷却'),
      },
      {
        id: 'amex', issuer: 'AmEx', ruleName: '2/90 & 5+5',
        status: r.amex.status, blocked: r.amex.blocked90 || r.amex.blockedSlot || r.amex.blockedCharge,
        metric: `${r.amex.d90}/2 · ${r.amex.slots}/5 · ${r.amex.chargeSlots}/5`,
        meters: [
          { k: '90d', used: r.amex.d90, cap: 2 },
          { k: 'slot', used: r.amex.slots, cap: 5 },
          { k: 'cslot', used: r.amex.chargeSlots, cap: 5 },
        ],
        clearDate: amex90ClearDate,
        clearMonth: amex90ClearDate ? amex90ClearDate.slice(0, 7) : null,
        nextDate: amex90ClearDate,
        nextMonth: amex90ClearDate ? amex90ClearDate.slice(0, 7) : null,
        nextCard: amex90ClearAcct?.name || null,
        monthsAway: amex90ClearDate ? monthsBetween(ref, amex90ClearDate) : 0,
        note: (r.amex.blockedSlot && r.amex.blockedCharge)
          ? (en ? '5/5 Credit & 5/5 Charge full — close a card in Market to free a slot' : '5/5 信用卡槽与 5/5 签账卡槽均已满，需去市场关卡腾位')
          : r.amex.blockedSlot
            ? (en ? `5/5 Credit Slots full — close an AmEx credit card (Charge ${r.amex.chargeSlots}/5)` : `5/5 信用卡槽已满，需去市场关信用卡腾位（签账卡槽 ${r.amex.chargeSlots}/5）`)
            : r.amex.blockedCharge
              ? (en ? `5/5 Charge Slots full — close an AmEx charge card (Credit ${r.amex.slots}/5)` : `5/5 签账卡槽已满，需去市场关签账卡腾位（信用卡槽 ${r.amex.slots}/5）`)
              : r.amex.blocked90
                ? (en ? `2/90 clears on ${amex90ClearDate} (Charge cards exempt from 2/90)` : `2/90 冷却将于 ${amex90ClearDate} 解除（签账卡不占 2/90）`)
                : (en ? `Eligible · ${5 - r.amex.slots} credit / ${5 - r.amex.chargeSlots} charge slot(s) free` : `可申 · 剩 ${5 - r.amex.slots} 信用槽 · ${5 - r.amex.chargeSlots} 签账槽`),
      },
      {
        id: 'c1', issuer: 'Capital One', ruleName: '1/6',
        status: r.c1.status, blocked: r.c1.blocked,
        metric: `${r.c1.m6}/1`,
        meters: [{ k: '6m', used: r.c1.m6, cap: 1 }],
        clearDate: c1ClearDate,
        clearMonth: c1ClearDate ? c1ClearDate.slice(0, 7) : null,
        nextDate: c1ClearDate,
        nextMonth: c1ClearDate ? c1ClearDate.slice(0, 7) : null,
        nextCard: c1ClearAcct?.name || null,
        monthsAway: c1ClearDate ? monthsBetween(ref, c1ClearDate) : 0,
        note: r.c1.blocked
          ? (en ? `Unblocks in ${c1ClearDate.slice(0, 7)} (${c1ClearDate})` : `将于 ${c1ClearDate.slice(0, 7)} 解禁（${c1ClearDate}）`)
          : (en ? 'Eligible — 0/1 in 6m' : '可申 · 近 6 月 0/1'),
      },
      {
        id: 'wf', issuer: 'Wells Fargo', ruleName: '1/6',
        status: r.wf.status, blocked: r.wf.blocked,
        metric: `${r.wf.m6}/1`,
        meters: [{ k: '6m', used: r.wf.m6, cap: 1 }],
        clearDate: wfClearDate,
        clearMonth: wfClearDate ? wfClearDate.slice(0, 7) : null,
        nextDate: wfClearDate,
        nextMonth: wfClearDate ? wfClearDate.slice(0, 7) : null,
        nextCard: wfClearAcct?.name || null,
        monthsAway: wfClearDate ? monthsBetween(ref, wfClearDate) : 0,
        note: r.wf.blocked
          ? (en ? `Unblocks in ${wfClearDate.slice(0, 7)} (${wfClearDate})` : `将于 ${wfClearDate.slice(0, 7)} 解禁（${wfClearDate}）`)
          : (en ? 'Eligible — 0/1 in 6m' : '可申 · 近 6 月 0/1'),
      },
      {
        id: 'barclays', issuer: 'Barclays', ruleName: '6/24',
        status: r.barclays.status, blocked: r.barclays.blocked,
        metric: `${r.barclays.count}/6`,
        meters: [{ k: '24m', used: r.barclays.count, cap: 6 }],
        clearDate: barcClearDate,
        clearMonth: barcClearDate ? barcClearDate.slice(0, 7) : null,
        nextDate: p24[0] ? dropOffDateForMonths(p24[0].openDate, 24) : null,
        nextMonth: p24[0] ? dropOffDateForMonths(p24[0].openDate, 24).slice(0, 7) : null,
        nextCard: (barcClearAcct || p24[0])?.name || null,
        monthsAway: barcClearDate ? monthsBetween(ref, barcClearDate) : 0,
        note: r.barclays.blocked
          ? (en ? `Drops under 6/24 in ${barcClearDate.slice(0, 7)}` : `将于 ${barcClearDate.slice(0, 7)} 跌破 6/24 解禁`)
          : (en ? `Eligible · ${6 - r.barclays.count} personal slot(s) left` : `可申 · 距 6/24 还有 ${6 - r.barclays.count} 槽`),
      },
      {
        id: 'usbank', issuer: 'US Bank', ruleName: '0/12',
        status: r.usbank.status, blocked: r.usbank.blocked,
        metric: `${r.usbank.count}/12`,
        meters: [{ k: '12m', used: r.usbank.count, cap: 2 }],
        clearDate: usbSafeDate,
        clearMonth: usbSafeDate ? usbSafeDate.slice(0, 7) : null,
        nextDate: usbZeroDate,
        nextMonth: usbZeroDate ? usbZeroDate.slice(0, 7) : null,
        nextCard: (usbSafeAcct || usbZeroAcct)?.name || null,
        monthsAway: usbSafeDate ? monthsBetween(ref, usbSafeDate) : (usbZeroDate ? monthsBetween(ref, usbZeroDate) : 0),
        note: r.usbank.blocked
          ? (en ? `High risk (${r.usbank.count}/12) · drops to 1/12 in ${usbSafeDate.slice(0, 7)}` : `风控预警（${r.usbank.count}/12）· ${usbSafeDate.slice(0, 7)} 降至 1/12`)
          : usbZeroDate
            ? (en ? `Safe (${r.usbank.count}/12) · 0/12 in ${usbZeroDate.slice(0, 7)}` : `安全（${r.usbank.count}/12）· ${usbZeroDate.slice(0, 7)} 归零`)
            : (en ? 'Optimal — 0/12' : '完美状态 · 当前 0/12'),
      },
    ];

    timeline.sort((a, b) => a.date.localeCompare(b.date));
    return { refDate: ref, issuers, timeline, rules: r };
  }

  window.USCCG_RULES = {
    parseISO,
    formatISO,
    addDays,
    addMonthsExact,
    dropOffDateForMonths,
    dropOffDateForDays,
    monthsBetween,
    diffDays,
    rollRandomAppDate,
    countsFor524,
    isChaseCobrand,
    canChaseMDD,
    monthsToClearChase524,
    AMEX_FAMILY_LADDERS,
    checkAmexFamilyBlock,
    computeAmexPujRisk,
    CATEGORIES,
    BANKS,
    REP_LABELS,
    evaluateAllRules,
    checkCardEligibility,
    computeCooldownCalendar,
  };
})();
