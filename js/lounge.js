/**
 * USCCG Lounge — four quick DOM mini-games for killing time between banking cycles.
 *   rush  · 账单速付   (tap statements before they go late)      → earns ◆ points
 *   swipe · 刷卡时机   (stop the POS needle inside the APPROVED zone) → earns ◆ points
 *   match · 卡面记忆   (pair real card art against the clock)      → repairs FICO
 *   quiz  · 泥潭考试   (US credit-card rule trivia)               → repairs FICO
 *
 * API: USCCG_LOUNGE.mount(key, hostEl, { t, lang, cards, onEnd(result) }) → { destroy() }
 * Each game renders its own intro → play → calls onEnd(result). The host app renders rewards.
 */
(function () {
  'use strict';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const _perfNow = (typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now.bind(performance) : () => Date.now();
  const _dateNow = Date.now.bind(Date);
  const now = () => _perfNow();

  /* ---------------- Shared chrome ---------------- */
  function hud(host, cells) {
    const el = document.createElement('div');
    el.className = 'lgx-hud';
    el.innerHTML = cells.map((c) => `<div class="lgx-hud-cell ${c.cls || ''}"><small>${esc(c.label)}</small><b data-hud="${c.key}">${esc(c.value)}</b></div>`).join('');
    host.appendChild(el);
    return (key, v) => { const b = el.querySelector(`[data-hud="${key}"]`); if (b) b.textContent = v; };
  }
  function timerBar(host) {
    const el = document.createElement('div');
    el.className = 'lgx-timer';
    el.innerHTML = '<i></i>';
    host.appendChild(el);
    const i = el.firstChild;
    return (k) => { i.style.transform = `scaleX(${Math.max(0, Math.min(1, k))})`; el.classList.toggle('low', k < 0.25); };
  }
  function intro(host, opts, { icon, title, bullets, onStart }) {
    host.innerHTML = `
      <div class="lgx-intro">
        <div class="lgx-intro-ic" aria-hidden="true">${icon}</div>
        <h3>${esc(title)}</h3>
        <ul>${bullets.map((b) => `<li><span class="lgx-bi ${b.cls || ''}">${b.ic}</span><span>${esc(b.tx)}</span></li>`).join('')}</ul>
        <button type="button" class="btn-gold lgx-start">${esc(opts.t('lgStart'))}</button>
        <small class="lgx-kbd-hint">${esc(opts.t('lgSpaceStart'))}</small>
      </div>`;
    const btn = host.querySelector('.lgx-start');
    const go = () => { cleanup(); onStart(); };
    const key = (e) => {
      if (e.code !== 'Space' && e.key !== 'Enter') return;
      const ae = document.activeElement;
      if (ae && ae !== btn && ae.matches && ae.matches('button, a, input, select, textarea')) return;
      e.preventDefault();
      go();
    };
    const cleanup = () => document.removeEventListener('keydown', key);
    btn.addEventListener('click', go);
    document.addEventListener('keydown', key);
    btn.focus({ preventScroll: true });
    return cleanup;
  }
  function countdown(host, t, done) {
    const el = document.createElement('div');
    el.className = 'lgx-count';
    host.appendChild(el);
    let n = 3;
    const step = () => {
      if (n === 0) { el.remove(); done(); return; }
      el.innerHTML = `<b>${n}</b>`;
      el.firstChild.animate([{ transform: 'scale(1.6)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.3 }, { transform: 'scale(0.9)', opacity: 0 }], { duration: 620, easing: 'ease-out' });
      n--;
      tm = setTimeout(step, 620);
    };
    let tm = setTimeout(step, 0);
    return () => clearTimeout(tm);
  }
  const ICON = {
    rush: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" d="M7 3.5h10v17l-2.5-1.5L12 20.5l-2.5-1.5L7 20.5zM9.5 9h5M9.5 12.5h5M9.5 16h3"/></svg>',
    swipe: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" d="M3 6.5h14v10H3zM3 9.5h14M6 13.5h3.5M19.5 8v8M17.5 14l2 2 2-2"/></svg>',
    match: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M3 7.5h11v8H3zM10 4.5h11v8h-4"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M5.5 12.5h3"/></svg>',
    quiz: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" d="M4 5.5h16v11H11l-4 3v-3H4z"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M10 9a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9v.4M12 14.2h.01"/></svg>',
  };

  /* =========================================================
     1) RUSH · 账单速付 — 30s whack-a-statement
     ========================================================= */
  function mountRush(host, opts) {
    const t = opts.t;
    let raf = 0, stopIntro = null, stopCount = null, ended = false;
    const timers = new Set();
    const DURATION = 30000;

    stopIntro = intro(host, opts, {
      icon: ICON.rush, title: t('lgRushTitle'),
      bullets: [
        { ic: '<i class="lgx-chip bill">$</i>', tx: t('lgRushB1') },
        { ic: '<i class="lgx-chip gold">CLI</i>', tx: t('lgRushB2') },
        { ic: '<i class="lgx-chip bad">HP</i>', tx: t('lgRushB3'), cls: 'bad' },
      ],
      onStart: play,
    });

    function play() {
      host.innerHTML = '';
      const set = hud(host, [
        { key: 'score', label: t('lgHudScore'), value: '0', cls: 'big' },
        { key: 'combo', label: t('lgHudCombo'), value: '×1' },
        { key: 'late', label: t('lgHudLate'), value: '0', cls: 'bad' },
      ]);
      const bar = timerBar(host);
      const board = document.createElement('div');
      board.className = 'lgx-rush';
      board.innerHTML = Array.from({ length: 9 }, (_, i) => `<div class="lgx-slot" data-slot="${i}"></div>`).join('');
      host.appendChild(board);
      const slots = [...board.children];

      let score = 0, combo = 0, maxCombo = 0, paid = 0, late = 0, t0 = 0, w0 = 0, nextSpawn = 0;
      if (typeof opts.onStartPlay === 'function') opts.onStartPlay('rush');
      const mult = () => 1 + Math.min(4, Math.floor(combo / 4));
      const refresh = () => { set('score', String(score)); set('combo', `×${mult()}`); set('late', String(late)); };
      const pop = (slot, txt, cls) => {
        const f = document.createElement('span');
        f.className = `lgx-float ${cls}`;
        f.textContent = txt;
        slot.appendChild(f);
        const id = setTimeout(() => f.remove(), 700); timers.add(id);
      };

      function spawn(elapsed) {
        const free = slots.filter((s) => !s.firstElementChild || !s.firstElementChild.classList.contains('lgx-bill'));
        if (!free.length) return;
        const slot = free[Math.floor(Math.random() * free.length)];
        const r = Math.random();
        const kind = r < 0.12 ? 'hp' : r < 0.22 ? 'cli' : 'bill';
        const life = Math.max(900, 1750 - elapsed * 0.028);
        const amt = 20 + Math.floor(Math.random() * 48) * 10;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `lgx-bill k-${kind}`;
        b.style.setProperty('--life', `${life}ms`);
        b.innerHTML = kind === 'hp' ? '<b>HP</b><small>INQUIRY</small>' : kind === 'cli' ? '<b>CLI</b><small>×3</small>' : `<b>$${amt}</b><small>DUE</small>`;
        b.innerHTML += '<i class="lgx-life"></i>';
        slot.innerHTML = '';
        slot.appendChild(b);
        let done = false;
        const triggerBill = (e) => {
          e.preventDefault();
          if (done || ended) return;
          done = true;
          clearTimeout(expire);
          if (kind === 'hp') {
            combo = 0; score = Math.max(0, score - 3);
            pop(slot, '−3', 'bad');
            board.classList.remove('shake'); void board.offsetWidth; board.classList.add('shake');
          } else {
            combo++; maxCombo = Math.max(maxCombo, combo); paid++;
            const g = (kind === 'cli' ? 3 : 1) * mult();
            score += g;
            pop(slot, `+${g}`, kind === 'cli' ? 'gold' : 'ok');
          }
          b.classList.add('hit');
          const id = setTimeout(() => b.remove(), 180); timers.add(id);
          refresh();
        };
        b.addEventListener('pointerdown', triggerBill);
        b.addEventListener('click', (e) => { if (e.detail === 0) triggerBill(e); });
        const expire = setTimeout(() => {
          if (done) return;
          done = true;
          if (kind !== 'hp') { late++; combo = 0; pop(slot, 'LATE', 'bad'); refresh(); }
          b.classList.add('gone');
          const id = setTimeout(() => b.remove(), 200); timers.add(id);
        }, life);
        timers.add(expire);
      }

      stopCount = countdown(host, t, () => {
        t0 = now(); w0 = _dateNow(); nextSpawn = 0;
        const loop = () => {
          if (ended) return;
          const el = now() - t0;
          bar(1 - el / DURATION);
          if (el >= nextSpawn) {
            spawn(el);
            if (el > 12000 && Math.random() < 0.35) spawn(el);
            nextSpawn = el + Math.max(380, 820 - el * 0.014);
          }
          if (el >= DURATION) { finish(); return; }
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      });

      function finish() {
        ended = true;
        bar(0);
        const clientMs = Math.round(now() - t0);
        const wallMs = Math.round(_dateNow() - w0);
        board.querySelectorAll('.lgx-bill').forEach((b) => b.classList.add('gone'));
        const id = setTimeout(() => opts.onEnd({ game: 'rush', score, paid, late, maxCombo, clientMs, wallMs }), 500); timers.add(id);
      }
    }

    return {
      destroy() {
        ended = true; cancelAnimationFrame(raf);
        timers.forEach((id) => clearTimeout(id));
        if (stopIntro) stopIntro();
        if (stopCount) stopCount();
      },
    };
  }

  /* =========================================================
     2) SWIPE · 刷卡时机 — 8 swipes on a POS terminal
     ========================================================= */
  function mountSwipe(host, opts) {
    const t = opts.t;
    let raf = 0, ended = false, stopIntro = null, keyFn = null;
    const timers = new Set();
    const ROUNDS = 8;

    stopIntro = intro(host, opts, {
      icon: ICON.swipe, title: t('lgSwipeTitle'),
      bullets: [
        { ic: '<i class="lgx-zone-ic"></i>', tx: t('lgSwipeB1') },
        { ic: '<i class="lgx-chip gold">3</i>', tx: t('lgSwipeB2') },
        { ic: '<kbd>Space</kbd>', tx: t('lgSwipeB3') },
      ],
      onStart: play,
    });

    function play() {
      host.innerHTML = '';
      const set = hud(host, [
        { key: 'score', label: t('lgHudScore'), value: '0', cls: 'big' },
        { key: 'round', label: t('lgHudRound'), value: `1/${ROUNDS}` },
        { key: 'perfect', label: 'PERFECT', value: '0', cls: 'gold' },
      ]);
      const pos = document.createElement('div');
      pos.className = 'lgx-pos';
      pos.innerHTML = `
        <div class="lgx-pos-screen"><span class="lgx-lcd" data-lcd>INSERT · TAP · SWIPE</span><span class="lgx-lcd-sub" data-lcdsub>USCCG POS-26</span></div>
        <div class="lgx-track"><span class="lgx-zone" data-zone><i></i></span><span class="lgx-needle" data-needle></span></div>
        <div class="lgx-track-ticks"><span>DECLINED</span><span>APPROVED</span><span>DECLINED</span></div>
        <button type="button" class="lgx-swipe-btn" data-pos-swipe>${esc(t('lgSwipeBtn'))}</button>`;
      host.appendChild(pos);
      const zone = pos.querySelector('[data-zone]');
      const needle = pos.querySelector('[data-needle]');
      const lcd = pos.querySelector('[data-lcd]');
      const lcdSub = pos.querySelector('[data-lcdsub]');
      const btn = pos.querySelector('[data-pos-swipe]');

      let round = 0, score = 0, perfect = 0, miss = 0;
      let zx = 0.5, zw = 0.26, speed = 0.9, x = 0, dir = 1, last = 0, locked = false;
      const playT0 = now(), playW0 = _dateNow();
      if (typeof opts.onStartPlay === 'function') opts.onStartPlay('swipe');

      function setupRound() {
        zw = Math.max(0.09, 0.26 - round * 0.022);
        zx = zw / 2 + 0.06 + Math.random() * (0.88 - zw);
        speed = 0.85 + round * 0.13;
        zone.style.left = `${(zx - zw / 2) * 100}%`;
        zone.style.width = `${zw * 100}%`;
        x = Math.random() < 0.5 ? 0 : 1; dir = x === 0 ? 1 : -1;
        locked = false;
        set('round', `${round + 1}/${ROUNDS}`);
        lcd.textContent = 'READY'; lcdSub.textContent = `ROUND ${round + 1}`;
        pos.classList.remove('ok', 'bad', 'perfect');
      }
      function hit() {
        if (locked || ended) return;
        locked = true;
        const d = Math.abs(x - zx);
        let g = 0, cls = 'bad', msg = 'DECLINED';
        if (d <= zw * 0.18) { g = 3; perfect++; cls = 'perfect'; msg = 'APPROVED ★'; }
        else if (d <= zw / 2) { g = 1; cls = 'ok'; msg = 'APPROVED'; }
        else miss++;
        score += g;
        set('score', String(score)); set('perfect', String(perfect));
        pos.classList.add(cls);
        lcd.textContent = msg; lcdSub.textContent = g ? `+${g}` : 'TRY AGAIN';
        round++;
        const id = setTimeout(() => { if (round >= ROUNDS) finish(); else setupRound(); }, 750); timers.add(id);
      }
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); hit(); });
      btn.addEventListener('click', (e) => { if (e.detail === 0) { e.preventDefault(); hit(); } });
      keyFn = (e) => { if (e.code === 'Space') { e.preventDefault(); hit(); } };
      document.addEventListener('keydown', keyFn);

      setupRound();
      last = now();
      const loop = () => {
        if (ended) return;
        const n = now(), dt = Math.min(0.05, (n - last) / 1000); last = n;
        if (!locked) {
          x += dir * speed * dt;
          if (x >= 1) { x = 1; dir = -1; } else if (x <= 0) { x = 0; dir = 1; }
        }
        needle.style.left = `${x * 100}%`;
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);

      function finish() {
        ended = true;
        cancelAnimationFrame(raf);
        if (keyFn) { document.removeEventListener('keydown', keyFn); keyFn = null; }
        opts.onEnd({ game: 'swipe', score, perfect, miss, rounds: ROUNDS, clientMs: Math.round(now() - playT0), wallMs: Math.round(_dateNow() - playW0) });
      }
    }

    return {
      destroy() {
        ended = true; cancelAnimationFrame(raf);
        timers.forEach((id) => clearTimeout(id));
        if (keyFn) document.removeEventListener('keydown', keyFn);
        if (stopIntro) stopIntro();
      },
    };
  }

  /* =========================================================
     3) MATCH · 卡面记忆 — 8 pairs of real card art in 60s
     ========================================================= */
  function mountMatch(host, opts) {
    const t = opts.t;
    let raf = 0, ended = false, stopIntro = null;
    const timers = new Set();
    const LIMIT = 60000;

    stopIntro = intro(host, opts, {
      icon: ICON.match, title: t('lgMatchTitle'),
      bullets: [
        { ic: '<i class="lgx-chip">8</i>', tx: t('lgMatchB1') },
        { ic: '<i class="lgx-chip gold">≤14</i>', tx: t('lgMatchB2') },
        { ic: '<i class="lgx-chip">60s</i>', tx: t('lgMatchB3') },
      ],
      onStart: play,
    });

    function play() {
      host.innerHTML = '';
      const set = hud(host, [
        { key: 'pairs', label: t('lgHudPairs'), value: '0/8', cls: 'big' },
        { key: 'moves', label: t('lgHudMoves'), value: '0' },
        { key: 'time', label: t('lgHudTime'), value: '60' },
      ]);
      const bar = timerBar(host);
      const pool = shuffle((opts.cards || []).filter((c) => c && c.img)).slice(0, 8);
      while (pool.length < 8) pool.push({ id: `x${pool.length}`, img: '', name: `#${pool.length + 1}` });
      const deck = shuffle(pool.flatMap((c, i) => [{ k: i, c }, { k: i, c }]));
      const grid = document.createElement('div');
      grid.className = 'lgx-match';
      grid.innerHTML = deck.map((d, i) => `
        <button type="button" class="lgx-mcard" data-i="${i}" aria-label="Card ${i + 1}">
          <span class="lgx-mface back"><img src="assets/usccg-bank-logo-white.png" alt="" decoding="async"></span>
          <span class="lgx-mface front" aria-hidden="true">${d.c.img ? `<img src="${esc(d.c.img)}" alt="${esc(d.c.name)}" loading="eager" decoding="async">` : `<b>${esc(d.c.name)}</b>`}</span>
        </button>`).join('');
      host.appendChild(grid);
      const els = [...grid.children];

      const setCardUp = (el, up) => {
        el.classList.toggle('up', up);
        const front = el.querySelector('.lgx-mface.front');
        if (front) front.setAttribute('aria-hidden', String(!up));
      };

      let open = [], pairs = 0, moves = 0, t0 = 0, w0 = 0, busy = true;
      if (typeof opts.onStartPlay === 'function') opts.onStartPlay('match');
      els.forEach((el, i) => el.addEventListener('click', () => {
        if (busy || ended || el.classList.contains('up') || open.length >= 2) return;
        setCardUp(el, true);
        open.push(i);
        if (open.length === 2) {
          moves++; set('moves', String(moves));
          const [a, b] = open;
          if (deck[a].k === deck[b].k) {
            pairs++; set('pairs', `${pairs}/8`);
            els[a].classList.add('done'); els[b].classList.add('done');
            open = [];
            if (pairs === 8) { const id = setTimeout(finish, 450); timers.add(id); }
          } else {
            busy = true;
            const id = setTimeout(() => { setCardUp(els[a], false); setCardUp(els[b], false); open = []; busy = false; }, 720);
            timers.add(id);
          }
        }
      }));

      // Brief peek so the round starts fair, then go
      els.forEach((el) => setCardUp(el, true));
      const peek = setTimeout(() => {
        els.forEach((el) => setCardUp(el, false));
        busy = false;
        t0 = now(); w0 = _dateNow();
        const loop = () => {
          if (ended) return;
          const el = now() - t0;
          bar(1 - el / LIMIT);
          set('time', String(Math.max(0, Math.ceil((LIMIT - el) / 1000))));
          if (el >= LIMIT) { finish(); return; }
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      }, 1400);
      timers.add(peek);

      function finish() {
        if (ended) return;
        ended = true;
        cancelAnimationFrame(raf);
        const clientMs = t0 ? Math.round(now() - t0) : 0;
        const wallMs = w0 ? Math.round(_dateNow() - w0) : 0;
        opts.onEnd({ game: 'match', pairs, moves, secs: Math.round(clientMs / 1000), clientMs, wallMs });
      }
    }

    return {
      destroy() {
        ended = true; cancelAnimationFrame(raf);
        timers.forEach((id) => clearTimeout(id));
        if (stopIntro) stopIntro();
      },
    };
  }

  /* =========================================================
     4) QUIZ · 泥潭考试 — 5 rule questions, 15s each (56-question bank)
     ========================================================= */
  const QUIZ = [
    // Chase Rules & Cards
    { zh: ['Chase 5/24 统计的是？', ['过去 24 个月内新开的个人卡（含其他银行）', '只统计 Chase 自家卡', '过去 24 个月的硬查询次数', '所有商业卡']],
      en: ['What does Chase 5/24 count?', ['Personal cards opened in 24 months (any bank)', 'Only Chase cards', 'Hard pulls in 24 months', 'All business cards']] },
    { zh: ['下列哪张商业卡会计入 5/24？', ['Capital One Spark', 'Chase Ink Preferred', 'AmEx Business Gold', 'Citi AAdvantage Business']],
      en: ['Which business card counts toward 5/24?', ['Capital One Spark', 'Chase Ink Preferred', 'AmEx Business Gold', 'Citi AAdvantage Business']] },
    { zh: ['Chase 2/30 规则是？', ['30 天内最多申请 2 张 Chase 卡', '30 天内必须刷 2 笔', '2 年内 30 张卡', '30 岁以下限 2 张']],
      en: ['Chase 2/30 means…', ['Max 2 Chase apps per 30 days', 'Swipe twice per 30 days', '30 cards in 2 years', 'Under-30 limit of 2']] },
    { zh: ['如何获得已停申的 Chase Ritz-Carlton（栗子卡）？', ['持有 Chase 万豪个人卡满 12 个月后转卡升级', '直接在官网提交公开申请', '用 Chase Freedom 直接转卡', '在 AmEx 官网申请转卡']],
      en: ['How do you obtain the Chase Ritz-Carlton Card?', ['Product change a personal Chase Marriott card after 12 months', 'Apply directly online', 'Product change from Chase Freedom', 'Upgrade from AmEx Marriott']] },
    { zh: ['下列哪张 Chase Ink 商业卡不能转卡且点数不能转 UR 伙伴？', ['Chase Ink Premier', 'Chase Ink Cash', 'Chase Ink Unlimited', 'Chase Ink Preferred']],
      en: ['Which Chase Ink card cannot product change or transfer points to UR partners?', ['Chase Ink Premier', 'Chase Ink Cash', 'Chase Ink Unlimited', 'Chase Ink Preferred']] },
    { zh: ['旧版无年费 Chase Freedom (Visa) 相比 Freedom Flex (MC) 的独有优势之一是？', ['可在只收 Visa 的 Costco 店内使用季度 5×', '年费更低（负年费）', '自带蓝宝石休息室', '无境外交易手续费']],
      en: ['What is a classic perk of the OG Visa Chase Freedom over Freedom Flex?', ['Usable in-store at Visa-only Costco during 5× quarters', 'Negative annual fee', 'Includes Sapphire Lounge access', 'No foreign transaction fee']] },
    { zh: ['Chase World of Hyatt 个人卡每年自动赠送几晚定级房晚（ENC）？', ['5 晚', '15 晚', '2 晚', '10 晚']],
      en: ['How many qualifying night credits (ENCs) does the personal Chase Hyatt card grant yearly?', ['5 nights', '15 nights', '2 nights', '10 nights']] },
    { zh: ['Chase 体系中，哪家酒店伙伴被公认为 UR 点数价值最高？', ['World of Hyatt（凯悦）', 'Marriott Bonvoy（万豪）', 'IHG One Rewards（洲际）', 'Hilton Honors（希尔顿）']],
      en: ['Which Chase UR hotel transfer partner is widely valued highest per point?', ['World of Hyatt', 'Marriott Bonvoy', 'IHG One Rewards', 'Hilton Honors']] },
    { zh: ['Chase Sapphire Preferred (CSP) 租车保险属于？', ['Primary CDW（主险）', 'Secondary CDW（次险）', '完全不含租车险', '仅限商业租车']],
      en: ['What rental car collision coverage does Chase Sapphire Preferred provide?', ['Primary CDW', 'Secondary CDW', 'None at all', 'Business rentals only']] },
    { zh: ['美卡论坛常说的「MDD」（Modified Double Dip）原本用于突破哪家银行限制？', ['Chase 蓝宝石系列 / 5/24 边界连申', 'Discover 首年双倍返现', 'Wells Fargo 1/6 规则', 'Barclays 6/24 规则']],
      en: ['"MDD" (Modified Double Dip) was famously used to bypass restrictions at which issuer?', ['Chase (Sapphire / 5/24 edge)', 'Discover Cashback Match', 'Wells Fargo 1/6', 'Barclays 6/24']] },
    { zh: ['Chase Ink Cash (CIC) 的 5× UR 返点主要涵盖哪类消费？', ['办公用品店、网络、手机与有线电视', '超市与餐厅', '机票与酒店', '所有消费无差别 5×']],
      en: ['Which categories earn 5× UR on the Chase Ink Cash?', ['Office supply stores, internet, phone & cable', 'Groceries & dining', 'Flights & hotels', 'Everything everywhere']] },
    { zh: ['持有 Chase 商业卡（如 Ink 系列）获批后，通常会计入个人 5/24 吗？', ['不计入，但申请时本身受 5/24 审核限制', '既计入又受限制', '既不计入也完全不受 5/24 限制', '仅在关卡后计入']],
      en: ['Do Chase Ink business cards add to your 5/24 count once approved?', ['No, though Chase still checks 5/24 to approve them', 'Yes, they always add to 5/24', 'No, and Chase ignores 5/24 when applying', 'Only after closing the card']] },
    { zh: ['Chase Aeroplan (AC) 卡持卡即赠送哪家航司的 25K 精英会籍？', ['加拿大航空 Air Canada', '美联航 United Airlines', '美国航空 American Airlines', '全日空 ANA']],
      en: ['The Chase Aeroplan Card automatically grants 25K elite status with which airline?', ['Air Canada', 'United Airlines', 'American Airlines', 'ANA']] },

    // AmEx Rules & Cards
    { zh: ['AmEx 信用卡（不含签账卡）最多同时持有几张？', ['5 张', '3 张', '4 张', '10 张']],
      en: ['Max AmEx credit cards (charge cards excluded)?', ['5', '3', '4', '10']] },
    { zh: ['近期 AmEx 签账卡槽收紧后，社区常按哪套卡槽组合规划持卡？', ['5 信用卡 + 5 签账卡（各自独立计槽）', '总共只能持有 2 张 AmEx 卡', '信用卡不限张数', '签账卡计入 2/90 限制']],
      en: ['Under tightened AmEx slot limits, how are credit & charge card caps commonly tracked?', ['5 credit cards + 5 charge cards (separate pools)', 'Max 2 AmEx cards total', 'Unlimited credit cards', 'Charge cards count toward 2/90']] },
    { zh: ['AmEx 2/90：90 天内最多批几张信用卡？', ['2 张', '1 张', '3 张', '5 张']],
      en: ['AmEx 2/90: max credit card approvals in 90 days?', ['2', '1', '3', '5']] },
    { zh: ['AmEx 老客户再申请新的 AmEx 个人或商业卡时，通常会产生？', ['Soft Pull（0 Hard Pull，不扣硬查询）', '三家信用局各拉 1 次 HP', '固定产生 2 次 HP', '必须寄送纸质信件']],
      en: ['When existing AmEx cardholders apply for another AmEx card, it is usually a…', ['Soft pull (0 Hard Pull)', 'Triple-bureau hard pull', 'Double hard pull', 'Paper mail verification']] },
    { zh: ['AmEx「终身一次」指的是？', ['同一张卡的开卡奖励一生只能拿一次', '一生只能申请一次 AmEx', '每年只能申一张', '只能 Recon 一次']],
      en: ['AmEx "once per lifetime" means…', ['Each card\'s welcome bonus can be earned once', 'You can apply to AmEx once', 'One app per year', 'One Recon only']] },
    { zh: ['AmEx 申请时出现「弹窗」（Pop-Up Jail）意味着？', ['本次申请拿不到开卡奖励，但取消不拉 HP', '已经秒批且翻倍奖励', '必须立刻上传护照', '额度翻倍']],
      en: ['An AmEx "pop-up" (PUJ) during apply means…', ['No welcome bonus, and canceling costs 0 HP', 'Instant approval with 2× SUB', 'Passport upload required', 'Double credit limit']] },
    { zh: ['泥潭常说的 AmEx「NLL」链接代表什么？', ['No Lifetime Language（无终身一次限制的定向链接）', 'No Late Limit（免逾期费）', 'New Lounge Line（新休息室通道）', 'No Limit Loan（无限额贷款）']],
      en: ['What does an AmEx "NLL" link stand for?', ['No Lifetime Language (bypasses once-per-lifetime)', 'No Late Limit', 'New Lounge Line', 'No Limit Loan']] },
    { zh: ['FR（Financial Review）中填写 4506-C 表的作用？', ['授权银行向 IRS 调取报税记录', '申请提额', '关闭账户', '更改地址']],
      en: ['In a Financial Review, Form 4506-C…', ['Lets the bank pull your IRS tax transcript', 'Requests a CLI', 'Closes the account', 'Changes address']] },
    { zh: ['AmEx Hilton Aspire 持卡即赠送希尔顿哪一级别会籍？', ['Diamond（钻石会籍）', 'Gold（金卡会籍）', 'Silver（银卡会籍）', '仅送积分不送会籍']],
      en: ['Which Hilton Honors status comes automatically with the AmEx Hilton Aspire?', ['Diamond', 'Gold', 'Silver', 'None — points only']] },
    { zh: ['哪张无年费 AmEx 卡常被用来保住 MR 点数不过期且万物 2×？', ['AmEx Blue Business Plus (BBP)', 'AmEx Blue Cash Everyday', 'AmEx Hilton Honors 无年费版', 'AmEx Delta Blue']],
      en: ['Which $0-AF AmEx card keeps MR points alive while earning 2× on everything?', ['AmEx Blue Business Plus (BBP)', 'AmEx Blue Cash Everyday', 'AmEx Hilton Honors ($0 AF)', 'AmEx Delta Blue']] },
    { zh: ['AmEx Platinum for Charles Schwab 的独家特色之一是？', ['可将 MR 点数按 1.1¢ 兑换入嘉信理财账户', '免收 $895 年费', '赠送希尔顿钻石会籍', '吃饭 5× MR']],
      en: ['What is a signature perk of the Charles Schwab AmEx Platinum?', ['Cash out MR points at 1.1¢ into a Schwab account', 'No annual fee', 'Hilton Diamond status', '5× MR on dining']] },
    { zh: ['AmEx Business Platinum 在 AmEx Travel 用 MR 订指定航司机票可享多少点数返还？', ['35%', '50%', '10%', '15%']],
      en: ['What points rebate does AmEx Business Platinum give on qualifying airline MR bookings?', ['35%', '50%', '10%', '15%']] },
    { zh: ['AmEx 签账卡（如白金/金卡/绿卡）能否转卡成 AmEx Hilton 信用卡？', ['不能，签账卡与联名信用卡分属不同产品线', '可以，只要持卡满 1 个月', '可以，且再拿一次开卡奖', '只能降级不能升级']],
      en: ['Can an AmEx charge card (Gold/Platinum) product change into an AmEx Hilton card?', ['No — charge and co-brand credit cards are separate families', 'Yes, after 1 month', 'Yes, with a new welcome bonus', 'Downgrades only']] },
    { zh: ['在 AmEx 拿到开卡奖励后不满 12 个月就关卡，最容易触发什么惩罚？', ['Clawback（爬回开卡奖励）并可能进弹窗监狱', '信用分直接加 50 分', '自动退还两年年费', '赠送 Retention Offer']],
      en: ['Closing an AmEx card within 12 months of earning a SUB risks…', ['Bonus clawback & Pop-Up Jail', '+50 FICO boost', '2-year fee refund', 'Automatic retention offer']] },

    // Citi Rules & Cards
    { zh: ['Citi 1/8 规则：8 天内最多申请几张 Citi 卡？', ['1 张', '2 张', '3 张', '不限']],
      en: ['Citi 1/8: max Citi apps within 8 days?', ['1', '2', '3', 'Unlimited']] },
    { zh: ['Citi 65 天内最多申请几张卡？', ['2 张', '1 张', '3 张', '5 张']],
      en: ['Citi: max apps within 65 days?', ['2', '1', '3', '5']] },
    { zh: ['Citi Custom Cash 每账单周期最高消费类别 5× TYP 的消费上限是多少？', ['$500 / 账单月', '$2,500 / 账单月', '$1,500 / 季度', '无上限']],
      en: ['What is the spending cap for 5× TYP on Citi Custom Cash?', ['$500 per billing cycle', '$2,500 per billing cycle', '$1,500 per quarter', 'Unlimited']] },
    { zh: ['Citi Strata Premier（原 Premier）在哪些高频日常类别享 3× TYP？', ['餐饮、超市、加油/充电、机票与酒店', '仅限航空与酒店', '仅限办公用品店', '所有消费一律 3×']],
      en: ['Which everyday categories earn 3× TYP on Citi Strata Premier?', ['Dining, supermarkets, gas/EV, air travel & hotels', 'Airlines & hotels only', 'Office supply stores only', 'All purchases']] },
    { zh: ['Citi AAdvantage 联名卡持卡满一年后，通常可以降级转成哪类无年费 Citi 卡？', ['Citi Double Cash / Citi Custom Cash', 'Chase Freedom Flex', 'AmEx Blue Cash Everyday', '完全不允许任何转卡']],
      en: ['After 12 months, Citi AAdvantage personal cards can typically downgrade to…', ['Citi Double Cash or Citi Custom Cash', 'Chase Freedom Flex', 'AmEx Blue Cash Everyday', 'No product changes allowed']] },
    { zh: ['以下哪张昔日 Citi 神卡在 2025 年停发并移除了 TYP 兑换返 10% 的神技？', ['Citi Rewards+', 'Citi Double Cash', 'Citi Custom Cash', 'Citi Strata Premier']],
      en: ['Which Citi card was discontinued in 2025 with its 10% TYP redemption rebate removed?', ['Citi Rewards+', 'Citi Double Cash', 'Citi Custom Cash', 'Citi Strata Premier']] },

    // BoA, Capital One, US Bank, Wells Fargo, Barclays, Bilt
    { zh: ['BoA 2/3/4 里的「3」对应哪个时间窗口？', ['12 个月', '3 个月', '24 个月', '30 天']],
      en: ['In BoA 2/3/4, the "3" refers to which window?', ['12 months', '3 months', '24 months', '30 days']] },
    { zh: ['BoA Preferred Rewards 最高档 Platinum Honors（$100k 砖）给返现卡加多少比例？', ['+75%（如 3% → 5.25%，1.5% → 2.625%）', '+25%', '+50%', '+100%']],
      en: ['How much bonus does BoA Preferred Rewards Platinum Honors ($100k) add to rewards?', ['+75% (e.g., 3% → 5.25%, 1.5% → 2.625%)', '+25%', '+50%', '+100%']] },
    { zh: ['Capital One 一般多久才批一张新卡？', ['6 个月', '1 个月', '3 个月', '24 个月']],
      en: ['Capital One usually approves one card every…', ['6 months', '1 month', '3 months', '24 months']] },
    { zh: ['申请 Capital One 信用卡在美卡圈最臭名昭著的特点是？', ['三大信用局（EX/EQ/TU）全部拉一遍硬查询', '永远不批超过 $500 额度', '必须到实体网点面试', '只能用支票还款']],
      en: ['What is Capital One famously notorious for when you apply for a credit card?', ['Pulling all three credit bureaus (EX, EQ & TU)', 'Never approving over $500 limit', 'Requiring an in-branch interview', 'Accepting check payments only']] },
    { zh: ['Capital One Venture X 在 2026 年 2 月落地的主要福利削弱是？', ['取消主卡免费带人与副卡免费休息室（副卡需 $125）', '取消每年 $300 旅行报销', '将基础返点从 2× 砍成 1×', '年费涨至 $995']],
      en: ['What major nerf hit Capital One Venture X in February 2026?', ['Removed free lounge guests & free AU lounge access ($125/yr)', 'Eliminated the $300 travel credit', 'Cut base earning from 2× to 1×', 'Raised annual fee to $995']] },
    { zh: ['US Bank Altitude Reserve (UAR) 在 2025 年底跌落神坛的核心原因是？', ['RTR 兑换从 1.5¢ 砍至 1.0¢ 且移动支付 3× 限额 $5k/月', '年费涨至 $1,000', '强制转为 Discover 网络', '取消了 Apple Pay 支持']],
      en: ['Why did US Bank Altitude Reserve (UAR) fall from grace in late 2025?', ['RTR cut from 1.5¢ to 1.0¢ & 3× mobile wallet capped at $5k/mo', 'Annual fee raised to $1,000', 'Switched to Discover network', 'Dropped Apple Pay support']] },
    { zh: ['US Bank 申请信用卡时常被提到的风控门槛「0/12」是指？', ['近 12 个月内新开个人卡尽量为 0–1 张', '12 天内不能消费超过 0 元', '账户余额须连续 12 个月为 $0', '12 年内不能销卡']],
      en: ['US Bank\'s strict "0/12" underwriting preference refers to…', ['Having 0–1 new personal cards opened in the last 12 months', 'Spending $0 for 12 days', 'Keeping $0 balance for 12 months', 'Closing 0 cards in 12 years']] },
    { zh: ['US Bank Altitude Connect 改版后的最大逆袭亮点是？', ['降为 $0 年费却仍送每年 4 次带餐厅 PPS 休息室', '所有消费无脑 5% 返现', '赠送凯悦环球客会籍', '免除所有机票税费']],
      en: ['What made the revamped US Bank Altitude Connect a surprise favorite?', ['$0 annual fee while still giving 4 Priority Pass visits (incl. restaurants)', 'Flat 5% cashback everywhere', 'Hyatt Globalist status', 'Zero airline taxes']] },
    { zh: ['Barclays 通常对什么敏感？', ['24 个月内新开个人卡 ≥6 张（6/24）', '持有 AmEx 卡', '收入低于 5 万', '使用率 0%']],
      en: ['Barclays is usually sensitive to…', ['6+ new personal cards in 24 months (6/24)', 'Holding AmEx', 'Income under $50k', '0% utilization']] },
    { zh: ['已绝版的巴克莱红飞（Aviator Red）在泥潭被称为「刷一笔神车」是因为？', ['任意消费 1 笔并交年费即可拿到 60k–70k AA 里程', '每刷一笔送 1 张机票', '只能刷一笔就会自动锁卡', '消费 1 笔永久免年费']],
      en: ['Why was the Barclays Aviator Red famously called the "one-purchase legend"?', ['Making just 1 purchase (+ AF) earned 60k–70k AA miles', 'Every purchase gave a free flight', 'The card locked after one swipe', 'One purchase waived the fee forever']] },
    { zh: ['Wells Fargo 新卡规则常被称为？', ['1/6（每 6 个月最多批 1 张）', '5/24', '2/90', '6/24']],
      en: ['Wells Fargo\'s new-card rule is often called…', ['1/6 (max 1 approval per 6 months)', '5/24', '2/90', '6/24']] },
    { zh: ['Bilt 2.0 新系列（Blue / Obsidian / Palladium）引发社区争议的主要变化是？', ['交房租引入 3% 手续费，需靠消费攒 Bilt Cash 对冲', '不再支持任何航空转点', '改为只接受支票申请', '强制绑定 5 年合约']],
      en: ['What sparked major debate around the Bilt 2.0 card lineup?', ['3% rent/mortgage fee offset via complex Bilt Cash earning', 'Removed all airline transfers', 'Check-only applications', 'Mandatory 5-year contract']] },
    { zh: ['Robinhood Gold 卡凭借什么在 2025–2026 成为现象级一卡流？', ['搭配 Gold 会员享万物无脑 3% 返现 + 无限虚拟卡', '免费赠送全球头等舱机票', '每季度 10% 轮换返现', '0 门槛直接送 $500 开卡现金']],
      en: ['What made the Robinhood Gold Card a viral one-card favorite in 2025–2026?', ['Flat 3% cashback on everything (with Gold membership) + virtual cards', 'Free first-class flights', '10% rotating quarterly categories', 'Instant $500 cash bonus']] },
    { zh: ['Discover it 之所以被公认为留学生第一启蒙神卡，核心亮点是？', ['无信用记录门槛友好 + 首年返现翻倍（季度 5% 变 10%）', '自带全球 PPS 贵宾室', '可直接 1:1 转凯悦积分', '永远无上限万物 3%']],
      en: ['Why is Discover it famous as the #1 starter card for students/newcomers?', ['Beginner-friendly approval + 1st-year Cashback Match (5% → 10%)', 'Unlimited Priority Pass lounges', '1:1 transfers to Hyatt', 'Flat 3% cashback forever']] },

    // Core Credit Score, Strategy & Forum Terms
    { zh: ['硬查询（HP）影响 FICO 评分大约多久？', ['12 个月（信报保留 24 个月）', '3 个月', '5 年', '永久']],
      en: ['How long does a hard pull affect FICO scoring?', ['12 months (stays on report 24 months)', '3 months', '5 years', 'Forever']] },
    { zh: ['FICO 中权重最高的两项是？', ['还款记录（35%）+ 额度使用率（30%）', '账龄 + 信用组合', '硬查询 + 账龄', '收入 + 存款']],
      en: ['The two heaviest FICO factors?', ['Payment history (35%) + utilization (30%)', 'Age + mix', 'Inquiries + age', 'Income + savings']] },
    { zh: ['账单日报告的使用率最理想大约是？', ['1%–9%（经典 AZEO 策略）', '30%–50%', '70% 以上', '越高越好']],
      en: ['Ideal reported utilization is roughly…', ['1%–9% (classic AZEO strategy)', '30%–50%', '70%+', 'The higher the better']] },
    { zh: ['被拒后打电话请求人工复审叫？', ['Recon（Reconsideration）', 'PC', 'Retention', 'MS']],
      en: ['Calling to ask for a manual re-review after a denial is…', ['Recon (Reconsideration)', 'PC', 'Retention', 'MS']] },
    { zh: ['满年出年费时找客服商量减免或要留存奖励，在美卡圈叫？', ['Retention Offer（化缘）', 'Hard Pull', 'Balance Transfer', 'Chargeback']],
      en: ['Asking a bank for a fee waiver or bonus at anniversary to keep a card is called…', ['Retention Offer', 'Hard Pull', 'Balance Transfer', 'Chargeback']] },
    { zh: ['「PC」在美卡语境里指？', ['同银行产品转换（Product Change，通常 0 HP）', '个人电脑', '提前还款', '取现']],
      en: ['In card lingo, "PC" means…', ['Product Change within an issuer (typically 0 HP)', 'Personal computer', 'Prepayment', 'Cash advance']] },
    { zh: ['零年费「抽屉卡」为什么要偶尔刷一笔？', ['防止长期不用被银行自动关卡（保留账龄与额度）', '每次刷卡直接涨 20 分', '可以再拿一次开卡奖', '免除境外手续费']],
      en: ['Why swipe a $0-AF drawer card occasionally?', ['Prevent inactivity auto-closure (preserves age & credit line)', 'Adds +20 FICO per swipe', 'Earns another SUB', 'Waives foreign fees']] },
    { zh: ['关闭一张有额度的卡，最直接的短期信用分影响是？', ['总额度下降 → 使用率上升', '平均账龄立刻清零', '硬查询 +1', '立刻跌破 500 分']],
      en: ['Closing a card with a credit line most directly…', ['Lowers total limit → raises utilization', 'Resets average age to zero immediately', 'Adds a hard pull', 'Drops score below 500']] },
    { zh: ['申请多数银行的商业卡时会拉？', ['个人信用报告（硬查询，但多数不上个人新账户）', '完全不拉任何报告', '只看公司营业额', '只看税号不看信用分']],
      en: ['Most business card apps pull…', ['Your personal credit (hard pull, though most don\'t report as personal accounts)', 'Nothing at all', 'Only business revenue', 'Only EIN without checking credit']] },
    { zh: ['在海外刷卡或海淘时，标注「No FTF」的信用卡意味着？', ['免收约 3% 的境外交易手续费（Foreign Transaction Fee）', '免收全部消费税', '自动享机票 5 折', '不用还外币账单']],
      en: ['What does "No FTF" mean on a travel credit card?', ['No Foreign Transaction Fee (saves ~3% abroad)', 'No sales tax', '50% off flights', 'Foreign purchases are free']] },

    // Extended Advanced USCCG / 美卡论坛 Knowledge Bank (57–84)
    { zh: ['AmEx 家族规则（Family Language）对个人绿/金/白金卡的限制是？', ['持有或拿过白金卡后，通常无法再拿绿卡/金卡开卡奖（必须从低往高申）', '必须先申商业白金才能申个人白金', '全家人只能合办 1 张卡', '不能同时持有金卡和白金卡']],
      en: ['How does AmEx Family Language affect personal Green / Gold / Platinum cards?', ['Having Platinum blocks Green/Gold SUBs — apply lowest tier to highest', 'Must hold Business Platinum first', 'Only 1 card per household', 'Cannot hold Gold and Platinum simultaneously']] },
    { zh: ['Chase Sapphire（蓝宝石）系列的 48 个月开卡奖冷却规则怎么算？', ['距离上次拿到蓝宝石开卡奖满 48 个月，且当前未持有蓝宝石卡', '距离上次申请满 48 天', '一生只能拿一次', '满 24 个月即可再拿']],
      en: ['How does the Chase Sapphire 48-month welcome bonus rule work?', ['48 months since last Sapphire SUB posted, and not currently holding a Sapphire', '48 days since last application', 'Strict once-per-lifetime', 'Every 24 months']] },
    { zh: ['申请 Chase Ink 商业卡（如 Ink Cash / Unlimited）时，与 5/24 的关系是？', ['申请时需要 5/24 以下，但获批后不计入个人 5/24 卡槽', '不受 5/24 限制且计入 5/24', '不需要信用记录', '会占用 2 个 5/24 卡槽']],
      en: ['How do Chase Ink business cards interact with 5/24?', ['You must be under 5/24 to get approved, but Ink cards don\'t add to 5/24', 'Exempt from 5/24 and add to it', 'No credit check needed', 'Counts as 2 personal slots']] },
    { zh: ['租车时信用卡自带的「Primary CDW（主车险）」比 Secondary CDW 好在哪里？', ['出险时直接走信用卡赔付，无需先报个人美国车险导致保费暴涨', '免费赠送油费', '免交所有过路费', '可无限免费升级超跑']],
      en: ['Why is Primary Rental Car CDW (e.g. CSP/CSR/Venture X) better than Secondary?', ['Pays first without filing a claim on your personal auto insurance', 'Includes free gas', 'Covers all highway tolls', 'Guarantees sports car upgrades']] },
    { zh: ['以下哪张卡自带「租车 Primary CDW（主要车损险）」？', ['Chase Sapphire Preferred (CSP)', 'AmEx Blue Cash Everyday', 'Discover it Cash Back', 'Citi Double Cash']],
      en: ['Which card includes Primary Rental Car CDW by default?', ['Chase Sapphire Preferred (CSP)', 'AmEx Blue Cash Everyday', 'Discover it Cash Back', 'Citi Double Cash']] },
    { zh: ['接受银行 Retention Offer（留存奖励）后，通常需要遵守什么隐性规则？', ['接受后再继续持卡至少满 12 个月，否则极易被 Clawback 爬回奖励', '次日即可立即关卡套现', '必须刷满 $50,000', '不能再申请任何其他银行卡']],
      en: ['What unwritten rule applies after accepting a Retention Offer?', ['Keep the card open for at least 12 more months or risk Clawback', 'Cancel the next day to keep the points', 'Must spend $50,000', 'Banned from applying elsewhere']] },
    { zh: ['AmEx 著名的「3× CLI 提额法则」是指？', ['开卡约 61–91 天后常可无 HP 软拉申请提额至原额度 3 倍（超 ~$35k 易触发 4506-C）', '每次刷卡返现自动乘 3', '必须先交 3 倍押金', '提额一定会产生 3 次硬查询']],
      en: ['What is the famous AmEx "3× CLI" rule?', ['Soft-pull request up to 3× limit around Day 61–91 (~$35k+ risks 4506-C FR)', 'Triples cashback rate', 'Requires 3× security deposit', 'Always causes 3 hard pulls']] },
    { zh: ['Bank of America Preferred Rewards 最高档（Platinum Honors，存款/投资 ≥$100k）返现加成是多少？', ['+75% 返现加成（例如 Customized Cash 3% 变 5.25%，UCR 1.5% 变 2.625%）', '+10% 返现加成', '+25% 返现加成', '+150% 返现加成']],
      en: ['What cashback boost does BoA Preferred Rewards Platinum Honors ($100k+) give?', ['+75% boost (e.g. CCR 3% → 5.25%, Unlimited Cash 1.5% → 2.625%)', '+10% boost', '+25% boost', '+150% boost']] },
    { zh: ['在美卡圈，推荐好友办卡（Refer-a-Friend）获得的积分奖励在报税季常会收到？', ['银行寄出的 1099-MISC 税表（通常按 1¢/pt 计入应税收入）', 'W-2 工资单', '完全免税且永远无税表', '海关免税单']],
      en: ['What tax form do Chase/AmEx commonly send for Refer-a-Friend bonus points?', ['Form 1099-MISC (typically valued at 1¢/point)', 'Form W-2', 'Never taxed under any amount', 'Customs exemption slip']] },
    { zh: ['被朋友加为信用卡副卡（Authorized User）导致超 5/24 被 Chase 拒批，经典解法是？', ['打 Chase Recon 电话说明该卡仅是副卡、本人不承担还款责任，请求剔除计算', '立刻注销自己的 SSN', '等 7 年再申请', '直接给银行寄现金']],
      en: ['If Authorized User (AU) cards push you over Chase 5/24, what is the classic fix?', ['Call Chase Recon and explain you are not financially responsible for the AU accounts', 'Cancel your SSN', 'Wait 7 years', 'Mail cash to Chase']] },
    { zh: ['美卡圈俗称的「AZEO」刷分策略全称是？', ['All Zero Except One（所有卡账单出 0，仅留 1 张卡出 1%–3% 低余额）', 'Always Zero Every October', 'Auto Zero Every Order', 'All Zones Earn One']],
      en: ['What does the FICO optimization strategy "AZEO" stand for?', ['All Zero Except One (one card reports ~1–3%, all others report $0)', 'Always Zero Every October', 'Auto Zero Every Order', 'All Zones Earn One']] },
    { zh: ['为什么很多人靠转卡（PC）攒多张 Citi Custom Cash？', ['每张 Custom Cash 每账单周期前 $500 最高类别 5% 返现，多持可覆盖多个日常类目', '每张每年送 $500 机票', '可免费无限进 Centurion 休息室', '自带 0% 永久免息贷款']],
      en: ['Why do cardholders PC into multiple Citi Custom Cash cards?', ['Each earns 5% on top eligible category up to $500/billing cycle', 'Each gives $500 airfare credit', 'Unlimited Centurion Lounge access', 'Permanent 0% APR forever']] },
    { zh: ['Chase World of Hyatt（凯悦）积分在美卡圈被公认为高价值伙伴，常规估值大约？', ['约 1.6–2.0 ¢/pt（换中高端凯悦酒店常轻松用出 2¢+）', '0.5 ¢/pt', '固定 1.0 ¢/pt 无法更高', '只能 0.3 ¢/pt 换礼品卡']],
      en: ['What is the widely accepted USCCG valuation of World of Hyatt points?', ['~1.6–2.0 ¢/pt (frequently 2¢+ at mid-to-luxury properties)', '0.5 ¢/pt', 'Strictly fixed at 1.0 ¢/pt', 'Only 0.3 ¢/pt for gift cards']] },
    { zh: ['Southwest Companion Pass（西南航空同行票，买一送一）的常规获取门槛是？', ['单个自然年内累计获得 135,000 合格积分（常靠个人卡 + 商业卡双开达标）', '飞满 500 个航段', '持有任何 Chase 免费卡自动送', '在机场柜台花 $99 购买']],
      en: ['How do churners classically unlock the Southwest Companion Pass?', ['Earn 135,000 qualifying points in a calendar year (often personal + biz SUBs)', 'Fly 500 segments', 'Automatic with any free Chase card', 'Buy at the gate for $99']] },
    { zh: ['以下哪项消费最容易触发 AmEx 回收开卡奖（Clawback）？', ['靠买礼品卡（GC）凑消费任务，或在退货后未补足开卡消费门槛', '在超市买正常日用品', '在餐厅正常聚餐', '正常交电费和水费']],
      en: ['Which behavior most commonly triggers an AmEx welcome bonus Clawback?', ['Buying gift cards to meet spend or refunds dropping net spend below MSR', 'Normal grocery shopping', 'Dining at restaurants', 'Paying utility bills']] },
    { zh: ['US Bank Altitude Connect 改版后的最大亮点是？', ['变为 $0 年费，同时保留每年 4 次 Priority Pass 休息室 + 报销 Global Entry/TSA PreCheck', '年费涨到 $995', '全面取消所有返现', '变成只能在美国境内刷']],
      en: ['What made the revamped US Bank Altitude Connect a standout keeper?', ['$0 annual fee while keeping 4 Priority Pass visits/yr + TSA PreCheck/Global Entry credit', 'Annual fee raised to $995', 'Removed all rewards', 'US-only spending']] },
    { zh: ['AmEx 白金卡著名的「FHR（Fine Hotels + Resorts）」酒店礼遇核心福利不含哪项？', ['免费送往返头等舱机票', '每日双人免费早餐 + $100 酒店消费额度', '保证下午 4 点延迟退房', '视房态免费升级房型']],
      en: ['Which perk is NOT part of AmEx Platinum Fine Hotels + Resorts (FHR)?', ['Free round-trip first-class airfare', 'Daily breakfast for 2 + $100 property credit', 'Guaranteed 4pm late checkout', 'Room upgrade when available']] },
    { zh: ['Capital One 商业卡中，哪些通常「不上」个人信用报告（不占 5/24）？', ['Venture X Business / Spark Cash Plus 等高端签账商业卡（而 Spark Cash Select 常会上报）', '所有 Capital One 卡都不上报', '只有学生卡不上报', '全部个人卡都不上报']],
      en: ['Which Capital One business cards typically do NOT report to personal credit bureaus?', ['Venture X Business & Spark Cash Plus (unlike Spark Cash Select, which reports)', 'All Capital One cards never report', 'Only student cards hide', 'All personal cards hide']] },
    { zh: ['关于三大信用局（Experian / Equifax / TransUnion），哪家银行以「必拉三家信报」闻名？', ['Capital One（申请常一次产生 3 个局的 Hard Pull）', 'AmEx 老客户', 'Discover', 'Apple Card 预批阶段']],
      en: ['Which major issuer is infamous for pulling all three credit bureaus (EX/EQ/TU)?', ['Capital One', 'Existing AmEx cardholders', 'Discover', 'Apple Card pre-qual']] },
    { zh: ['申请 Capital One 之前，部分玩家会提前冻结哪个信用局（Freeze）来省 1 次 HP？', ['Experian（部分 DP 显示冻 EX 仍可能只拉 EQ+TU 批卡）', '同时冻结全部三家', '冻结 IRS', '冻结社保号']],
      en: ['Which bureau do some applicants freeze before applying to Capital One to save 1 HP?', ['Experian (some DPs still approve with only EQ + TU pulled)', 'Freeze all three bureaus', 'Freeze IRS', 'Freeze SSN']] },
    { zh: ['同一天申请同一银行的两张卡，在部分银行（如 Chase 个人卡）历史上曾可能出现？', ['Hard Pull 合并（两张申请在信报上只显示 1 次硬查询，俗称合并 HP）', '自动免除两张卡终身年费', '信用分直接飙升 100 分', '银行直接关闭全部账户']],
      en: ['Applying for two cards from the same issuer on the same day can sometimes cause…', ['Hard Pull consolidation (merged into 1 inquiry on your credit report)', 'Lifetime annual fee waiver on both', '+100 instant FICO boost', 'Automatic account upgrade to Black Card']] },
    { zh: ['美卡玩家用「United TravelBank」充值最常配合哪类信用卡福利？', ['AmEx 白金/Hilton Aspire 等的年度航空杂费报销（Airline Fee Credit）', '超市 5% 返现', '手机保险理赔', '租车碰撞险']],
      en: ['Which card benefit is United TravelBank classically used to trigger?', ['AmEx annual Airline Fee Credits (Platinum / Hilton Aspire)', '5% grocery cashback', 'Cell phone protection', 'Rental car CDW']] },
    { zh: ['Citi ThankYou Points（TYP）在 2025 年迎来历史性重磅升级，正式新增了哪家 1:1 航司伙伴？', ['American Airlines（AA 美国航空，持有 Strata Premier / Elite / Prestige 可 1:1 转点）', 'Southwest Airlines', 'Spirit Airlines', 'Delta Air Lines']],
      en: ['Which major US airline became a landmark 1:1 Citi ThankYou Points transfer partner in 2025?', ['American Airlines (AA — with Strata Premier / Elite / Prestige)', 'Southwest Airlines', 'Spirit Airlines', 'Delta Air Lines']] },
    { zh: ['Wells Fargo Autograph 系列积分最知名的超高比例酒店转点伙伴是？', ['Choice Privileges（1:2 超值比例转点，换日本/北欧酒店常极香）', 'Hyatt（1:5）', 'Marriott（1:10）', 'Four Seasons（1:1）']],
      en: ['Which hotel partner gives an outsized 1:2 transfer ratio from Wells Fargo Autograph points?', ['Choice Privileges (1:2 — famous for Japan & Nordic redemptions)', 'Hyatt (1:5)', 'Marriott (1:10)', 'Four Seasons (1:1)']] },
    { zh: ['为什么老司机常建议留着人生第一张零年费老卡（如 Discover / Freedom）不要关？', ['长期拉高平均账龄（AAoA）与总额度，且 0 年费维持成本几乎为零', '关了就再也不能办任何银行卡', '只有第一张卡能积分', '银行会对关卡收取 $500 罚金']],
      en: ['Why do veterans keep their oldest $0-AF starter card open long-term?', ['Anchors Average Age of Accounts (AAoA) & total limit at $0 annual cost', 'Closing bans you from all banks', 'Only your first card earns points', 'Banks charge a $500 cancellation fine']] },
    { zh: ['使用 Chase Ultimate Rewards 转点给「Virgin Atlantic (VS)」或「Air Canada Aeroplan (AC)」常用来？', ['低里程兑换跨太平洋/跨大西洋商务舱（如 ANA / 长荣 / 星盟伙伴机票）', '只能在火车站买地铁票', '必须飞满 10 次才能转', '每转 1000 分收 $500 手续费']],
      en: ['Why do points enthusiasts transfer UR/MR to Virgin Atlantic or Air Canada Aeroplan?', ['Sweet-spot partner business/first class awards (ANA, EVA, Star Alliance)', 'Subway tickets only', 'Requires 10 prior flights', '$500 fee per 1,000 points']] },
    { zh: ['如果因为刷卡太猛或频繁快进快出触发「杀全家（Shutdown）」，受影响最惨的通常是？', ['未及时转出/花掉的该银行生态积分（UR / TYP 等常在关卡时清零作废）', '其他银行的借记卡存款', '你的驾照有效期', '手机通讯录']],
      en: ['What is the biggest immediate casualty when a bank hits you with a Shutdown?', ['Unredeemed bank points (UR / TYP etc.) are frequently forfeited upon closure', 'Other banks\' checking accounts', 'Your driver\'s license', 'Your phone contacts']] },
    { zh: ['美卡指南（USCCG）对「年费卡是否值得长期持有」的核心判断标准是？', ['等效年费（年费 − 你本来就会真实用掉的报销与房券价值）是否 ≤ 0 或超值', '卡面是不是金属材质', '年费越高就越值得留', '广告邮件寄得越厚越值得留']],
      en: ['What is USCCG\'s core rule for deciding whether an annual-fee card is a keeper?', ['Effective Annual Fee (AF minus credits/FNCs you genuinely value organically)', 'Whether the card is made of metal', 'Higher annual fee is always better', 'How thick the mail offer feels']] },
  ];

  let recentQuizKeys = [];

  function mountQuiz(host, opts) {
    const t = opts.t;
    const lang = opts.lang === 'en' ? 'en' : 'zh';
    let raf = 0, ended = false, stopIntro = null, keyFn = null;
    const timers = new Set();
    const N = 5, PER = 15000;

    stopIntro = intro(host, opts, {
      icon: ICON.quiz, title: t('lgQuizTitle'),
      bullets: [
        { ic: '<i class="lgx-chip">5</i>', tx: t('lgQuizB1') },
        { ic: '<i class="lgx-chip">15s</i>', tx: t('lgQuizB2') },
        { ic: '<kbd>1</kbd><kbd>4</kbd>', tx: t('lgQuizB3') },
      ],
      onStart: play,
    });

    function play() {
      host.innerHTML = '';
      const freshPool = QUIZ.map((q, idx) => ({ q, idx })).filter((x) => !recentQuizKeys.includes(x.idx));
      const srcPool = freshPool.length >= N ? freshPool : QUIZ.map((q, idx) => ({ q, idx }));
      const picked = shuffle(srcPool).slice(0, N);
      recentQuizKeys = recentQuizKeys.concat(picked.map((x) => x.idx)).slice(-35);
      const qs = picked.map(({ q }) => {
        const [text, opts4] = q[lang];
        const order = shuffle([0, 1, 2, 3]);
        return { text, options: order.map((i) => opts4[i]), answer: order.indexOf(0) };
      });
      const set = hud(host, [
        { key: 'q', label: t('lgHudQ'), value: `1/${N}`, cls: 'big' },
        { key: 'ok', label: t('lgHudCorrect'), value: '0', cls: 'gold' },
      ]);
      const bar = timerBar(host);
      const box = document.createElement('div');
      box.className = 'lgx-quiz';
      host.appendChild(box);

      let qi = 0, correct = 0, t0 = 0, locked = false;
      const playT0 = now(), playW0 = _dateNow();
      if (typeof opts.onStartPlay === 'function') opts.onStartPlay('quiz');
      function show() {
        const q = qs[qi];
        locked = false;
        set('q', `${qi + 1}/${N}`);
        box.innerHTML = `
          <p class="lgx-q">${esc(q.text)}</p>
          <div class="lgx-opts">${q.options.map((o, i) => `<button type="button" class="lgx-opt" data-o="${i}"><kbd>${i + 1}</kbd><span>${esc(o)}</span></button>`).join('')}</div>`;
        box.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => pick(Number(b.dataset.o))));
        t0 = now();
      }
      function pick(i) {
        if (locked || ended) return;
        locked = true;
        const q = qs[qi];
        const btns = box.querySelectorAll('[data-o]');
        btns.forEach((b, j) => { b.disabled = true; if (j === q.answer) b.classList.add('right'); });
        if (i === q.answer) correct++;
        else if (i >= 0) btns[i].classList.add('wrong');
        set('ok', String(correct));
        qi++;
        const id = setTimeout(() => { if (qi >= N) finish(); else show(); }, i === q.answer ? 650 : 1300);
        timers.add(id);
      }
      keyFn = (e) => { const n = Number(e.key); if (n >= 1 && n <= 4) { e.preventDefault(); pick(n - 1); } };
      document.addEventListener('keydown', keyFn);
      show();
      const loop = () => {
        if (ended) return;
        if (!locked) {
          const k = 1 - (now() - t0) / PER;
          bar(k);
          if (k <= 0) pick(-1);
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);

      function finish() {
        ended = true;
        cancelAnimationFrame(raf);
        if (keyFn) { document.removeEventListener('keydown', keyFn); keyFn = null; }
        opts.onEnd({ game: 'quiz', correct, total: N, clientMs: Math.round(now() - playT0), wallMs: Math.round(_dateNow() - playW0) });
      }
    }

    return {
      destroy() {
        ended = true; cancelAnimationFrame(raf);
        timers.forEach((id) => clearTimeout(id));
        if (keyFn) document.removeEventListener('keydown', keyFn);
        if (stopIntro) stopIntro();
      },
    };
  }

  const MOUNT = { rush: mountRush, swipe: mountSwipe, match: mountMatch, quiz: mountQuiz };
  window.USCCG_LOUNGE = {
    GAMES: ['rush', 'swipe', 'match', 'quiz'],
    ICON,
    mount(key, host, opts) { return (MOUNT[key] || mountRush)(host, opts); },
  };
})();
