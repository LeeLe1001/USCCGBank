/**
 * USCCG Bank — Award Travel Concierge Lobby, Level-2 Branded Airline & Hotel Portals
 * Powered by vendored high-star OSS libraries:
 *   - Lucide Icons (crisp vector iconography)
 *   - Flatpickr (seasonal single-date & 2-month range calendar pickers)
 *   - Tom Select (searchable IATA/city comboboxes)
 *   - JsBarcode (real CODE128 scannable SVG barcodes on Boarding Passes & Hotel Vouchers)
 *   - Anime.js (spring physics, staggered card waves, odometer counters & ticket stamp slams)
 * Zero inline handlers (CSP strict) · Native <dialog> · Bilingual ZH/EN.
 */
(function () {
  'use strict';

  const T = window.USCCG_TRAVEL;
  const E = window.USCCG_REDEEM;
  if (!T || !E) return;

  let host = null;
  let activeWidgets = [];

  const ui = {
    tab: 'flights',   // Level-1 tabs: 'flights' | 'hotels' | 'collection' | 'vault'
    vaultSub: 'cash', // Vault sub-tab: 'cash' | 'transfer'
    portal: null,     // null (Level-1 Lobby) | { kind: 'airline', code } | { kind: 'hotel', chain }
    launchingPortal: false,
    // Airline Level-2 search form state (empty by default!)
    ptFrom: '',
    ptTo: '',
    ptQuery: '',
    ptDate: '2026-05-12',
    ptPax: 1,
    ptCabin: 'ALL',
    // Hotel Level-2 search form state (empty city by default!)
    htlCity: '',
    htlQuery: '',
    htlIn: '2026-05-12',
    htlOut: '2026-05-14',
    htlGuests: 2,
    htlRooms: 1,
    htlUsePts: true,
    // Manual Transfer & Cashout desk state (inside Vault tab)
    xferFrom: 'UR',
    xferTo: 'UA',
    xferAmt: 40000,
    cashCur: 'MR',
    cashAmt: 50000,
    // Collection & milestones filter
    colFilter: 'all',
    msFilter: 'all',
  };

  function L(zh, en) {
    return host?.isEn() ? en : zh;
  }

  function fmtNum(n) {
    return host ? host.fmt(Math.round(Number(n || 0))) : String(Math.round(Number(n || 0)));
  }

  function fmtK(n) {
    const v = Math.round(Number(n || 0));
    const abs = Math.abs(v);
    if (abs >= 1000000) return `${(v / 1000000).toFixed(2).replace(/\.?0+$/, '')}M`;
    if (abs >= 10000) return `${Math.round(v / 1000)}k`;
    if (abs >= 1000 && v % 500 === 0) return `${v / 1000}k`;
    return fmtNum(v);
  }

  function esc(s) {
    return host ? host.esc(s) : String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function ico(name, cls = '') {
    return `<i data-lucide="${esc(name)}" class="rd-ic ${cls}" aria-hidden="true"></i>`;
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      try {
        window.lucide.createIcons({ attrs: { 'stroke-width': 1.75 } });
      } catch (_) {}
    }
  }

  function cleanupWidgets() {
    for (const w of activeWidgets) {
      try {
        if (w && typeof w.destroy === 'function') w.destroy();
      } catch (_) {}
    }
    activeWidgets = [];
    // Clean any orphaned portal body popups (preserve Dex dark bank dropdown!)
    document.querySelectorAll('body > .ts-dropdown:not(.dex-bk-drop), body > .flatpickr-calendar').forEach((el) => el.remove());
  }

  const ASSET_V = '68';
  const TAB_ORDER = ['flights', 'hotels', 'collection', 'vault'];
  const ALLIANCE_LOGOS = {
    'Star Alliance': { logo: 'assets/alliances/star-alliance.svg', label: 'Star Alliance', cls: 'is-star' },
    oneworld: { logo: 'assets/alliances/oneworld.svg', label: 'oneworld', cls: 'is-ow' },
    SkyTeam: { logo: 'assets/alliances/skyteam.svg', label: 'SkyTeam', cls: 'is-sky' },
  };

  function progLabel(cur) {
    if (!cur) return '';
    return L(cur.nameZh || cur.short, cur.short || cur.nameEn);
  }

  function logoPill(logoPath, alt, cls = '') {
    if (logoPath) {
      return `<span class="rd-logo ${cls}"><img src="${esc(logoPath)}?v=${ASSET_V}" alt="${esc(alt)}" loading="lazy" decoding="async"></span>`;
    }
    return `<span class="rd-logo rd-logo-fb ${cls}">${esc(String(alt || '?').slice(0, 4))}</span>`;
  }

  function allianceBadge(allianceStr, cls = '') {
    const info = ALLIANCE_LOGOS[allianceStr];
    if (!info) {
      return `<span class="rd-ally-pill ${cls}">${esc(allianceStr || '')}</span>`;
    }
    return `<span class="rd-ally-pill ${cls} ${info.cls}"><span class="rd-ally-ico"><img src="${esc(info.logo)}?v=${ASSET_V}" alt="" loading="lazy" decoding="async"></span><span>${esc(info.label)}</span></span>`;
  }

  function cppClass(cpp) {
    if (cpp >= 5.0) return 'cpp-myth';
    if (cpp >= 2.5) return 'cpp-great';
    if (cpp >= 1.5) return 'cpp-good';
    return 'cpp-low';
  }

  function tierLabel(tierKey) {
    if (tierKey === 'saver') return L('淡季', 'Saver');
    if (tierKey === 'standard') return L('标准', 'Standard');
    return L('旺季', 'Peak');
  }

  function cabinLabel(c) {
    const map = {
      F: L('头等舱', 'First'),
      J: L('商务舱', 'Business'),
      W: L('豪经舱', 'Prem. Econ'),
      Y: L('经济舱', 'Economy'),
    };
    return map[c] || c;
  }

  function weekdayShort(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
    const zh = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const en = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return L(zh[d], en[d]);
  }

  function shortMd(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${Number(m[2])}/${Number(m[3])}` : iso;
  }

  function dateToIsoLocal(d) {
    const yy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  function defaultFutureDate(mem, daysAhead = 14) {
    const base = (mem?.simDate && /^\d{4}-\d{2}-\d{2}$/.test(mem.simDate)) ? mem.simDate : '2026-05-01';
    return E.addDaysIso(base, daysAhead);
  }

  function renderRealBarcode(svgId, codeStr) {
    const el = document.getElementById(svgId);
    if (!el) return;
    if (typeof window.JsBarcode === 'function') {
      try {
        window.JsBarcode(el, String(codeStr || 'USCCG-AWARD'), {
          format: 'CODE128',
          lineColor: '#0F172A',
          background: 'transparent',
          width: 1.45,
          height: 36,
          displayValue: false,
          margin: 0,
        });
        el.removeAttribute('width');
        el.removeAttribute('height');
        el.setAttribute('preserveAspectRatio', 'none');
        return;
      } catch (_) {}
    }
    // Crisp deterministic fallback if JsBarcode unavailable
    let rects = '';
    for (let x = 2, i = 0; x < 176; i++, x += (i % 3 === 0 ? 4.5 : 3.2)) {
      rects += `<rect x="${x.toFixed(1)}" y="0" width="${i % 2 === 0 ? 2.2 : 1.3}" height="34"/>`;
    }
    el.setAttribute('viewBox', '0 0 180 34');
    el.innerHTML = `<g fill="#0F172A">${rects}</g>`;
  }

  function motionOn() {
    if (document.documentElement.dataset.speed === 'none') return false;
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function applySiblingIndexFallback(container) {
    if (!container) return;
    if (typeof CSS === 'undefined' || !CSS.supports || !CSS.supports('animation-delay: calc(sibling-index() * 0.1s)')) {
      Array.from(container.children).forEach((child, idx) => {
        child.style.setProperty('--sibling-index', String(idx + 1));
      });
    }
  }

  function animateCounters(root) {
    if (!root || !motionOn() || typeof window.anime !== 'function') return;
    const nums = root.querySelectorAll('.pf-price b[data-count]');
    nums.forEach((el, idx) => {
      const target = Number(el.dataset.count || 0);
      if (!Number.isFinite(target) || target <= 0) return;
      const obj = { val: Math.round(target * 0.58) };
      window.anime({
        targets: obj,
        val: target,
        round: 1,
        duration: 420,
        delay: Math.min(idx * 45, 220),
        easing: 'easeOutExpo',
        update: () => { el.textContent = fmtNum(obj.val); },
      });
    });
  }

  function animateView(mode = 'lobby') {
    const root = document.getElementById('redeemContent');
    if (!root) return;
    if (mode === 'none' || !motionOn()) return;

    const A = window.anime;
    if (typeof A !== 'function') return;

    if (mode === 'lobby') {
      const cards = root.querySelectorAll('.rd-pcard, .rd-hpcard, .rd-col-card, .rd-wcard, .trophy-grid .tr, .rd-sec');
      applySiblingIndexFallback(root.querySelector('.rd-portal-grid, .rd-hportal-grid, .rd-col-grid'));
      if (cards.length) {
        A.remove(cards);
        A({
          targets: cards,
          translateY: [20, 0],
          scale: [0.97, 1],
          opacity: [0, 1],
          delay: A.stagger(32, { start: 15 }),
          easing: 'spring(1, 92, 14, 0)',
        });
      }
      return;
    }

    if (mode === 'portal') {
      const top = root.querySelector('.portal-top');
      const card = root.querySelector('.pt-search-card');
      const calDays = root.querySelectorAll('.pt-cal-day');
      const rows = root.querySelectorAll('.pf-row, .ph-card, .pt-empty');
      if (top) {
        A({ targets: top, opacity: [0, 1], translateY: [-10, 0], duration: 320, easing: 'easeOutCubic' });
      }
      if (card) {
        A({ targets: card, opacity: [0, 1], translateY: [24, 0], scale: [0.985, 1], delay: 40, easing: 'spring(1, 88, 13, 0)' });
      }
      if (calDays.length) {
        A({ targets: calDays, opacity: [0, 1], translateY: [10, 0], delay: A.stagger(24, { start: 70 }), duration: 320, easing: 'easeOutCubic' });
      }
      if (rows.length) {
        A({ targets: rows, opacity: [0, 1], translateY: [18, 0], delay: A.stagger(46, { start: 100 }), easing: 'spring(1, 90, 14, 0)' });
      }
      animateCounters(root);
      return;
    }

    if (mode === 'search') {
      const scan = root.querySelector('.pt-scan-bar');
      if (scan) {
        scan.classList.remove('is-scanning');
        void scan.offsetWidth;
        scan.classList.add('is-scanning');
      }
      const rows = root.querySelectorAll('.pf-row, .ph-card, .pt-empty');
      if (rows.length) {
        A.remove(rows);
        A({ targets: rows, opacity: [0, 1], translateY: [14, 0], delay: A.stagger(42, { start: 30 }), easing: 'spring(1, 94, 15, 0)' });
      }
      animateCounters(root);
    }
  }

  function animateCheckoutOpen(body) {
    if (!body || !motionOn() || typeof window.anime !== 'function') return;
    const A = window.anime;
    const els = body.querySelectorAll('.co-summary, .co-opt, .co-footer');
    if (els.length) {
      A({ targets: els, opacity: [0, 1], translateY: [12, 0], delay: A.stagger(34, { start: 30 }), easing: 'spring(1, 95, 14, 0)' });
    }
  }

  function animateVoucherReveal(body, justBooked) {
    if (!body || !motionOn() || typeof window.anime !== 'function') return;
    const A = window.anime;
    const card = body.querySelector('.vch-bp, .vch-hotel');
    if (card) {
      A({
        targets: card,
        opacity: [0, 1],
        translateY: [30, 0],
        scale: [0.94, 1],
        rotateX: [8, 0],
        easing: 'spring(1, 82, 13, 0)',
      });
    }
    const plane = body.querySelector('.vch-bp-line .rd-ic');
    if (plane) {
      A({
        targets: plane,
        translateX: [-46, 0],
        opacity: [0, 1],
        duration: 720,
        delay: 140,
        easing: 'easeOutCubic',
      });
    }
    const stamps = body.querySelectorAll('.vch-nr-seal, .vch-passport-stamp, .vch-htl-seal');
    if (stamps.length) {
      A({
        targets: stamps,
        scale: justBooked ? [2.1, 1] : [1.35, 1],
        rotate: justBooked ? [-14, -2] : [-5, 0],
        opacity: [0, 1],
        delay: justBooked ? 250 : 140,
        easing: 'spring(1, 110, 11, 0)',
      });
    }
    const bc = body.querySelector('.vch-barcode');
    if (bc) {
      A({
        targets: bc,
        opacity: [0, 1],
        scaleX: [0.2, 1],
        duration: 460,
        delay: 220,
        easing: 'easeOutExpo',
      });
    }
  }

  function clearVtNames() {
    document.querySelectorAll('[data-rd-vt-el]').forEach((el) => {
      el.style.viewTransitionName = '';
      el.removeAttribute('data-rd-vt-el');
    });
    delete document.documentElement.dataset.rdVt;
  }

  function tagVt(el, name) {
    if (!el || !name) return;
    el.style.viewTransitionName = name;
    el.dataset.rdVtEl = '1';
  }

  function runViewTransition({ type = '', prepareOld, update, prepareNew, onDone }) {
    if (!motionOn() || typeof document.startViewTransition !== 'function') {
      update();
      if (onDone) onDone(false);
      return;
    }
    clearVtNames();
    if (type) document.documentElement.dataset.rdVt = type;
    if (prepareOld) prepareOld();

    const doUpdate = () => {
      // Clear old element tags before new DOM takes the shared names
      document.querySelectorAll('[data-rd-vt-el]').forEach((el) => {
        el.style.viewTransitionName = '';
        el.removeAttribute('data-rd-vt-el');
      });
      update();
      if (prepareNew) prepareNew();
    };

    let vt = null;
    try {
      vt = type
        ? document.startViewTransition({ update: doUpdate, types: [type] })
        : document.startViewTransition(doUpdate);
    } catch (_) {
      try {
        vt = document.startViewTransition(doUpdate);
      } catch (_2) {
        clearVtNames();
        update();
        if (onDone) onDone(false);
        return;
      }
    }
    vt.finished.finally(() => {
      clearVtNames();
      if (onDone) onDone(true);
    });
  }

  function setTab(nextTab, opts = {}) {
    const mapped = nextTab === 'milestones' ? 'vault' : nextTab;
    const prevIdx = TAB_ORDER.indexOf(ui.tab);
    const nextIdx = TAB_ORDER.indexOf(mapped);
    const dir = (ui.portal || prevIdx === nextIdx) ? 'rd-fade' : (nextIdx > prevIdx ? 'rd-fwd' : 'rd-back');

    ui.tab = mapped;
    ui.portal = null;
    if (nextTab === 'milestones') ui.vaultSub = 'milestones';
    else if (opts.vaultSub) ui.vaultSub = opts.vaultSub;
    if (opts.xferFrom) { ui.xferFrom = opts.xferFrom; ui.vaultSub = 'transfer'; }
    if (opts.xferTo) ui.xferTo = opts.xferTo;
    if (opts.xferAmt != null) ui.xferAmt = opts.xferAmt;
    if (opts.htlCity) ui.htlCity = opts.htlCity;

    runViewTransition({
      type: dir,
      prepareOld: () => tagVt(document.getElementById('redeemContent'), 'rd-stage'),
      update: () => render('none'),
      prepareNew: () => tagVt(document.getElementById('redeemContent'), 'rd-stage'),
      onDone: (usedVt) => {
        if (!usedVt) animateView('lobby');
      },
    });
    const activeTabBtn = document.querySelector(`#redeemTabs [data-rtab="${ui.tab}"]`);
    if (activeTabBtn && typeof activeTabBtn.scrollIntoView === 'function') {
      activeTabBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function smoothCloseDialog(dlg, reason = 'cancel') {
    if (!dlg || !dlg.open) return;
    if (!motionOn()) {
      dlg.close(reason);
      return;
    }
    if (dlg.hasAttribute('data-closing')) return;
    dlg.setAttribute('data-closing', '');
    setTimeout(() => {
      dlg.removeAttribute('data-closing');
      if (dlg.open) dlg.close(reason);
    }, 220);
  }

  function dismissLaunchVeil() {
    const veil = document.querySelector('#redeemContent .pt-launch-veil');
    if (!veil) return;
    const done = () => {
      veil.classList.add('is-done');
      setTimeout(() => veil.remove(), 300);
    };
    if (motionOn()) setTimeout(done, 240);
    else veil.remove();
  }

  function openAirlinePortal(code, sourceEl = null) {
    const meta = (T.AIRLINE_PORTALS || []).find((p) => p.code === code);
    if (!meta) return;
    const mem = host.getMem();
    const cardEl = sourceEl?.closest?.('.rd-pcard') || document.querySelector(`.rd-pcard[data-open-airline="${code}"]`);
    ui.portal = { kind: 'airline', code };
    ui.launchingPortal = true;
    ui.ptFrom = '';
    ui.ptTo = '';
    ui.ptQuery = '';
    ui.ptDate = defaultFutureDate(mem, 14);
    ui.ptPax = 1;
    ui.ptCabin = 'ALL';

    runViewTransition({
      type: 'rd-portal-in',
      prepareOld: () => {
        if (cardEl) {
          tagVt(cardEl, 'rd-portal-shell');
          tagVt(cardEl.querySelector('.rd-logo'), 'rd-portal-logo');
        }
      },
      update: () => {
        render('none');
        window.scrollTo({ top: 0, behavior: 'instant' });
      },
      prepareNew: () => {
        const root = document.getElementById('redeemContent');
        tagVt(root?.querySelector('.portal-shell'), 'rd-portal-shell');
        tagVt(root?.querySelector('.portal-brand-l .rd-logo'), 'rd-portal-logo');
      },
      onDone: (usedVt) => {
        ui.launchingPortal = false;
        dismissLaunchVeil();
        const root = document.getElementById('redeemContent');
        if (!usedVt) animateView('portal');
        else animateCounters(root);
        const h2 = root?.querySelector('.portal-brand-l h2');
        if (h2) { h2.setAttribute('tabindex', '-1'); h2.focus({ preventScroll: true }); }
      },
    });
  }

  function openHotelPortal(chain, sourceEl = null) {
    const meta = (T.HOTEL_PORTALS || []).find((p) => p.chain === chain);
    if (!meta) return;
    const mem = host.getMem();
    const cardEl = sourceEl?.closest?.('.rd-hpcard') || document.querySelector(`.rd-hpcard[data-open-hotel="${chain}"]`);
    ui.portal = { kind: 'hotel', chain };
    ui.launchingPortal = true;
    ui.htlCity = '';
    ui.htlQuery = '';
    const checkIn = defaultFutureDate(mem, 14);
    ui.htlIn = checkIn;
    ui.htlOut = E.addDaysIso(checkIn, chain === 'HILTON' || chain === 'MARRIOTT' ? 5 : 2);
    ui.htlGuests = 2;
    ui.htlRooms = 1;
    ui.htlUsePts = true;

    runViewTransition({
      type: 'rd-portal-in',
      prepareOld: () => {
        if (cardEl) {
          tagVt(cardEl, 'rd-portal-shell');
          tagVt(cardEl.querySelector('.rd-logo'), 'rd-portal-logo');
          tagVt(cardEl.querySelector('.rd-hpcard-bg'), 'rd-portal-hero');
        }
      },
      update: () => {
        render('none');
        window.scrollTo({ top: 0, behavior: 'instant' });
      },
      prepareNew: () => {
        const root = document.getElementById('redeemContent');
        tagVt(root?.querySelector('.portal-shell'), 'rd-portal-shell');
        tagVt(root?.querySelector('.portal-brand-l .rd-logo'), 'rd-portal-logo');
        tagVt(root?.querySelector('.pt-hero-bg'), 'rd-portal-hero');
      },
      onDone: (usedVt) => {
        ui.launchingPortal = false;
        dismissLaunchVeil();
        const root = document.getElementById('redeemContent');
        if (!usedVt) animateView('portal');
        else animateCounters(root);
        const h2 = root?.querySelector('.portal-brand-l h2');
        if (h2) { h2.setAttribute('tabindex', '-1'); h2.focus({ preventScroll: true }); }
      },
    });
  }

  function closePortal() {
    const closing = ui.portal ? { ...ui.portal } : null;
    ui.portal = null;

    runViewTransition({
      type: 'rd-portal-out',
      prepareOld: () => {
        const root = document.getElementById('redeemContent');
        tagVt(root?.querySelector('.portal-shell'), 'rd-portal-shell');
        tagVt(root?.querySelector('.portal-brand-l .rd-logo'), 'rd-portal-logo');
        tagVt(root?.querySelector('.pt-hero-bg'), 'rd-portal-hero');
      },
      update: () => render('none'),
      prepareNew: () => {
        if (!closing) return;
        const sel = closing.kind === 'airline'
          ? `.rd-pcard[data-open-airline="${closing.code}"]`
          : `.rd-hpcard[data-open-hotel="${closing.chain}"]`;
        const card = document.querySelector(sel);
        if (card) {
          tagVt(card, 'rd-portal-shell');
          tagVt(card.querySelector('.rd-logo'), 'rd-portal-logo');
          if (closing.kind === 'hotel') tagVt(card.querySelector('.rd-hpcard-bg'), 'rd-portal-hero');
        }
      },
      onDone: (usedVt) => {
        if (!usedVt) animateView('lobby');
      },
    });
  }

  function resetDialogClasses(dlg) {
    if (!dlg) return;
    dlg.classList.remove('is-voucher-sheet', 'is-checkout-sheet', 'is-confirm-sheet');
    dlg.style.removeProperty('--co-cta');
    dlg.style.removeProperty('--co-acc');
  }

  // =========================================================================
  // MODAL 1: POLISHED CONFIRMATION DIALOG (Transfer, Cash Out, Resale)
  // =========================================================================
  function showConfirmModal({ eyebrow, title, warnText, summaryRows, confirmLabel, danger = false, onConfirm }) {
    const dlg = document.getElementById('redeemConfirmDialog');
    const body = document.getElementById('redeemConfirmBody');
    if (!dlg || !body) {
      onConfirm();
      return;
    }
    resetDialogClasses(dlg);
    dlg.classList.add('is-confirm-sheet');

    body.innerHTML = `
      <div class="rd-cfm">
        <div class="rd-cfm-head">
          <p class="eyebrow">${esc(eyebrow)}</p>
          <h2 id="rdCfmTitle">${esc(title)}</h2>
        </div>
        <div class="rd-cfm-warn ${danger ? 'bad' : ''}">
          ${ico(danger ? 'alert-triangle' : 'info', 'sm')}
          <span>${esc(warnText)}</span>
        </div>
        <div class="rd-cfm-rows">
          ${summaryRows.map(([k, v, cls]) => `<div class="rd-cfm-row"><span>${esc(k)}</span><b class="${cls || ''}">${esc(v)}</b></div>`).join('')}
        </div>
        <div class="rd-cfm-actions">
          <button type="button" class="btn-line" data-rd-cancel autofocus>${esc(L('取消', 'Cancel'))}</button>
          <button type="button" class="${danger ? 'btn-danger' : 'btn-gold'}" data-rd-ok>${esc(confirmLabel)}</button>
        </div>
      </div>`;

    refreshIcons();
    body.querySelector('[data-rd-cancel]')?.addEventListener('click', () => smoothCloseDialog(dlg, 'cancel'));
    body.querySelector('[data-rd-ok]')?.addEventListener('click', () => {
      smoothCloseDialog(dlg, 'ok');
      onConfirm();
    });
    if (!dlg.open) dlg.showModal();
  }

  // =========================================================================
  // MODAL 2: MINIMALIST LIGHT CHECKOUT SHEET
  // =========================================================================
  function openInstantCheckout({
    kind, targetCur, neededAmt, title, subtitle, brandCta = '#0F172A', brandLogo = '', brandShort = '',
    heroImg = '', costPrimary = '', costSub = '', retailStr = '', cpp = 0, seasonTxt = '',
    fnOption = null, onCommit,
  }) {
    const dlg = document.getElementById('redeemConfirmDialog');
    const body = document.getElementById('redeemConfirmBody');
    if (!dlg || !body) return;

    const mem = host.getMem();
    const simYm = String(mem.simDate || '2026-05').slice(0, 7);
    const isSb = host.isSandbox();
    const pay = E.getInstantPayOptions(mem, targetCur, neededAmt, simYm, isSb);
    const tCur = T.CURRENCIES[targetCur];
    const tLabel = progLabel(tCur);

    const choices = [];
    if (fnOption && fnOption.eligible) {
      const fnCur = T.CURRENCIES[fnOption.fnTier];
      choices.push({
        id: 'use_fn',
        useFn: true,
        canAfford: isSb || fnOption.fnBal >= 1,
        unlocked: true,
        logo: fnCur?.logo || tCur?.logo || '',
        short: fnCur?.short || 'FN',
        titleZh: `使用 1 张${fnCur?.nameZh || '免房券'}`,
        titleEn: `Use 1 ${fnCur?.short || 'Free Night'}`,
        metaZh: `持有 ${fnOption.fnBal} 张`,
        metaEn: `${fnOption.fnBal} available`,
        deltaStr: '1 FN',
        statusKind: (isSb || fnOption.fnBal >= 1) ? 'ok' : 'bad',
        statusTxt: (isSb || fnOption.fnBal >= 1) ? L('可用', 'Ready') : L('未持有', 'None'),
        plan: null,
      });
    }
    if (pay.directEnough) {
      choices.push({
        id: 'direct',
        useFn: false,
        canAfford: true,
        unlocked: true,
        logo: tCur?.logo || '',
        short: tCur?.short || targetCur,
        titleZh: `${tLabel}余额支付`,
        titleEn: `${tCur.short} Balance`,
        metaZh: `余 ${fmtNum(pay.directBal)}`,
        metaEn: `Bal ${fmtNum(pay.directBal)}`,
        deltaStr: `-${fmtNum(neededAmt)}`,
        statusKind: 'ok',
        statusTxt: L('可用', 'Ready'),
        plan: null,
      });
    } else {
      for (const opt of pay.singleOptions) {
        const fc = T.CURRENCIES[opt.fromCur];
        const fLabel = progLabel(fc);
        const useDirectStr = pay.directBal > 0 ? `${fmtK(pay.directBal)} + ` : '';
        const promoTag = opt.promo ? ` +${opt.promo.pct}%` : '';
        const deficit = Math.max(0, opt.needFromAmt - opt.srcBal);
        choices.push({
          id: opt.id,
          useFn: false,
          canAfford: opt.canAfford,
          unlocked: opt.unlocked,
          logo: fc?.logo || '',
          short: fc?.short || opt.fromCur,
          titleZh: `${fLabel} · ${opt.ratioLabel}${promoTag}`,
          titleEn: `${fc.short} · ${opt.ratioLabel}${promoTag}`,
          metaZh: !opt.unlocked
            ? (opt.gate.lockZh || '需持转点年费卡')
            : (opt.canAfford
              ? `${useDirectStr}${fmtK(opt.needFromAmt)} → +${fmtK(opt.willReceive)}`
              : `余 ${fmtNum(opt.srcBal)} · 差 ${fmtK(deficit)}`),
          metaEn: !opt.unlocked
            ? (opt.gate.lockEn || 'Transfer card required')
            : (opt.canAfford
              ? `${useDirectStr}${fmtK(opt.needFromAmt)} → +${fmtK(opt.willReceive)}`
              : `Bal ${fmtNum(opt.srcBal)} · Short ${fmtK(deficit)}`),
          deltaStr: `-${fmtK(opt.needFromAmt)}`,
          statusKind: !opt.unlocked ? 'lock' : (opt.canAfford ? 'ok' : 'bad'),
          statusTxt: !opt.unlocked ? L('未解锁', 'Locked') : (opt.canAfford ? L('直兑', 'Instant') : L('不足', 'Short')),
          plan: opt,
        });
      }
      if (pay.comboOption) {
        const partsStr = pay.comboOption.transfers.map((s) => `${fmtK(s.amount)} ${progLabel(T.CURRENCIES[s.from])}`).join(' + ');
        choices.push({
          id: 'combo_auto',
          useFn: false,
          canAfford: true,
          unlocked: true,
          logo: '',
          short: 'MIX',
          titleZh: '多行组合兑换',
          titleEn: 'Multi-Bank Convert',
          metaZh: partsStr,
          metaEn: partsStr,
          deltaStr: `+${fmtK(pay.comboOption.willReceive)}`,
          statusKind: 'ok',
          statusTxt: L('组合', 'Combo'),
          plan: pay.comboOption,
        });
      }
    }

    let selectedId = (fnOption?.preferFn && choices.find((c) => c.id === 'use_fn' && c.canAfford)?.id)
      || choices.find((c) => c.canAfford)?.id
      || choices[0]?.id
      || '';

    resetDialogClasses(dlg);
    dlg.classList.add('is-checkout-sheet');
    dlg.style.setProperty('--co-cta', brandCta);

    let firstOpen = true;
    const renderBody = () => {
      const sel = choices.find((c) => c.id === selectedId) || null;
      const canConfirm = Boolean(sel && sel.canAfford);

      body.innerHTML = `
        <div class="co-shell">
          <div class="co-header">
            <div class="co-brand-line">
              ${brandLogo ? logoPill(brandLogo, brandShort, 'xs') : ''}
              ${seasonTxt ? `<span class="co-season-chip">${esc(seasonTxt)}</span>` : ''}
              <span class="co-nr-chip">${esc(L('不可退改', 'Non-Refundable'))}</span>
            </div>
            <h2 id="rdCfmTitle" class="co-title">${esc(title)}</h2>
            <p class="co-sub">${esc(subtitle)}</p>
          </div>

          <div class="co-summary">
            ${heroImg ? `<img class="co-thumb" src="${esc(heroImg)}" alt="">` : ''}
            <div class="co-metrics">
              <div class="co-m">
                <small>${esc(kind === 'flight' ? L('里程', 'MILES') : L('积分', 'POINTS'))}</small>
                <b class="primary">${esc(costPrimary)}</b>
                ${costSub ? `<span>${esc(costSub)}</span>` : ''}
              </div>
              <div class="co-m">
                <small>${esc(L('门市价', 'RETAIL'))}</small>
                <b>${esc(retailStr)}</b>
              </div>
              <div class="co-m">
                <small>CPP</small>
                <b class="co-cpp ${cppClass(cpp)}">${cpp > 0 ? `${cpp.toFixed(2)}¢` : 'FN'}</b>
              </div>
            </div>
          </div>

          <div class="co-section">
            <div class="co-sec-head">
              <span>${ico('wallet', 'xs')} ${esc(L('支付方式', 'Payment'))}</span>
              <small>${esc(L(`余 ${fmtNum(pay.directBal)}`, `Bal ${fmtNum(pay.directBal)}`))}</small>
            </div>
            ${choices.length ? `
              <div class="co-options">
                ${choices.map((c) => {
                  const active = c.id === selectedId && c.canAfford;
                  return `
                    <button type="button" class="co-opt ${active ? 'active' : ''} ${!c.canAfford ? 'is-disabled' : ''}" data-co-pick="${esc(c.id)}" ${!c.canAfford ? 'disabled' : ''}>
                      <span class="co-radio ${active ? 'on' : ''}" aria-hidden="true"></span>
                      ${logoPill(c.logo, c.short, 'xs co-opt-logo')}
                      <div class="co-opt-body">
                        <div class="co-opt-top">
                          <b>${esc(L(c.titleZh, c.titleEn))}</b>
                          <span class="co-st st-${c.statusKind}">${c.statusKind === 'lock' ? ico('lock', 'xxs') : ''}${esc(c.statusTxt)}</span>
                        </div>
                        <small class="st-${c.statusKind}">${esc(L(c.metaZh, c.metaEn))}</small>
                      </div>
                      <span class="co-delta">${esc(c.deltaStr)}</span>
                    </button>`;
                }).join('')}
              </div>
            ` : `
              <div class="co-empty-pay">
                ${ico('info', 'sm')}
                <span>${esc(L(`暂无可转入${tLabel}的银行点数`, `No transfer partners for ${tCur.short}`))}</span>
              </div>`}
          </div>

          <div class="co-footer">
            <button type="button" class="co-btn-cancel" data-rd-cancel>${esc(L('取消', 'Cancel'))}</button>
            <button type="button" class="co-btn-confirm" data-co-confirm ${!canConfirm ? 'disabled' : ''}>
              ${esc(kind === 'flight' ? L('确认出票', 'Issue Ticket') : L('确认预订', 'Confirm Stay'))}
              ${ico('arrow-right', 'sm')}
            </button>
          </div>
        </div>`;

      refreshIcons();
      if (firstOpen) {
        firstOpen = false;
        animateCheckoutOpen(body);
      }
      body.querySelectorAll('[data-co-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedId = btn.dataset.coPick;
          renderBody();
          const picked = body.querySelector(`[data-co-pick="${selectedId}"]`);
          if (picked && motionOn() && typeof window.anime === 'function') {
            window.anime({ targets: picked, scale: [0.98, 1], duration: 220, easing: 'spring(1, 120, 14, 0)' });
          }
        });
      });
      body.querySelector('[data-rd-cancel]')?.addEventListener('click', () => {
        smoothCloseDialog(dlg, 'cancel');
      });
      body.querySelector('[data-co-confirm]')?.addEventListener('click', (ev) => {
        if (!sel || !sel.canAfford) return;
        const btn = ev.currentTarget;
        if (btn.dataset.issuing) return;
        btn.dataset.issuing = '1';
        btn.disabled = true;
        btn.classList.add('is-issuing');
        btn.innerHTML = `${ico('loader-2', 'sm is-spin')} ${esc(kind === 'flight' ? L('出票中…', 'Issuing…') : L('确认中…', 'Confirming…'))}`;
        refreshIcons();

        const finish = () => {
          const result = onCommit(sel);
          if (result && result.ok && result.collectible) {
            openVoucherModal(result.collectible, { justBooked: true, instantTransfers: result.instantTransfers || [] });
          } else {
            smoothCloseDialog(dlg, 'fail');
          }
        };
        if (motionOn()) setTimeout(finish, 260);
        else finish();
      });
    };

    renderBody();
    if (!dlg.open) dlg.showModal();
  }

  // =========================================================================
  // MODAL 3: MINIMALIST SINGLE-LANGUAGE BOARDING PASS & HOTEL VOUCHER
  // =========================================================================
  function openVoucherModal(col, { justBooked = false, instantTransfers = [] } = {}) {
    const dlg = document.getElementById('redeemConfirmDialog');
    const body = document.getElementById('redeemConfirmBody');
    if (!dlg || !body || !col) return;

    resetDialogClasses(dlg);
    dlg.classList.add('is-voucher-sheet');
    const resale = E.calcCollectibleResalePts(col);
    const xferNote = instantTransfers.length
      ? L(`自动转点 ${instantTransfers.map((x) => `${fmtK(x.fromAmt)} ${progLabel(T.CURRENCIES[x.from])} → ${fmtK(x.totalOut)} ${progLabel(T.CURRENCIES[x.to])}`).join(' · ')}`,
          `Converted ${instantTransfers.map((x) => `${fmtK(x.fromAmt)} ${T.CURRENCIES[x.from]?.short} → ${fmtK(x.totalOut)} ${T.CURRENCIES[x.to]?.short}`).join(' · ')}`)
      : '';

    const bcId = `vchBc_${Date.now().toString(36)}`;
    let barcodeData = col.id;

    if (col.type === 'flight') {
      const pMeta = (T.AIRLINE_PORTALS || []).find((p) => p.code === col.operating)
        || (T.AIRLINE_PORTALS || []).find((p) => p.code === col.program)
        || { bg: '#0E2447', bg2: '#08152C', accent: '#D9B86E' };
      const prog = T.CURRENCIES[col.program];
      const op = T.CARRIERS[col.operating];
      const orig = E.findOrigin(col.from);
      const dest = E.findDestination(col.to);
      const pnr = col.pnr || 'US8K2P';
      const seats = col.seats || (col.cabin === 'F' ? '1A' : '3A');
      const gate = col.gate || 'G12';
      const depDate = col.departDate || col.bookedDate || '2026-05-15';
      const depTime = col.depTime || '11:40';
      const arrTime = col.arrTime || '15:55+1';
      const pax = col.passengers || 1;
      const etk = col.eTicketNo || '016-2394810294';
      barcodeData = `${pnr}-${col.from}${col.to}-${col.flightNo.replace(/\s+/g, '')}`;

      body.innerHTML = `
        <div class="vch-wrap">
          ${justBooked ? `<div class="vch-celeb">${ico('sparkles', 'xs')} ${esc(L('出票成功', 'Ticket Issued'))}</div>` : ''}
          ${xferNote ? `<div class="vch-xfer-note">${ico('arrow-left-right', 'xs')} ${esc(xferNote)}</div>` : ''}

          <div class="vch-bp ${justBooked ? 'is-fresh' : ''}" style="--bp-bg:${pMeta.bg};--bp-bg2:${pMeta.bg2};--bp-acc:${pMeta.accent}">
            <span class="vch-foil" aria-hidden="true"></span>
            <div class="vch-bp-top">
              <div class="vch-bp-brand">
                ${logoPill(col.logo, col.program, 'sm')}
                ${col.isPartner && col.opLogo ? `<span class="vch-bp-x">×</span>${logoPill(col.opLogo, col.operating, 'sm')}` : ''}
                <div class="vch-bp-titles">
                  <b>${esc(op ? L(op.nameZh, op.nameEn) : col.operating)}</b>
                  <span>${esc(`${cabinLabel(col.cabin)} · ${progLabel(prog)}`)}</span>
                </div>
              </div>
              <div class="vch-bp-pnr">
                <small>${esc(L('预订号', 'PNR'))}</small>
                <b>${esc(pnr)}</b>
              </div>
            </div>

            <div class="vch-bp-body">
              <div class="vch-bp-main">
                <div class="vch-bp-route">
                  <div class="vch-bp-port">
                    <b>${esc(col.from)}</b>
                    <span>${esc(orig ? L(orig.zh, orig.en) : col.from)}</span>
                    <em>${esc(depTime)}</em>
                  </div>
                  <div class="vch-bp-mid">
                    <span>${esc(col.flightNo)}</span>
                    <div class="vch-bp-line"><i></i>${ico('plane', 'sm')}<i></i></div>
                    <small>${esc(col.aircraft || '')}</small>
                  </div>
                  <div class="vch-bp-port right">
                    <b>${esc(col.to)}</b>
                    <span>${esc(dest ? L(dest.zh, dest.en) : col.to)}</span>
                    <em>${esc(arrTime)}</em>
                  </div>
                </div>

                <div class="vch-bp-grid">
                  <div><small>${esc(L('日期', 'DATE'))}</small><b>${esc(depDate)}</b></div>
                  <div><small>${esc(L('乘客', 'PAX'))}</small><b>${esc(L(`${pax} 人`, `${pax}`))}</b></div>
                  <div><small>${esc(L('座位', 'SEAT'))}</small><b class="acc">${esc(seats)}</b></div>
                  <div><small>${esc(L('登机口', 'GATE'))}</small><b>${esc(gate)}</b></div>
                </div>

                <div class="vch-bp-fare">
                  <span class="vch-bp-fare-l"><b>${fmtNum(col.ptsSpent)}</b> ${esc(progLabel(prog))} + $${fmtNum(col.yq)}</span>
                  <span class="vch-bp-fare-r">
                    <span>$${fmtNum(col.retailUsd)}</span>
                    <b class="vch-cpp-inline ${cppClass(col.cpp)}">${Number(col.cpp || 0).toFixed(2)}¢</b>
                    <span class="vch-tier-pill">${esc(tierLabel(col.tierKey))}</span>
                  </span>
                </div>
              </div>

              <div class="vch-bp-stub">
                <div class="vch-stub-head">
                  <b>${esc(col.from)} → ${esc(col.to)}</b>
                </div>
                <div class="vch-stub-kv">
                  <div><small>${esc(L('航班', 'FLIGHT'))}</small><b>${esc(col.flightNo)}</b></div>
                  <div><small>${esc(L('座位', 'SEAT'))}</small><b>${esc(seats)}</b></div>
                </div>
                <div class="vch-stub-bc">
                  <svg id="${bcId}" class="vch-barcode" aria-hidden="true"></svg>
                  <span>${esc(etk)}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="vch-actions">
            <button type="button" class="btn-gold" data-vch-close>${ico('check', 'sm')} ${esc(L('收入藏品库', 'Save'))}</button>
            <button type="button" class="btn-line vch-resell" data-vch-sell="${esc(col.id)}">${ico('banknote', 'sm')} ${esc(L(`变现 +◆${fmtNum(resale.gamePts)}`, `Resell +◆${fmtNum(resale.gamePts)}`))}</button>
          </div>
        </div>`;
    } else {
      const hMeta = (T.HOTEL_PORTALS || []).find((p) => p.chain === col.program) || { bg: '#1A1C20', accent: '#9A7B52' };
      const chain = T.CURRENCIES[col.program];
      const cityObj = T.HOTEL_CITIES.find((c) => c.id === col.city);
      const cfm = col.confirmNo || `${String(col.program || 'HTL').slice(0, 3)}-829410`;
      const cIn = col.checkIn || col.bookedDate || '2026-05-15';
      const cOut = col.checkOut || E.addDaysIso(cIn, col.nights || 1);
      const guests = col.guests || 2;
      const rooms = col.rooms || 1;
      const roomName = L(col.roomZh || '豪华景观大床房', col.roomEn || 'King Deluxe Room');
      barcodeData = `${cfm}-${col.city.toUpperCase()}`;

      body.innerHTML = `
        <div class="vch-wrap">
          ${justBooked ? `<div class="vch-celeb">${ico('sparkles', 'xs')} ${esc(L('预订成功', 'Reservation Confirmed'))}</div>` : ''}
          ${xferNote ? `<div class="vch-xfer-note">${ico('arrow-left-right', 'xs')} ${esc(xferNote)}</div>` : ''}

          <div class="vch-hotel ${justBooked ? 'is-fresh' : ''}" style="--vh-bg:${hMeta.bg};--vh-acc:${hMeta.accent}">
            <span class="vch-foil" aria-hidden="true"></span>
            <div class="vch-htl-hero">
              <img src="${esc(col.img)}" alt="${esc(L(col.titleZh, col.titleEn))}">
              <div class="vch-htl-scrim"></div>
              <div class="vch-htl-top">
                ${logoPill(col.logo, col.program, 'sm')}
                <span class="vch-htl-seal">${esc(L('已确认', 'CONFIRMED'))}</span>
              </div>
              <div class="vch-htl-title">
                <span class="vch-htl-cat">${esc(col.cat || chain?.short || '')} · ${esc(L(cityObj?.zh || col.city, cityObj?.en || col.city))}</span>
                <h3>${esc(L(col.titleZh, col.titleEn))}</h3>
              </div>
            </div>

            <div class="vch-htl-body">
              <div class="vch-htl-cfm-bar">
                <div><small>${esc(L('确认号', 'CONFIRMATION'))}</small><b>${esc(cfm)}</b></div>
                <span class="vch-passport-stamp">${ico('award', 'xs')} ${esc(L(`${cityObj?.zh || col.city}邮票`, `${cityObj?.en || col.city} Stamp`))}</span>
              </div>

              <div class="vch-htl-dates">
                <div><small>${esc(L('入住', 'CHECK-IN'))}</small><b>${esc(cIn)}</b><span>15:00</span></div>
                <div class="vch-htl-nights"><b>${col.nights}</b><small>${esc(L('晚', 'NIGHTS'))}</small>${col.bonusNight ? `<em>${esc(L('含免房夜', 'Free Night'))}</em>` : ''}</div>
                <div class="right"><small>${esc(L('退房', 'CHECK-OUT'))}</small><b>${esc(cOut)}</b><span>12:00</span></div>
              </div>

              <div class="vch-htl-grid">
                <div><small>${esc(L('房型', 'ROOM'))}</small><b>${esc(roomName)}</b></div>
                <div><small>${esc(L('住客', 'GUESTS'))}</small><b>${esc(L(`${guests} 人 · ${rooms} 间`, `${guests} Guests · ${rooms} Rm`))}</b></div>
                <div><small>${esc(L('消耗', 'COST'))}</small><b>${col.fnUsed ? esc(L('1 张免房券', '1 Free Night')) : `${fmtNum(col.ptsSpent)} ${esc(progLabel(chain))}`}</b></div>
                <div><small>${esc(L('价值', 'VALUE'))}</small><b class="vch-cpp-inline ${col.fnUsed ? 'cpp-myth' : cppClass(col.cpp)}">$${fmtNum(col.retailUsd)}${col.fnUsed ? ' · FN' : ` · ${Number(col.cpp || 0).toFixed(2)}¢`}</b></div>
              </div>

              <div class="vch-htl-foot">
                <div class="vch-htl-bc"><svg id="${bcId}" class="vch-barcode" aria-hidden="true"></svg></div>
                <div class="vch-htl-meta">
                  <span>${esc(tierLabel(col.tierKey))}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="vch-actions">
            <button type="button" class="btn-gold" data-vch-close>${ico('check', 'sm')} ${esc(L('收入藏品库', 'Save'))}</button>
            <button type="button" class="btn-line vch-resell" data-vch-sell="${esc(col.id)}">${ico('banknote', 'sm')} ${esc(L(`变现 +◆${fmtNum(resale.gamePts)}`, `Resell +◆${fmtNum(resale.gamePts)}`))}</button>
          </div>
        </div>`;
    }

    refreshIcons();
    renderRealBarcode(bcId, barcodeData);

    body.querySelector('[data-vch-close]')?.addEventListener('click', () => {
      smoothCloseDialog(dlg, 'ok');
    });
    body.querySelector('[data-vch-sell]')?.addEventListener('click', () => {
      const id = body.querySelector('[data-vch-sell]').dataset.vchSell;
      promptSellCollectible(id);
    });
    if (!dlg.open) dlg.showModal();
    animateVoucherReveal(body, justBooked);
  }

  function promptSellCollectible(colId) {
    const mem = host.getMem();
    const simYm = String(mem.simDate || '2026-05').slice(0, 7);
    const isSb = host.isSandbox();
    const tr = E.ensureTravel(mem);
    const col = tr.collectibles.find((x) => x.id === colId);
    if (!col) return;
    const est = E.calcCollectibleResalePts(col);
    showConfirmModal({
      eyebrow: L('凭证变现', 'RESALE'),
      title: L('确认低价变现藏品？', 'Resell Collectible?'),
      warnText: L('二手变现按较低折价计算，并计入本月 ◆1,000 上限。卖出后凭证移出藏品库，城市邮票保留。', 'Resale pays a low floor value and uses your ◆1,000/mo cap. Voucher is removed while city stamps remain.'),
      summaryRows: [
        [L('凭证', 'Voucher'), L(col.titleZh, col.titleEn), ''],
        [L('门市价', 'Retail'), `$${fmtNum(col.retailUsd)}`, ''],
        [L('变现到账', 'Payout'), `+◆${fmtNum(est.gamePts)}`, 'gold'],
      ],
      confirmLabel: L(`确认卖出 +◆${fmtNum(est.gamePts)}`, `Resell +◆${fmtNum(est.gamePts)}`),
      danger: true,
      onConfirm: () => {
        const res = E.sellCollectible(mem, col.id, simYm, isSb);
        if (!res.ok) {
          host.toast(L('本月变现额度 ◆1,000 已满，请下月再试', 'Monthly ◆1,000 cash-out cap reached'));
          return;
        }
        host.addPoints(res.gamePts);
        host.addLog('market', `Sold Collectible: ${col.titleEn} (+◆${fmtNum(res.gamePts)})`, { dPts: res.gamePts });
        host.save();
        host.renderTop();
        host.toast(L(`凭证已低价变现，到账 +◆${fmtNum(res.gamePts)}`, `Voucher resold for +◆${fmtNum(res.gamePts)}`));
        render();
        renderHomeStrip();
      },
    });
  }

  // =========================================================================
  // LEVEL-1 SLIM CONCIERGE BALANCE BAR
  // =========================================================================
  function renderSlimBar(mem) {
    const tr = E.ensureTravel(mem);
    const avgCpp = E.getOverallAvgCpp(mem);
    const totalCities = T.HOTEL_CITIES.length - 1;
    const isAdmin = host.isAdmin ? host.isAdmin() : host.isSandbox();

    const bankItems = E.BANK_CUR_IDS.map((k) => {
      const bal = Math.round(Number(tr.wallet[k] || 0));
      return `<span class="rd-tk-item ${bal < 0 ? 'neg' : ''}">${esc(T.CURRENCIES[k].short)} <b>${fmtK(bal)}</b></span>`;
    }).join('');

    return `
      <div class="rd-slim-bar">
        <div class="rd-tk-banks">${bankItems}</div>
        <div class="rd-tk-stats">
          <span>${esc(L('实测均价', 'Avg CPP'))} <b class="${cppClass(avgCpp)}">${avgCpp > 0 ? `${avgCpp.toFixed(2)}¢` : '—'}</b></span>
          <span>${ico('globe', 'xs')} <b>${tr.citiesUnlocked.length}/${totalCities}</b></span>
          <span>${ico('ticket', 'xs')} <b>${tr.collectibles.length}</b></span>
          ${isAdmin ? `<button type="button" class="rd-sb-chip" data-rd-sb-seed>${ico('sparkles', 'xs')} +500k ${esc(L('测试点', 'Seed'))}</button>` : ''}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // LEVEL-1 TAB 1: AIRLINE PORTALS DIRECTORY
  // =========================================================================
  function renderAirlineDirectory(mem) {
    const simYm = String(mem.simDate || '2026-05').slice(0, 7);
    const isSb = host.isSandbox();
    const featured = (T.AIRLINE_PORTALS || []).filter((p) => p.featured);
    const secondary = (T.AIRLINE_PORTALS || []).filter((p) => !p.featured);

    return `
      <div class="rd-portal-grid">
        ${featured.map((p) => {
          const cur = T.CURRENCIES[p.code];
          const bp = E.getMaxBuyingPower(mem, p.code, simYm, isSb);
          const flown = E.ensureTravel(mem).airlinesUnlocked.includes(p.code);
          return `
            <button type="button" class="rd-pcard" data-open-airline="${esc(p.code)}" style="--pc-bg:${p.bg};--pc-acc:${p.accent}">
              <div class="rd-pcard-stripe"></div>
              <div class="rd-pcard-top">
                ${logoPill(cur.logo, cur.short, 'sm')}
                ${allianceBadge(cur.alliance, 'rd-pcard-ally')}
              </div>
              <div class="rd-pcard-name">${esc(L(cur.nameZh, cur.nameEn))}</div>
              <div class="rd-pcard-dom">${esc(p.domain)}${flown ? ` · <em class="ok">${esc(L('已飞', 'Flown'))}</em>` : ''}</div>
              <div class="rd-pcard-foot">
                <span class="rd-pcard-bp ${bp.total <= 0 ? 'is-zero' : ''}">
                  <b>${fmtK(bp.total)}</b> <span class="rd-bp-unit">${esc(cur.short)}</span>${bp.total > 0 && bp.convertible > 0 && bp.direct === 0 ? ` <small>${ico('zap', 'xxs')}${esc(L('随用随兑', 'Instant'))}</small>` : ''}
                </span>
                <span class="rd-pcard-go">${esc(L('查票', 'Search'))} ${ico('arrow-right', 'xs')}</span>
              </div>
            </button>`;
        }).join('')}
      </div>

      <div class="rd-more-portals">
        <span class="rd-more-lbl">${esc(L('更多', 'More'))}</span>
        <div class="rd-more-row">
          ${secondary.map((p) => {
            const cur = T.CURRENCIES[p.code];
            return `<button type="button" class="rd-more-chip" data-open-airline="${esc(p.code)}">${logoPill(cur.logo, cur.short, 'xxs')}<span>${esc(L(cur.nameZh, cur.short))}</span></button>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // LEVEL-1 TAB 2: 4 LUXURY HOTEL PORTAL CARDS
  // =========================================================================
  function renderHotelDirectory(mem) {
    const tr = E.ensureTravel(mem);
    const simYm = String(mem.simDate || '2026-05').slice(0, 7);
    const isSb = host.isSandbox();
    const shortPerk = {
      HYATT: L('Cat 1–8 · 免度假费', 'Cat 1–8 · No Resort Fee'),
      MARRIOTT: L('住五付四 · 顶奢奢牌', '5th Night Free'),
      HILTON: L('住五付四 · 麻袋顶奢', '5th Night Free'),
      IHG: L('联名卡住四付三', '4th Night Free'),
    };

    return `
      <div class="rd-hportal-grid">
        ${(T.HOTEL_PORTALS || []).map((hp) => {
          const cur = T.CURRENCIES[hp.chain];
          const count = T.HOTELS.filter((h) => h.chain === hp.chain).length;
          const bp = E.getMaxBuyingPower(mem, hp.chain, simYm, isSb);
          const fnBal = Math.round(Number(tr.wallet[`FN_${hp.chain}`] || 0));
          return `
            <button type="button" class="rd-hpcard" data-open-hotel="${esc(hp.chain)}" style="--hp-acc:${hp.accent}">
              <img class="rd-hpcard-bg" src="${esc(hp.heroImg)}" alt="${esc(L(hp.nameZh, hp.nameEn))}" loading="lazy" decoding="async">
              <div class="rd-hpcard-scrim"></div>
              <div class="rd-hpcard-inner">
                <div class="rd-hpcard-top">
                  ${logoPill(cur.logo, cur.short, 'sm')}
                  <span class="rd-hpcard-cnt">${esc(L(`${count} 家`, `${count}`))} · ${esc(hp.domain)}</span>
                </div>
                <div class="rd-hpcard-btm">
                  <span class="rd-hpcard-perk">${esc(shortPerk[hp.chain] || '')}</span>
                  <h3>${esc(L(hp.nameZh, hp.nameEn))}</h3>
                  <div class="rd-hpcard-foot">
                    <span><b>${fmtK(bp.total)}</b> ${esc(cur.short)}${fnBal > 0 ? ` · ${fnBal} FN` : ''}</span>
                    <span class="rd-hpcard-cta">${esc(L('订房', 'Explore'))} ${ico('arrow-right', 'xs')}</span>
                  </div>
                </div>
              </div>
            </button>`;
        }).join('')}
      </div>
    `;
  }

  // =========================================================================
  // LEVEL-2 BRANDED AIRLINE WEBSITE (Tom Select + Flatpickr + Lucide!)
  // =========================================================================
  function renderAirlinePortal(mem, code) {
    const meta = (T.AIRLINE_PORTALS || []).find((p) => p.code === code) || T.AIRLINE_PORTALS[0];
    const cur = T.CURRENCIES[code];
    const simYm = String(mem.simDate || '2026-05').slice(0, 7);
    const isSb = host.isSandbox();
    const bp = E.getMaxBuyingPower(mem, code, simYm, isSb);

    const res = E.searchPortalFlights(code, {
      from: ui.ptFrom,
      to: ui.ptTo,
      query: ui.ptQuery,
      date: ui.ptDate,
      passengers: ui.ptPax,
      cabin: ui.ptCabin,
      simYm,
    });
    const calDays = (!res.idle && res.portalStatus !== 'same_airport' && res.portalStatus !== 'not_served')
      ? E.getFlightCalendarStrip(code, { from: ui.ptFrom, to: ui.ptTo, query: ui.ptQuery, centerDate: ui.ptDate, passengers: ui.ptPax, cabin: ui.ptCabin, simYm })
      : [];

    const renderEmpty = () => {
      if (res.idle) {
        return `
          <div class="pt-empty">
            <div class="pt-empty-ico">${ico('plane-takeoff', 'lg')}</div>
            <h4>${esc(L('选择出发地与目的地开始查票', 'Select origin and destination to search'))}</h4>
            <div class="pt-empty-acts">
              ${meta.sampleRoutes.map(([f, t]) => `<button type="button" class="pt-sug-btn" data-pt-sample="${f}:${t}">${esc(f)} → ${esc(t)}</button>`).join('')}
            </div>
          </div>`;
      }
      if (res.portalStatus === 'same_airport') {
        return `<div class="pt-empty"><div class="pt-empty-ico">${ico('compass', 'lg')}</div><h4>${esc(L('出发地与目的地相同', 'Same origin & destination'))}</h4></div>`;
      }
      if (res.portalStatus === 'not_served') {
        return `
          <div class="pt-empty">
            <div class="pt-empty-ico">${ico('map', 'lg')}</div>
            <h4>${esc(L(`${progLabel(cur)} 暂未开通 ${ui.ptFrom} → ${res.dest?.code || ui.ptTo}`, `${cur.short} does not serve ${ui.ptFrom} → ${res.dest?.code || ui.ptTo}`))}</h4>
            <div class="pt-empty-acts">
              ${res.suggestedPortals.map((sc) => `<button type="button" class="pt-cta-sm" data-open-airline="${esc(sc)}">${ico('plane', 'xs')} ${esc(progLabel(T.CURRENCIES[sc]))}</button>`).join('')}
            </div>
          </div>`;
      }
      return `<div class="pt-empty"><div class="pt-empty-ico">${ico('plane', 'lg')}</div><h4>${esc(L('当前筛选暂无航班', 'No matching flights'))}</h4></div>`;
    };

    return `
      <div class="portal-shell is-airline" style="--p-bg:${meta.bg};--p-bg2:${meta.bg2};--p-acc:${meta.accent};--p-cta:${meta.cta};--p-surf:${meta.surface}">
        ${ui.launchingPortal ? `<div class="pt-launch-veil">${logoPill(cur.logo, cur.short, 'pt-logo')}<div class="pt-launch-bar"><i></i></div></div>` : ''}
        <div class="portal-top">
          <div class="portal-chrome">
            <button type="button" class="pt-back" data-close-portal>${ico('arrow-left', 'xs')} ${esc(L('返回', 'Back'))}</button>
            <span class="pt-url">${ico('lock', 'xxs')} ${esc(meta.domain)}</span>
            <div class="pt-bal-pill">
              <span>${esc(progLabel(cur))} <b>${fmtNum(bp.direct)}</b></span>
              ${bp.convertible > 0 ? `<em class="pt-inst-tag">${ico('zap', 'xxs')} +${fmtK(bp.convertible)}</em>` : ''}
            </div>
          </div>
          <div class="portal-brand-row">
            <div class="portal-brand-l">
              ${logoPill(cur.logo, cur.short, 'pt-logo')}
              <h2>${esc(L(meta.progZh, meta.progEn))}</h2>
            </div>
            ${allianceBadge(cur.alliance, 'pt-ally-badge')}
          </div>
        </div>

        <div class="portal-body">
          <form class="pt-search-card" id="ptFlightForm">
            <div class="pt-scan-bar" aria-hidden="true"></div>
            <div class="pt-form-grid">
              <div class="pt-field">
                <label for="ptFltFrom">${ico('map-pin', 'xxs')} ${esc(L('出发地', 'FROM'))}</label>
                <select id="ptFltFrom">
                  <option value="">${esc(L('选择出发地', 'Select origin'))}</option>
                  ${T.ORIGINS.map((o) => `<option value="${esc(o.code)}" ${ui.ptFrom === o.code ? 'selected' : ''}>${esc(o.code)} · ${esc(L(o.zh, o.en))}</option>`).join('')}
                </select>
              </div>

              <div class="pt-field">
                <label for="ptFltTo">${ico('plane-landing', 'xxs')} ${esc(L('目的地', 'TO'))}</label>
                <select id="ptFltTo">
                  <option value="">${esc(L('选择目的地', 'Select destination'))}</option>
                  ${T.DESTINATIONS.map((d) => `<option value="${esc(d.code)}" ${ui.ptTo === d.code ? 'selected' : ''}>${esc(d.code)} · ${esc(L(d.zh, d.en))}</option>`).join('')}
                </select>
              </div>

              <div class="pt-field">
                <label for="ptFltDate">${ico('calendar', 'xxs')} ${esc(L('日期', 'DATE'))}</label>
                <input type="text" id="ptFltDate" class="pt-fp-input" value="${esc(ui.ptDate)}" readonly>
              </div>

              <div class="pt-field sm">
                <label for="ptFltPax">${ico('users', 'xxs')} ${esc(L('乘客', 'PAX'))}</label>
                <select id="ptFltPax">
                  ${[1, 2, 3, 4].map((n) => `<option value="${n}" ${ui.ptPax === n ? 'selected' : ''}>${esc(L(`${n} 人`, `${n} Pax`))}</option>`).join('')}
                </select>
              </div>

              <div class="pt-field sm">
                <label for="ptFltCabin">${ico('armchair', 'xxs')} ${esc(L('舱位', 'CABIN'))}</label>
                <select id="ptFltCabin">
                  <option value="ALL" ${ui.ptCabin === 'ALL' ? 'selected' : ''}>${esc(L('全部', 'All'))}</option>
                  <option value="F" ${ui.ptCabin === 'F' ? 'selected' : ''}>${esc(L('头等舱', 'First'))}</option>
                  <option value="J" ${ui.ptCabin === 'J' ? 'selected' : ''}>${esc(L('商务舱', 'Business'))}</option>
                  <option value="Y" ${ui.ptCabin === 'Y' ? 'selected' : ''}>${esc(L('经济舱', 'Economy'))}</option>
                </select>
              </div>

              <button type="submit" class="pt-submit">${ico('search', 'sm')} ${esc(L('查票', 'Search'))}</button>
            </div>

            <div class="pt-sub-tools">
              <div class="pt-sample-links">
                ${meta.sampleRoutes.map(([f, t]) => `<button type="button" class="pt-slink" data-pt-sample="${f}:${t}">${esc(f)} → ${esc(t)}</button>`).join('')}
              </div>
              <div class="pt-legend">
                <span class="leg-dot s-saver"><i></i>${esc(L('淡季', 'Saver'))}</span>
                <span class="leg-dot s-standard"><i></i>${esc(L('标准', 'Std'))}</span>
                <span class="leg-dot s-peak"><i></i>${esc(L('旺季', 'Peak'))}</span>
              </div>
            </div>
          </form>

          ${calDays.length ? `
            <div class="pt-cal-wrap">
              <div class="pt-cal-head">
                <span>${ico('calendar-days', 'xs')} ${esc(L('7日里程日历', '7-Day Calendar'))}</span>
                ${res.tierKey !== 'saver' ? `<button type="button" class="pt-cal-hint" data-pt-jump-date="2026-05-12">${ico('sparkles', 'xxs')} ${esc(L('淡季 5/12', 'Saver 5/12'))}</button>` : `<span class="pt-season-tag s-saver">${ico('check-circle-2', 'xs')} ${esc(L('淡季', 'Saver'))}</span>`}
              </div>
              <div class="pt-cal-row">
                <button type="button" class="pt-cal-nav" data-pt-cal-shift="-7" aria-label="${esc(L('前 7 天', 'Previous 7 days'))}">${ico('chevron-left', 'sm')}</button>
                <div class="pt-cal-strip">
                  ${calDays.map((d) => `
                    <button type="button" class="pt-cal-day ${d.selected ? 'active' : ''} ${!d.hasAvail ? 'sold' : ''}" data-pt-jump-date="${esc(d.date)}">
                      <span class="pt-cd-top">${esc(shortMd(d.date))} · ${esc(weekdayShort(d.date))}</span>
                      <b class="pt-cd-mi">${d.minMiles ? fmtK(d.minMiles) : '—'}</b>
                      <i class="pt-cd-dot s-${d.tierKey}">${d.tierKey === 'saver' ? L('淡季', 'Saver') : d.tierKey === 'standard' ? L('标准', 'Std') : L('旺季', 'Peak')}</i>
                    </button>`).join('')}
                </div>
                <button type="button" class="pt-cal-nav" data-pt-cal-shift="7" aria-label="${esc(L('后 7 天', 'Next 7 days'))}">${ico('chevron-right', 'sm')}</button>
              </div>
            </div>
          ` : ''}

          <div class="pf-list">
            ${res.quotes.length ? res.quotes.map((q) => {
              const a = q.award;
              const op = T.CARRIERS[a.operating];
              const prog = T.CURRENCIES[a.program];
              const pay = E.getInstantPayOptions(mem, a.program, q.miles, simYm, isSb);
              const availOk = isSb || q.available;
              const stopTxt = a.stops === 0
                ? L('直飞', 'Nonstop')
                : (a.via ? L(`${a.stops}转 · ${a.via}`, `${a.stops} Stop · ${a.via}`) : L(`${a.stops}转`, `${a.stops} Stop`));
              const ctaText = !availOk
                ? L('售罄', 'Sold Out')
                : (pay.directEnough
                  ? L('出票', 'Select')
                  : (pay.canInstantPay ? L('随用随兑', 'Instant Book') : L('查看方案', 'Options')));

              return `
                <article class="pf-row ${!availOk ? 'is-sold' : ''}">
                  <div class="pf-carrier">
                    ${logoPill(op.logo, op.code, 'sm')}
                    <div class="pf-ctext">
                      <b>${esc(L(op.nameZh, op.nameEn))}</b>
                      <span>${esc(a.flightNo)} · ${esc(a.aircraft)}</span>
                      <span class="pf-tag ${q.isPartner ? 'partner' : 'own'}">${esc(q.isPartner ? L('伙伴执飞', 'Partner') : L('自家执飞', 'Own'))}</span>
                    </div>
                  </div>

                  <div class="pf-itin">
                    <div class="pf-times">
                      <div class="pf-t"><b>${esc(q.depTime)}</b><span>${esc(a.from)}</span></div>
                      <div class="pf-dur">
                        <small>${esc(a.duration)}</small>
                        <div class="pf-bar"><i></i><span class="pf-jet">${ico('plane', 'xs')}</span><i></i></div>
                        <small>${esc(stopTxt)}</small>
                      </div>
                      <div class="pf-t right"><b>${esc(q.arrTime)}</b><span>${esc(a.to)}</span></div>
                    </div>
                    <div class="pf-prod">${esc(cabinLabel(a.cabin))} · ${esc(L(a.productZh, a.productEn))}</div>
                  </div>

                  <div class="pf-fare">
                    <div class="pf-avail ${q.available ? (res.tierKey === 'peak' ? 'peak' : 'ok') : 'out'}">
                      ${q.available
                        ? (res.tierKey === 'peak' ? esc(L('旺季动态', 'Peak')) : esc(L(`余 ${q.seats} 座`, `${q.seats} left`)))
                        : esc(L(q.seats > 0 ? `仅剩 ${q.seats} 座` : '售罄', q.seats > 0 ? `${q.seats} left` : 'Sold out'))}
                    </div>
                    <div class="pf-price">
                      <b data-count="${q.miles}">${fmtNum(q.miles)}</b>
                      <span>${esc(progLabel(prog))}</span>
                    </div>
                    <div class="pf-sub">
                      ${ui.ptPax > 1 ? `<span>${fmtK(q.milesPerPax)}×${ui.ptPax} · </span>` : ''}+$${fmtNum(q.yq)} · $${fmtNum(q.cash)}
                    </div>
                    <div class="pf-cpp-line">
                      <span class="pf-cpp ${cppClass(q.cpp)}">${q.cpp.toFixed(2)}¢</span>
                      ${!pay.directEnough && pay.canInstantPay ? `<span class="pf-inst-pill">${ico('zap', 'xxs')} ${esc(L('随用随兑', 'Instant'))}</span>` : ''}
                    </div>
                    <button type="button" class="pt-book-btn ${!pay.canInstantPay && availOk ? 'ghost' : ''}" data-pt-book-flt="${esc(a.id)}" ${!availOk ? 'disabled' : ''}>
                      ${esc(ctaText)}
                    </button>
                  </div>
                </article>`;
            }).join('') : renderEmpty()}
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // LEVEL-2 BRANDED HOTEL WEBSITE (Empty Default City + 100 Global Hotels)
  // =========================================================================
  function renderHotelPortal(mem, chain) {
    const meta = (T.HOTEL_PORTALS || []).find((p) => p.chain === chain) || T.HOTEL_PORTALS[0];
    const cur = T.CURRENCIES[chain];
    const tr = E.ensureTravel(mem);
    const simYm = String(mem.simDate || '2026-05').slice(0, 7);
    const isSb = host.isSandbox();
    const bp = E.getMaxBuyingPower(mem, chain, simYm, isSb);
    const fnBal = Math.round(Number(tr.wallet[`FN_${chain}`] || 0));

    let rawNights = E.diffNightsIso(ui.htlIn, ui.htlOut);
    if (!Number.isFinite(rawNights) || rawNights < 1) {
      rawNights = 2;
      ui.htlOut = E.addDaysIso(ui.htlIn, 2);
    } else if (rawNights > 5) {
      rawNights = 5;
      ui.htlOut = E.addDaysIso(ui.htlIn, 5);
    }
    const nights = rawNights;

    const chainHotels = T.HOTELS.filter((h) => h.chain === chain);
    const chainCityIds = [...new Set(chainHotels.map((h) => h.city))];
    const qLower = ui.htlQuery.trim().toLowerCase();
    const isIdle = !ui.htlCity && !qLower;

    const quotes = isIdle ? [] : chainHotels
      .filter((h) => {
        if (ui.htlCity && ui.htlCity !== 'ALL' && h.city !== ui.htlCity) return false;
        if (qLower) {
          const cObj = T.HOTEL_CITIES.find((c) => c.id === h.city);
          const hay = `${h.nameZh} ${h.nameEn} ${h.cat} ${cObj?.zh || ''} ${cObj?.en || ''}`.toLowerCase();
          if (!hay.includes(qLower)) return false;
        }
        return true;
      })
      .map((h) => {
        const tierKey = E.seasonForDate(ui.htlIn, h.city);
        return E.calcHotelQuote(h, tierKey, nights, mem, ui.htlIn, false, ui.htlRooms);
      })
      .filter(Boolean)
      .sort((a, b) => b.cpp - a.cpp);

    return `
      <div class="portal-shell is-hotel" style="--p-bg:${meta.bg};--p-bg2:${meta.bg};--p-acc:${meta.accent};--p-cta:${meta.cta};--p-surf:${meta.surface}">
        ${ui.launchingPortal ? `<div class="pt-launch-veil">${logoPill(cur.logo, cur.short, 'pt-logo')}<div class="pt-launch-bar"><i></i></div></div>` : ''}
        <div class="portal-top is-htl-hero">
          <img class="pt-hero-bg" src="${esc(meta.heroImg)}" alt="">
          <div class="pt-hero-scrim"></div>
          <div class="portal-chrome">
            <button type="button" class="pt-back" data-close-portal>${ico('arrow-left', 'xs')} ${esc(L('返回', 'Back'))}</button>
            <span class="pt-url">${ico('lock', 'xxs')} ${esc(meta.domain)}</span>
            <div class="pt-bal-pill">
              <span>${esc(progLabel(cur))} <b>${fmtNum(bp.direct)}</b></span>
              ${bp.convertible > 0 ? `<em class="pt-inst-tag">${ico('zap', 'xxs')} +${fmtK(bp.convertible)}</em>` : ''}
              ${fnBal > 0 ? `<em class="pt-fn-tag">${ico('ticket', 'xxs')} ${fnBal} FN</em>` : ''}
            </div>
          </div>

          <div class="portal-brand-row htl">
            <div class="portal-brand-l">
              ${logoPill(cur.logo, cur.short, 'pt-logo')}
              <h2>${esc(L(meta.nameZh, meta.nameEn))}</h2>
            </div>
            <span class="pt-ally-badge">${esc(chain === 'HYATT' ? 'Cat 1–8' : chain === 'IHG' ? L('住四付三', '4th Free') : L('住五付四', '5th Free'))}</span>
          </div>
        </div>

        <div class="portal-body">
          <form class="pt-search-card" id="ptHotelForm">
            <div class="pt-scan-bar" aria-hidden="true"></div>
            <div class="pt-form-grid htl">
              <div class="pt-field">
                <label for="ptHtlCity">${ico('map-pin', 'xxs')} ${esc(L('城市', 'CITY'))}</label>
                <select id="ptHtlCity">
                  <option value="">${esc(L('选择城市', 'Select city'))}</option>
                  <option value="ALL" ${ui.htlCity === 'ALL' ? 'selected' : ''}>${esc(L(`全部城市 · ${chainHotels.length} 家`, `All Cities · ${chainHotels.length}`))}</option>
                  ${chainCityIds.map((cid) => {
                    const cObj = T.HOTEL_CITIES.find((c) => c.id === cid);
                    return `<option value="${esc(cid)}" ${ui.htlCity === cid ? 'selected' : ''}>${esc(L(cObj?.zh || cid, cObj?.en || cid))}</option>`;
                  }).join('')}
                </select>
              </div>

              <div class="pt-field range">
                <label for="ptHtlRange">${ico('calendar-range', 'xxs')} ${esc(L(`日期 · ${nights}晚`, `DATES · ${nights}N`))}</label>
                <input type="text" id="ptHtlRange" class="pt-fp-input" value="${esc(`${ui.htlIn} → ${ui.htlOut}`)}" readonly>
              </div>

              <div class="pt-field sm">
                <label for="ptHtlGuests">${ico('users', 'xxs')} ${esc(L('住客', 'GUESTS'))}</label>
                <select id="ptHtlGuests">
                  ${[1, 2, 3, 4].map((n) => `<option value="${n}" ${ui.htlGuests === n ? 'selected' : ''}>${esc(L(`${n} 人`, `${n}`))}</option>`).join('')}
                </select>
              </div>

              <div class="pt-field sm">
                <label for="ptHtlRooms">${ico('bed-double', 'xxs')} ${esc(L('房间', 'ROOMS'))}</label>
                <select id="ptHtlRooms">
                  <option value="1" ${ui.htlRooms === 1 ? 'selected' : ''}>${esc(L('1 间', '1 Rm'))}</option>
                  <option value="2" ${ui.htlRooms === 2 ? 'selected' : ''}>${esc(L('2 间', '2 Rm'))}</option>
                </select>
              </div>

              <button type="submit" class="pt-submit">${ico('search', 'sm')} ${esc(L('搜房', 'Search'))}</button>
            </div>

            <div class="pt-sub-tools">
              <div class="pt-sample-links">
                <button type="button" class="pt-slink ${nights === 1 ? 'active' : ''}" data-pt-nights="1">${esc(L('1晚 · 免房券', '1N · FN'))}</button>
                <button type="button" class="pt-slink ${nights === 2 ? 'active' : ''}" data-pt-nights="2">${esc(L('2晚', '2N'))}</button>
                ${chain === 'IHG' ? `<button type="button" class="pt-slink ${nights === 4 ? 'active' : ''}" data-pt-nights="4">${esc(L('4晚 · 免1', '4N · Free'))}</button>` : ''}
                ${chain === 'HILTON' || chain === 'MARRIOTT' ? `<button type="button" class="pt-slink ${nights === 5 ? 'active' : ''}" data-pt-nights="5">${esc(L('5晚 · 免1', '5N · Free'))}</button>` : ''}
                <button type="button" class="pt-slink" data-pt-htl-season="saver">${esc(L('淡季', 'Saver'))}</button>
                <button type="button" class="pt-slink" data-pt-htl-season="peak">${esc(L('旺季', 'Peak'))}</button>
              </div>
              <div class="pt-legend">
                <span class="leg-dot s-saver"><i></i>${esc(L('淡季', 'Saver'))}</span>
                <span class="leg-dot s-standard"><i></i>${esc(L('标准', 'Std'))}</span>
                <span class="leg-dot s-peak"><i></i>${esc(L('旺季', 'Peak'))}</span>
              </div>
            </div>
          </form>

          ${isIdle ? `
            <div class="pt-empty">
              <div class="pt-empty-ico">${ico('building-2', 'lg')}</div>
              <h4>${esc(L('选择目的地城市浏览酒店', 'Choose a destination city to browse hotels'))}</h4>
              <div class="pt-empty-acts">
                <button type="button" class="pt-cta-sm" data-pt-pick-city="ALL">${esc(L(`全部 ${chainHotels.length} 家`, `All ${chainHotels.length} Hotels`))}</button>
                ${chainCityIds.slice(0, 7).map((cid) => {
                  const cObj = T.HOTEL_CITIES.find((c) => c.id === cid);
                  return `<button type="button" class="pt-sug-btn" data-pt-pick-city="${esc(cid)}">${esc(L(cObj?.zh || cid, cObj?.en || cid))}</button>`;
                }).join('')}
              </div>
            </div>
          ` : `
            <div class="ph-meta-bar">
              <span>${esc(`${shortMd(ui.htlIn)} → ${shortMd(ui.htlOut)} · ${L(`${nights}晚 · ${quotes.length} 家`, `${nights}N · ${quotes.length}`)}`)}</span>
              <input type="search" id="ptHtlQuery" class="ph-mini-search" value="${esc(ui.htlQuery)}" placeholder="${esc(L('筛选酒店…', 'Filter…'))}">
            </div>

            <div class="ph-list">
              ${quotes.length ? quotes.map((q) => {
                const h = q.hotel;
                const cObj = T.HOTEL_CITIES.find((c) => c.id === h.city);
                const pay = E.getInstantPayOptions(mem, h.chain, q.totalPts, simYm, isSb);
                const availOk = isSb || q.available;
                const canFn = q.canUseFn && (isSb || fnBal >= 1);
                const stayed = tr.collectibles.some((c) => c.type === 'hotel' && c.refId === h.id);
                const ctaText = !availOk
                  ? L('无房', 'Sold Out')
                  : (pay.directEnough
                    ? L('积分预订', 'Book')
                    : (pay.canInstantPay ? L('随用随兑', 'Instant Book') : L('查看方案', 'Options')));

                return `
                  <article class="ph-card ${!availOk ? 'is-sold' : ''}">
                    <div class="ph-media">
                      <img src="${esc(h.img)}" alt="${esc(L(h.nameZh, h.nameEn))}" loading="lazy" decoding="async">
                      <span class="ph-cat">${esc(h.cat)}</span>
                      ${stayed ? `<span class="ph-done">${ico('check', 'xxs')} ${esc(L('已住', 'Stayed'))}</span>` : ''}
                    </div>

                    <div class="ph-info">
                      <div class="ph-city">${ico('map-pin', 'xxs')} ${esc(L(cObj?.zh || h.city, cObj?.en || h.city))} <span class="pt-season-pill s-${q.tierKey}">${esc(tierLabel(q.tierKey))}</span></div>
                      <h3>${esc(L(h.nameZh, h.nameEn))}</h3>
                      ${q.bonusNight ? `<div class="ph-promo">${ico('gift', 'xs')} ${esc(L(q.bonusNightLabelZh, q.bonusNightLabelEn))}</div>` : ''}
                    </div>

                    <div class="ph-rate">
                      <div class="pf-avail ${q.available ? (q.tierKey === 'peak' ? 'peak' : 'ok') : 'out'}">
                        ${q.available
                          ? (q.tierKey === 'peak' ? esc(L('旺季可订', 'Peak')) : esc(L('可订', 'Available')))
                          : esc(L('当日无房', 'Sold Out'))}
                      </div>
                      <div class="pf-price">
                        <b data-count="${q.totalPts}">${fmtNum(q.totalPts)}</b>
                        <span>${esc(progLabel(cur))}</span>
                      </div>
                      <div class="pf-sub">
                        ${fmtK(q.nightlyPts)}×${q.paidNights}${L('晚', 'N')} · $${fmtNum(q.totalCash)}
                      </div>
                      <div class="pf-cpp-line">
                        <span class="pf-cpp ${cppClass(q.cpp)}">${q.cpp.toFixed(2)}¢</span>
                        ${!pay.directEnough && pay.canInstantPay ? `<span class="pf-inst-pill">${ico('zap', 'xxs')} ${esc(L('随用随兑', 'Instant'))}</span>` : ''}
                      </div>
                      <div class="ph-acts">
                        <button type="button" class="pt-book-btn ${!pay.canInstantPay && availOk ? 'ghost' : ''}" data-pt-book-htl="${esc(h.id)}" data-pt-fn="0" ${!availOk ? 'disabled' : ''}>
                          ${esc(ctaText)}
                        </button>
                        ${q.canUseFn && (fnBal > 0 || isSb)
                          ? `<button type="button" class="pt-fn-btn" data-pt-book-htl="${esc(h.id)}" data-pt-fn="1" ${(!availOk || !canFn) ? 'disabled' : ''}>${ico('ticket', 'xs')} ${esc(L(`免房券 · ${fnBal}`, `FN · ${fnBal}`))}</button>`
                          : ''}
                      </div>
                    </div>
                  </article>`;
              }).join('') : `<div class="pt-empty"><div class="pt-empty-ico">${ico('building-2', 'lg')}</div><h4>${esc(L('暂无匹配酒店', 'No matching hotels'))}</h4></div>`}
            </div>
          `}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // MOUNT HIGH-STAR OSS WIDGETS (Tom Select + Flatpickr) INSIDE LEVEL-2 PORTALS
  // =========================================================================
  function mountPortalWidgets() {
    if (!ui.portal) return;
    const isEn = host?.isEn();
    const fpLocale = (!isEn && window.flatpickr?.l10ns?.zh) ? window.flatpickr.l10ns.zh : 'default';

    if (ui.portal.kind === 'airline') {
      const fromEl = document.getElementById('ptFltFrom');
      const toEl = document.getElementById('ptFltTo');
      const dateEl = document.getElementById('ptFltDate');

      if (fromEl && typeof window.TomSelect === 'function') {
        const origMap = Object.fromEntries(T.ORIGINS.map((o) => [o.code, o]));
        fromEl.innerHTML = '';
        const tsFrom = new window.TomSelect(fromEl, {
          dropdownParent: 'body',
          maxOptions: 50,
          placeholder: L('选择出发地', 'Select origin'),
          searchField: ['text', 'value', 'aliases'],
          options: T.ORIGINS.map((o) => ({
            value: o.code,
            text: L(o.zh, o.en),
            aliases: `${o.code} ${o.zh} ${o.en}`,
          })),
          items: ui.ptFrom ? [ui.ptFrom] : [],
          render: {
            option: (data, escape) => {
              const o = origMap[data.value];
              const label = o ? L(o.zh, o.en) : data.text;
              return `<div class="ts-ap-opt"><span class="ts-iata">${escape(data.value)}</span><span class="ts-ap-name">${escape(label)}</span></div>`;
            },
            item: (data, escape) => {
              const o = origMap[data.value];
              const label = o ? L(o.zh, o.en) : data.text;
              return `<div class="ts-ap-item"><span class="ts-iata">${escape(data.value)}</span><span>${escape(label)}</span></div>`;
            },
          },
          onChange: (val) => {
            if (val !== ui.ptFrom) {
              ui.ptFrom = val || '';
              setTimeout(() => render('search'), 0);
            }
          },
        });
        activeWidgets.push(tsFrom);
      }

      if (toEl && typeof window.TomSelect === 'function') {
        const destMap = Object.fromEntries(T.DESTINATIONS.map((d) => [d.code, d]));
        const destOpts = T.DESTINATIONS.map((d) => ({
          value: d.code,
          text: `${d.code} · ${L(d.zh, d.en)}`,
          aliases: `${d.code} ${d.aliases || ''} ${d.zh} ${d.en}`,
        }));
        toEl.innerHTML = '';
        const tsTo = new window.TomSelect(toEl, {
          dropdownParent: 'body',
          maxOptions: 90,
          placeholder: L('选择目的地', 'Select destination'),
          create: false,
          searchField: ['text', 'value', 'aliases'],
          options: destOpts,
          items: ui.ptTo && destMap[ui.ptTo] ? [ui.ptTo] : [],
          render: {
            option: (data, escape) => {
              const d = destMap[data.value];
              const name = d ? L(d.zh, d.en) : data.text;
              return `<div class="ts-ap-opt"><span class="ts-iata">${escape(d ? d.code : '')}</span><span class="ts-ap-name">${escape(name)}</span></div>`;
            },
            item: (data, escape) => {
              const d = destMap[data.value];
              const name = d ? L(d.zh, d.en) : data.text;
              return `<div class="ts-ap-item"><span class="ts-iata">${escape(d ? d.code : '')}</span><span>${escape(name)}</span></div>`;
            },
          },
          onChange: (val) => {
            if (val !== ui.ptTo) {
              ui.ptTo = val || '';
              ui.ptQuery = '';
              setTimeout(() => render('search'), 0);
            }
          },
        });
        activeWidgets.push(tsTo);
      }

      if (dateEl && typeof window.flatpickr === 'function') {
        const destObj = E.findDestination(ui.ptTo);
        const zone = destObj?.zone || '';
        const fp = window.flatpickr(dateEl, {
          locale: fpLocale,
          dateFormat: 'Y-m-d',
          defaultDate: ui.ptDate,
          minDate: '2025-01-01',
          maxDate: '2030-12-31',
          disableMobile: true,
          onDayCreate: (_dObj, _dStr, _fp, dayElem) => {
            const iso = dateToIsoLocal(dayElem.dateObj);
            const s = E.seasonForDate(iso, zone);
            dayElem.classList.add(`fp-s-${s}`);
          },
          onChange: (selectedDates) => {
            if (selectedDates[0]) {
              ui.ptDate = dateToIsoLocal(selectedDates[0]);
              setTimeout(() => render('search'), 0);
            }
          },
        });
        activeWidgets.push(fp);
      }

      if (typeof window.TomSelect === 'function') {
        const paxEl = document.getElementById('ptFltPax');
        const cabinEl = document.getElementById('ptFltCabin');
        if (paxEl) {
          activeWidgets.push(new window.TomSelect(paxEl, {
            dropdownParent: 'body',
            controlInput: null,
            onChange: (val) => {
              const n = Number(val || 1);
              if (n !== ui.ptPax) { ui.ptPax = n; setTimeout(() => render('search'), 0); }
            },
          }));
        }
        if (cabinEl) {
          activeWidgets.push(new window.TomSelect(cabinEl, {
            dropdownParent: 'body',
            controlInput: null,
            onChange: (val) => {
              if (val && val !== ui.ptCabin) { ui.ptCabin = val; setTimeout(() => render('search'), 0); }
            },
          }));
        }
      }
    } else if (ui.portal.kind === 'hotel') {
      const cityEl = document.getElementById('ptHtlCity');
      const rangeEl = document.getElementById('ptHtlRange');

      if (cityEl && typeof window.TomSelect === 'function') {
        const tsCity = new window.TomSelect(cityEl, {
          dropdownParent: 'body',
          maxOptions: 40,
          placeholder: L('选择城市', 'Select city'),
          items: ui.htlCity ? [ui.htlCity] : [],
          onChange: (val) => {
            if (val !== ui.htlCity) {
              ui.htlCity = val || '';
              setTimeout(() => render('search'), 0);
            }
          },
        });
        activeWidgets.push(tsCity);
      }

      if (rangeEl && typeof window.flatpickr === 'function') {
        const fp = window.flatpickr(rangeEl, {
          mode: 'range',
          locale: fpLocale,
          dateFormat: 'Y-m-d',
          defaultDate: [ui.htlIn, ui.htlOut],
          minDate: '2025-01-01',
          maxDate: '2030-12-31',
          showMonths: window.innerWidth >= 820 ? 2 : 1,
          disableMobile: true,
          onDayCreate: (_dObj, _dStr, _fp, dayElem) => {
            const iso = dateToIsoLocal(dayElem.dateObj);
            const s = E.seasonForDate(iso, ui.htlCity === 'ALL' ? '' : ui.htlCity);
            dayElem.classList.add(`fp-s-${s}`);
          },
          onClose: (selectedDates) => {
            if (selectedDates.length === 2) {
              const d1 = dateToIsoLocal(selectedDates[0]);
              let d2 = dateToIsoLocal(selectedDates[1]);
              const diff = E.diffNightsIso(d1, d2);
              if (diff < 1) d2 = E.addDaysIso(d1, 1);
              else if (diff > 5) d2 = E.addDaysIso(d1, 5);
              ui.htlIn = d1;
              ui.htlOut = d2;
              setTimeout(() => render('search'), 0);
            }
          },
        });
        activeWidgets.push(fp);
      }

      if (typeof window.TomSelect === 'function') {
        const gEl = document.getElementById('ptHtlGuests');
        const rEl = document.getElementById('ptHtlRooms');
        if (gEl) {
          activeWidgets.push(new window.TomSelect(gEl, {
            dropdownParent: 'body',
            controlInput: null,
            onChange: (val) => {
              const n = Number(val || 2);
              if (n !== ui.htlGuests) { ui.htlGuests = n; setTimeout(() => render('search'), 0); }
            },
          }));
        }
        if (rEl) {
          activeWidgets.push(new window.TomSelect(rEl, {
            dropdownParent: 'body',
            controlInput: null,
            onChange: (val) => {
              const n = Number(val || 1);
              if (n !== ui.htlRooms) { ui.htlRooms = n; setTimeout(() => render('search'), 0); }
            },
          }));
        }
      }
    }
  }

  // =========================================================================
  // LEVEL-1 TAB 3: BOARDING PASSES & LUXURY HOTEL VOUCHERS COLLECTION
  // =========================================================================
  function renderCollectionTab(mem) {
    const tr = E.ensureTravel(mem);
    const simYm = String(mem.simDate || '2026-05').slice(0, 7);
    const remCap = E.ensureCashoutMonth(tr, simYm);
    const list = tr.collectibles.filter((c) => ui.colFilter === 'all' || c.type === ui.colFilter);

    return `
      <section class="panel rd-passport-bar">
        <div class="rd-pass-left">
          <h3>${ico('book-open', 'sm')} ${esc(L('环球旅行护照', 'Travel Passport'))}</h3>
        </div>
        <div class="rd-pass-pills">
          ${T.HOTEL_CITIES.filter((c) => c.id !== 'ALL').map((c) => {
            const on = tr.citiesUnlocked.includes(c.id);
            return `<span class="rd-stamp ${on ? 'on' : ''}">${on ? ico('check', 'xxs') : ''}${esc(L(c.zh, c.en))}</span>`;
          }).join('')}
        </div>
      </section>

      <div class="rd-col-bar">
        <div class="rd-filter-row">
          ${[['all', L(`全部 ${tr.collectibles.length}`, `All ${tr.collectibles.length}`)],
             ['flight', L(`登机牌 ${tr.collectibles.filter((x) => x.type === 'flight').length}`, `Flights ${tr.collectibles.filter((x) => x.type === 'flight').length}`)],
             ['hotel', L(`酒店确认函 ${tr.collectibles.filter((x) => x.type === 'hotel').length}`, `Hotels ${tr.collectibles.filter((x) => x.type === 'hotel').length}`)]
          ].map(([k, l]) => `<button type="button" class="f-btn ${ui.colFilter === k ? 'active' : ''}" data-rd-cflt="${k}">${esc(l)}</button>`).join('')}
        </div>
      </div>

      <div class="rd-col-grid">
        ${list.length ? list.map((c) => {
          if (c.type === 'flight') {
            const pMeta = (T.AIRLINE_PORTALS || []).find((p) => p.code === c.operating) || { bg: '#162847' };
            return `
              <article class="rd-col-card is-flight" style="--cc-top:${pMeta.bg}">
                <div class="rd-bp-topband">
                  <div class="rd-carrier-pair">
                    ${logoPill(c.logo, c.program, 'xs')}
                    ${c.isPartner && c.opLogo ? `<span class="rd-partner-arrow">×</span>${logoPill(c.opLogo, c.operating, 'xs')}` : ''}
                  </div>
                  <span class="rd-pnr-chip">${esc(c.pnr || 'AWARD')}</span>
                </div>
                <div class="rd-col-body">
                  <div class="rd-bp-route">
                    <b>${esc(c.from)}</b>
                    <span>${ico('plane', 'xxs')} ${esc(c.flightNo)} · ${esc(c.seats || c.cabin)}</span>
                    <b>${esc(c.to)}</b>
                  </div>
                  <div class="rd-col-title">${esc(L(c.titleZh, c.titleEn))}</div>
                  <div class="rd-col-sub">${esc(c.departDate || c.bookedDate)} · ${esc(L(c.subZh, c.subEn))}</div>
                  <div class="rd-col-stats">
                    <span>${fmtNum(c.ptsSpent)} ${esc(c.program)} + $${fmtNum(c.yq)}</span>
                    <span class="rd-cpp-badge ${cppClass(c.cpp)}">${Number(c.cpp || 0).toFixed(2)}¢</span>
                  </div>
                  <div class="rd-col-foot">
                    <button type="button" class="rd-open-vch-btn" data-open-voucher="${esc(c.id)}">${ico('ticket', 'xs')} ${esc(L('查看登机牌', 'Boarding Pass'))}</button>
                    <button type="button" class="rd-sell-btn" data-rd-sell-col="${esc(c.id)}">${esc(L('变现', 'Resell'))}</button>
                  </div>
                </div>
              </article>`;
          }
          return `
            <article class="rd-col-card is-hotel">
              <div class="rd-col-photo" data-open-voucher="${esc(c.id)}">
                <img src="${esc(c.img)}" alt="${esc(L(c.titleZh, c.titleEn))}" loading="lazy" decoding="async">
                ${logoPill(c.logo, c.program, 'xs rd-col-brand')}
                <span class="rd-nr-stamp ov">${esc(c.confirmNo || 'CONFIRMED')}</span>
              </div>
              <div class="rd-col-body">
                <div class="rd-col-title">${esc(L(c.titleZh, c.titleEn))}</div>
                <div class="rd-col-sub">${esc(c.checkIn ? `${c.checkIn} → ${c.checkOut}` : c.bookedDate)} · ${esc(L(c.subZh, c.subEn))}</div>
                <div class="rd-col-stats">
                  <span>${c.fnUsed ? esc(L('1 张免房券 FN', '1 FNC')) : `${fmtNum(c.ptsSpent)} ${esc(c.program)}`}</span>
                  ${!c.fnUsed ? `<span class="rd-cpp-badge ${cppClass(c.cpp)}">${Number(c.cpp || 0).toFixed(2)}¢</span>` : `<span class="rd-cpp-badge cpp-myth">FN</span>`}
                </div>
                <div class="rd-col-foot">
                  <button type="button" class="rd-open-vch-btn" data-open-voucher="${esc(c.id)}">${ico('file-check', 'xs')} ${esc(L('查看确认函', 'View Voucher'))}</button>
                  <button type="button" class="rd-sell-btn" data-rd-sell-col="${esc(c.id)}">${esc(L('变现', 'Resell'))}</button>
                </div>
              </div>
            </article>`;
        }).join('') : `<div class="panel rd-empty-col"><p>${esc(L('暂无登机牌或酒店确认函', 'No vouchers yet'))}</p><div class="rd-empty-acts"><button type="button" class="btn-gold" data-rd-goto="flights">${ico('plane', 'xs')} ${esc(L('航司官网', 'Airlines'))}</button><button type="button" class="btn-line" data-rd-goto="hotels">${ico('building-2', 'xs')} ${esc(L('酒店官网', 'Hotels'))}</button></div></div>`}
      </div>
    `;
  }

  // =========================================================================
  // DEX COLLECTION HUB: MILESTONES PANE (Mounted inside #view-dex!)
  // =========================================================================
  function renderMilestonesPane(containerEl) {
    if (!containerEl || !host) return;
    const mem = host.getMem();
    const tr = E.ensureTravel(mem);
    const metrics = E.getMilestoneMetrics(mem);
    const list = T.MILESTONES.filter((m) => ui.msFilter === 'all' || m.cat === ui.msFilter)
      .slice()
      .sort((a, b) => Number(tr.milestones.includes(b.id)) - Number(tr.milestones.includes(a.id)));
    const fmtProg = (m, curVal) => {
      const shown = Math.min(curVal, m.target);
      if (m.metric === 'subVal') return `$${fmtNum(shown)} / $${fmtNum(m.target)}`;
      if (m.metric === 'bestCppX10') return `${(shown / 10).toFixed(1)}¢ / ${(m.target / 10).toFixed(1)}¢`;
      if (m.target >= 10000) return `${fmtK(shown)} / ${fmtK(m.target)}`;
      return `${fmtNum(shown)} / ${fmtNum(m.target)}`;
    };
    const envBadge = (k) => ({ bank: ' + Bank', airline: ' + Air', hotel: ' + Hotel', nll: ' + NLL', premium: ' + Prem', legend: ' + Legend' }[k] || '');

    containerEl.innerHTML = `
      <div class="filters" role="tablist">
        ${[['all', L('全部', 'All')], ['sub', L('开卡累计', 'SUB Points')], ['burn', L('兑换成就', 'Redemptions')]].map(([k, l]) => `<button type="button" class="f-btn ${ui.msFilter === k ? 'active' : ''}" role="tab" aria-selected="${ui.msFilter === k}" data-rd-msf="${k}">${esc(l)}</button>`).join('')}
      </div>
      <div class="trophy-grid">
        ${list.map((m) => {
          const done = tr.milestones.includes(m.id);
          const curVal = metrics[m.metric] || 0;
          const pct = Math.min(100, (curVal / Math.max(1, m.target)) * 100);
          return `
            <div class="tr ${done ? 'done' : ''}">
              <div class="tr-icon">${m.icon}</div>
              <div class="tr-body">
                <div class="tr-name">${esc(L(m.zh, m.en))}</div>
                <div class="tr-desc">${esc(L(m.descZh, m.descEn))}</div>
                <div class="tr-bar"><i style="width:${done ? 100 : pct}%"></i></div>
                <div class="tr-foot">
                  <span>${esc(done ? L('已达成', 'Completed') : fmtProg(m, curVal))}</span>
                  <span>+◆${fmtNum(m.reward.pts || 0)}${esc(envBadge(m.reward.env))}</span>
                </div>
              </div>
            </div>`;
        }).join('')}
      </div>`;

    if (!containerEl.dataset.msBound) {
      containerEl.dataset.msBound = '1';
      containerEl.addEventListener('click', (e) => {
        const mf = e.target.closest('[data-rd-msf]');
        if (!mf) return;
        ui.msFilter = mf.dataset.rdMsf;
        renderMilestonesPane(containerEl);
      });
    }
  }

  // =========================================================================
  // LEVEL-1 TAB 4: POINTS VAULT, CASHOUT & GROUPED MANUAL TRANSFER DESK
  // =========================================================================
  function renderVaultTab(mem) {
    const tr = E.ensureTravel(mem);
    const simYm = String(mem.simDate || '2026-05').slice(0, 7);
    const isSb = host.isSandbox();
    const bonuses = E.getActiveTransferBonuses(simYm);

    const subNav = `
      <div class="rd-sub-tabs">
        <button type="button" class="f-btn ${ui.vaultSub !== 'transfer' ? 'active' : ''}" data-rd-vsub="cash">${ico('wallet', 'xs')} ${esc(L('点数与变现', 'Wallet & Cash Out'))}</button>
        <button type="button" class="f-btn ${ui.vaultSub === 'transfer' ? 'active' : ''}" data-rd-vsub="transfer">${ico('arrow-left-right', 'xs')} ${esc(L('手动转点', 'Manual Transfer'))}</button>
      </div>`;

    if (ui.vaultSub === 'transfer') {
      const xferSources = ['UR', 'MR', 'TYP', 'C1', 'BILT', 'WF', 'MARRIOTT', 'BA', 'QR', 'IB'];
      if (!T.TRANSFERS[ui.xferFrom]) ui.xferFrom = 'UR';
      const routes = T.TRANSFERS[ui.xferFrom] || [];
      if (!routes.some((r) => r.to === ui.xferTo)) ui.xferTo = routes[0]?.to || 'UA';
      const gate = E.checkTransferGate(ui.xferFrom, mem, isSb, ui.xferTo);
      const srcBal = Math.round(Number(tr.wallet[ui.xferFrom] || 0));
      const calc = E.computeTransferOutput(ui.xferFrom, ui.xferTo, ui.xferAmt, mem, simYm, isSb);
      const step = calc?.step || 1000;
      const isMarriott = ui.xferFrom === 'MARRIOTT';

      const airRoutes = routes.filter((r) => T.CURRENCIES[r.to]?.kind === 'airline');
      const htlRoutes = routes.filter((r) => T.CURRENCIES[r.to]?.kind === 'hotel');

      const renderPartnerCard = (r) => {
        const tc = T.CURRENCIES[r.to];
        const promo = E.findActiveBonus(ui.xferFrom, r.to, simYm);
        const rGate = E.checkTransferGate(ui.xferFrom, mem, isSb, r.to);
        const effTo = Math.round(r.toAmt * (rGate.factor || 1));
        const ratioStr = r.fromAmt === 3000
          ? (r.bonus60k === 10000 ? '3:1.5' : r.bonus60k === 5000 ? '3:1.25' : '3:1')
          : (ui.xferFrom === 'UR' && r.to === 'HYATT' && rGate.reduced ? '4:3' : `1:${Number((effTo / r.fromAmt).toFixed(2))}`);
        return `
          <button type="button" class="rd-ptn ${ui.xferTo === r.to ? 'active' : ''} ${promo ? 'has-promo' : ''}" data-rd-xto="${r.to}">
            ${logoPill(tc.logo, tc.short, 'xs')}
            <div class="rd-ptn-info">
              <b>${esc(progLabel(tc))}</b>
              <span class="rd-ptn-ratio">${esc(ratioStr)}${promo ? `<em>+${promo.pct}%</em>` : ''}</span>
            </div>
            <small class="rd-ptn-bal">${fmtK(tr.wallet[r.to] || 0)}</small>
          </button>`;
      };

      const bonusBarHtml = bonuses.length
        ? `<div class="rd-bonus-strip">
             <span class="rd-bonus-kicker">${ico('sparkles', 'xs')} ${esc(L('限时转点加赠', 'Active Transfer Bonuses'))}</span>
             <div class="rd-bonus-pills">
               ${bonuses.map((b) => `<button type="button" class="rd-b-pill" data-rd-pick-bonus="${esc(b.from)}:${esc(b.to)}">${esc(L(b.zh, b.en))}</button>`).join('')}
               <span class="rd-bonus-exp">${esc(L(`截止 ${bonuses[0].expiresStr}`, `Ends ${bonuses[0].expiresStr}`))}</span>
             </div>
           </div>`
        : `<div class="rd-bonus-strip is-empty">
             <span class="rd-bonus-kicker">${ico('clock', 'xs')} ${esc(L('当前暂无限时转点加赠，活动不定期更新', 'No active transfer bonuses right now — check back later'))}</span>
           </div>`;

      return `
        ${subNav}
        ${bonusBarHtml}

        <section class="panel rd-sec" id="rdTransferDesk">
          <div class="rd-sec-head">
            <h3>${ico('arrow-left-right', 'sm')} ${esc(L('手动转点', 'Manual Transfer'))}</h3>
          </div>
          <div class="rd-src-bar">
            ${xferSources.map((id) => {
              const c = T.CURRENCIES[id];
              const bal = Math.round(Number(tr.wallet[id] || 0));
              return `<button type="button" class="f-btn ${ui.xferFrom === id ? 'active' : ''}" data-rd-xfrom="${id}">${esc(progLabel(c))} <small>${fmtK(bal)}</small></button>`;
            }).join('')}
          </div>
          ${!gate.unlocked ? `<div class="rd-gate-banner bad">${ico('lock', 'xs')} ${esc(L(gate.lockZh, gate.lockEn))}</div>` : ''}
          ${gate.unlocked && gate.reduced ? `<div class="rd-gate-banner warn">${ico('alert-triangle', 'xs')} ${esc(L(gate.noteZh, gate.noteEn))}</div>` : ''}
          ${isMarriott ? `<div class="rd-gate-banner info">${ico('info', 'xs')} ${esc(L('万豪 3:1 转航司，每满 60,000 加赠 5,000 里程，转美联航加赠 10,000', 'Marriott 3:1; every 60k adds +5k miles or +10k on United'))}</div>` : ''}

          ${airRoutes.length ? `
            <div class="rd-ptn-group">
              <div class="rd-ptn-ghead">${ico('plane', 'xxs')} ${esc(L('航空公司', 'Airlines'))}</div>
              <div class="rd-partner-grid">${airRoutes.map(renderPartnerCard).join('')}</div>
            </div>` : ''}

          ${htlRoutes.length ? `
            <div class="rd-ptn-group">
              <div class="rd-ptn-ghead">${ico('building-2', 'xxs')} ${esc(L('酒店集团', 'Hotels'))}</div>
              <div class="rd-partner-grid">${htlRoutes.map(renderPartnerCard).join('')}</div>
            </div>` : ''}

          <div class="rd-xfer-box">
            <div class="rd-xfer-input-row">
              <label class="rd-lbl" for="rdXferAmtInput">${esc(L(`转出数量 · ${progLabel(T.CURRENCIES[ui.xferFrom])}`, `Amount · ${T.CURRENCIES[ui.xferFrom].short}`))}</label>
              <div class="rd-amt-ctrl">
                <input type="number" id="rdXferAmtInput" class="rd-num-input" min="${step}" step="${step}" value="${ui.xferAmt}">
                <div class="rd-quick-row">
                  ${(isMarriott ? [30000, 60000, 120000] : [10000, 30000, 60000, 100000]).map((q) => `<button type="button" class="rd-qbtn" data-rd-xamt="${q}">${fmtK(q)}</button>`).join('')}
                  <button type="button" class="rd-qbtn" data-rd-xamt="${Math.max(step, Math.floor(Math.max(0, srcBal) / step) * step)}">MAX</button>
                </div>
              </div>
            </div>
            <div class="rd-xfer-summary">
              <div><small>${esc(L('当前余额', 'Available'))}</small><b class="${srcBal < (calc?.fromAmt || 0) && !isSb ? 'bad' : ''}">${fmtNum(srcBal)}</b></div>
              <div><small>${esc(L('预计到账', 'Receive'))}</small><b class="gold">+${fmtNum(calc?.totalOut || 0)} ${esc(progLabel(T.CURRENCIES[ui.xferTo]))}</b></div>
              ${calc?.marriottBonus ? `<div><small>${esc(L('满额加赠', '60k Bonus'))}</small><b class="ok">+${fmtNum(calc.marriottBonus)}</b></div>` : ''}
              ${calc?.promoBonus ? `<div><small>${esc(L('限时加赠', 'Promo'))}</small><b class="ok">+${fmtNum(calc.promoBonus)}</b></div>` : ''}
            </div>
            <button type="button" class="btn-gold rd-do-btn" data-rd-do-xfer ${(!gate.unlocked || (!isSb && srcBal < (calc?.fromAmt || step)) || !(calc?.fromAmt > 0)) ? 'disabled' : ''}>
              ${esc(L(`确认转点 ${fmtNum(calc?.fromAmt || 0)} → ${fmtNum(calc?.totalOut || 0)}`, `Transfer ${fmtNum(calc?.fromAmt || 0)} → ${fmtNum(calc?.totalOut || 0)}`))}
            </button>
          </div>
        </section>`;
    }

    const cashSources = ['UR', 'MR', 'TYP', 'C1', 'BILT', 'WF', 'CASH'];
    if (!T.CASHOUT_CONFIG.rates[ui.cashCur]) ui.cashCur = 'MR';
    const remCap = E.ensureCashoutMonth(tr, simYm);
    const cashBal = Math.round(Number(tr.wallet[ui.cashCur] || 0));
    const cashPrev = E.previewCashout(ui.cashCur, ui.cashAmt, mem, simYm, isSb);
    const nonZeroPartner = [...E.HOTEL_CUR_IDS, ...E.FN_CUR_IDS, ...E.BOOKABLE_AIRLINES].filter((k) => Number(tr.wallet[k] || 0) !== 0);

    return `
      ${subNav}
      <div class="rd-two-col">
        <section class="panel rd-sec">
          <div class="rd-sec-head">
            <h3>${ico('wallet', 'sm')} ${esc(L('点数账户', 'Points Wallet'))}</h3>
          </div>
          <div class="rd-wallet-grid">
            ${[...E.BANK_CUR_IDS, 'CASH'].map((id) => {
              const c = T.CURRENCIES[id];
              const bal = Math.round(Number(tr.wallet[id] || 0));
              const earned = Math.round(Number(tr.earned[id] || 0));
              const neg = bal < 0;
              const gInfo = id !== 'CASH' ? E.checkTransferGate(id, mem, isSb) : null;
              return `
                <div class="rd-wcard ${neg ? 'is-neg' : ''}" style="--cc:${c.color}">
                  <div class="rd-wcard-top">
                    ${logoPill(c.logo, c.short, 'sm')}
                    <span class="rd-wcard-name">${esc(L(c.nameZh, c.nameEn))}</span>
                  </div>
                  <div class="rd-wcard-bal">${id === 'CASH' ? `$${fmtNum(bal)}` : fmtNum(bal)}</div>
                  <div class="rd-wcard-meta">
                    <span>${esc(L('累计', 'Earned'))}: ${id === 'CASH' ? `$${fmtNum(earned)}` : fmtK(earned)}</span>
                    ${neg ? `<span class="rd-neg-tag">${esc(L('负点数', 'Debt'))}</span>` : (gInfo && !gInfo.unlocked ? `<span class="rd-lock-tag">${ico('lock', 'xxs')} ${esc(L('未解锁', 'Locked'))}</span>` : '')}
                  </div>
                </div>`;
            }).join('')}
          </div>
          ${nonZeroPartner.length ? `
            <div class="rd-sub-balances-wrap">
              <small class="rd-lbl">${esc(L('已持有的航司里程 / 酒店积分 / 免房券', 'Airline Miles, Hotel Points & Free Night Certs Held'))}</small>
              <div class="rd-sub-balances">
                ${nonZeroPartner.map((id) => {
                  const c = T.CURRENCIES[id];
                  const bal = Math.round(Number(tr.wallet[id] || 0));
                  return `<div class="rd-sbal has ${bal < 0 ? 'neg' : ''}">${logoPill(c.logo, c.short, 'xs')}<div class="rd-sbal-txt"><span>${esc(c.short)}</span><b>${c.kind === 'fn' ? `${bal} FN` : fmtNum(bal)}</b></div></div>`;
                }).join('')}
              </div>
            </div>` : ''}
        </section>

        <section class="panel rd-sec" id="rdCashoutDesk">
          <div class="rd-sec-head">
            <h3>${ico('banknote', 'sm')} ${esc(L('保底变现台', 'Cash Out'))}</h3>
          </div>
          <div class="rd-cap-bar">
            <span>${esc(L(`${simYm} 本月变现额度剩余`, `${simYm} Monthly Cap Left`))}</span>
            <b class="${remCap <= 0 ? 'bad' : 'gold'}">◆${fmtNum(remCap)} / ◆${fmtNum(T.CASHOUT_CONFIG.monthlyCapPts)}</b>
          </div>
          <div class="rd-src-bar">
            ${cashSources.map((id) => `<button type="button" class="f-btn ${ui.cashCur === id ? 'active' : ''}" data-rd-ccur="${id}">${esc(T.CURRENCIES[id].short)}</button>`).join('')}
          </div>
          ${cashPrev ? `
            <div class="rd-gate-banner ${cashPrev.cpp < 0.8 && !cashPrev.isUsd ? 'warn' : (cashPrev.isSchwab ? 'ok' : 'info')}">
              ${ico(cashPrev.isSchwab ? 'landmark' : (cashPrev.cpp < 0.8 && !cashPrev.isUsd ? 'alert-triangle' : 'info'), 'xs')}
              <span>${esc(L(cashPrev.badgeZh, cashPrev.badgeEn))}${!cashPrev.isUsd ? ` · <b>${cashPrev.cpp.toFixed(2)}¢ / pt</b>` : ''}</span>
            </div>
            <div class="rd-xfer-box">
              <div class="rd-xfer-input-row">
                <label class="rd-lbl" for="rdCashAmtInput">${esc(L(`变现数量 · ${progLabel(T.CURRENCIES[ui.cashCur])}`, `Amount · ${T.CURRENCIES[ui.cashCur].short}`))}</label>
                <div class="rd-amt-ctrl">
                  <input type="number" id="rdCashAmtInput" class="rd-num-input" min="${cashPrev.isUsd ? 50 : 5000}" step="${cashPrev.isUsd ? 50 : 5000}" value="${ui.cashAmt}">
                  <div class="rd-quick-row">
                    ${(cashPrev.isUsd ? [100, 250, 500, 1000] : [10000, 25000, 50000, 100000]).map((q) => `<button type="button" class="rd-qbtn" data-rd-camt="${q}">${cashPrev.isUsd ? '$' + q : fmtK(q)}</button>`).join('')}
                  </div>
                </div>
              </div>
              <div class="rd-xfer-summary">
                <div><small>${esc(L('余额', 'Bal'))}</small><b class="${cashBal < ui.cashAmt && !isSb ? 'bad' : ''}">${cashPrev.isUsd ? '$' + fmtNum(cashBal) : fmtNum(cashBal)}</b></div>
                <div><small>${esc(L('折合现金', 'Cash'))}</small><b>$${fmtNum(cashPrev.usdVal)}</b></div>
                <div><small>${esc(L('到账积分', 'Game ◆'))}</small><b class="gold">+◆${fmtNum(cashPrev.gamePts)}${cashPrev.capped ? ` · ${esc(L('已达上限', 'Cap'))}` : ''}</b></div>
              </div>
              <button type="button" class="btn-line rd-do-btn" data-rd-do-cash ${((!isSb && (cashBal < ui.cashAmt || remCap <= 0)) || cashPrev.gamePts <= 0) ? 'disabled' : ''}>
                ${esc(L(`确认变现 +◆${fmtNum(cashPrev.gamePts)}`, `Cash Out +◆${fmtNum(cashPrev.gamePts)}`))}
              </button>
            </div>` : ''}
        </section>
      </div>`;
  }

  // =========================================================================
  // MAIN VIEW RENDER & HOME SUMMARY STRIP
  // =========================================================================
  function render(animMode = 'lobby') {
    cleanupWidgets();
    const view = document.getElementById('view-redeem');
    const root = document.getElementById('redeemContent');
    const heroEl = document.getElementById('redeemHero');
    if (!root || !host) return;

    const mem = host.getMem();
    const tr = E.ensureTravel(mem);
    const inPortal = Boolean(ui.portal);
    view?.classList.toggle('is-portal-open', inPortal);

    document.querySelectorAll('#redeemTabs [data-rtab]').forEach((b) => {
      const on = b.dataset.rtab === ui.tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });

    const colBadge = document.getElementById('rdColCount');
    if (colBadge) {
      colBadge.textContent = String(tr.collectibles.length);
      colBadge.hidden = tr.collectibles.length === 0;
    }

    if (inPortal) {
      if (heroEl) heroEl.innerHTML = '';
      if (ui.portal.kind === 'airline') root.innerHTML = renderAirlinePortal(mem, ui.portal.code);
      else root.innerHTML = renderHotelPortal(mem, ui.portal.chain);
      refreshIcons();
      mountPortalWidgets();
      animateView(animMode === 'lobby' ? 'portal' : animMode);
      return;
    }

    if (heroEl) heroEl.innerHTML = renderSlimBar(mem);
    if (ui.tab === 'flights') root.innerHTML = renderAirlineDirectory(mem);
    else if (ui.tab === 'hotels') root.innerHTML = renderHotelDirectory(mem);
    else if (ui.tab === 'collection') root.innerHTML = renderCollectionTab(mem);
    else root.innerHTML = renderVaultTab(mem);
    refreshIcons();
    animateView(animMode);
  }

  function renderHomeStrip() {
    const el = document.getElementById('homePointsStrip');
    if (!el || !host) return;
    const mem = host.getMem();
    const tr = E.ensureTravel(mem);
    const ur = Math.round(Number(tr.wallet.UR || 0));
    const mr = Math.round(Number(tr.wallet.MR || 0));
    const typ = Math.round(Number(tr.wallet.TYP || 0));
    const c1 = Math.round(Number(tr.wallet.C1 || 0));
    const avgCpp = E.getOverallAvgCpp(mem);
    const totalCities = T.HOTEL_CITIES.length - 1;

    el.innerHTML = `
      <div class="hps-head">
        <div>
          <span class="hps-eyebrow">${esc(L('积分烧点 · 航司与酒店兑换', 'POINTS & TRAVEL'))}</span>
          <div class="hps-bals">
            <span>Chase UR <b>${fmtK(ur)}</b></span>
            <span>AmEx MR <b>${fmtK(mr)}</b></span>
            <span>Citi TYP <b>${fmtK(typ)}</b></span>
            <span>C1 <b>${fmtK(c1)}</b></span>
            <span class="hps-cpp">${esc(L('均价', 'Avg'))} <b class="${cppClass(avgCpp)}">${avgCpp > 0 ? `${avgCpp.toFixed(2)}¢` : '—'}</b></span>
            <span>${ico('globe', 'xs')} <b>${tr.citiesUnlocked.length}/${totalCities}</b></span>
          </div>
        </div>
        <div class="hps-acts">
          <a href="#redeem" class="hps-btn gold" data-hps-tab="flights">${ico('plane', 'xs')} ${esc(L('航司官网', 'Airlines'))}</a>
          <a href="#redeem" class="hps-btn" data-hps-tab="hotels">${ico('building-2', 'xs')} ${esc(L('酒店官网', 'Hotels'))}</a>
          <a href="#redeem" class="hps-btn" data-hps-tab="collection">${ico('ticket', 'xs')} ${esc(L('我的凭证', 'Vouchers'))}</a>
        </div>
      </div>`;
    refreshIcons();
  }

  // =========================================================================
  // EVENT WIRING (Zero Inline Handlers · CSP Strict)
  // =========================================================================
  function bindEvents() {
    const view = document.getElementById('view-redeem');
    if (!view || view.dataset.rdBound) return;
    view.dataset.rdBound = '1';

    document.addEventListener('click', (e) => {
      const hps = e.target.closest('[data-hps-tab]');
      if (hps) {
        ui.tab = hps.dataset.hpsTab || 'flights';
        ui.portal = null;
      }
    });

    window.addEventListener('hashchange', () => {
      if (location.hash !== '#redeem') cleanupWidgets();
    });

    view.addEventListener('pointermove', (e) => {
      if (!motionOn()) return;
      const card = e.target.closest('.rd-pcard, .rd-hpcard');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`);
      card.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`);
    });

    view.addEventListener('submit', (e) => {
      if (e.target.id === 'ptFlightForm' || e.target.id === 'ptHotelForm') {
        e.preventDefault();
        render('search');
      }
    });

    view.addEventListener('click', (e) => {
      const mem = host.getMem();
      const simYm = String(mem.simDate || '2026-05').slice(0, 7);
      const isSb = host.isSandbox();

      const tabBtn = e.target.closest('[data-rtab]');
      if (tabBtn) { setTab(tabBtn.dataset.rtab); return; }

      const gotoBtn = e.target.closest('[data-rd-goto]');
      if (gotoBtn) { setTab(gotoBtn.dataset.rdGoto); return; }

      if (e.target.closest('[data-close-portal]')) { closePortal(); return; }

      const openAir = e.target.closest('[data-open-airline]');
      if (openAir) { openAirlinePortal(openAir.dataset.openAirline, openAir); return; }

      const openHtl = e.target.closest('[data-open-hotel]');
      if (openHtl) { openHotelPortal(openHtl.dataset.openHotel, openHtl); return; }

      const openVch = e.target.closest('[data-open-voucher]');
      if (openVch) {
        const col = E.ensureTravel(mem).collectibles.find((x) => x.id === openVch.dataset.openVoucher);
        if (col) openVoucherModal(col);
        return;
      }

      if (e.target.closest('[data-rd-sb-seed]')) {
        if (!(host.isAdmin ? host.isAdmin() : isSb)) return;
        const tr = E.ensureTravel(mem);
        for (const k of [...E.BANK_CUR_IDS, ...E.HOTEL_CUR_IDS, ...E.BOOKABLE_AIRLINES]) {
          tr.wallet[k] = (tr.wallet[k] || 0) + 500000;
        }
        for (const fk of E.FN_CUR_IDS) tr.wallet[fk] = (tr.wallet[fk] || 0) + 3;
        host.save();
        host.toast(L('Sandbox：已注入全币种 +500k 点数与各集团房券 ×3', 'Sandbox: Seeded +500k points & 3× FNCs'));
        render();
        renderHomeStrip();
        return;
      }

      const sampleRt = e.target.closest('[data-pt-sample]');
      if (sampleRt) {
        const [f, t] = sampleRt.dataset.ptSample.split(':');
        ui.ptFrom = f || ui.ptFrom;
        ui.ptTo = t || ui.ptTo;
        ui.ptQuery = '';
        render('search');
        return;
      }
      const calShift = e.target.closest('[data-pt-cal-shift]');
      if (calShift) {
        ui.ptDate = E.addDaysIso(ui.ptDate, Number(calShift.dataset.ptCalShift || 7));
        render('search');
        return;
      }
      const pickCity = e.target.closest('[data-pt-pick-city]');
      if (pickCity) {
        ui.htlCity = pickCity.dataset.ptPickCity || 'ALL';
        render('search');
        return;
      }
      const jumpDt = e.target.closest('[data-pt-jump-date]');
      if (jumpDt) {
        ui.ptDate = jumpDt.dataset.ptJumpDate;
        render('search');
        return;
      }

      // Level-2 Airline Instant Checkout
      const bookFlt = e.target.closest('[data-pt-book-flt]');
      if (bookFlt) {
        const award = E.resolveAwardById(bookFlt.dataset.ptBookFlt);
        if (!award) return;
        const destObj = E.findDestination(award.to);
        const tierKey = E.seasonForDate(ui.ptDate, destObj?.zone || '');
        const q = E.calcFlightQuote(award, tierKey, ui.ptDate, ui.ptPax);
        if (!q) return;
        const prog = T.CURRENCIES[award.program];
        const op = T.CARRIERS[award.operating];
        const pMeta = (T.AIRLINE_PORTALS || []).find((p) => p.code === award.program);

        openInstantCheckout({
          kind: 'flight',
          targetCur: award.program,
          neededAmt: q.miles,
          brandCta: pMeta?.cta || '#0046AD',
          brandLogo: op?.logo || prog?.logo || '',
          brandShort: op?.code || prog?.short || '',
          seasonTxt: `${cabinLabel(award.cabin)} · ${tierLabel(tierKey)}`,
          title: `${award.from} → ${award.to} · ${L(award.productZh, award.productEn)}`,
          subtitle: `${ui.ptDate} · ${q.depTime} → ${q.arrTime} · ${L(`${ui.ptPax} 人`, `${ui.ptPax} Pax`)} · ${award.flightNo}`,
          costPrimary: `${fmtNum(q.miles)} ${progLabel(prog)}`,
          costSub: `+$${fmtNum(q.yq)}`,
          retailStr: `$${fmtNum(q.cash)}`,
          cpp: q.cpp,
          onCommit: (choice) => {
            const res = E.bookFlight(mem, award, tierKey, simYm, isSb, {
              passengers: ui.ptPax,
              departDate: ui.ptDate,
              fundingPlan: choice.plan,
            });
            if (!res.ok) {
              host.toast(L('出票失败：点数不足或该日期售罄', 'Booking failed: insufficient points or sold out'));
              return res;
            }
            if (res.instantTransfers?.length) {
              for (const x of res.instantTransfers) {
                host.addLog('market', `Instant Convert: ${fmtNum(x.fromAmt)} ${x.from} → ${fmtNum(x.totalOut)} ${x.to}`);
              }
            }
            host.addLog('event', `Boarding Pass: ${award.from}-${award.to} (${award.program}/${award.operating}) · ${fmtNum(q.miles)} mi · ${q.cpp.toFixed(2)}¢`);
            host.onMilestoneUnlocked();
            host.save();
            if (window.USCCG_FX && q.cpp >= 3.5) window.USCCG_FX.launchConfetti(q.cpp >= 8 ? 'UR' : 'SSR');
            render();
            renderHomeStrip();
            return res;
          },
        });
        return;
      }

      const qNights = e.target.closest('[data-pt-nights]');
      if (qNights) {
        const n = Number(qNights.dataset.ptNights || 2);
        ui.htlOut = E.addDaysIso(ui.htlIn, n);
        render('search');
        return;
      }
      const qSeason = e.target.closest('[data-pt-htl-season]');
      if (qSeason) {
        const curN = Math.max(1, Math.min(5, E.diffNightsIso(ui.htlIn, ui.htlOut) || 2));
        ui.htlIn = qSeason.dataset.ptHtlSeason === 'saver' ? '2026-05-12' : '2026-12-24';
        ui.htlOut = E.addDaysIso(ui.htlIn, curN);
        render('search');
        return;
      }

      // Level-2 Hotel Instant Checkout
      const bookHtl = e.target.closest('[data-pt-book-htl]');
      if (bookHtl) {
        const hotel = T.HOTELS.find((h) => h.id === bookHtl.dataset.ptBookHtl);
        if (!hotel) return;
        const preferFn = bookHtl.dataset.ptFn === '1';
        const nights = Math.max(1, Math.min(5, E.diffNightsIso(ui.htlIn, ui.htlOut) || 2));
        const tierKey = E.seasonForDate(ui.htlIn, hotel.city);
        const q = E.calcHotelQuote(hotel, tierKey, nights, mem, ui.htlIn, false, ui.htlRooms);
        if (!q) return;
        const chain = T.CURRENCIES[hotel.chain];
        const hMeta = (T.HOTEL_PORTALS || []).find((p) => p.chain === hotel.chain);
        const fnBal = hotel.fnTier ? Math.round(Number(E.ensureTravel(mem).wallet[hotel.fnTier] || 0)) : 0;

        openInstantCheckout({
          kind: 'hotel',
          targetCur: hotel.chain,
          neededAmt: q.totalPts,
          brandCta: hMeta?.cta || '#1A1C20',
          brandLogo: chain?.logo || '',
          brandShort: chain?.short || hotel.chain,
          heroImg: hotel.img,
          seasonTxt: `${hotel.cat} · ${tierLabel(tierKey)}`,
          title: L(hotel.nameZh, hotel.nameEn),
          subtitle: `${ui.htlIn} → ${ui.htlOut} · ${L(`${nights}晚 · ${ui.htlRooms}间 · ${ui.htlGuests}人`, `${nights}N · ${ui.htlRooms}Rm · ${ui.htlGuests} Guests`)}${q.bonusNight ? ` · ${L(q.bonusNightLabelZh, q.bonusNightLabelEn)}` : ''}`,
          costPrimary: `${fmtNum(q.totalPts)} ${progLabel(chain)}`,
          costSub: `${fmtK(q.nightlyPts)} × ${q.paidNights}${L('晚', 'N')}${ui.htlRooms > 1 ? ` × ${ui.htlRooms}${L('间', 'rm')}` : ''}`,
          retailStr: `$${fmtNum(q.totalCash)}`,
          cpp: q.cpp,
          fnOption: { eligible: q.canUseFn, fnTier: hotel.fnTier, fnBal, preferFn },
          onCommit: (choice) => {
            const useFn = Boolean(choice.useFn);
            const res = E.bookHotel(mem, hotel.id, tierKey, nights, simYm, useFn, isSb, {
              checkIn: ui.htlIn,
              checkOut: ui.htlOut,
              guests: ui.htlGuests,
              rooms: ui.htlRooms,
              fundingPlan: useFn ? null : choice.plan,
            });
            if (!res.ok) {
              host.toast(L('预订失败：积分/房券不足或当日无房', 'Booking failed: insufficient points/FNC or sold out'));
              return res;
            }
            if (res.instantTransfers?.length) {
              for (const x of res.instantTransfers) {
                host.addLog('market', `Instant Convert: ${fmtNum(x.fromAmt)} ${x.from} → ${fmtNum(x.totalOut)} ${x.to}`);
              }
            }
            host.addLog('event', `Hotel Voucher: ${hotel.nameEn} (${nights}N) · ${useFn ? '1 FN' : `${fmtNum(q.totalPts)} ${hotel.chain} · ${q.cpp.toFixed(2)}¢`}`);
            host.onMilestoneUnlocked();
            host.save();
            if (window.USCCG_FX && (useFn || q.cpp >= 2.5)) window.USCCG_FX.launchConfetti(q.cpp >= 4 || useFn ? 'UR' : 'SSR');
            render();
            renderHomeStrip();
            return res;
          },
        });
        return;
      }

      // Vault / Manual Transfer / Cashout / Collection / Milestones
      const vsub = e.target.closest('[data-rd-vsub]');
      if (vsub) { ui.vaultSub = vsub.dataset.rdVsub; render(); return; }
      const bonusBtn = e.target.closest('[data-rd-pick-bonus]');
      if (bonusBtn) {
        const [f, t] = bonusBtn.dataset.rdPickBonus.split(':');
        ui.xferFrom = f; ui.xferTo = t; render(); return;
      }
      const xf = e.target.closest('[data-rd-xfrom]');
      if (xf) { ui.xferFrom = xf.dataset.rdXfrom; ui.xferAmt = ui.xferFrom === 'MARRIOTT' ? 60000 : 30000; render(); return; }
      const xt = e.target.closest('[data-rd-xto]');
      if (xt) { ui.xferTo = xt.dataset.rdXto; render(); return; }
      const xa = e.target.closest('[data-rd-xamt]');
      if (xa) { ui.xferAmt = Number(xa.dataset.rdXamt || 10000); render(); return; }

      if (e.target.closest('[data-rd-do-xfer]')) {
        const calc = E.computeTransferOutput(ui.xferFrom, ui.xferTo, ui.xferAmt, mem, simYm, isSb);
        if (!calc || !calc.gate.unlocked) return;
        showConfirmModal({
          eyebrow: L('转点确认', 'TRANSFER'),
          title: L(`${progLabel(T.CURRENCIES[ui.xferFrom])} → ${progLabel(T.CURRENCIES[ui.xferTo])}`, 'Confirm Transfer'),
          warnText: L('点数转出后不可退回。日常预订也可在航司或酒店结账时随用随兑。', 'Transfers are irreversible. You can also convert on demand at checkout.'),
          summaryRows: [
            [L('转出', 'From'), `${fmtNum(calc.fromAmt)} ${progLabel(T.CURRENCIES[ui.xferFrom])}`, ''],
            [L('到账', 'Receive'), `+${fmtNum(calc.totalOut)} ${progLabel(T.CURRENCIES[ui.xferTo])}`, 'gold'],
          ],
          confirmLabel: L('确认转点', 'Confirm Transfer'),
          onConfirm: () => {
            const res = E.executeTransfer(mem, ui.xferFrom, ui.xferTo, ui.xferAmt, simYm, isSb);
            if (!res.ok) { host.toast(L('转点失败', 'Transfer failed')); return; }
            host.addLog('market', `Transfer: ${fmtNum(res.fromAmt)} ${ui.xferFrom} → ${fmtNum(res.totalOut)} ${ui.xferTo}`);
            host.onMilestoneUnlocked();
            host.save();
            host.toast(L(`转点成功！+${fmtNum(res.totalOut)} ${T.CURRENCIES[ui.xferTo].short}`, `Transferred +${fmtNum(res.totalOut)}!`));
            render();
            renderHomeStrip();
          },
        });
        return;
      }

      const cc = e.target.closest('[data-rd-ccur]');
      if (cc) { ui.cashCur = cc.dataset.rdCcur; ui.cashAmt = ui.cashCur === 'CASH' ? 200 : 25000; render(); return; }
      const ca = e.target.closest('[data-rd-camt]');
      if (ca) { ui.cashAmt = Number(ca.dataset.rdCamt || 10000); render(); return; }

      if (e.target.closest('[data-rd-do-cash]')) {
        const prev = E.previewCashout(ui.cashCur, ui.cashAmt, mem, simYm, isSb);
        if (!prev || prev.gamePts <= 0) return;
        showConfirmModal({
          eyebrow: L('变现确认', 'CASH OUT'),
          title: L(`变现 ${progLabel(T.CURRENCIES[ui.cashCur])}`, 'Confirm Cash Out'),
          warnText: L('直接兑现比例较低，并计入本月 ◆1,000 变现上限。', 'Low cash floor; uses your monthly ◆1,000 cap.'),
          summaryRows: [
            [L('消耗', 'Spend'), prev.isUsd ? `$${fmtNum(prev.amount)}` : `${fmtNum(prev.amount)} ${progLabel(T.CURRENCIES[ui.cashCur])}`, ''],
            [L('折合现金', 'Cash'), `$${fmtNum(prev.usdVal)}`, ''],
            [L('到账积分', 'Game ◆'), `+◆${fmtNum(prev.gamePts)}`, 'gold'],
          ],
          confirmLabel: L(`确认变现 +◆${fmtNum(prev.gamePts)}`, `Cash Out +◆${fmtNum(prev.gamePts)}`),
          onConfirm: () => {
            const res = E.executeCashout(mem, ui.cashCur, ui.cashAmt, simYm, isSb);
            if (!res.ok) { host.toast(L('本月额度已满或余额不足', 'Cap reached or insufficient balance')); return; }
            host.addPoints(res.gamePts);
            host.addLog('market', `Cash Out: ${res.isUsd ? '$' : ''}${fmtNum(res.amount)} ${ui.cashCur} → +◆${fmtNum(res.gamePts)}`, { dPts: res.gamePts });
            host.onMilestoneUnlocked();
            host.save();
            host.renderTop();
            host.toast(L(`变现完成！+◆${fmtNum(res.gamePts)}`, `Cashed out +◆${fmtNum(res.gamePts)}`));
            render();
            renderHomeStrip();
          },
        });
        return;
      }

      const cf = e.target.closest('[data-rd-cflt]');
      if (cf) { ui.colFilter = cf.dataset.rdCflt; render(); return; }
      const mf = e.target.closest('[data-rd-msf]');
      if (mf) { ui.msFilter = mf.dataset.rdMsf; render(); return; }
      const sellBtn = e.target.closest('[data-rd-sell-col]');
      if (sellBtn) { promptSellCollectible(sellBtn.dataset.rdSellCol); }
    });

    view.addEventListener('change', (e) => {
      const id = e.target.id;
      if (id === 'ptFltPax') { ui.ptPax = Number(e.target.value || 1); render('search'); }
      else if (id === 'ptFltCabin') { ui.ptCabin = e.target.value || 'ALL'; render('search'); }
      else if (id === 'ptHtlGuests') { ui.htlGuests = Number(e.target.value || 2); render('search'); }
      else if (id === 'ptHtlRooms') { ui.htlRooms = Number(e.target.value || 1); render('search'); }
      else if (id === 'rdXferAmtInput' || id === 'rdCashAmtInput') { render('none'); }
    });

    view.addEventListener('input', (e) => {
      const id = e.target.id;
      if (id === 'ptHtlQuery') {
        ui.htlQuery = e.target.value;
        const pos = e.target.selectionStart;
        render('none');
        const el = document.getElementById('ptHtlQuery');
        if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} }
      } else if (id === 'rdXferAmtInput') {
        const v = parseInt(e.target.value, 10);
        if (Number.isFinite(v) && v >= 0) {
          ui.xferAmt = v;
          const mem = host.getMem();
          const simYm = String(mem.simDate || '2026-05').slice(0, 7);
          const isSb = host.isSandbox();
          const srcBal = Math.round(Number(E.ensureTravel(mem).wallet[ui.xferFrom] || 0));
          const calc = E.computeTransferOutput(ui.xferFrom, ui.xferTo, ui.xferAmt, mem, simYm, isSb);
          const desk = document.getElementById('rdTransferDesk');
          const sumEl = desk?.querySelector('.rd-xfer-summary');
          const btnEl = desk?.querySelector('[data-rd-do-xfer]');
          if (sumEl && calc) {
            sumEl.innerHTML = `
              <div><small>${esc(L('当前余额', 'Available'))}</small><b class="${srcBal < calc.fromAmt && !isSb ? 'bad' : ''}">${fmtNum(srcBal)}</b></div>
              <div><small>${esc(L('预计到账', 'Receive'))}</small><b class="gold">+${fmtNum(calc.totalOut)} ${esc(progLabel(T.CURRENCIES[ui.xferTo]))}</b></div>
              ${calc.marriottBonus ? `<div><small>${esc(L('满额加赠', '60k Bonus'))}</small><b class="ok">+${fmtNum(calc.marriottBonus)}</b></div>` : ''}
              ${calc.promoBonus ? `<div><small>${esc(L('限时加赠', 'Promo'))}</small><b class="ok">+${fmtNum(calc.promoBonus)}</b></div>` : ''}`;
          }
          if (btnEl && calc) {
            btnEl.disabled = !calc.gate.unlocked || (!isSb && srcBal < calc.fromAmt) || !(calc.fromAmt > 0);
            btnEl.textContent = L(`确认转点 ${fmtNum(calc.fromAmt)} → ${fmtNum(calc.totalOut)}`, `Transfer ${fmtNum(calc.fromAmt)} → ${fmtNum(calc.totalOut)}`);
          }
        }
      } else if (id === 'rdCashAmtInput') {
        const v = parseInt(e.target.value, 10);
        if (Number.isFinite(v) && v >= 0) {
          ui.cashAmt = v;
          const mem = host.getMem();
          const simYm = String(mem.simDate || '2026-05').slice(0, 7);
          const isSb = host.isSandbox();
          const tr = E.ensureTravel(mem);
          const cashBal = Math.round(Number(tr.wallet[ui.cashCur] || 0));
          const remCap = E.ensureCashoutMonth(tr, simYm);
          const prev = E.previewCashout(ui.cashCur, ui.cashAmt, mem, simYm, isSb);
          const desk = document.getElementById('rdCashoutDesk');
          const sumEl = desk?.querySelector('.rd-xfer-summary');
          const btnEl = desk?.querySelector('[data-rd-do-cash]');
          if (sumEl && prev) {
            sumEl.innerHTML = `
              <div><small>${esc(L('余额', 'Bal'))}</small><b class="${cashBal < ui.cashAmt && !isSb ? 'bad' : ''}">${prev.isUsd ? '$' + fmtNum(cashBal) : fmtNum(cashBal)}</b></div>
              <div><small>${esc(L('折合现金', 'Cash'))}</small><b>$${fmtNum(prev.usdVal)}</b></div>
              <div><small>${esc(L('到账积分', 'Game ◆'))}</small><b class="gold">+◆${fmtNum(prev.gamePts)}${prev.capped ? ` · ${esc(L('已达上限', 'Cap'))}` : ''}</b></div>`;
          }
          if (btnEl && prev) {
            btnEl.disabled = (!isSb && (cashBal < ui.cashAmt || remCap <= 0)) || prev.gamePts <= 0;
            btnEl.textContent = L(`确认变现 +◆${fmtNum(prev.gamePts)}`, `Cash Out +◆${fmtNum(prev.gamePts)}`);
          }
        }
      }
    });
  }

  function init(hostApi) {
    host = hostApi;
    bindEvents();
  }

  window.USCCG_REDEEM_UI = Object.freeze({
    init,
    render,
    renderHomeStrip,
    renderMilestonesPane,
    setTab,
    openAirlinePortal,
    openHotelPortal,
    openVoucherModal,
  });
})();
