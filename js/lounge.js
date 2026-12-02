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
  const now = () => performance.now();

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
    const key = (e) => { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); go(); } };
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

      let score = 0, combo = 0, maxCombo = 0, paid = 0, late = 0, t0 = 0, nextSpawn = 0;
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
        b.addEventListener('pointerdown', (e) => {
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
        });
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
        t0 = now(); nextSpawn = 0;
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
        board.querySelectorAll('.lgx-bill').forEach((b) => b.classList.add('gone'));
        const id = setTimeout(() => opts.onEnd({ game: 'rush', score, paid, late, maxCombo }), 500); timers.add(id);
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
        opts.onEnd({ game: 'swipe', score, perfect, miss, rounds: ROUNDS });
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
        <button type="button" class="lgx-mcard" data-i="${i}" aria-label="card">
          <span class="lgx-mface back"><img src="assets/usccg-bank-logo-white.png" alt=""></span>
          <span class="lgx-mface front">${d.c.img ? `<img src="${esc(d.c.img)}" alt="${esc(d.c.name)}" loading="eager">` : `<b>${esc(d.c.name)}</b>`}</span>
        </button>`).join('');
      host.appendChild(grid);
      const els = [...grid.children];

      let open = [], pairs = 0, moves = 0, t0 = 0, busy = true;
      els.forEach((el, i) => el.addEventListener('click', () => {
        if (busy || ended || el.classList.contains('up') || open.length >= 2) return;
        el.classList.add('up');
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
            const id = setTimeout(() => { els[a].classList.remove('up'); els[b].classList.remove('up'); open = []; busy = false; }, 720);
            timers.add(id);
          }
        }
      }));

      // Brief peek so the round starts fair, then go
      els.forEach((el) => el.classList.add('up'));
      const peek = setTimeout(() => {
        els.forEach((el) => el.classList.remove('up'));
        busy = false;
        t0 = now();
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
        opts.onEnd({ game: 'match', pairs, moves, secs: Math.round((now() - t0) / 1000) });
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
     4) QUIZ · 泥潭考试 — 5 rule questions, 15s each
     ========================================================= */
  const QUIZ = [
    { zh: ['Chase 5/24 统计的是？', ['过去 24 个月内新开的个人卡（含其他银行）', '只统计 Chase 自家卡', '过去 24 个月的硬查询次数', '所有商业卡']],
      en: ['What does Chase 5/24 count?', ['Personal cards opened in 24 months (any bank)', 'Only Chase cards', 'Hard pulls in 24 months', 'All business cards']] },
    { zh: ['下列哪张商业卡会计入 5/24？', ['Capital One Spark', 'Chase Ink Preferred', 'AmEx Business Gold', 'Citi AAdvantage Business']],
      en: ['Which business card counts toward 5/24?', ['Capital One Spark', 'Chase Ink Preferred', 'AmEx Business Gold', 'Citi AAdvantage Business']] },
    { zh: ['AmEx 信用卡（不含签账卡）最多同时持有几张？', ['5 张', '3 张', '4 张', '10 张']],
      en: ['Max AmEx credit cards (charge cards excluded)?', ['5', '3', '4', '10']] },
    { zh: ['Citi 1/8 规则：8 天内最多申请几张 Citi 卡？', ['1 张', '2 张', '3 张', '不限']],
      en: ['Citi 1/8: max Citi apps within 8 days?', ['1', '2', '3', 'Unlimited']] },
    { zh: ['Citi 65 天内最多申请几张卡？', ['2 张', '1 张', '3 张', '5 张']],
      en: ['Citi: max apps within 65 days?', ['2', '1', '3', '5']] },
    { zh: ['AmEx 2/90：90 天内最多批几张信用卡？', ['2 张', '1 张', '3 张', '5 张']],
      en: ['AmEx 2/90: max credit card approvals in 90 days?', ['2', '1', '3', '5']] },
    { zh: ['BoA 2/3/4 里的「3」对应哪个时间窗口？', ['12 个月', '3 个月', '24 个月', '30 天']],
      en: ['In BoA 2/3/4, the "3" refers to which window?', ['12 months', '3 months', '24 months', '30 days']] },
    { zh: ['Capital One 一般多久才批一张新卡？', ['6 个月', '1 个月', '3 个月', '24 个月']],
      en: ['Capital One usually approves one card every…', ['6 months', '1 month', '3 months', '24 months']] },
    { zh: ['硬查询（HP）影响 FICO 评分大约多久？', ['12 个月', '3 个月', '5 年', '永久']],
      en: ['How long does a hard pull affect FICO scoring?', ['12 months', '3 months', '5 years', 'Forever']] },
    { zh: ['FICO 中权重最高的两项是？', ['还款记录 + 额度使用率', '账龄 + 信用组合', '硬查询 + 账龄', '收入 + 存款']],
      en: ['The two heaviest FICO factors?', ['Payment history + utilization', 'Age + mix', 'Inquiries + age', 'Income + savings']] },
    { zh: ['账单日报告的使用率最理想大约是？', ['1%–9%', '0%', '30%–50%', '越高越好']],
      en: ['Ideal reported utilization is roughly…', ['1%–9%', '0%', '30%–50%', 'The higher the better']] },
    { zh: ['AmEx「终身一次」指的是？', ['同一张卡的开卡奖励一生只能拿一次', '一生只能申请一次 AmEx', '每年只能申一张', '只能 Recon 一次']],
      en: ['AmEx "once per lifetime" means…', ['Each card\'s welcome bonus can be earned once', 'You can apply to AmEx once', 'One app per year', 'One Recon only']] },
    { zh: ['AmEx 申请时出现「弹窗」意味着？', ['大概率拿不到开卡奖励', '已经秒批', '需要上传护照', '额度翻倍']],
      en: ['An AmEx "pop-up" during apply means…', ['You likely won\'t get the bonus', 'Instant approval', 'Passport upload needed', 'Double limit']] },
    { zh: ['被拒后打电话请求人工复审叫？', ['Recon', 'PC', 'Retention', 'MS']],
      en: ['Calling to ask for a manual re-review after a denial is…', ['Recon', 'PC', 'Retention', 'MS']] },
    { zh: ['零年费「抽屉卡」为什么要偶尔刷一笔？', ['防止长期不用被银行关卡', '为了涨分', '为了拿开卡奖', '为了降年费']],
      en: ['Why swipe a $0-AF drawer card occasionally?', ['Prevent inactivity closure', 'Raise score', 'Earn a bonus', 'Lower the AF']] },
    { zh: ['Barclays 通常对什么敏感？', ['24 个月内新开个人卡 ≥6 张', '有 AmEx 卡', '收入低于 5 万', '使用率 0%']],
      en: ['Barclays is usually sensitive to…', ['6+ new personal cards in 24 months', 'Holding AmEx', 'Income under $50k', '0% utilization']] },
    { zh: ['Chase 2/30 规则是？', ['30 天内最多申请 2 张 Chase 卡', '30 天内必须刷 2 笔', '2 年内 30 张卡', '30 岁以下限 2 张']],
      en: ['Chase 2/30 means…', ['Max 2 Chase apps per 30 days', 'Swipe twice per 30 days', '30 cards in 2 years', 'Under-30 limit of 2']] },
    { zh: ['FR 中填写 4506-C 表的作用？', ['授权银行向 IRS 调取报税记录', '申请提额', '关闭账户', '更改地址']],
      en: ['In a Financial Review, Form 4506-C…', ['Lets the bank pull your IRS tax transcript', 'Requests a CLI', 'Closes the account', 'Changes address']] },
    { zh: ['「PC」在美卡语境里指？', ['同银行产品转换（通常不拉 HP）', '个人电脑', '提前还款', '取现']],
      en: ['In card lingo, "PC" means…', ['Product change within a bank (no HP)', 'Personal computer', 'Prepayment', 'Cash advance']] },
    { zh: ['关闭一张有额度的卡，最直接的影响是？', ['总额度下降 → 使用率上升', '账龄立刻清零', '硬查询 +1', '没有影响']],
      en: ['Closing a card with a limit most directly…', ['Lowers total limit → raises utilization', 'Resets account age now', 'Adds a hard pull', 'Has no effect']] },
    { zh: ['Wells Fargo 新卡规则常被称为？', ['1/6', '5/24', '2/90', '6/24']],
      en: ['Wells Fargo\'s new-card rule is often called…', ['1/6', '5/24', '2/90', '6/24']] },
    { zh: ['申请多数银行的商业卡时会拉？', ['个人信用报告（硬查询）', '不拉任何报告', '只看公司营业额', '只看 EIN']],
      en: ['Most business card apps pull…', ['Your personal credit (hard pull)', 'Nothing', 'Only company revenue', 'Only the EIN']] },
  ];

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
      const qs = shuffle(QUIZ).slice(0, N).map((q) => {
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
        opts.onEnd({ game: 'quiz', correct, total: N });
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
