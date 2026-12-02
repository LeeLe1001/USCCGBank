/**
 * USCCG Bank Lounge — Credit-Card-Themed HTML5 Canvas Arcade Mini-Games
 * 1) 5/24 Runner (Chrome Dino-style endless runner — jump over 5/24 walls, HP spikes,
 *    PUJ pop-ups & 4506-C forms; collect ◆ points & ATH stars for low-yield points).
 * 2) Credit Snake (Classic Snake — collect On-Time Payments, CLIs & 0% Statements while
 *    avoiding Fraud Bombs & walls to slowly repair FICO score).
 * Supports Keyboard (Space/Arrows/WASD) + Touch/Click buttons cleanly on desktop & mobile.
 */
(function () {
  'use strict';

  function mountDino(canvas, opts) {
    const ctx = canvas.getContext('2d');
    const W = 560, H = 200;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const GROUND = 160;
    const isEn = () => Boolean(window.USCCG_I18N && window.USCCG_I18N.getLang() === 'en');

    let running = false;
    let dead = false;
    let rafId = null;
    let lastT = 0;
    let score = 0;
    let best = Number(localStorage.getItem('usccg_dino_hi') || 0);
    let stars = 0;
    let speed = 265;
    let spawnT = 0.85;
    let coinT = 1.25;
    let groundOff = 0;
    let killReason = '';

    const player = { x: 64, y: GROUND - 32, w: 46, h: 30, vy: 0, jumps: 0, duck: false, tilt: 0 };
    const obstacles = [];
    const coins = [];
    const particles = [];

    const OB_TYPES = [
      { code: '5/24',   w: 36, h: 38, air: false, col: '#D9534F', zh: '撞上 Chase 5/24 高墙！', en: 'Smashed into Chase 5/24 wall!' },
      { code: 'HP',     w: 28, h: 30, air: false, col: '#E07A5F', zh: '踩中连环 Hard Pull 尖刺！', en: 'Hit a Hard Pull spike!' },
      { code: '4506-C', w: 46, h: 34, air: false, col: '#C43D72', zh: '被 AmEx 4506-C 税表拦截！', en: 'Intercepted by AmEx 4506-C!' },
      { code: 'PUJ',    w: 44, h: 24, air: true,  col: '#E8A838', zh: '撞进 AmEx 弹窗监狱！', en: 'Flew right into Pop-Up Jail!' },
    ];

    function burst(x, y, col, n = 8) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 50 + Math.random() * 120;
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.45, col });
      }
    }

    function reset() {
      running = true;
      dead = false;
      score = 0;
      stars = 0;
      speed = 265;
      spawnT = 0.7;
      coinT = 1.1;
      killReason = '';
      obstacles.length = 0;
      coins.length = 0;
      particles.length = 0;
      player.y = GROUND - player.h;
      player.vy = 0;
      player.jumps = 0;
      player.duck = false;
      lastT = performance.now();
      if (opts.onHud) opts.onHud(0, best, stars);
      loop(lastT);
    }

    function jump() {
      if (dead || !running) { reset(); return; }
      if (player.jumps < 2) {
        player.vy = player.jumps === 0 ? -490 : -410;
        player.jumps++;
        burst(player.x + 12, player.y + player.h, '#F0CF72', 5);
      }
    }

    function setDuck(v) {
      if (!running || dead) return;
      player.duck = Boolean(v);
      if (player.duck && player.y < GROUND - player.h) player.vy = Math.max(player.vy, 360);
    }

    function drawCardRunner() {
      const h = player.duck && player.y >= GROUND - 30 ? 19 : 30;
      const y = player.duck && player.y >= GROUND - 30 ? GROUND - h : player.y;
      ctx.save();
      ctx.translate(player.x + player.w / 2, y + h / 2);
      const ang = player.y < GROUND - 30 ? Math.max(-0.22, Math.min(0.22, player.vy / 1500)) : Math.sin(groundOff * 0.14) * 0.04;
      ctx.rotate(ang);
      // Metallic gold-obsidian credit card sprite
      const grad = ctx.createLinearGradient(-player.w / 2, -h / 2, player.w / 2, h / 2);
      grad.addColorStop(0, '#F4D88A');
      grad.addColorStop(0.55, '#C49438');
      grad.addColorStop(1, '#7D5B1C');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-player.w / 2, -h / 2, player.w, h, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,248,225,0.65)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // EMV chip
      ctx.fillStyle = '#241B0B';
      ctx.fillRect(-player.w / 2 + 6, -h / 2 + 6, 9, 7);
      // Tiny legs when on ground
      if (player.y >= GROUND - 31) {
        const leg = Math.sin(groundOff * 0.28) * 3;
        ctx.strokeStyle = '#F4D88A';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-8, h / 2); ctx.lineTo(-10 + leg, h / 2 + 4);
        ctx.moveTo(8, h / 2);  ctx.lineTo(10 - leg, h / 2 + 4);
        ctx.stroke();
      }
      ctx.restore();
      return { x: player.x + 5, y: y + 3, w: player.w - 10, h: h - 6 };
    }

    function drawFrame(dt) {
      // Background
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0E121B');
      bg.addColorStop(1, '#141925');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle horizon stars
      ctx.fillStyle = 'rgba(240, 207, 114, 0.14)';
      for (let i = 0; i < 14; i++) {
        const sx = ((i * 83 - groundOff * 0.15) % W + W) % W;
        const sy = 18 + (i * 29) % 72;
        ctx.fillRect(sx, sy, 2, 2);
      }

      // Ground track
      ctx.strokeStyle = 'rgba(232, 199, 122, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, GROUND);
      ctx.lineTo(W, GROUND);
      ctx.stroke();

      ctx.fillStyle = 'rgba(232, 199, 122, 0.18)';
      for (let i = 0; i < 18; i++) {
        const gx = ((i * 42 - groundOff) % W + W) % W;
        ctx.fillRect(gx, GROUND + 8 + (i % 3) * 6, 12, 2);
      }

      // Update physics if running
      if (running && !dead) {
        speed = Math.min(470, speed + dt * 11);
        groundOff += speed * dt;
        score += dt * 14;

        player.vy += 1480 * dt;
        player.y += player.vy * dt;
        if (player.y >= GROUND - player.h) {
          player.y = GROUND - player.h;
          player.vy = 0;
          player.jumps = 0;
        }

        spawnT -= dt;
        if (spawnT <= 0) {
          const tDef = OB_TYPES[Math.floor(Math.random() * OB_TYPES.length)];
          const oy = tDef.air ? (GROUND - 58 - Math.random() * 20) : (GROUND - tDef.h);
          obstacles.push({ ...tDef, x: W + 24, y: oy });
          spawnT = Math.max(0.68, 1.45 - (speed - 265) / 520) * (0.75 + Math.random() * 0.5);
        }

        coinT -= dt;
        if (coinT <= 0) {
          const isAth = Math.random() < 0.22;
          coins.push({ x: W + 20, y: GROUND - (45 + Math.random() * 58), r: isAth ? 10 : 8, ath: isAth });
          coinT = 0.9 + Math.random() * 1.1;
        }
      }

      const hb = drawCardRunner();

      // Coins
      for (let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i];
        if (running && !dead) c.x -= speed * dt;
        ctx.save();
        ctx.fillStyle = c.ath ? '#FFE082' : '#5B9BFF';
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0D1017';
        ctx.font = '700 10px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.ath ? '★' : '◆', c.x, c.y + 0.5);
        ctx.restore();

        if (running && !dead && c.x + c.r > hb.x && c.x - c.r < hb.x + hb.w && c.y + c.r > hb.y && c.y - c.r < hb.y + hb.h) {
          stars += c.ath ? 5 : 1;
          score += c.ath ? 25 : 8;
          burst(c.x, c.y, c.ath ? '#FFE082' : '#5B9BFF', 7);
          coins.splice(i, 1);
          continue;
        }
        if (c.x < -30) coins.splice(i, 1);
      }

      // Obstacles
      for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];
        if (running && !dead) o.x -= speed * dt;

        ctx.save();
        ctx.fillStyle = o.col;
        ctx.beginPath();
        ctx.roundRect(o.x, o.y, o.w, o.h, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = '700 10px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(o.code, o.x + o.w / 2, o.y + o.h / 2 + 0.5);
        ctx.restore();

        if (running && !dead && o.x + o.w - 4 > hb.x && o.x + 4 < hb.x + hb.w && o.y + o.h - 4 > hb.y && o.y + 4 < hb.y + hb.h) {
          dead = true;
          running = false;
          killReason = isEn() ? o.en : o.zh;
          const finalSc = Math.floor(score);
          if (finalSc > best) {
            best = finalSc;
            try { localStorage.setItem('usccg_dino_hi', String(best)); } catch (_) {}
          }
          burst(hb.x + hb.w / 2, hb.y + hb.h / 2, '#FF6B6B', 14);
          if (opts.onGameOver) opts.onGameOver({ score: finalSc, stars, reason: killReason, best });
        }
        if (o.x + o.w < -30) obstacles.splice(i, 1);
      }

      // Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 280 * dt;
        p.life -= dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        ctx.globalAlpha = Math.max(0, p.life / 0.45);
        ctx.fillStyle = p.col;
        ctx.fillRect(p.x, p.y, 3.5, 3.5);
        ctx.globalAlpha = 1;
      }

      // Top HUD inside canvas
      const scInt = Math.floor(score);
      ctx.fillStyle = '#E8C77A';
      ctx.font = '600 12px JetBrains Mono, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`HI ${String(best).padStart(4, '0')}   ${String(scInt).padStart(4, '0')}`, W - 14, 22);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9DB8FF';
      ctx.fillText(`◆ ${stars}`, 14, 22);

      if (!running) {
        ctx.fillStyle = 'rgba(11, 13, 18, 0.56)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#F5E4BB';
        ctx.font = '600 16px Inter, sans-serif';
        ctx.fillText(
          dead ? killReason : (isEn() ? '5/24 RUNNER — TAP OR PRESS SPACE' : '5/24 跨栏跑酷 · 点击画面或按空格起跳'),
          W / 2, H / 2 - 8
        );
        ctx.fillStyle = '#B7BFC9';
        ctx.font = '500 12px JetBrains Mono, monospace';
        ctx.fillText(
          dead
            ? (isEn() ? `SCORE ${scInt} · TAP / SPACE TO RETRY` : `本局得分 ${scInt} · 点击或空格再来一局`)
            : (isEn() ? 'DOUBLE JUMP ENABLED · DODGE 5/24, HP, PUJ & 4506-C' : '支持二段跳 · 躲避 5/24、HP、弹窗与 4506-C'),
          W / 2, H / 2 + 16
        );
      }

      if (opts.onHud && running) opts.onHud(scInt, best, stars);
    }

    function loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;
      drawFrame(dt);
      if (running || particles.length > 0) rafId = requestAnimationFrame(loop);
    }

    const onKeyDown = (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        jump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        setDuck(true);
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'ArrowDown' || e.code === 'KeyS') setDuck(false);
    };
    const onPointer = (e) => { e.preventDefault(); jump(); };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointerdown', onPointer);
    drawFrame(0.016);

    return {
      jump,
      setDuck,
      start: reset,
      destroy() {
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        canvas.removeEventListener('pointerdown', onPointer);
      },
    };
  }

  function mountSnake(canvas, opts) {
    const ctx = canvas.getContext('2d');
    const COLS = 20, ROWS = 13, CELL = 22;
    const W = COLS * CELL, H = ROWS * CELL;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isEn = () => Boolean(window.USCCG_I18N && window.USCCG_I18N.getLang() === 'en');

    let running = false;
    let dead = false;
    let timer = null;
    let snake = [];
    let dir = { x: 1, y: 0 };
    let nextDir = { x: 1, y: 0 };
    let food = null;
    let bomb = null;
    let eaten = 0;
    let best = Number(localStorage.getItem('usccg_snake_hi') || 0);
    let deathMsg = '';

    const GOOD_LABELS = ['CLI', '0%', 'PAY', 'SUB'];

    function freeCell(excludeList) {
      for (let tries = 0; tries < 120; tries++) {
        const x = Math.floor(Math.random() * COLS);
        const y = Math.floor(Math.random() * ROWS);
        if (!excludeList.some((p) => p && p.x === x && p.y === y)) return { x, y };
      }
      return { x: 2, y: 2 };
    }

    function spawnFood() {
      const pos = freeCell([...snake, bomb]);
      food = { ...pos, lbl: GOOD_LABELS[Math.floor(Math.random() * GOOD_LABELS.length)] };
      if (eaten >= 3 && Math.random() < 0.6) {
        const bpos = freeCell([...snake, food]);
        // Never spawn directly in front of snake head
        if (Math.abs(bpos.x - snake[0].x) + Math.abs(bpos.y - snake[0].y) > 3) {
          bomb = { ...bpos, lbl: 'LATE' };
        }
      } else if (eaten < 3) {
        bomb = null;
      }
    }

    function draw() {
      ctx.fillStyle = '#0D1119';
      ctx.fillRect(0, 0, W, H);

      // Subtle bureau grid
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= COLS; x++) {
        ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, H); ctx.stroke();
      }
      for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(W, y * CELL); ctx.stroke();
      }

      // Food (Green positive bureau mark)
      if (food) {
        const fx = food.x * CELL, fy = food.y * CELL;
        ctx.fillStyle = '#3FB37F';
        ctx.beginPath();
        ctx.roundRect(fx + 2, fy + 2, CELL - 4, CELL - 4, 5);
        ctx.fill();
        ctx.fillStyle = '#0A1A12';
        ctx.font = '700 8px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(food.lbl, fx + CELL / 2, fy + CELL / 2 + 0.5);
      }

      // Bomb (Red late payment / fraud)
      if (bomb) {
        const bx = bomb.x * CELL, by = bomb.y * CELL;
        ctx.fillStyle = '#D94B4B';
        ctx.beginPath();
        ctx.roundRect(bx + 2, by + 2, CELL - 4, CELL - 4, 5);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '700 7px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('HP!', bx + CELL / 2, by + CELL / 2 + 0.5);
      }

      // Snake
      snake.forEach((seg, idx) => {
        const sx = seg.x * CELL, sy = seg.y * CELL;
        ctx.fillStyle = idx === 0 ? '#F4D88A' : (idx % 2 === 0 ? '#C99B3B' : '#9B7528');
        ctx.beginPath();
        ctx.roundRect(sx + 1.5, sy + 1.5, CELL - 3, CELL - 3, idx === 0 ? 6 : 4);
        ctx.fill();
        if (idx === 0) {
          ctx.fillStyle = '#1B1406';
          ctx.fillRect(sx + 5, sy + 5, 4, 4);
          ctx.fillRect(sx + CELL - 9, sy + 5, 4, 4);
        }
      });

      // Top score overlay
      ctx.fillStyle = 'rgba(232, 199, 122, 0.85)';
      ctx.font = '600 11px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`+${eaten}  (HI ${best})`, 10, 16);

      if (!running) {
        ctx.fillStyle = 'rgba(11, 13, 18, 0.62)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#F5E4BB';
        ctx.font = '600 15px Inter, sans-serif';
        ctx.fillText(
          dead ? deathMsg : (isEn() ? 'CREDIT SNAKE — TAP OR PRESS ARROWS' : '撸卡贪吃蛇 · 方向键或下方按键开始'),
          W / 2, H / 2 - 10
        );
        ctx.fillStyle = '#B7BFC9';
        ctx.font = '500 11.5px JetBrains Mono, monospace';
        ctx.fillText(
          dead
            ? (isEn() ? `COLLECTED ${eaten} RECORDS · TAP TO RETRY` : `本局收集 ${eaten} 条正面记录 · 点击再来一局`)
            : (isEn() ? 'EAT GREEN CLI/PAY/0% · AVOID RED HP! & WALLS' : '吃绿色提额/还款涨分 · 避开红色逾期与墙壁'),
          W / 2, H / 2 + 14
        );
      }
    }

    function endGame(reason) {
      running = false;
      dead = true;
      deathMsg = reason;
      if (timer) { clearInterval(timer); timer = null; }
      if (eaten > best) {
        best = eaten;
        try { localStorage.setItem('usccg_snake_hi', String(best)); } catch (_) {}
      }
      draw();
      if (opts.onGameOver) opts.onGameOver({ eaten, best, reason });
    }

    function tick() {
      if (!running) return;
      dir = nextDir;
      const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
      if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS) {
        endGame(isEn() ? 'Hit the Bank Wall!' : '撞上银行风控墙！');
        return;
      }
      if (snake.some((s) => s.x === head.x && s.y === head.y)) {
        endGame(isEn() ? 'Tangled your own credit lines!' : '卡太多咬到自己尾巴了！');
        return;
      }
      if (bomb && head.x === bomb.x && head.y === bomb.y) {
        endGame(isEn() ? 'Stepped on a Red Delinquency Mark!' : '误吞红色逾期/盗刷炸弹！');
        return;
      }
      snake.unshift(head);
      if (food && head.x === food.x && head.y === food.y) {
        eaten++;
        spawnFood();
        if (opts.onHud) opts.onHud(eaten, best);
      } else {
        snake.pop();
      }
      draw();
    }

    function start() {
      if (timer) clearInterval(timer);
      running = true;
      dead = false;
      eaten = 0;
      deathMsg = '';
      dir = { x: 1, y: 0 };
      nextDir = { x: 1, y: 0 };
      snake = [{ x: 7, y: 6 }, { x: 6, y: 6 }, { x: 5, y: 6 }];
      bomb = null;
      spawnFood();
      draw();
      if (opts.onHud) opts.onHud(0, best);
      timer = setInterval(tick, 132);
    }

    function setDir(dx, dy) {
      if (!running) { start(); }
      if (dx === -dir.x && dy === -dir.y) return;
      nextDir = { x: dx, y: dy };
    }

    const onKey = (e) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); setDir(0, -1); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); setDir(0, 1); }
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); setDir(-1, 0); }
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); setDir(1, 0); }
      else if (e.code === 'Space' && !running) { e.preventDefault(); start(); }
    };
    let touchX = 0, touchY = 0;
    const onTouchStart = (e) => {
      if (!running) { start(); return; }
      const t = e.touches[0];
      touchX = t.clientX; touchY = t.clientY;
    };
    const onTouchEnd = (e) => {
      const t = e.changedTouches[0];
      const dx = t.clientX - touchX, dy = t.clientY - touchY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
      if (Math.abs(dx) > Math.abs(dy)) setDir(dx > 0 ? 1 : -1, 0);
      else setDir(0, dy > 0 ? 1 : -1);
    };
    const onClick = () => { if (!running) start(); };

    window.addEventListener('keydown', onKey);
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    snake = [{ x: 7, y: 6 }, { x: 6, y: 6 }, { x: 5, y: 6 }];
    spawnFood();
    draw();

    return {
      start,
      setDir,
      destroy() {
        running = false;
        if (timer) clearInterval(timer);
        window.removeEventListener('keydown', onKey);
        canvas.removeEventListener('click', onClick);
        canvas.removeEventListener('touchstart', onTouchStart);
        canvas.removeEventListener('touchend', onTouchEnd);
      },
    };
  }

  window.USCCG_ARCADE = { mountDino, mountSnake };
})();
