/**
 * USCCG Bank — Pre-Approved Junk Mail Plastic Dummy Cards ("塑料假卡")
 * Authentic US mailbox comedy: Capital One / Credit One lookalike / Discover /
 * Citi pop-out / AmEx C F FROST bendy plastic / Synchrony / Barclays in-flight
 * specimen cards glued onto pre-approval letters with stretchy rubber booger glue.
 *
 * Completely isolated from the 357 real USCCG_CARDS catalog & Dex:
 * - Zero Hard Pull, Zero 5/24 impact, never pollutes mem.seen / mem.accounts
 * - 100% CSP-safe data-URI inline SVG artwork (no external images)
 */
(function () {
  'use strict';

  function escXml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildDummySvg(spec) {
    const [c0, c1, c2] = spec.bg;
    const textCol = spec.darkText ? '#1C2230' : '#F4F7FC';
    const subCol = spec.darkText ? 'rgba(28,34,48,0.68)' : 'rgba(244,247,252,0.74)';
    const chipBg = spec.darkText ? '#C8B074' : '#D9C082';
    const perfFrame = spec.perforated
      ? `<rect x="7" y="7" width="406" height="250" rx="14" fill="none" stroke="rgba(255,255,255,0.62)" stroke-width="2" stroke-dasharray="7 6"/>`
      : `<rect x="2" y="2" width="416" height="260" rx="18" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.5"/>`;

    const guilloche = spec.amexFrame
      ? `<rect x="14" y="14" width="392" height="236" rx="10" fill="none" stroke="rgba(34,42,56,0.28)" stroke-width="1.4" stroke-dasharray="4 2"/>
         <rect x="20" y="20" width="380" height="224" rx="8" fill="none" stroke="rgba(34,42,56,0.18)" stroke-width="1"/>
         <circle cx="210" cy="134" r="56" fill="none" stroke="rgba(34,42,56,0.14)" stroke-width="2"/>
         <circle cx="210" cy="134" r="44" fill="none" stroke="rgba(34,42,56,0.11)" stroke-width="1" stroke-dasharray="3 3"/>`
      : '';

    const accentDecor = spec.swoosh === 'c1'
      ? `<path d="M138 30 Q188 10 220 34 Q182 26 146 39 Z" fill="#D42A2F"/>`
      : spec.swoosh === 'creditone'
        ? `<path d="M150 38 Q198 11 232 33 Q192 25 158 42 Z" fill="#46B3E6"/>
           <path d="M154 41 Q196 19 226 35" fill="none" stroke="#E23B3B" stroke-width="2.2" opacity="0.85"/>`
        : spec.swoosh === 'citi'
          ? `<path d="M56 32 Q72 17 88 32" fill="none" stroke="#EE2E24" stroke-width="4" stroke-linecap="round"/>`
          : spec.swoosh === 'discover'
            ? `<circle cx="132" cy="40" r="9" fill="#FF6B00" stroke="#FFF4E6" stroke-width="1.5"/>`
            : spec.swoosh === 'plane'
              ? `<path d="M342 42 L374 34 L362 49 L378 52 L375 57 L356 54 L344 66 L338 64 L346 51 L332 48 L334 43 Z" fill="rgba(255,255,255,0.75)"/>`
              : '';

    const stampBg = spec.stampBg || 'rgba(190, 24, 42, 0.9)';
    const stampTxt = spec.stampColor || '#FFFFFF';

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 264" width="420" height="264">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c0}"/>
      <stop offset="52%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
    <linearGradient id="pvc" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="rgba(255,255,255,0.34)"/>
      <stop offset="32%" stop-color="rgba(255,255,255,0.03)"/>
      <stop offset="68%" stop-color="rgba(255,255,255,0.16)"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0.14)"/>
    </linearGradient>
  </defs>
  <rect width="420" height="264" rx="18" fill="url(#bg)"/>
  <rect width="420" height="264" rx="18" fill="url(#pvc)"/>
  ${guilloche}
  ${perfFrame}
  ${accentDecor}

  <text x="28" y="48" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="22" font-weight="800" letter-spacing="0.4" fill="${textCol}">${escXml(spec.brand)}</text>
  <text x="28" y="70" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="13" font-weight="600" letter-spacing="0.6" fill="${subCol}">${escXml(spec.product)}</text>

  <rect x="292" y="22" width="102" height="22" rx="11" fill="rgba(0,0,0,0.28)" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
  <text x="343" y="37" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="9.5" font-weight="700" letter-spacing="0.9" fill="#FFE694">${escXml(spec.cornerTag)}</text>

  <!-- Flat printed fake EMV chip (not real metal contacts!) -->
  <g transform="translate(32,96)">
    <rect width="48" height="36" rx="6" fill="${chipBg}" opacity="0.72" stroke="rgba(0,0,0,0.22)" stroke-width="1" stroke-dasharray="3 2"/>
    <line x1="16" y1="0" x2="16" y2="36" stroke="rgba(0,0,0,0.18)" stroke-width="1"/>
    <line x1="32" y1="0" x2="32" y2="36" stroke="rgba(0,0,0,0.18)" stroke-width="1"/>
    <line x1="0" y1="18" x2="48" y2="18" stroke="rgba(0,0,0,0.18)" stroke-width="1"/>
    <text x="24" y="47" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7.2" font-weight="700" letter-spacing="0.5" fill="${subCol}">PRINTED CHIP</text>
  </g>

  <text x="32" y="178" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="21" font-weight="700" letter-spacing="1.8" fill="${textCol}" opacity="0.92">${escXml(spec.pan)}</text>

  <text x="32" y="204" font-family="ui-monospace,monospace" font-size="8.5" font-weight="600" letter-spacing="1" fill="${subCol}">VALID THRU</text>
  <text x="96" y="205" font-family="ui-monospace,monospace" font-size="13" font-weight="700" fill="${textCol}">${escXml(spec.exp || '00/00')}</text>
  <text x="166" y="204" font-family="ui-monospace,monospace" font-size="8.5" font-weight="600" letter-spacing="0.8" fill="${subCol}">${escXml(spec.extraMeta || 'NON-NEGOTIABLE')}</text>

  <text x="32" y="234" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="14" font-weight="700" letter-spacing="1.6" fill="${textCol}">${escXml(spec.holder)}</text>
  <text x="388" y="234" text-anchor="end" font-family="system-ui,-apple-system,sans-serif" font-size="15" font-weight="900" font-style="italic" letter-spacing="0.6" fill="${subCol}">${escXml(spec.network)}</text>

  <!-- Diagonal rubber SPECIMEN / VOID stamp -->
  <g transform="translate(210,128) rotate(-13)">
    <rect x="-148" y="-21" width="296" height="42" rx="7" fill="${stampBg}" stroke="rgba(255,255,255,0.88)" stroke-width="2" opacity="0.92"/>
    <text x="0" y="-2" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="12.5" font-weight="800" letter-spacing="1.5" fill="${stampTxt}">${escXml(spec.stampTop)}</text>
    <text x="0" y="13" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="9.2" font-weight="700" letter-spacing="1.1" fill="${stampTxt}" opacity="0.92">${escXml(spec.stampBot)}</text>
  </g>
</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  const RAW_DUMMIES = [
    {
      id: 'dummy-c1-quicksilver',
      issuer: 'Capital One',
      weight: 30,
      nameZh: 'Capital One Quicksilver 塑料假卡',
      nameEn: 'Capital One Quicksilver Plastic Dummy',
      taglineZh: '信封摸起来厚得像金属神卡，撕开是用透明鼻涕胶粘在纸上的塑料片。',
      taglineEn: 'Felt thick in the envelope — turned out to be a PVC dummy stuck on with stretchy booger glue.',
      useZh: '刮车窗冰 / 门缝开锁练习 / 垫桌脚',
      useEn: 'Windshield ice scraper / Table coaster',
      fakeLineZh: 'PRE-APPROVED*',
      fakeLineEn: 'PRE-APPROVED*',
      glueZh: '透明鼻涕胶 ×2',
      glueEn: 'Booger Glue ×2',
      shredPts: [160, 260],
      keepPts: [100, 150],
      svg: {
        bg: ['#D7DEE9', '#9BA6B9', '#EAEFF6'],
        darkText: true,
        swoosh: 'c1',
        brand: 'Capital One',
        product: 'Quicksilver · PRE-APPROVED MAILER',
        cornerTag: 'PLASTIC DUMMY',
        pan: '4000 1234 5678 9010',
        holder: 'YOUR NAME HERE',
        exp: '00/00',
        extraMeta: 'TRIPLE PULL* IF APPLIED',
        network: 'VISA?',
        stampTop: 'SPECIMEN · NOT A REAL CARD',
        stampBot: '塑料假卡 · 仅作预批广告展示',
      },
    },
    {
      id: 'dummy-c1-savor',
      issuer: 'Capital One',
      weight: 22,
      nameZh: 'Capital One Savor 预批塑料假卡',
      nameEn: 'Capital One Savor Pre-Approved Dummy',
      taglineZh: '每周二准时塞爆你的信箱，正反面闪闪发光，但芯片是油墨印上去的。',
      taglineEn: 'Arrives every Tuesday like clockwork. Extra glossy PVC, 100% ink-printed fake EMV chip.',
      useZh: '用来分披萨 / 给猫当反光玩具',
      useEn: 'Mini pizza spatula / Cat reflector toy',
      fakeLineZh: 'UP TO $300*',
      fakeLineEn: 'UP TO $300*',
      glueZh: '拉丝橡皮胶 ×2',
      glueEn: 'Stretchy Glue ×2',
      shredPts: [160, 250],
      keepPts: [100, 145],
      svg: {
        bg: ['#B56940', '#7B3C20', '#D48A5E'],
        darkText: false,
        swoosh: 'c1',
        brand: 'Capital One',
        product: 'Savor · YOU ARE PRE-APPROVED!',
        cornerTag: 'JUNK MAIL PVC',
        pan: '4147 0000 1234 5678',
        holder: 'VALUED CUSTOMER',
        exp: '00/00',
        extraMeta: 'NOT VALID FOR PURCHASE',
        network: 'SAMPLE',
        stampTop: 'PRE-APPROVED SPECIMEN · VOID',
        stampBot: '每周二准时投放 · 不可刷卡激活',
      },
    },
    {
      id: 'dummy-creditone-plat',
      issuer: 'Credit One',
      matchIssuers: ['Capital One', 'Credit One'],
      weight: 18,
      nameZh: 'Credit One「高仿 C1」塑料假卡',
      nameEn: 'Credit One "Fake C1" Plastic Dummy',
      taglineZh: '远看以为是 Capital One，近看是高仿 Credit One——塑料假卡反倒最良心，至少不收 $99 年费！',
      taglineEn: 'Squint and it looks like Capital One. Actually Credit One — at least the plastic replica has $0 AF!',
      useZh: '贴在墙上提醒自己别手滑申错行',
      useEn: 'Wall reminder to read the logo twice',
      fakeLineZh: '$300 ($99 AF!)',
      fakeLineEn: '$300 ($99 AF!)',
      glueZh: '超粘工业胶 ×2',
      glueEn: 'Industrial Glue ×2',
      shredPts: [200, 300],
      keepPts: [110, 160],
      svg: {
        bg: ['#132342', '#233F6F', '#0C172B'],
        darkText: false,
        swoosh: 'creditone',
        brand: 'Credit One',
        product: 'PLATINUM · TOTALLY NOT CAPITAL ONE',
        cornerTag: 'LOOKALIKE!',
        pan: '4447 9999 0000 0000',
        holder: 'CURRENT RESIDENT',
        exp: '00/00',
        extraMeta: '$99 AF + NO GRACE PERIOD*',
        network: 'VOID',
        stampBg: 'rgba(180, 92, 8, 0.94)',
        stampTop: 'NOT CAPITAL ONE · RUN!!',
        stampBot: '高仿 C1 塑料假卡 · 赶紧剪碎',
      },
    },
    {
      id: 'dummy-discover-it',
      issuer: 'Discover',
      weight: 14,
      nameZh: 'Discover it® 预选塑料样卡',
      nameEn: 'Discover it® Pre-Selected Specimen',
      taglineZh: '油墨亮得比真卡还精致，背面小字诚实写着：本卡不含磁条、不含芯片、适合刮霜。',
      taglineEn: 'Glossier than the actual card. Back fine print: No chip, no stripe — great for scraping frost.',
      useZh: '冬天挡风玻璃刮冰神器',
      useEn: 'Winter windshield frost scraper',
      fakeLineZh: 'PRE-SELECTED',
      fakeLineEn: 'PRE-SELECTED',
      glueZh: '圆点果冻胶 ×2',
      glueEn: 'Jelly Glue Dots ×2',
      shredPts: [150, 240],
      keepPts: [95, 140],
      svg: {
        bg: ['#F07822', '#C54A11', '#FF9942'],
        darkText: false,
        swoosh: 'discover',
        brand: 'DISCOVER',
        product: 'it® · YOU HAVE BEEN SELECTED',
        cornerTag: 'DEMO CARD',
        pan: '6011 0000 0000 0000',
        holder: 'YOUR NAME HERE',
        exp: '00/00',
        extraMeta: 'MEMBER SINCE 00',
        network: 'SPECIMEN',
        stampTop: 'DEMO SAMPLE · DO NOT SWIPE',
        stampBot: '预选塑料样卡 · 仅限刮冰使用',
      },
    },
    {
      id: 'dummy-citi-custom',
      issuer: 'Citi',
      weight: 10,
      nameZh: 'Citi 虚线压痕纸板假卡',
      nameEn: 'Citi Perforated Pop-Out Dummy',
      taglineZh: '带虚线压痕的硬纸板假卡，掰下来四边全是毛刺，附赠的邀请码输进去大概率报 500。',
      taglineEn: 'Perforated cardboard pop-out replica with fuzzy edges and an invite code that hits Citi IT Error 500.',
      useZh: '书签 / 垫咖啡杯',
      useEn: 'Bookmark / Coffee coaster',
      fakeLineZh: 'INVITE CODE*',
      fakeLineEn: 'INVITE CODE*',
      glueZh: '虚线压痕手撕边',
      glueEn: 'Perforated Pop-Out',
      shredPts: [150, 240],
      keepPts: [90, 135],
      svg: {
        bg: ['#1A63B6', '#0A3572', '#2A84D6'],
        darkText: false,
        perforated: true,
        swoosh: 'citi',
        brand: 'citi',
        product: 'Custom Cash* · POP-OUT REPLICA',
        cornerTag: 'CARDBOARD',
        pan: '5424 1800 0000 0000',
        holder: 'A. CARDMEMBER',
        exp: '00/00',
        extraMeta: 'HTTP 500 INVITATION',
        network: 'VOID',
        stampTop: 'POP-OUT SPECIMEN · VOID',
        stampBot: '手撕虚线纸板假卡 · 非真实卡片',
      },
    },
    {
      id: 'dummy-amex-plat-mailer',
      issuer: 'AmEx',
      weight: 10,
      nameZh: 'AmEx 白金「C F FROST」软塑料样卡',
      nameEn: 'AmEx Platinum "C F FROST" Plastic Replica',
      taglineZh: '信封沉甸甸以为是金属白金，掏出来是 0.3mm 软塑料样卡——上面印着万年假名 C F FROST。',
      taglineEn: 'Expected heavy stainless steel Platinum; got a 0.3mm bendy plastic C F FROST mockup.',
      useZh: '装作自己也有百夫长白金（仅限远观）',
      useEn: 'Flex from 20 feet away (do not bend)',
      fakeLineZh: 'NO PRESET* (假)',
      fakeLineEn: 'NO PRESET* (FAKE)',
      glueZh: '白金信纸双面胶',
      glueEn: 'Mailer Tape ×2',
      shredPts: [180, 280],
      keepPts: [120, 170],
      svg: {
        bg: ['#CED5DF', '#8E98A8', '#E5EAF2'],
        darkText: true,
        amexFrame: true,
        brand: 'AMERICAN EXPRESS',
        product: 'PLATINUM* · SPECIAL MAIL REPLICA',
        cornerTag: 'NOT METAL!',
        pan: '3759 876543 21001',
        holder: 'C F FROST',
        exp: '00/00',
        extraMeta: '0.3MM BENDY PVC',
        network: 'AMEX*',
        stampTop: 'PLASTIC REPLICA · NOT METAL',
        stampBot: 'C F FROST 经典广告塑料样卡',
      },
    },
    {
      id: 'dummy-sync-store',
      issuer: 'Synchrony',
      weight: 8,
      nameZh: 'Synchrony 家具店预批假卡',
      nameEn: 'Synchrony Store Promo Plastic Dummy',
      taglineZh: '号称 24 个月 0% APR（晚还 1 天倒追全部 34.99% 利息），塑料片上粘着两坨橡皮胶。',
      taglineEn: '0% APR* for 24 mos (*34.99% deferred interest if 1 day late) with complimentary rubber cement.',
      useZh: '涂硅胶刮刀 / 手机贴膜刮气泡',
      useEn: 'Screen protector bubble squeegee',
      fakeLineZh: '0% APR* (34.99%)',
      fakeLineEn: '0% APR* (34.99%)',
      glueZh: '强力橡胶滴胶 ×2',
      glueEn: 'Rubber Cement ×2',
      shredPts: [150, 230],
      keepPts: [90, 130],
      svg: {
        bg: ['#164945', '#25756A', '#0E2E2C'],
        darkText: false,
        brand: 'synchrony',
        product: 'HOME PROMO · 0% APR* SPECIMEN',
        cornerTag: 'STORE JUNK',
        pan: '6019 1234 5678 0000',
        holder: 'VALUED SHOPPER',
        exp: '00/00',
        extraMeta: '*DEFERRED INTEREST TRAP',
        network: 'SAMPLE',
        stampTop: 'SPECIMEN · DO NOT SWIPE',
        stampBot: '商场广告假卡 · 勿入倒追利息坑',
      },
    },
    {
      id: 'dummy-barclays-inflight',
      issuer: 'Barclays',
      weight: 8,
      nameZh: 'Barclays 机舱传单塑料假卡',
      nameEn: 'Barclays In-Flight Brochure Dummy',
      taglineZh: '空乘满机舱推销时发的预批模型卡，落地填完表发现超 6/24 照样秒拒。',
      taglineEn: 'Handed out at 35,000 ft with a complimentary pen. Fine print: 6/24 still applies upon landing.',
      useZh: '飞机小桌板杯垫 / 行李牌衬板',
      useEn: 'Tray-table coaster / Luggage tag shim',
      fakeLineZh: 'IN-FLIGHT PROMO',
      fakeLineEn: 'IN-FLIGHT PROMO',
      glueZh: '传单折页点胶',
      glueEn: 'Brochure Glue Dot',
      shredPts: [160, 250],
      keepPts: [95, 145],
      svg: {
        bg: ['#8C1728', '#4A1D38', '#172A4D'],
        darkText: false,
        swoosh: 'plane',
        brand: 'BARCLAYS',
        product: 'AVIATOR · IN-FLIGHT SPECIMEN',
        cornerTag: 'SEAT 14B',
        pan: '5412 0000 6240 0000',
        holder: 'PASSENGER 14B',
        exp: '00/00',
        extraMeta: '6/24 STILL APPLIES',
        network: 'VOID',
        stampTop: 'BROCHURE DUMMY · VOID',
        stampBot: '机舱传单模型卡 · 不可刷卡',
      },
    },
  ];

  const CARDS = RAW_DUMMIES.map((d) => ({
    ...d,
    rep: 'N',
    af: 0,
    segment: 'personal',
    isCharge: false,
    isDummy: true,
    status: 'active',
    name: d.nameZh,
    img: buildDummySvg(d.svg),
    url: '#',
    currentOffer: d.fakeLineZh,
    athOffer: 'VOID',
    cats: ['junk'],
  }));

  const BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

  function pickWeightedList(list) {
    const total = list.reduce((s, x) => s + (x.weight || 1), 0);
    let r = Math.random() * total;
    for (const item of list) {
      r -= (item.weight || 1);
      if (r <= 0) return item;
    }
    return list[0];
  }

  function pick(preferredIssuer = null) {
    if (preferredIssuer) {
      const matched = CARDS.filter((c) =>
        c.issuer === preferredIssuer || (Array.isArray(c.matchIssuers) && c.matchIssuers.includes(preferredIssuer))
      );
      if (matched.length) return pickWeightedList(matched);
    }
    return pickWeightedList(CARDS);
  }

  function randRange([min, max]) {
    const step = 10;
    const count = Math.floor((max - min) / step) + 1;
    return min + Math.floor(Math.random() * Math.max(1, count)) * step;
  }

  /**
   * Decides whether an eligible N/R draw in Standard or Bank mail turns into
   * a hilarious Pre-Approved Plastic Dummy Card (NEVER touches SR/SSR/UR or
   * specialty/paid premium packs!).
   */
  function maybeRollDummy(card, envType, opts = {}) {
    if (!card || card.isDummy) return null;
    if (envType !== 'standard' && envType !== 'bank') return null;

    if (envType === 'standard') {
      // Only replace N-tier draws (~38% of standard) -> ~7.5% overall dummy chance
      if (card.rep !== 'N') return null;
      if (Math.random() >= 0.20) return null;
      const prefer = ['Capital One', 'Discover', 'Citi', 'AmEx', 'Synchrony', 'Barclays'].includes(card.issuer)
        ? card.issuer
        : null;
      return pick(prefer);
    }

    // Bank Pack (3 cards): at most 1 plastic dummy per bank pack, issuer-authentic!
    if (opts.hasDummyInPack) return null;
    const issuerRates = {
      'Capital One': { p: 0.30, allowR: true },
      Discover:      { p: 0.22, allowR: true },
      Synchrony:     { p: 0.22, allowR: true },
      Citi:          { p: 0.14, allowR: false },
      Barclays:      { p: 0.14, allowR: false },
      AmEx:          { p: 0.12, allowR: false },
    };
    const cfg = issuerRates[card.issuer];
    if (!cfg) return null;
    if (card.rep !== 'N' && !(cfg.allowR && card.rep === 'R')) return null;
    if (Math.random() >= cfg.p) return null;
    return pick(card.issuer);
  }

  function makeDummyOfferProps(dummyCard) {
    return {
      isDummy: true,
      shredPts: randRange(dummyCard.shredPts || [150, 250]),
      keepPts: randRange(dummyCard.keepPts || [90, 145]),
    };
  }

  function isEn() {
    return Boolean(window.USCCG_I18N && window.USCCG_I18N.getLang() === 'en');
  }

  window.USCCG_DUMMY = Object.freeze({
    CARDS,
    BY_ID,
    pick,
    maybeRollDummy,
    makeDummyOfferProps,
    getName: (d) => (isEn() ? d.nameEn : d.nameZh),
    getTagline: (d) => (isEn() ? d.taglineEn : d.taglineZh),
    getUse: (d) => (isEn() ? d.useEn : d.useZh),
    getGlue: (d) => (isEn() ? d.glueEn : d.glueZh),
    getFakeLine: (d) => (isEn() ? d.fakeLineEn : d.fakeLineZh),
  });
})();
