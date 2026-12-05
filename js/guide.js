/**
 * USCCG Bank — Goal-Oriented Onboarding, 6-Rank Career Progression Engine,
 * Dynamic Next-Objective Compass, 5-Step Interactive Rookie Coach & Pre-Qual Card Advisor.
 * Zero inline handlers (CSP strict) · Native <dialog> · Bilingual ZH/EN · Save-Seal Safe.
 */
(function () {
  'use strict';

  const ONBOARD_KEY = 'usccg_bank_onboarded_v2';
  const LEGACY_ONBOARD_KEY = 'usccg_bank_onboarded_v1';
  const TOUR_STATE_KEY = 'usccg_bank_rookie_tour_v1';
  const COMPASS_COLLAPSE_KEY = 'usccg_bank_compass_collapsed_v1';
  const COMPASS_HIDDEN_KEY = 'usccg_bank_compass_hidden_v1';
  const PREQ_TIP_DISMISS_KEY = 'usccg_bank_preq_tip_dismissed_v1';

  const GUIDE_SLIDE_TOTAL = 4;

  // =========================================================================
  // 1. SIX AUTHENTIC US CREDIT CARD CAREER RANKS
  // =========================================================================
  const CAREER_RANKS = [
    {
      lv: 1,
      id: 'novice',
      icon: '🌱',
      badgeZh: 'LV.1 · 信用白户',
      badgeEn: 'LV.1 · Credit Novice',
      titleZh: '初入美卡世界：零成本拆信摸底，拿下人生首卡',
      titleEn: 'Fresh Credit File: Tear 0-HP Mail & Win Your First Card',
      descZh: '先领免费信封去拆信（0 HP 不伤信用），学会点「?」看规则，挑好卡申请、凑数卡跳过。',
      descEn: 'Claim free mail, tear envelopes at 0 HP, check "?" rules, and apply selectively.',
      reqs: () => [],
    },
    {
      lv: 2,
      id: 'apprentice',
      icon: '🎯',
      badgeZh: 'LV.2 · 5/24 筑基学徒',
      badgeEn: 'LV.2 · 5/24 Apprentice',
      titleZh: '黄金卡槽期：精挑 Chase 与高奖好卡，建立信用底盘',
      titleEn: 'Golden 5/24 Window: Snag Chase & High-SUB Cards Wisely',
      descZh: '前 5 个卡槽最宝贵！优先申 Chase 本行卡与 SR/SSR/UR 高开卡礼卡，推进月份养高信用分。',
      descEn: 'Your first 5 slots are precious — prioritize Chase & SR+ welcome bonuses while aging accounts.',
      reqs: (m) => [
        { zh: '获批首张信用卡', en: '1st Approved Card', cur: m.approvedTotal, target: 1 },
        { zh: '累计拆开 3 封预批信', en: 'Open 3 Envelopes', cur: m.openedEnvs, target: 3 },
      ],
    },
    {
      lv: 3,
      id: 'strategist',
      icon: '💳',
      badgeZh: 'LV.3 · 双持转点玩家',
      badgeEn: 'LV.3 · Points Strategist',
      titleZh: '点数插上翅膀：积累四大行点数，兑换首张机票或奢华酒店',
      titleEn: 'Wings of the Points: Stack UR/MR/TYP/C1 & Book Your 1st Trip',
      descZh: '批卡赚到的 UR/MR/里程自动入账！点顶栏「◆」或主页烧点条，去航司与酒店官网兑换首张凭证。',
      descEn: 'Welcome bonuses fund your wallet automatically — visit Redeem to issue your first award ticket or hotel.',
      reqs: (m) => [
        { zh: '累计获批 5 张信用卡', en: '5 Approved Cards', cur: m.approvedTotal, target: 5 },
        { zh: '点亮 15 张卡牌图鉴', en: 'Unlock 15 Card Dex', cur: m.seenCount, target: 15 },
      ],
    },
    {
      lv: 4,
      id: 'globetrotter',
      icon: '✈️',
      badgeZh: 'LV.4 · 两舱环球客',
      badgeEn: 'LV.4 · First-Class Globetrotter',
      titleZh: '跨洋头等与奢华旅居：冲击 800 信用分与高价值甜点烧点',
      titleEn: 'Global Sweet Spots: 800+ FICO, Partner Cabins & Luxury Cities',
      descZh: '利用伙伴航司甜点冲刺 4.0¢+ cpp 超高价值，控制使用率冲上 800 分，点亮全球奢华酒店城市。',
      descEn: 'Snipe 4.0+ cpp partner awards, push FICO past 800, and collect luxury hotel cities.',
      reqs: (m) => [
        { zh: '累计获批 15 张信用卡', en: '15 Approved Cards', cur: m.approvedTotal, target: 15 },
        { zh: '点亮 50 张卡牌图鉴', en: 'Unlock 50 Card Dex', cur: m.seenCount, target: 50 },
        { zh: '在「烧点」完成 1 次机票或酒店兑换', en: '1st Flight or Hotel Redemption', cur: m.redemptionsTotal, target: 1 },
      ],
    },
    {
      lv: 5,
      id: 'highroller',
      icon: '🦁',
      badgeZh: 'LV.5 · 美卡泥潭大佬',
      badgeEn: 'LV.5 · Forum High Roller',
      titleZh: '玩转泥潭奇技：Recon 复议、AmEx NLL 破限、寻猎 UR 殿堂神卡',
      titleEn: 'Forum Veteran: Master Recon, AmEx NLL, UR Legends & Trophies',
      descZh: '深谙各大行冷却日历、周年化缘 Retention、0 HP 转卡栗子，向全图鉴与全奖杯发起总攻。',
      descEn: 'Command issuer cooldowns, Retention offers, 0-HP product changes, and rare UR cards.',
      reqs: (m) => [
        { zh: '历史最高信用分达到 800', en: 'Reach 800 Max FICO', cur: m.maxFico, target: 800 },
        { zh: '点亮 120 张卡牌图鉴', en: 'Unlock 120 Card Dex', cur: m.seenCount, target: 120 },
        { zh: '解锁 15 座奖杯', en: '15 Forum Trophies', cur: m.trophiesCount, target: 15 },
        { zh: '点亮 3 座奢华城市或 5 项烧点里程碑', en: '3 Cities or 5 Burn Milestones', cur: Math.max(m.citiesCount / 3, m.milestonesCount / 5) >= 1 ? 1 : 0, target: 1, dispCur: `${m.citiesCount}/3 · ${m.milestonesCount}/5` },
      ],
    },
    {
      lv: 6,
      id: 'grandmaster',
      icon: '👑',
      badgeZh: 'LV.6 · 357 全图鉴宗师',
      badgeEn: 'LV.6 · USCCG Grandmaster',
      titleZh: '终极毕业殿堂：集齐 357 张真卡、全球顶奢护照与全部奖杯里程碑',
      titleEn: 'Ultimate Endgame: Complete All 357 Cards, Global Passport, Trophies & Milestones',
      descZh: '站在美卡世界之巅——冲击 357/357 全卡库、18 张 UR 传说神卡、全球顶奢城市护照与满贯成就！',
      descEn: 'Conquer every card, UR legend, luxury destination, forum trophy, and travel milestone!',
      reqs: (m) => [
        { zh: '点亮 250 张卡牌图鉴', en: 'Unlock 250 Card Dex', cur: m.seenCount, target: 250 },
        { zh: '点亮 8 张 UR 口碑神卡', en: 'Unlock 8 UR Mythic Cards', cur: m.urSeen, target: 8 },
        { zh: '解锁 40 座泥潭奖杯', en: '40 Forum Trophies', cur: m.trophiesCount, target: 40 },
        { zh: '达成 12 项烧点里程碑', en: '12 Travel Milestones', cur: m.milestonesCount, target: 12 },
      ],
    },
  ];

  // =========================================================================
  // 2. FIVE INTERACTIVE HANDS-ON ROOKIE TOUR STEPS
  // =========================================================================
  const TOUR_STEPS = [
    {
      idx: 0,
      id: 'claim',
      route: 'home',
      icon: '📬',
      titleZh: '第 1/5 步 · 领取本月免费信封与每日积分',
      titleEn: 'Step 1/5 · Claim Free Monthly Mail & Daily ◆5,000',
      bodyZh: '在主页信箱点击发光的<b>「一键领取信件」</b>与<b>「每日登录 · ◆5,000」</b>，每月都能免费补充大量预批信封！',
      bodyEn: 'Click <b>Claim All Mail</b> & <b>Daily ◆5,000</b> in your Home Mailbox — free envelopes refresh every banking month!',
      ctaZh: '定位到信箱',
      ctaEn: 'Show Mailbox',
    },
    {
      idx: 1,
      id: 'tear',
      route: 'draw',
      icon: '✉️',
      titleZh: '第 2/5 步 · 撕开第一封预批信（0 HP 不伤信用）',
      titleEn: 'Step 2/5 · Tear Your First Envelope (0 Hard Pull!)',
      bodyZh: '重点：<b>拆信只是拆看邀请函，完全不查信用（0 HP）</b>，遇到新卡还会送 <b>+◆100</b> 图鉴奖！向右滑动或轻点信封撕开。',
      bodyEn: 'Key tip: <b>Tearing mail is 100% free & 0 Hard Pull</b> (+◆100 per new card!). Swipe right or tap the envelope to open.',
      ctaZh: '去拆信页 →',
      ctaEn: 'Go to Draw →',
    },
    {
      idx: 2,
      id: 'apply',
      route: 'draw',
      icon: '🔍',
      titleZh: '第 3/5 步 · 先看「?」规则，好卡申请、凑数卡跳过',
      titleEn: 'Step 3/5 · Check "?" Rules: Apply for Gems, Skip Filler',
      bodyZh: '每次<b>申请</b>会消耗硬查询与宝贵的 <b>Chase 5/24</b> 名额！点按钮旁<b>「?」</b>可预判通过率；普通凑数卡点底部<b>「先不申 · 下一封」</b>跳过。试着批下第一张卡吧！',
      bodyEn: 'Applying uses HP & <b>Chase 5/24</b> slots! Tap <b>"?"</b> to preview odds, skip weak N cards via <b>Skip · Next</b>, and win your 1st card!',
      ctaZh: '去审卡申请 →',
      ctaEn: 'Go Apply →',
    },
    {
      idx: 3,
      id: 'redeem',
      route: 'redeem',
      icon: '✈️',
      titleZh: '第 4/5 步 · 去「烧点」查看开卡点数与两舱酒店',
      titleEn: 'Step 4/5 · Explore Award Flights & Luxury Hotels',
      bodyZh: '批卡赚到的 <b>UR / MR / 航司酒店点数</b>会自动存入钱包！点击顶栏<b>「◆ 积分」</b>或主页烧点条进入烧点大厅，用点数兑换跨洋头等舱与顶奢酒店！',
      bodyEn: 'Approved card bonuses (<b>UR / MR / Miles / Hotel pts</b>) auto-credit your wallet! Open <b>Redeem</b> to book First Class flights & 5-star stays.',
      ctaZh: '进入烧点大厅 →',
      ctaEn: 'Open Redeem →',
    },
    {
      idx: 4,
      id: 'cycle',
      route: 'home',
      icon: '🗓️',
      titleZh: '第 5/5 步 · 推进月度台历 & 追踪「玩卡生涯目标」',
      titleEn: 'Step 5/5 · Advance Monthly Calendar & Track Career Goals',
      bodyZh: '拆信与申卡会加速主页台历倒计时（申满 3 次直接就绪），翻入下月可领<b>持卡月息 +◆</b> 并刷新免费信箱！随时在主页<b>「生涯目标罗盘」</b>查看下一步方向。',
      bodyEn: 'Opening & applying speeds up the desk calendar (3 apps = instant!). Flip months for <b>+◆ dividends</b> & fresh mail, and follow your <b>Career Compass</b>!',
      ctaZh: '🎉 完成实操教学',
      ctaEn: '🎉 Finish Tour',
    },
  ];

  function clamp01(x) {
    if (!Number.isFinite(x)) return 0;
    return Math.max(0, Math.min(1, x));
  }

  // =========================================================================
  // 3. METRICS, CAREER RANK & DYNAMIC NEXT-GOAL ENGINE
  // =========================================================================
  function computeMetrics(mem, extra = {}) {
    const st = (mem && mem.stats) || {};
    const cards = extra.cards || (typeof window !== 'undefined' && window.USCCG_CARDS) || [];
    const travelCat = extra.travelCatalog || (typeof window !== 'undefined' && window.USCCG_TRAVEL) || null;
    const byId = extra.byId || Object.fromEntries(cards.map((c) => [c.id, c]));
    const accounts = Array.isArray(mem?.accounts) ? mem.accounts : [];
    const openAccts = accounts.filter((a) => a && !a.closedDate);
    const seen = Array.isArray(mem?.seen) ? mem.seen : [];
    const trophies = Array.isArray(mem?.trophies) ? mem.trophies : [];
    const tr = (mem && mem.travel) || {};
    const trStats = tr.stats || {};
    const wallet = tr.wallet || {};

    const totalCards = cards.length || 357;
    const urTotal = cards.filter((c) => c.rep === 'UR').length || 18;
    const urSeen = seen.filter((id) => byId[id]?.rep === 'UR').length;

    const fico = Math.round(Number(extra.fico || st.maxScore || 750));
    const maxFico = Math.max(fico, Math.round(Number(st.maxScore || 0)));
    const chase524 = Math.max(0, Math.round(Number(extra.chase524 ?? 0)));

    const trophiesTotal = Math.max(1, Number(extra.trophiesTotal || 77));
    const milestonesTotal = Math.max(1, Number(travelCat?.MILESTONES?.length || 22));
    const citiesTotal = Math.max(1, Number((travelCat?.HOTEL_CITIES?.length || 11) - 1));

    const flightsBooked = Math.max(0, Math.round(Number(trStats.flightsBooked || 0)));
    const hotelsBooked = Math.max(0, Math.round(Number(trStats.hotelsBooked || 0)));
    const redemptionsTotal = flightsBooked + hotelsBooked;
    const collectiblesCount = Array.isArray(tr.collectibles) ? tr.collectibles.length : 0;
    const citiesCount = Array.isArray(tr.citiesUnlocked) ? tr.citiesUnlocked.length : 0;
    const milestonesCount = Array.isArray(tr.milestones) ? tr.milestones.length : 0;
    const bestCpp = Math.round(Number(trStats.bestCppX10 || 0)) / 10;

    let flexBankPts = 0;
    for (const k of ['UR', 'MR', 'TYP', 'C1', 'BILT', 'WF']) {
      flexBankPts += Math.max(0, Math.round(Number(wallet[k] || 0)));
    }
    let allTravelPts = flexBankPts;
    for (const [k, v] of Object.entries(wallet)) {
      if (k !== 'CASH' && !['UR', 'MR', 'TYP', 'C1', 'BILT', 'WF'].includes(k)) {
        allTravelPts += Math.max(0, Math.round(Number(v || 0)));
      }
    }

    return {
      approvedTotal: Math.max(accounts.length, Math.round(Number(st.approvedTotal || 0))),
      openCount: openAccts.length,
      seenCount: seen.length,
      totalCards,
      urSeen,
      urTotal,
      openedEnvs: Math.max(seen.length > 0 ? 1 : 0, Math.round(Number(st.opened || 0))),
      monthsPassed: Math.max(0, Math.round(Number(st.monthsPassed || 0))),
      fico,
      maxFico,
      chase524,
      trophiesCount: trophies.length,
      trophiesTotal,
      milestonesCount,
      milestonesTotal,
      flightsBooked,
      hotelsBooked,
      redemptionsTotal,
      collectiblesCount,
      citiesCount,
      citiesTotal,
      bestCpp,
      flexBankPts,
      allTravelPts,
      hasReadyMail: Boolean(extra.hasReadyMail),
      readyMailCount: Math.max(0, Math.round(Number(extra.readyMailCount || 0))),
      hasDailyReady: Boolean(extra.hasDailyReady),
      totalEnvelopes: Math.max(0, Math.round(Number(extra.totalEnvelopes ?? 0))),
      canAdvanceMonth: Boolean(extra.canAdvanceMonth),
    };
  }

  function evalReqList(reqs) {
    return reqs.map((r) => {
      const ratio = r.target > 0 ? clamp01(r.cur / r.target) : 1;
      const done = r.cur >= r.target;
      const text = r.dispCur || `${Math.min(r.cur, r.target)}/${r.target}`;
      return { ...r, ratio, done, text };
    });
  }

  function buildDynamicObjectives(m) {
    const pool = [];

    // 1. Free mail / daily supply for early players
    if (m.approvedTotal < 4 && (m.hasReadyMail || m.hasDailyReady)) {
      const bonusNoteZh = m.readyMailCount > 0 ? `可领 +${m.readyMailCount} 封免费信` : '可领每日 ◆5,000';
      const bonusNoteEn = m.readyMailCount > 0 ? `+${m.readyMailCount} free envelopes ready` : 'Daily ◆5,000 ready';
      pool.push({
        id: 'claim_supply',
        prio: 10,
        icon: '📬',
        titleZh: `领取免费启动补给（${bonusNoteZh}）`,
        titleEn: `Claim Free Supplies (${bonusNoteEn})`,
        whyZh: '每月自动重置免费信箱与邮局，零成本囤拆信次数与积分',
        whyEn: 'Free envelopes & ◆5,000 refresh regularly — claim before tearing',
        progText: '0 / 1',
        pct: 15,
        ctaZh: '去信箱领取',
        ctaEn: 'Claim Now',
        action: 'focus_mailbox',
      });
    }

    // 2. Tear very first envelope
    if (m.openedEnvs < 3) {
      pool.push({
        id: 'tear_starter',
        prio: 12,
        icon: '✉️',
        titleZh: m.openedEnvs === 0 ? '去「拆信」撕开第一封预批信（0 HP）' : '累计拆开 3 封预批信摸底卡池',
        titleEn: m.openedEnvs === 0 ? 'Tear Your First Envelope (0 HP!)' : 'Tear 3 Pre-Approval Envelopes',
        whyZh: '拆信不伤信用分，每解锁 1 张新卡图鉴立得 +◆100',
        whyEn: 'Tearing mail is 0 Hard Pull and awards +◆100 per new card',
        progText: `${Math.min(m.openedEnvs, 3)} / 3`,
        pct: Math.round(clamp01(m.openedEnvs / 3) * 100),
        ctaZh: '去拆信 →',
        ctaEn: 'Go Tear →',
        action: 'go_draw',
      });
    }

    // 3. Win first card approval
    if (m.approvedTotal === 0) {
      pool.push({
        id: 'first_approval',
        prio: 14,
        icon: '💳',
        titleZh: '点「?」看通过率，批下人生第一张美卡',
        titleEn: 'Check "?" Odds & Win Your First Card Approval',
        whyZh: '优先选 Chase 或无年费/SR+ 好卡起步；凑数 N 卡可点「先不申」跳过',
        whyEn: 'Pick a solid starter or SR+ card; skip weak filler cards freely',
        progText: '0 / 1',
        pct: m.openedEnvs > 0 ? 45 : 10,
        ctaZh: '去选卡申请 →',
        ctaEn: 'Apply Now →',
        action: 'go_draw',
      });
    }

    // 4. Golden 5/24 window
    if (m.approvedTotal >= 1 && m.approvedTotal < 5 && m.chase524 < 5) {
      pool.push({
        id: 'golden_524',
        prio: 20,
        icon: '🎯',
        titleZh: `珍惜 5/24 黄金卡槽（当前 ${m.chase524}/5）：累计批下 5 张好卡`,
        titleEn: `Guard Your 5/24 Slots (${m.chase524}/5): Reach 5 Approved Cards`,
        whyZh: '24 个月满 5 张新卡后 Chase 将自动秒拒，好卡位留给 Chase 与 SR/SSR/UR！',
        whyEn: 'Chase auto-blocks at 5/24 — save slots for Chase & high-SUB cards!',
        progText: `${m.approvedTotal} / 5`,
        pct: Math.round(clamp01(m.approvedTotal / 5) * 100),
        ctaZh: '去拆信挑卡 →',
        ctaEn: 'Hunt Cards →',
        action: 'go_draw',
      });
    }

    // 5. First Award Travel Redemption
    if (m.approvedTotal >= 1 && m.redemptionsTotal === 0) {
      const hasPts = m.allTravelPts >= 15000;
      pool.push({
        id: 'first_redeem',
        prio: hasPts ? 18 : 26,
        icon: '✈️',
        titleZh: hasPts ? '开卡点数已就绪！去「烧点」兑换首张机票或奢华酒店' : '攒开卡点数，在「烧点」出首张里程票或顶奢酒店',
        titleEn: hasPts ? 'Points Ready! Book Your 1st Flight or Hotel in Redeem' : 'Earn Welcome Points & Book Your 1st Award Trip',
        whyZh: '批卡赚的 UR/MR/航司酒店分专用于「烧点」兑换两舱机票与奢华酒店',
        whyEn: 'Turn card welcome bonuses into First/Business flights & 5-star hotels',
        progText: hasPts ? '可立即出票' : '0 / 1',
        pct: hasPts ? 85 : 25,
        ctaZh: '去烧点大厅 →',
        ctaEn: 'Open Redeem →',
        action: 'go_redeem',
      });
    }

    // 6. First Month Advance
    if (m.monthsPassed === 0 && (m.openedEnvs >= 3 || m.approvedTotal >= 1)) {
      pool.push({
        id: 'first_month_flip',
        prio: m.canAdvanceMonth ? 16 : 28,
        icon: '🗓️',
        titleZh: m.canAdvanceMonth ? '台历已就绪！点击「进入下个月」结算月息并刷新信箱' : '拆信/申卡加速台历，推进首次月度翻页',
        titleEn: m.canAdvanceMonth ? 'Calendar Ready! Advance to Next Month for +◆ & Mail' : 'Speed Up Calendar & Flip Your First Banking Month',
        whyZh: '当月申满 3 次直接就绪；进入新月可领持卡月息 +◆ 并重置免费信封',
        whyEn: '3 apps = instant ready! Flipping months pays +◆ dividends & refreshes mail',
        progText: m.canAdvanceMonth ? 'READY' : '0 / 1',
        pct: m.canAdvanceMonth ? 100 : 50,
        ctaZh: m.canAdvanceMonth ? '看台历翻月' : '查看台历',
        ctaEn: m.canAdvanceMonth ? 'Flip Month' : 'Check Calendar',
        action: 'focus_cal',
      });
    }

    // 7. Dex progression milestones (15 -> 50 -> 150 -> 357)
    const dexTarget = m.seenCount < 15 ? 15 : m.seenCount < 50 ? 50 : m.seenCount < 150 ? 150 : m.totalCards;
    if (m.seenCount < m.totalCards && m.approvedTotal >= 1) {
      pool.push({
        id: `dex_${dexTarget}`,
        prio: dexTarget <= 50 ? 32 : 46,
        icon: '🃏',
        titleZh: `收集美卡图鉴：点亮 ${dexTarget} 张真实信用卡`,
        titleEn: `Card Collection: Unlock ${dexTarget} Real US Cards`,
        whyZh: '每解锁 1 张新卡送 +◆100，市场可买定向银行/航司/酒店/绝版信补盲',
        whyEn: 'Each new card pays +◆100; buy targeted bank/hotel/airline mail in Market',
        progText: `${m.seenCount} / ${dexTarget}`,
        pct: Math.round(clamp01(m.seenCount / dexTarget) * 100),
        ctaZh: '查看图鉴 →',
        ctaEn: 'View Dex →',
        action: 'go_dex_cards',
      });
    }

    // 8. Climb to 800 FICO
    if (m.maxFico < 800 && m.approvedTotal >= 3) {
      pool.push({
        id: 'fico_800',
        prio: 34,
        icon: '📈',
        titleZh: `养护信用档案，冲击 800 顶级信用分（最高 ${m.maxFico}）`,
        titleEn: `Build Credit History & Hit 800+ FICO (Best ${m.maxFico})`,
        whyZh: '推进月份养长平均账龄、高使用率月去「市场→服务」还款，高分大幅提升神卡批卡率',
        whyEn: 'Age accounts across months & pay down high utilization to boost approval odds',
        progText: `${m.maxFico} / 800`,
        pct: Math.round(clamp01((m.maxFico - 580) / (800 - 580)) * 100),
        ctaZh: '冷却日历 →',
        ctaEn: 'Cooldowns →',
        action: 'open_cal',
      });
    }

    // 9. High-CPP sweet spot & Global Hotel Passport
    if (m.redemptionsTotal >= 1 && m.bestCpp < 4.0) {
      pool.push({
        id: 'sweetspot_cpp',
        prio: 36,
        icon: '🚀',
        titleZh: `在「烧点」挑战单笔 4.0¢+ cpp 甜点兑换（当前最高 ${m.bestCpp > 0 ? m.bestCpp.toFixed(1) + '¢' : '—'}）`,
        titleEn: `Snipe a 4.0+ CPP Award Sweet Spot (Best ${m.bestCpp > 0 ? m.bestCpp.toFixed(1) + '¢' : '—'})`,
        whyZh: '试试伙伴航司商务/头等舱（如 VS 出全日空、AA 出日航）或酒店住五付四',
        whyEn: 'Try partner Business/First Class awards or 5th-Night-Free luxury stays',
        progText: `${m.bestCpp > 0 ? m.bestCpp.toFixed(1) : '0.0'} / 4.0¢`,
        pct: Math.round(clamp01(m.bestCpp / 4.0) * 100),
        ctaZh: '去搜甜点票 →',
        ctaEn: 'Find Awards →',
        action: 'go_redeem',
      });
    } else if (m.redemptionsTotal >= 1 && m.citiesCount < m.citiesTotal) {
      const cTarget = m.citiesCount < 5 ? 5 : m.citiesCount < 12 ? Math.min(12, m.citiesTotal) : m.citiesTotal;
      pool.push({
        id: `cities_${cTarget}`,
        prio: 38,
        icon: '🌍',
        titleZh: `顶奢旅居护照：用积分/房券点亮 ${cTarget} 座奢华目的地`,
        titleEn: `Luxury Passport: Unlock ${cTarget} Premier Hotel Cities`,
        whyZh: '打卡京都、马尔代夫、巴黎等顶奢酒店可解锁专属房卡凭证与传奇信奖励',
        whyEn: 'Collect luxury hotel vouchers across global cities for milestone rewards',
        progText: `${m.citiesCount} / ${cTarget}`,
        pct: Math.round(clamp01(m.citiesCount / cTarget) * 100),
        ctaZh: '酒店官网 →',
        ctaEn: 'Hotels →',
        action: 'go_redeem_hotels',
      });
    }

    // 10. UR Mythic hunting & Forum Trophies
    if (m.seenCount >= 20 && m.urSeen < m.urTotal) {
      const uTarget = m.urSeen < 1 ? 1 : m.urSeen < 5 ? 5 : m.urSeen < 10 ? 10 : m.urTotal;
      pool.push({
        id: `ur_${uTarget}`,
        prio: 42,
        icon: '✨',
        titleZh: `寻猎 UR 殿堂口碑神卡（${m.urSeen}/${uTarget} 张）`,
        titleEn: `Hunt UR Mythic Legend Cards (${m.urSeen}/${uTarget})`,
        whyZh: '十连标准信保底 SR+，市场「高端黑金信 / 传奇镭射信」拥有极高 UR 爆率',
        whyEn: 'Premium & Legendary envelopes in Market boost UR mythic drop rates',
        progText: `${m.urSeen} / ${uTarget}`,
        pct: Math.round(clamp01(m.urSeen / uTarget) * 100),
        ctaZh: '看 UR 图鉴 →',
        ctaEn: 'UR Cards →',
        action: 'go_dex_ur',
      });
    }

    if (m.trophiesCount < m.trophiesTotal && m.approvedTotal >= 4) {
      const tTarget = m.trophiesCount < 15 ? 15 : m.trophiesCount < 40 ? 40 : m.trophiesTotal;
      pool.push({
        id: `trophies_${tTarget}`,
        prio: 44,
        icon: '🏆',
        titleZh: `挑战美卡论坛名场面奖杯（${m.trophiesCount}/${tTarget} 座）`,
        titleEn: `Unlock Authentic Forum Trophies (${m.trophiesCount}/${tTarget})`,
        whyZh: '涵盖 Chase 三宝、栗子转卡、Recon 电话战神、NLL 冲浪手等真实玩卡梗，每座送 +◆',
        whyEn: 'Chase Trifecta, Ritz PC, Recon overturns & NLL bypasses — every trophy pays +◆',
        progText: `${m.trophiesCount} / ${tTarget}`,
        pct: Math.round(clamp01(m.trophiesCount / tTarget) * 100),
        ctaZh: '看奖杯榜 →',
        ctaEn: 'Trophies →',
        action: 'go_dex_trophies',
      });
    }

    if (m.milestonesCount < m.milestonesTotal && m.approvedTotal >= 6) {
      const msTarget = m.milestonesCount < 8 ? 8 : m.milestonesTotal;
      pool.push({
        id: `milestones_${msTarget}`,
        prio: 48,
        icon: '🎖️',
        titleZh: `达成开卡与烧点里程碑（${m.milestonesCount}/${msTarget} 项）`,
        titleEn: `Complete SUB & Burn Milestones (${m.milestonesCount}/${msTarget})`,
        whyZh: '累计赚取 UR/MR 与高阶烧点可额外获赠稀有 NLL 信、黑金信与传奇镭射信',
        whyEn: 'Unlock rare NLL, Premium & Legendary envelopes from points milestones',
        progText: `${m.milestonesCount} / ${msTarget}`,
        pct: Math.round(clamp01(m.milestonesCount / msTarget) * 100),
        ctaZh: '看里程碑 →',
        ctaEn: 'Milestones →',
        action: 'go_dex_milestones',
      });
    }

    pool.sort((a, b) => a.prio - b.prio);
    return pool.slice(0, 3);
  }

  function computeCareer(mem, extra = {}) {
    const m = computeMetrics(mem, extra);

    let rankIdx = 0;
    for (let i = 1; i < CAREER_RANKS.length; i++) {
      const reqs = evalReqList(CAREER_RANKS[i].reqs(m));
      if (reqs.every((r) => r.done)) {
        rankIdx = i;
      } else {
        break;
      }
    }

    const rank = CAREER_RANKS[rankIdx];
    const nextRank = CAREER_RANKS[rankIdx + 1] || null;

    const grandmasterReqs = evalReqList([
      { zh: `全美真卡图鉴 (${m.totalCards})`, en: `Full Card Dex (${m.totalCards})`, cur: m.seenCount, target: m.totalCards },
      { zh: `全球顶奢城市 (${m.citiesTotal})`, en: `Luxury Cities (${m.citiesTotal})`, cur: m.citiesCount, target: m.citiesTotal },
      { zh: `泥潭成就奖杯 (${m.trophiesTotal})`, en: `Forum Trophies (${m.trophiesTotal})`, cur: m.trophiesCount, target: m.trophiesTotal },
      { zh: `烧点里程碑 (${m.milestonesTotal})`, en: `Travel Milestones (${m.milestonesTotal})`, cur: m.milestonesCount, target: m.milestonesTotal },
    ]);

    const nextReqs = nextRank ? evalReqList(nextRank.reqs(m)) : grandmasterReqs;
    const rankProgress = nextReqs.length
      ? nextReqs.reduce((acc, r) => acc + r.ratio, 0) / nextReqs.length
      : 1;

    const overallPct = Math.round((
      clamp01(m.seenCount / m.totalCards) * 0.40
      + clamp01(m.trophiesCount / m.trophiesTotal) * 0.25
      + clamp01(m.milestonesCount / m.milestonesTotal) * 0.20
      + clamp01(m.citiesCount / m.citiesTotal) * 0.15
    ) * 100);

    const pillars = [
      {
        id: 'dex',
        icon: '🃏',
        zh: '真卡图鉴',
        en: 'Card Dex',
        valZh: `${m.seenCount} / ${m.totalCards}`,
        valEn: `${m.seenCount} / ${m.totalCards}`,
        pct: Math.round(clamp01(m.seenCount / m.totalCards) * 100),
        action: 'go_dex_cards',
      },
      {
        id: 'travel',
        icon: '✈️',
        zh: '环球烧点',
        en: 'Award Travel',
        valZh: `${m.citiesCount}/${m.citiesTotal} 城 · ${m.collectiblesCount} 凭证`,
        valEn: `${m.citiesCount}/${m.citiesTotal} Cities · ${m.collectiblesCount} Tix`,
        pct: Math.round(clamp01((m.citiesCount / m.citiesTotal) * 0.6 + clamp01(m.collectiblesCount / 10) * 0.4) * 100),
        action: 'go_redeem',
      },
      {
        id: 'trophy',
        icon: '🏆',
        zh: '泥潭奖杯',
        en: 'Trophies',
        valZh: `${m.trophiesCount} / ${m.trophiesTotal}`,
        valEn: `${m.trophiesCount} / ${m.trophiesTotal}`,
        pct: Math.round(clamp01(m.trophiesCount / m.trophiesTotal) * 100),
        action: 'go_dex_trophies',
      },
      {
        id: 'milestones',
        icon: '🎖️',
        zh: '烧点里程碑',
        en: 'Milestones',
        valZh: `${m.milestonesCount} / ${m.milestonesTotal}`,
        valEn: `${m.milestonesCount} / ${m.milestonesTotal}`,
        pct: Math.round(clamp01(m.milestonesCount / m.milestonesTotal) * 100),
        action: 'go_dex_milestones',
      },
    ];

    const allRanks = CAREER_RANKS.map((rk, i) => {
      const rList = i === 0 ? [] : evalReqList(rk.reqs(m));
      return {
        ...rk,
        state: i < rankIdx ? 'done' : i === rankIdx ? 'current' : 'locked',
        isNextTarget: i === rankIdx + 1,
        evalReqs: rList,
      };
    });

    return {
      metrics: m,
      rankIdx,
      rank,
      nextRank,
      nextReqs,
      rankProgress,
      overallPct,
      pillars,
      objectives: buildDynamicObjectives(m),
      allRanks,
    };
  }

  // =========================================================================
  // 4. CONTEXTUAL PRE-QUAL CARD ADVISOR (TEACHES SELECTIVE APPLY ON #DRAW)
  // =========================================================================
  function getRookiePreqTip(offers, mem, rulesSummary, isEn) {
    if (!Array.isArray(offers) || !offers.length || offers.length > 3) return null;
    const approved = Math.max((mem?.accounts || []).length, Math.round(Number(mem?.stats?.approvedTotal || 0)));
    if (approved >= 5) return null;

    const realOffers = offers.filter((o) => o && !o.isDummy && o.card);
    if (!realOffers.length) return null;

    const c524 = Math.max(0, Math.round(Number(rulesSummary?.chase524?.count ?? 0)));
    const slotsLeft = Math.max(0, 5 - c524);

    if (realOffers.length === 1) {
      const c = realOffers[0].card;
      const isChase = c.issuer === 'Chase';
      const isHigh = c.rep === 'UR' || c.rep === 'SSR' || c.rep === 'SR';

      if (isChase && c524 < 5) {
        return {
          tone: 'gold',
          badge: isEn ? '5/24 PRIORITY' : '5/24 优先好卡',
          text: isEn
            ? `<b>Chase Card Alert:</b> You are at <b>${c524}/5</b> on Chase 5/24! Chase auto-declines once you hit 5 cards — tap <b>"?"</b> to check your approval odds and prioritize strong Chase bonuses.`
            : `<b>玩卡顾问：</b>抽到 <b>Chase 本行卡</b>！你当前 5/24 为 <b>${c524}/5</b>（满 5 张后 Chase 秒拒），建议点按钮旁<b>「?」</b>确认通过率后优先拿下！`,
        };
      }
      if (isHigh) {
        return {
          tone: 'good',
          badge: isEn ? `${c.rep} HIGH VALUE` : `${c.rep} 高价值卡`,
          text: isEn
            ? `<b>Strong Pull (${c.rep}):</b> High-tier cards pay generous welcome points for First Class flights & hotels in <b>Redeem</b>! Tap <b>"?"</b> beside Apply to verify rules first.`
            : `<b>玩卡顾问：</b>抽到 <b>${c.rep} 级高价值卡</b>！批卡后的开卡礼可去<b>「烧点」</b>换两舱机票与奢华酒店，先点<b>「?」</b>检查规则再申请更稳妥。`,
        };
      }
      if (c.rep === 'N' && approved >= 1 && slotsLeft > 0) {
        return {
          tone: 'warn',
          badge: isEn ? 'SAVE 5/24 SLOTS' : '省卡槽提示',
          text: isEn
            ? `<b>Strategy Tip:</b> Tearing already unlocked this Dex entry (0 HP)! Since it's an <b>N-tier</b> card and you only have <b>${slotsLeft}</b> Chase 5/24 slots left, consider clicking <b>Skip · Next</b> below to save slots for SR/SSR/UR gems.`
            : `<b>玩卡顾问：</b>拆信已免费点亮图鉴（0 HP）！这张属 <b>N 级普通卡</b>，而你宝贵的 5/24 仅剩 <b>${slotsLeft}</b> 席，若不急用建议点底部<b>「先不申 · 下一封」</b>留槽给神卡！`,
        };
      }
      if (approved === 0) {
        return {
          tone: 'neutral',
          badge: isEn ? '0-HP PRE-APPROVAL' : '0 HP 拆信提示',
          text: isEn
            ? `<b>First Card Tip:</b> Tearing envelopes costs <b>0 Hard Pull</b>! Tap <b>"?"</b> to inspect approval odds — apply for a starter/high-SUB card, or click <b>Skip · Next</b> below to keep browsing your free mail.`
            : `<b>玩卡顾问：</b>拆信本身 <b>0 HP 不扣信用分</b>！点按钮旁<b>「?」</b>可看批卡率：想稳健起步可直接申，想挑高开卡奖神卡可点底部<b>「先不申 · 下一封」</b>继续拆！`,
        };
      }
    }

    return {
      tone: 'neutral',
      badge: isEn ? 'SELECTIVE APPLY' : '择优申卡提示',
      text: isEn
        ? `<b>Banker Tip:</b> Tearing is 0 HP! You don't need to apply for every card — tap <b>"?"</b> to check rules (5/24: <b>${c524}/5</b>), apply only for your favorites, and skip the rest.`
        : `<b>玩卡顾问：</b>拆信 0 HP！无需每张都申——点<b>「?」</b>核对银行规则（当前 5/24：<b>${c524}/5</b>），挑心仪高奖卡申请，其余点底部跳过即可。`,
    };
  }

  // =========================================================================
  // 5. RESOLVE ACTIVE ROOKIE TOUR STEP FROM REAL GAME STATE
  // =========================================================================
  function resolveActiveTourStep(savedStep, snap) {
    let s = Math.max(0, Math.min(TOUR_STEPS.length - 1, Math.round(Number(savedStep || 0))));
    // Auto-advance past steps the player already accomplished naturally!
    if (s === 0 && snap.claimedAnySupply) s = 1;
    if (s === 1 && (snap.phase === 'preq' || snap.openedEnvs >= 1)) s = 2;
    if (s === 2 && snap.approvedTotal >= 1) s = 3;
    if (s === 3 && snap.visitedRedeem) s = 4;
    return s;
  }

  // =========================================================================
  // 6. DOM CONTROLLER (MOUNTED BY js/app.js)
  // =========================================================================
  let host = null;
  let guideTab = 'slides'; // 'slides' | 'career'
  let guideStep = 0;
  let guideDir = 'next';
  let compassCollapsed = null;
  let compassHidden = false;
  let preqTipDismissed = false;
  let tourState = {
    active: false,
    done: false,
    step: 0,
    visitedRedeem: false,
  };

  function readStorage(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }
  function writeStorage(key, val) {
    try { localStorage.setItem(key, val); } catch (_) {}
  }
  function removeStorage(key) {
    try { localStorage.removeItem(key); } catch (_) {}
  }

  function loadLocalUiPrefs() {
    const rawTour = readStorage(TOUR_STATE_KEY);
    if (rawTour) {
      try {
        const parsed = JSON.parse(rawTour);
        if (parsed && typeof parsed === 'object') {
          tourState = {
            active: Boolean(parsed.active),
            done: Boolean(parsed.done),
            step: Math.max(0, Math.min(4, Number(parsed.step || 0))),
            visitedRedeem: Boolean(parsed.visitedRedeem),
          };
        }
      } catch (_) {}
    }
    const rawCol = readStorage(COMPASS_COLLAPSE_KEY);
    if (rawCol === '1' || rawCol === '0') compassCollapsed = rawCol === '1';
    compassHidden = readStorage(COMPASS_HIDDEN_KEY) === '1';
    preqTipDismissed = readStorage(PREQ_TIP_DISMISS_KEY) === '1';
  }

  function saveTourState() {
    writeStorage(TOUR_STATE_KEY, JSON.stringify(tourState));
  }

  function isEn() {
    return Boolean(host?.isEn?.());
  }
  function L(zh, en) {
    return isEn() ? en : zh;
  }
  function esc(s) {
    return host?.esc ? host.esc(s) : String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function buildHostExtra() {
    if (!host) return {};
    const mem = host.getMem();
    const snap = host.getSnapshot();
    return {
      cards: host.cards,
      byId: host.byId,
      fico: snap.fico,
      chase524: snap.chase524,
      trophiesTotal: snap.trophiesTotal,
      hasReadyMail: snap.hasReadyMail,
      readyMailCount: snap.readyMailCount,
      hasDailyReady: snap.hasDailyReady,
      totalEnvelopes: snap.totalEnvelopes,
      canAdvanceMonth: snap.canAdvanceMonth,
      mem,
    };
  }

  function handleGoalAction(action) {
    if (!host) return;
    const dlg = document.getElementById('guideDialog');
    if (dlg?.open) dlg.close('nav');

    if (action === 'focus_mailbox') {
      host.go('home');
      requestAnimationFrame(() => {
        const target = document.querySelector('#claimAllMailBtn:not([hidden])')
          || document.querySelector('#claimMail.ready')
          || document.querySelector('#claimDaily.ready')
          || document.querySelector('.panel.mailbox');
        target?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        pulseElement(target);
      });
      return;
    }
    if (action === 'go_draw') {
      host.go('draw');
      return;
    }
    if (action === 'go_redeem') {
      host.openRedeemTab?.('flights');
      host.go('redeem');
      return;
    }
    if (action === 'go_redeem_hotels') {
      host.openRedeemTab?.('hotels');
      host.go('redeem');
      return;
    }
    if (action === 'focus_cal') {
      host.go('home');
      requestAnimationFrame(() => {
        const cal = document.getElementById('homeCalCard');
        cal?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        pulseElement(cal);
      });
      return;
    }
    if (action === 'open_cal') {
      host.openCalendar?.();
      return;
    }
    if (action === 'go_dex_cards') {
      host.openDexTab?.('cards');
      return;
    }
    if (action === 'go_dex_ur') {
      host.openDexTab?.('cards', 'UR');
      return;
    }
    if (action === 'go_dex_trophies') {
      host.openDexTab?.('trophies');
      return;
    }
    if (action === 'go_dex_milestones') {
      host.openDexTab?.('milestones');
      return;
    }
  }

  function pulseElement(el) {
    if (!el) return;
    el.classList.remove('goal-focus-pulse');
    void el.offsetWidth;
    el.classList.add('goal-focus-pulse');
    setTimeout(() => el.classList.remove('goal-focus-pulse'), 1600);
  }

  // =========================================================================
  // 7. HOME SCREEN CAREER & ACTIVE GOALS COMPASS (#careerCompass)
  // =========================================================================
  function renderCompass() {
    const el = document.getElementById('careerCompass');
    if (!el || !host) return;
    if (compassHidden) {
      el.hidden = true;
      el.innerHTML = '';
      syncTopGuideChip();
      return;
    }
    el.hidden = false;
    const mem = host.getMem();
    const career = computeCareer(mem, buildHostExtra());
    const m = career.metrics;

    // Default to ultra-slim 1-row bar so Home Mailbox & Credit Score stay right at the top!
    const isCollapsed = compassCollapsed !== null ? compassCollapsed : true;
    const pct = Math.round(career.rankProgress * 100);
    const showTourBtn = !tourState.done;

    const nextHint = career.nextRank
      ? `${pct}%`
      : `${career.overallPct}%`;

    const leadObj = career.objectives[0];

    el.className = `career-compass ${isCollapsed ? 'is-collapsed' : ''}`;
    el.innerHTML = `
      <div class="cc-head">
        <button type="button" class="cc-rank-badge lv-${career.rank.lv}" data-cc-open-roadmap title="${esc(L('查看 6 大玩卡段位全览', 'View All 6 Career Ranks'))}">
          <i aria-hidden="true">${career.rank.icon}</i>
          <b>${esc(L(career.rank.badgeZh, career.rank.badgeEn))}</b>
          <em class="cc-rk-pct">${nextHint}</em>
        </button>

        ${isCollapsed && leadObj ? `
          <button type="button" class="cc-mini-next" data-cc-act="${esc(leadObj.action)}">
            <span class="cc-mn-lbl">${leadObj.icon} ${esc(L(leadObj.titleZh, leadObj.titleEn))}</span>
            <em>${esc(L(leadObj.ctaZh, leadObj.ctaEn))}</em>
          </button>` : `
          <div class="cc-title-group">
            <div class="cc-headline">
              <strong class="cc-stage-title">${esc(L(career.rank.titleZh, career.rank.titleEn))}</strong>
            </div>
            <div class="cc-rank-bar" aria-hidden="true"><i style="width:${Math.max(4, pct)}%"></i></div>
          </div>`}

        <div class="cc-head-actions">
          ${showTourBtn ? `<button type="button" class="cc-btn gold" data-cc-start-tour>🎯 ${esc(L('实操教学', 'Tour'))}</button>` : ''}
          <button type="button" class="cc-toggle" data-cc-toggle aria-expanded="${String(!isCollapsed)}">
            ${esc(isCollapsed ? L('3 个目标 ▾', '3 Goals ▾') : L('收起 ▴', 'Fold ▴'))}
          </button>
          <button type="button" class="cc-hide-btn" data-cc-hide aria-label="${esc(L('隐藏主页目标条（可在顶栏 ? 指南恢复）', 'Hide goal bar (restore via ? Guide)'))}" title="${esc(L('隐藏目标条（可在顶栏 ? 指南恢复）', 'Hide goal bar (restore in ? Guide)'))}">✕</button>
        </div>
      </div>

      ${isCollapsed ? '' : `
      <div class="cc-body">
        ${m.approvedTotal < 6 ? `
        <div class="cc-northstar">
          <span class="cc-ns-tag">${esc(L('游戏核心循环', 'CORE LOOP'))}</span>
          <p>${L(
            '① <b>0 HP 拆预批信</b>点亮图鉴 → ② 点<b>「?」挑好卡申</b>（烂卡跳过保 5/24）→ ③ 拿开卡点数去<b>「◆ 烧点」</b>换头等舱与顶奢酒店 → ④ <b>翻月养 800+ 信用分</b>冲击 357 全图鉴！',
            '① <b>Tear mail at 0 HP</b> → ② Check <b>"?" & apply selectively</b> (guard 5/24!) → ③ Burn welcome points in <b>◆ Redeem</b> on First Class & luxury hotels → ④ <b>Flip months</b> to build 800+ FICO & all 357 cards!',
          )}</p>
        </div>` : ''}

        <div class="cc-quests" role="list" aria-label="${esc(L('当前推荐目标', 'Recommended Next Goals'))}">
          ${career.objectives.map((q, idx) => `
            <div class="cc-quest" role="listitem">
              <div class="cc-q-top">
                <span class="cc-q-idx">0${idx + 1}</span>
                <span class="cc-q-ico" aria-hidden="true">${q.icon}</span>
                <b class="cc-q-title">${esc(L(q.titleZh, q.titleEn))}</b>
              </div>
              <p class="cc-q-why">${esc(L(q.whyZh, q.whyEn))}</p>
              <div class="cc-q-foot">
                <div class="cc-q-prog">
                  <div class="cc-q-bar" aria-hidden="true"><i style="width:${Math.max(6, q.pct)}%"></i></div>
                  <span>${esc(q.progText)}</span>
                </div>
                <button type="button" class="cc-q-cta" data-cc-act="${esc(q.action)}">${esc(L(q.ctaZh, q.ctaEn))}</button>
              </div>
            </div>`).join('')}
        </div>

        <div class="cc-pillars" aria-label="${esc(L('终极收集维度', 'Endgame Collection Pillars'))}">
          ${career.pillars.map((p) => `
            <button type="button" class="cc-pillar" data-cc-act="${esc(p.action)}">
              <span class="cc-p-ico" aria-hidden="true">${p.icon}</span>
              <span class="cc-p-txt">
                <small>${esc(L(p.zh, p.en))}</small>
                <b>${esc(L(p.valZh, p.valEn))}</b>
              </span>
              <i class="cc-p-arr" aria-hidden="true">→</i>
            </button>`).join('')}
        </div>
      </div>`}
    `;

    syncTopGuideChip();
  }

  function syncTopGuideChip() {
    const btn = document.getElementById('helpGuideBtn');
    if (!btn) return;
    btn.classList.toggle('needs-tour', !tourState.done && !tourState.active);
    btn.title = L('游戏目标、核心玩法与实操引导', 'Game Goals, Core Loop & Interactive Tour');
  }

  // =========================================================================
  // 8. UPGRADED 2-TAB GUIDE DIALOG (#guideDialog: SLIDES + CAREER ROADMAP)
  // =========================================================================
  function slideHeroHtml(step) {
    if (step === 0) {
      return `
        <div class="guide-hero gh-s1" aria-hidden="true">
          <div class="gh-aura"></div>
          <div class="gh-sparks"><i></i><i></i><i></i><i></i><i></i></div>
          <div class="gh-env3d">
            <div class="gh-env-tear"><span>0 HP · PRE-APPROVED</span></div>
            <div class="gh-env-top"><span>USCCG <em>Bank</em></span><span class="gh-wax">👑</span></div>
            <div class="gh-env-win">LV.1 NOVICE ▸ LV.6 GRANDMASTER</div>
          </div>
          <div class="guide-pills">
            <span class="guide-pill gold">${L('🃏 357 张真实美卡图鉴', '🃏 357 Real US Credit Cards')}</span>
            <span class="guide-pill green">${L('📈 冲击 800+ 信用分', '📈 Build 800+ FICO')}</span>
            <span class="guide-pill blue">${L('✈️ 头等舱与顶奢酒店', '✈️ First Class & Luxury Hotels')}</span>
          </div>
        </div>`;
    }
    if (step === 1) {
      return `
        <div class="guide-hero gh-s2" aria-hidden="true">
          <div class="gh-loop-flow">
            <span class="gh-lf-step"><i>📬</i><b>${L('① 0 HP 拆信', '① Tear Mail')}</b></span>
            <span class="gh-lf-arr">→</span>
            <span class="gh-lf-step"><i>🎯</i><b>${L('② 择优申卡', '② Apply Smart')}</b></span>
            <span class="gh-lf-arr">→</span>
            <span class="gh-lf-step gold"><i>✈️</i><b>${L('③ 官网烧点', '③ Burn Points')}</b></span>
            <span class="gh-lf-arr">→</span>
            <span class="gh-lf-step green"><i>🗓️</i><b>${L('④ 翻月收息', '④ Flip Month')}</b></span>
          </div>
          <div class="guide-pills">
            <span class="guide-pill gold">${L('◆ 银行积分 ＝ 市场买信封与服务', '◆ Bank Coins = Buy Envelopes & Services')}</span>
            <span class="guide-pill blue">${L('UR / MR / 里程 ＝ 烧点换机票酒店', 'UR / MR / Miles = Book Flights & Hotels')}</span>
          </div>
        </div>`;
    }
    if (step === 2) {
      return `
        <div class="guide-hero gh-s3" aria-hidden="true">
          <div class="gh-cards-fan">
            <span class="gh-fc fc-sr">SR</span>
            <span class="gh-fc fc-ur">UR</span>
            <span class="gh-fc fc-ssr">SSR</span>
          </div>
          <div class="guide-pills">
            <span class="guide-pill gold">${L('🛡️ 优先守护 Chase 5/24 卡槽', '🛡️ Guard Your Chase 5/24 Slots')}</span>
            <span class="guide-pill green">${L('❓ 申卡前点「?」查通过率', '❓ Tap "?" to Check Rules')}</span>
            <span class="guide-pill blue">${L('⏭️ 普通 N 卡点「先不申」无损跳过', '⏭️ Skip N Filler Cards at 0 Cost')}</span>
          </div>
        </div>`;
    }
    return `
      <div class="guide-hero gh-s4" aria-hidden="true">
        <div class="gh-dual-scene">
          <div class="gh-mini-cal">
            <span class="gh-mc-rings"><i></i><i></i></span>
            <div class="gh-mc-leaf under"><b>02</b><small>${L('2月', 'FEB')}</small></div>
            <div class="gh-mc-leaf over"><b>01</b><small>${L('1月', 'JAN')}</small></div>
          </div>
          <div class="gh-fico-arc">
            <svg viewBox="0 0 110 66">
              <path class="gh-arc-bg" d="M12 58 A43 43 0 0 1 98 58"/>
              <path class="gh-arc-fg" d="M12 58 A43 43 0 0 1 98 58"/>
            </svg>
            <div class="gh-arc-txt"><small>FICO</small><b>805</b></div>
          </div>
        </div>
        <div class="guide-pills">
          <span class="guide-pill gold">${L('💎 长期持卡月息 +◆（满年翻倍）', '💎 Monthly Card Dividends +◆')}</span>
          <span class="guide-pill blue">${L('📞 Recon 复议 · NLL 破限 · 好友 Refer', '📞 Recon · AmEx NLL · Multi-Refer')}</span>
        </div>
      </div>`;
  }

  function getSlideCopy(step) {
    const slides = [
      {
        eyebrow: L('NORTH STAR · 游戏目标是什么？', 'NORTH STAR · WHAT IS YOUR GOAL?'),
        title: L('从零卡信用白户，晋升美卡全图鉴宗师', 'Rise from Credit Novice to Points Grandmaster'),
        sub: L('你将在真实美卡银行风控规则下经营个人信用档案，体验抽卡、养分与环球奢华烧点的完整乐趣：', 'Build an elite US credit portfolio under authentic bank rules across 4 long-term goals:'),
        items: [
          ['👑', L('<b>六大生涯段位晋升</b>：从「信用白户」起步，经历「5/24 筑基 → 转点玩家 → 两舱环球客 → 泥潭大佬」，直抵<b>「357 全图鉴宗师」</b>。', '<b>6 Career Ranks</b>: Climb from <i>Credit Novice</i> through <i>5/24 Apprentice</i> & <i>Globetrotter</i> to <b>USCCG Grandmaster</b>.')],
          ['✈️', L('<b>开卡点数环游世界</b>：批卡赢取真实 UR / MR / 航司酒店欢迎礼，在<b>「烧点」</b>兑换跨洋头等舱与京都/马代顶奢酒店凭证！', '<b>Travel the World on Points</b>: Earn real UR, MR, airline miles & free nights to issue First Class boarding passes & 5-star hotel vouchers!')],
          ['🃏', L('<b>全收集大满贯</b>：点亮 <b>357 张真实美卡</b>、养成 <b>800+ FICO</b> 信用分，解锁 <b>77 座泥潭名场面奖杯</b>与 <b>22 项烧点里程碑</b>。', '<b>100% Completion</b>: Collect <b>357 real US cards</b>, build an <b>800+ FICO</b> score, and unlock <b>77 forum trophies</b> & <b>22 milestones</b>.')],
        ],
      },
      {
        eyebrow: L('CORE LOOP · 核心四步循环与双货币', 'CORE LOOP · 4-STEP FLOW & TWO CURRENCIES'),
        title: L('一分钟看懂每局怎么玩 & 两种积分区别', 'How Every Month Plays Out & Currency Guide'),
        sub: L('游戏按「银行月份」推进，分清顶栏「◆ 银行积分」和「开卡旅行点数」就彻底不迷茫：', 'Play month by month — knowing the difference between ◆ Bank Coins and Travel Points makes everything click:'),
        items: [
          ['📬', L('<b>① 领信 → ② 拆信（0 HP）</b>：每月在主页免费领标准信+邮局信（每季再送 8 封精选信）；撕开信封<b>完全不扣信用分</b>，解锁新卡还送 <b>+◆100</b>！', '<b>① Claim → ② Tear (0 HP)</b>: Claim free monthly & quarterly envelopes on Home; tearing is <b>0 Hard Pull</b> and pays <b>+◆100</b> per new card!')],
          ['💎', L('<b>◆ 银行积分（买信封与服务）</b>：靠每日登录 ◆5,000、新图鉴、奖杯和持卡月息获得 → 去<b>「市场」</b>购买定向黑金/传奇信、还账单或提额。', '<b>◆ Bank Coins (Market Currency)</b>: Earned from daily ◆5,000, new Dex cards, trophies & monthly yields → spend in <b>Market</b> on specialty mail & credit services.')],
          ['🛫', L('<b>UR / MR / 里程（去烧点换机票酒店）</b>：每次<b>批卡</b>自动按真实开卡礼入账 → 点顶栏<b>「◆ 积分」</b>或主页烧点条进入航司/酒店官网出票！', '<b>UR / MR / Miles (Travel Points)</b>: Credited automatically whenever a card is <b>approved</b> → click the top <b>◆ chip</b> or Home Travel bar to book flights & hotels!')],
        ],
      },
      {
        eyebrow: L('GOLDEN STRATEGY · 新手最容易踩的坑', 'GOLDEN STRATEGY · AVOID THE #1 ROOKIE TRAP'),
        title: L('黄金铁律：好卡才申，普通凑数卡直接跳过！', 'Golden Rule: Apply Selectively, Skip Filler Cards!'),
        sub: L('千万别见到每张卡都点「立即申请」——学会挑卡，批卡率与收益直接翻倍：', 'Do NOT apply for every card you open — selective applications protect both your 5/24 slots and FICO score:'),
        items: [
          ['🛡️', L('<b>死守 Chase 5/24 前五席</b>：24 个月内新批满 5 张个人卡后，Chase 本行卡会直接秒拒！前期优先申 <b>Chase 卡</b>与 <b>SR / SSR / UR 高开卡礼好卡</b>。', '<b>Protect Chase 5/24</b>: Once you open 5 personal cards in 24 months, Chase auto-declines! Prioritize <b>Chase</b> and <b>SR / SSR / UR</b> cards first.')],
          ['❓', L('<b>申前点「?」，烂卡点「先不申」</b>：按钮旁的<b>「?」</b>会实时显示 5/24、AmEx 0 HP 软拉与冷却限制；遇到普通 N 卡点底部<b>「先不申 · 下一封」</b>无损略过！', '<b>Check "?" & Skip Freely</b>: Tap <b>"?"</b> beside Apply to inspect live rules & odds; pass on weak N cards with <b>Skip · Next</b> at zero penalty.')],
          ['📞', L('<b>被拒能打 Recon 电话翻盘</b>：万一吃拒信，可现场拨打银行 Recon 复议电话争取翻盘，或遇到 AmEx 弹窗时零 HP 无损撤退。', '<b>Recon Overturns & Pop-Up Escape</b>: If declined, call the Recon line to negotiate an approval — or withdraw from AmEx Pop-Up Jail with 0 HP!')],
        ],
      },
      {
        eyebrow: L('PROGRESSION · 月度养卡与实操引导', 'PROGRESSION · MONTHLY FLIP & HANDS-ON TOUR'),
        title: L('推进银行月份，开启手把手实操引导！', 'Flip Banking Months & Start Interactive Tour!'),
        sub: L('主页「生涯目标罗盘」会实时推荐最适合你当前进度的 3 个小目标：', 'Your Home Career Compass always highlights the 3 smartest next goals for your exact profile:'),
        items: [
          ['🗓️', L('<b>月度加速与收息</b>：拆信和申卡都会实时缩短台历倒计时（<b>申满 3 次直接就绪</b>），翻入下月结算持卡月息 <b>+◆</b> 并刷新免费信箱！', '<b>Fast Monthly Cycles</b>: Tearing & applying speeds up the calendar (<b>3 apps = instant ready</b>); flip months for <b>+◆ dividends</b> & fresh mail!')],
          ['🧹', L('<b>真实养卡彩蛋</b>：零年费抽屉卡记得按提醒「刷 $1 保活」；满 12 个月可找客服化缘 Retention 或 0 HP 转卡（如大胆转栗子！）。', '<b>Keeper Portfolio Perks</b>: Swipe $0-AF cards on reminders to prevent closure; at 12 months, ask for Retention offers or 0-HP Product Changes!')],
          ['🎯', L('<b>随时重看指南</b>：点击下方<b>「开始 5 步实操教学」</b>手把手跑通第一局；日后随时可点顶栏右上角<b>「? 指南」</b>查看段位与规则！', '<b>Guided Walkthrough</b>: Launch the <b>5-Step Interactive Tour</b> below, and tap <b>"? Guide"</b> in the top bar anytime!')],
        ],
      },
    ];
    return slides[Math.max(0, Math.min(slides.length - 1, step))];
  }

  function renderCareerTabHtml() {
    const mem = host.getMem();
    const career = computeCareer(mem, buildHostExtra());
    return `
      <div class="guide-career-pane">
        <div class="gc-summary">
          <div>
            <span class="guide-eyebrow">${esc(L('YOUR CURRENT RANK · 当前玩卡段位', 'YOUR CURRENT RANK'))}</span>
            <h2 class="gc-cur-title">${career.rank.icon} ${esc(L(career.rank.badgeZh, career.rank.badgeEn))}</h2>
            <p class="gc-cur-sub">${esc(L(career.rank.descZh, career.rank.descEn))}</p>
          </div>
          <div class="gc-pct-box">
            <small>${esc(L('总收集度', 'Completion'))}</small>
            <b>${career.overallPct}%</b>
          </div>
        </div>

        <div class="gc-pillars-grid">
          ${career.pillars.map((p) => `
            <button type="button" class="gc-pillar-btn" data-guide-act="${esc(p.action)}">
              <span>${p.icon} <em>${esc(L(p.zh, p.en))}</em></span>
              <b>${esc(L(p.valZh, p.valEn))} →</b>
            </button>`).join('')}
        </div>

        <div class="gc-ladder">
          ${career.allRanks.map((rk) => `
            <div class="gc-rank-row is-${rk.state} ${rk.isNextTarget ? 'is-next' : ''}">
              <div class="gc-rk-head">
                <span class="gc-rk-ic" aria-hidden="true">${rk.icon}</span>
                <div class="gc-rk-main">
                  <b>${esc(L(rk.badgeZh, rk.badgeEn))}</b>
                  <span>${esc(L(rk.titleZh, rk.titleEn))}</span>
                </div>
                <span class="gc-rk-tag">
                  ${rk.state === 'done'
                    ? esc(L('✓ 已达成', '✓ Unlocked'))
                    : rk.state === 'current'
                      ? esc(L('● 当前段位', '● Current'))
                      : rk.isNextTarget
                        ? esc(L('🎯 下一目标', '🎯 Next Rank'))
                        : esc(L('待晋升', 'Locked'))}
                </span>
              </div>
              ${rk.evalReqs.length && (rk.isNextTarget || rk.state === 'locked') ? `
                <div class="gc-rk-reqs">
                  ${rk.evalReqs.map((rq) => `
                    <span class="gc-req-chip ${rq.done ? 'done' : ''}">
                      ${rq.done ? '✓' : '·'} ${esc(L(rq.zh, rq.en))} <b>${esc(rq.text)}</b>
                    </span>`).join('')}
                </div>` : ''}
            </div>`).join('')}
        </div>
      </div>`;
  }

  function renderGuideDialog() {
    const box = document.getElementById('guideDialogBody');
    if (!box || !host) return;
    const step = Math.max(0, Math.min(GUIDE_SLIDE_TOTAL - 1, guideStep));
    const curLang = isEn() ? 'en' : 'zh';
    const isLast = step === GUIDE_SLIDE_TOTAL - 1;
    const copy = getSlideCopy(step);

    box.innerHTML = `
      <div class="guide-topbar">
        <div class="guide-lang" role="group" aria-label="Language">
          <button type="button" class="${curLang === 'zh' ? 'active' : ''}" data-guide-lang="zh">中文</button>
          <button type="button" class="${curLang === 'en' ? 'active' : ''}" data-guide-lang="en">EN</button>
        </div>

        <div class="guide-mode-tabs" role="tablist" aria-label="Guide Sections">
          <button type="button" role="tab" aria-selected="${guideTab === 'slides'}" class="${guideTab === 'slides' ? 'active' : ''}" data-guide-tab="slides">
            ${esc(L('📖 目标与玩法', '📖 Goal & Loop'))}
          </button>
          <button type="button" role="tab" aria-selected="${guideTab === 'career'}" class="${guideTab === 'career' ? 'active' : ''}" data-guide-tab="career">
            ${esc(L('🏆 生涯段位', '🏆 Career Ranks'))}
          </button>
        </div>

        <button type="button" class="guide-close-btn" id="guideCloseBtn" aria-label="Close">✕</button>
      </div>

      ${guideTab === 'slides' ? `
        <div class="guide-segbar" aria-hidden="true">
          ${Array.from({ length: GUIDE_SLIDE_TOTAL }, (_, i) => `<i class="${i < step ? 'done' : i === step ? 'cur' : ''}"></i>`).join('')}
        </div>

        <div class="guide-stage dir-${guideDir}">
          ${slideHeroHtml(step)}
          <p class="guide-eyebrow">${esc(copy.eyebrow)}</p>
          <h1 class="guide-title" id="guideTitle">${esc(copy.title)}</h1>
          <p class="guide-sub">${esc(copy.sub)}</p>
          <ul class="guide-list">
            ${copy.items.map(([ic, html], idx) => `
              <li style="--li:${idx}"><span class="guide-ico" aria-hidden="true">${ic}</span><div>${html}</div></li>
            `).join('')}
          </ul>
        </div>

        <div class="guide-foot">
          <div class="guide-dots" role="tablist" aria-label="Guide steps">
            ${Array.from({ length: GUIDE_SLIDE_TOTAL }, (_, i) => `<button type="button" role="tab" class="guide-dot ${i === step ? 'active' : ''}" data-guide-dot="${i}" aria-label="Step ${i + 1}" aria-selected="${i === step}"></button>`).join('')}
          </div>
          <div class="guide-actions">
            ${step === 0
              ? `<button type="button" class="btn-line guide-btn-h" id="guideSkipBtn">${esc(L('先自己逛逛', 'Explore First'))}</button>`
              : `<button type="button" class="btn-line guide-btn-h" id="guidePrevBtn">${esc(L('上一步', 'Back'))}</button>`}
            ${isLast
              ? `<button type="button" class="btn-line guide-btn-h" id="guideHomeBtn">${esc(L('看主页目标', 'View Home'))}</button>
                 <button type="button" class="btn-gold guide-btn-primary" id="guideStartTourBtn" autofocus>🎯 ${esc(L('开始 5 步实操教学 →', 'Start 5-Step Tour →'))}</button>`
              : `<button type="button" class="btn-line guide-btn-h" id="guideQuickTourBtn">🎯 ${esc(L('直接实操', 'Hands-On'))}</button>
                 <button type="button" class="btn-gold guide-btn-primary" id="guideNextBtn" autofocus>${esc(L('下一步 →', 'Next →'))}</button>`}
          </div>
        </div>
      ` : `
        <h1 class="sr-only" id="guideTitle">${esc(L('玩卡生涯段位与终极目标', 'Career Ranks & Endgame Goals'))}</h1>
        ${renderCareerTabHtml()}
        <div class="guide-foot">
          <div class="guide-actions">
            <button type="button" class="btn-line guide-btn-h" data-guide-tab="slides">← ${esc(L('看玩法说明', 'Core Rules'))}</button>
            ${compassHidden ? `<button type="button" class="btn-line guide-btn-h" id="guideRestoreCompassBtn">${esc(L('在主页显示目标条', 'Show Home Goal Bar'))}</button>` : ''}
          </div>
          <div class="guide-actions">
            <button type="button" class="btn-gold guide-btn-primary" id="guideStartTourBtn">🎯 ${esc(L('开启 5 步实操教学 →', 'Start 5-Step Tour →'))}</button>
          </div>
        </div>
      `}
    `;

    box.querySelectorAll('[data-guide-lang]').forEach((b) => {
      b.addEventListener('click', () => {
        host.setLang(b.dataset.guideLang);
        renderGuideDialog();
      });
    });
    box.querySelectorAll('[data-guide-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        guideTab = b.dataset.guideTab === 'career' ? 'career' : 'slides';
        renderGuideDialog();
      });
    });
    box.querySelectorAll('[data-guide-dot]').forEach((b) => {
      b.addEventListener('click', () => {
        const next = Number(b.dataset.guideDot || 0);
        guideDir = next >= guideStep ? 'next' : 'prev';
        guideStep = next;
        renderGuideDialog();
      });
    });
    box.querySelectorAll('[data-guide-act]').forEach((b) => {
      b.addEventListener('click', () => handleGoalAction(b.dataset.guideAct));
    });

    document.getElementById('guideCloseBtn')?.addEventListener('click', () => document.getElementById('guideDialog')?.close('close'));
    document.getElementById('guideSkipBtn')?.addEventListener('click', () => document.getElementById('guideDialog')?.close('skip'));
    document.getElementById('guideHomeBtn')?.addEventListener('click', () => document.getElementById('guideDialog')?.close('home'));
    document.getElementById('guidePrevBtn')?.addEventListener('click', () => {
      guideDir = 'prev';
      guideStep = Math.max(0, guideStep - 1);
      renderGuideDialog();
    });
    document.getElementById('guideNextBtn')?.addEventListener('click', () => {
      guideDir = 'next';
      guideStep = Math.min(GUIDE_SLIDE_TOTAL - 1, guideStep + 1);
      renderGuideDialog();
      (document.getElementById('guideNextBtn') || document.getElementById('guideStartTourBtn'))?.focus();
    });
    document.getElementById('guideQuickTourBtn')?.addEventListener('click', () => {
      document.getElementById('guideDialog')?.close('tour');
    });
    document.getElementById('guideStartTourBtn')?.addEventListener('click', () => {
      document.getElementById('guideDialog')?.close('tour');
    });
    document.getElementById('guideRestoreCompassBtn')?.addEventListener('click', () => {
      compassHidden = false;
      removeStorage(COMPASS_HIDDEN_KEY);
      renderCompass();
      renderGuideDialog();
    });
  }

  function openGuideDialog(startStep = 0, tab = 'slides') {
    const dlg = document.getElementById('guideDialog');
    if (!dlg || dlg.open) return;
    guideTab = tab === 'career' ? 'career' : 'slides';
    guideStep = Math.max(0, Math.min(GUIDE_SLIDE_TOTAL - 1, Number(startStep || 0)));
    guideDir = 'next';
    renderGuideDialog();
    dlg.showModal();
  }

  function markOnboarded() {
    writeStorage(ONBOARD_KEY, '1');
    writeStorage(LEGACY_ONBOARD_KEY, '1');
  }

  function maybeShowOnboarding() {
    if (!host || host.isBlocked()) return;
    if (readStorage(ONBOARD_KEY) === '1' || readStorage(LEGACY_ONBOARD_KEY) === '1') {
      syncCoach();
      return;
    }
    const mem = host.getMem();
    if ((mem.seen && mem.seen.length > 0) || (mem.accounts && mem.accounts.length > 0) || (mem.stats && mem.stats.packsOpened > 0)) {
      markOnboarded();
      syncCoach();
      return;
    }
    openGuideDialog(0, 'slides');
  }

  // =========================================================================
  // 9. INTERACTIVE 5-STEP HANDS-ON ROOKIE COACH (#rookieCoach + SPOTLIGHT)
  // =========================================================================
  function clearSpotlights() {
    document.querySelectorAll('[data-tour-spot]').forEach((el) => el.removeAttribute('data-tour-spot'));
  }

  function applyStepSpotlight(stepId, route, phase) {
    clearSpotlights();
    let target = null;
    if (stepId === 'claim') {
      target = route === 'home'
        ? (document.querySelector('#claimAllMailBtn:not([hidden])')
          || document.querySelector('#claimMail.ready')
          || document.querySelector('#claimDaily.ready')
          || document.querySelector('.panel.mailbox'))
        : document.querySelector('[data-route="home"]');
    } else if (stepId === 'tear') {
      if (route === 'draw') {
        target = phase === 'idle' ? (document.getElementById('envelope') || document.getElementById('drawEmpty')) : null;
      } else {
        target = document.getElementById('homeStack') || document.querySelector('.nav [data-route="draw"]') || document.querySelector('.dock [data-route="draw"]');
      }
    } else if (stepId === 'apply') {
      if (route === 'draw' && phase === 'preq') {
        target = document.querySelector('#letterScene .elig-q') || document.querySelector('#letterScene [data-apply]');
      } else if (route === 'draw') {
        target = document.getElementById('envelope');
      } else {
        target = document.querySelector('.nav [data-route="draw"]') || document.querySelector('.dock [data-route="draw"]');
      }
    } else if (stepId === 'redeem') {
      if (route !== 'redeem') {
        target = document.getElementById('ptsChip') || document.getElementById('homePointsStrip');
      } else {
        target = document.getElementById('redeemTabs');
      }
    } else if (stepId === 'cycle') {
      target = route === 'home'
        ? (document.getElementById('homeCalCard') || document.getElementById('careerCompass'))
        : document.querySelector('[data-route="home"]');
    }
    if (target) target.setAttribute('data-tour-spot', '1');
  }

  function startInteractiveTour(fromZero = false) {
    if (!host) return;
    if (fromZero) {
      tourState.step = 0;
      tourState.visitedRedeem = false;
    }
    tourState.active = true;
    tourState.done = false;
    saveTourState();
    syncCoach(true);
  }

  function finishInteractiveTour(celebrate = true) {
    tourState.active = false;
    tourState.done = true;
    tourState.step = 4;
    saveTourState();
    clearSpotlights();
    const bar = document.getElementById('rookieCoach');
    if (bar) {
      bar.hidden = true;
      bar.innerHTML = '';
    }
    if (celebrate && host) {
      host.go('home');
      compassCollapsed = false;
      writeStorage(COMPASS_COLLAPSE_KEY, '0');
      renderCompass();
      host.celebrateTour?.();
      host.toast(L('🎉 新手实操教学完成！跟随主页「生涯目标罗盘」开启美卡宗师之路吧！', '🎉 Tutorial complete! Follow your Home Career Compass to reach Grandmaster!'), 4200);
    } else {
      renderCompass();
    }
  }

  function dismissInteractiveTour() {
    tourState.active = false;
    saveTourState();
    clearSpotlights();
    const bar = document.getElementById('rookieCoach');
    if (bar) {
      bar.hidden = true;
      bar.innerHTML = '';
    }
    renderCompass();
  }

  function syncCoach(autoRoute = false) {
    const bar = document.getElementById('rookieCoach');
    if (!bar || !host) return;
    if (!tourState.active || host.isBlocked()) {
      bar.hidden = true;
      clearSpotlights();
      syncTopGuideChip();
      return;
    }

    const mem = host.getMem();
    const snap = host.getSnapshot();
    if (snap.route === 'redeem') {
      tourState.visitedRedeem = true;
    }

    const resolved = resolveActiveTourStep(tourState.step, {
      claimedAnySupply: Boolean(mem.mailClaimedMonth || mem.postClaimedMonth || mem.dailyLast),
      phase: snap.phase,
      openedEnvs: Math.max((mem.seen || []).length > 0 ? 1 : 0, Number(mem.stats?.opened || 0)),
      approvedTotal: Math.max((mem.accounts || []).length, Number(mem.stats?.approvedTotal || 0)),
      visitedRedeem: tourState.visitedRedeem,
    });

    if (resolved !== tourState.step) {
      tourState.step = resolved;
      saveTourState();
    }

    const def = TOUR_STEPS[tourState.step] || TOUR_STEPS[0];
    if (autoRoute && snap.route !== def.route) {
      host.go(def.route);
    }

    const curRoute = host.getSnapshot().route;
    const curPhase = host.getSnapshot().phase;
    applyStepSpotlight(def.id, curRoute, curPhase);

    const onTargetRoute = curRoute === def.route;
    let dynamicActionLbl = L(def.ctaZh, def.ctaEn);
    if (def.id === 'tear' && curRoute === 'draw') {
      dynamicActionLbl = L('轻点信封撕开', 'Tap Envelope');
    } else if (def.id === 'apply' && curRoute === 'draw' && curPhase === 'preq') {
      dynamicActionLbl = L('点「?」或申请', 'Check "?" / Apply');
    } else if (def.id === 'redeem' && curRoute === 'redeem') {
      dynamicActionLbl = L('下一步 →', 'Next Step →');
    }

    bar.hidden = false;
    bar.innerHTML = `
      <div class="rc-inner">
        <div class="rc-prog" aria-hidden="true">
          ${TOUR_STEPS.map((_, i) => `<i class="${i < tourState.step ? 'done' : i === tourState.step ? 'cur' : ''}"></i>`).join('')}
        </div>
        <div class="rc-main">
          <span class="rc-ico" aria-hidden="true">${def.icon}</span>
          <div class="rc-copy">
            <div class="rc-head-row">
              <b>${esc(L(def.titleZh, def.titleEn))}</b>
              <button type="button" class="rc-close" data-rc-dismiss aria-label="${esc(L('暂时关闭引导', 'Dismiss tour'))}" title="${esc(L('稍后可在顶栏「? 指南」继续', 'Resume anytime via ? Guide'))}">✕</button>
            </div>
            <p>${L(def.bodyZh, def.bodyEn)}</p>
          </div>
        </div>
        <div class="rc-actions">
          ${tourState.step > 0 ? `<button type="button" class="rc-btn-sub" data-rc-prev>${esc(L('上一步', 'Back'))}</button>` : ''}
          ${tourState.step < TOUR_STEPS.length - 1 ? `<button type="button" class="rc-btn-sub" data-rc-skip-step>${esc(L('跳过此步', 'Skip Step'))}</button>` : ''}
          <button type="button" class="rc-btn-main" data-rc-act="${esc(def.id)}" data-on-route="${String(onTargetRoute)}">${esc(dynamicActionLbl)}</button>
        </div>
      </div>
    `;
    syncTopGuideChip();
  }

  function handleCoachAction(stepId) {
    if (!host) return;
    const snap = host.getSnapshot();
    if (stepId === 'claim') {
      handleGoalAction('focus_mailbox');
      return;
    }
    if (stepId === 'tear') {
      if (snap.route !== 'draw') host.go('draw');
      else pulseElement(document.getElementById('envelope') || document.getElementById('drawEmpty'));
      return;
    }
    if (stepId === 'apply') {
      if (snap.route !== 'draw') host.go('draw');
      else {
        const tEl = document.querySelector('#letterScene .elig-q') || document.querySelector('#letterScene [data-apply]') || document.getElementById('envelope');
        tEl?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        pulseElement(tEl);
      }
      return;
    }
    if (stepId === 'redeem') {
      if (snap.route !== 'redeem') {
        tourState.visitedRedeem = true;
        saveTourState();
        host.openRedeemTab?.('flights');
        host.go('redeem');
      } else {
        tourState.step = 4;
        saveTourState();
        host.go('home');
        syncCoach();
      }
      return;
    }
    if (stepId === 'cycle') {
      finishInteractiveTour(true);
    }
  }

  // =========================================================================
  // 10. PRE-QUAL LETTER ADVISOR BANNER HTML
  // =========================================================================
  function renderPreqAdvisorHtml(offers, rulesSummary) {
    if (preqTipDismissed || !host) return '';
    const tip = getRookiePreqTip(offers, host.getMem(), rulesSummary, isEn());
    if (!tip) return '';
    return `
      <div class="rookie-preq-tip tone-${esc(tip.tone)}">
        <span class="rpt-badge">${esc(tip.badge)}</span>
        <span class="rpt-text">${tip.text}</span>
        <button type="button" class="rpt-close" data-dismiss-preq-tip aria-label="Dismiss tip">✕</button>
      </div>`;
  }

  function resetAllOnboardingPrefs() {
    removeStorage(ONBOARD_KEY);
    removeStorage(LEGACY_ONBOARD_KEY);
    removeStorage(TOUR_STATE_KEY);
    removeStorage(COMPASS_COLLAPSE_KEY);
    removeStorage(COMPASS_HIDDEN_KEY);
    removeStorage(PREQ_TIP_DISMISS_KEY);
    compassCollapsed = null;
    compassHidden = false;
    preqTipDismissed = false;
    tourState = { active: false, done: false, step: 0, visitedRedeem: false };
    clearSpotlights();
  }

  // =========================================================================
  // 11. EVENT DELEGATION & HOST INITIALIZATION
  // =========================================================================
  function bindGlobalEvents() {
    if (typeof document === 'undefined' || document.body?.dataset?.guideBound) return;
    if (document.body) document.body.dataset.guideBound = '1';

    document.getElementById('helpGuideBtn')?.addEventListener('click', () => {
      openGuideDialog(0, 'slides');
    });

    const gDlg = document.getElementById('guideDialog');
    if (gDlg) {
      gDlg.addEventListener('close', () => {
        markOnboarded();
        const rv = gDlg.returnValue;
        gDlg.returnValue = '';
        if (rv === 'tour') {
          startInteractiveTour(false);
        } else if (rv === 'draw') {
          host?.go('draw');
        } else if (rv === 'home') {
          host?.go('home');
        }
        renderCompass();
      });
      gDlg.addEventListener('keydown', (e) => {
        if (guideTab !== 'slides') return;
        if (e.key === 'ArrowRight' && guideStep < GUIDE_SLIDE_TOTAL - 1) {
          e.preventDefault();
          guideDir = 'next';
          guideStep++;
          renderGuideDialog();
        } else if (e.key === 'ArrowLeft' && guideStep > 0) {
          e.preventDefault();
          guideDir = 'prev';
          guideStep--;
          renderGuideDialog();
        }
      });
    }

    document.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-cc-toggle]');
      if (toggleBtn) {
        const el = document.getElementById('careerCompass');
        const nextCollapsed = !el?.classList.contains('is-collapsed');
        compassCollapsed = nextCollapsed;
        writeStorage(COMPASS_COLLAPSE_KEY, nextCollapsed ? '1' : '0');
        renderCompass();
        return;
      }

      if (e.target.closest('[data-cc-hide]')) {
        compassHidden = true;
        writeStorage(COMPASS_HIDDEN_KEY, '1');
        renderCompass();
        host?.toast?.(L('已隐藏主页目标条（随时可点顶栏「? 指南」查看或恢复）', 'Goal bar hidden (reopen or restore anytime via ? Guide)'));
        return;
      }

      if (e.target.closest('[data-cc-open-roadmap]')) {
        openGuideDialog(0, 'career');
        return;
      }

      if (e.target.closest('[data-cc-start-tour]')) {
        startInteractiveTour(false);
        return;
      }

      const ccAct = e.target.closest('[data-cc-act]');
      if (ccAct) {
        handleGoalAction(ccAct.dataset.ccAct);
        return;
      }

      if (e.target.closest('[data-rc-dismiss]')) {
        dismissInteractiveTour();
        return;
      }

      if (e.target.closest('[data-rc-prev]')) {
        tourState.step = Math.max(0, tourState.step - 1);
        saveTourState();
        syncCoach(true);
        return;
      }

      if (e.target.closest('[data-rc-skip-step]')) {
        if (tourState.step < TOUR_STEPS.length - 1) {
          tourState.step++;
          if (tourState.step === 4) tourState.visitedRedeem = true;
          saveTourState();
          syncCoach(true);
        } else {
          finishInteractiveTour(true);
        }
        return;
      }

      const rcAct = e.target.closest('[data-rc-act]');
      if (rcAct) {
        handleCoachAction(rcAct.dataset.rcAct);
        return;
      }

      const dismissTip = e.target.closest('[data-dismiss-preq-tip]');
      if (dismissTip) {
        preqTipDismissed = true;
        writeStorage(PREQ_TIP_DISMISS_KEY, '1');
        dismissTip.closest('.rookie-preq-tip')?.remove();
      }
    });
  }

  function init(hostApi) {
    host = hostApi;
    loadLocalUiPrefs();
    bindGlobalEvents();
    syncTopGuideChip();
  }

  window.USCCG_GUIDE = Object.freeze({
    CAREER_RANKS,
    TOUR_STEPS,
    computeMetrics,
    computeCareer,
    getRookiePreqTip,
    resolveActiveTourStep,
    init,
    renderCompass,
    renderGuideDialog,
    openGuideDialog,
    maybeShowOnboarding,
    startInteractiveTour,
    syncCoach,
    renderPreqAdvisorHtml,
    resetAllOnboardingPrefs,
  });
})();
