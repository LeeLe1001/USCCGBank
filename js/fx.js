/**
 * USCCG Bank — Visual FX Engine
 * 1. Confetti celebration burst for SSR / UR / Recon approvals
 * 2. AshFX: Dramatic real-card ember & ash disintegration on declined applications
 * 3. renderApprovalPNG: Generates a crisp flagship bank approval letter PNG
 */
(function () {
  'use strict';

  const reducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* -------------------- 1. CONFETTI & PRISMATIC STARBURST FX (ZERO shadowBlur!) -------------------- */
  let confRaf = null;
  let confTimers = [];
  function clearConfTimers() {
    while (confTimers.length) clearTimeout(confTimers.pop());
  }

  /* Pre-rendered offscreen glow sprites eliminate per-particle ctx.shadowBlur Gaussian passes (~50x faster!) */
  const starSpriteCache = new Map();
  const orbSpriteCache = new Map();

  function drawStar(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.34;
      const a = (i * Math.PI) / 4;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  const hexAlpha = (c, a) => (/^#[0-9a-f]{6}$/i.test(c) ? c + a : c);

  function getStarSprite(color) {
    let spr = starSpriteCache.get(color);
    if (spr) return spr;
    const S = 48, C = S / 2;
    spr = document.createElement('canvas');
    spr.width = S;
    spr.height = S;
    const g = spr.getContext('2d');
    const halo = g.createRadialGradient(C, C, 1, C, C, C - 1);
    halo.addColorStop(0, '#FFFFFF');
    halo.addColorStop(0.28, color);
    halo.addColorStop(0.62, hexAlpha(color, '55'));
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(C, C, C - 1, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(C, C);
    g.fillStyle = color;
    drawStar(g, 13);
    g.fillStyle = '#FFFFFF';
    drawStar(g, 6.2);
    g.restore();
    starSpriteCache.set(color, spr);
    return spr;
  }

  function getOrbSprite(color) {
    let spr = orbSpriteCache.get(color);
    if (spr) return spr;
    const S = 32, C = S / 2;
    spr = document.createElement('canvas');
    spr.width = S;
    spr.height = S;
    const g = spr.getContext('2d');
    const halo = g.createRadialGradient(C, C, 0.5, C, C, C - 1);
    halo.addColorStop(0, '#FFFFFF');
    halo.addColorStop(0.38, color);
    halo.addColorStop(0.75, hexAlpha(color, '44'));
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(C, C, C - 1, 0, Math.PI * 2);
    g.fill();
    orbSpriteCache.set(color, spr);
    return spr;
  }

  function prepOverlayCanvas(canvas) {
    // Cap DPR at 1.5 for fast-moving particles: visually identical, 44% less fill-rate on 2x/3x Retina!
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const W = window.innerWidth;
    const H = window.innerHeight;
    const pw = Math.round(W * dpr);
    const ph = Math.round(H * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d', { alpha: true });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, dpr, W, H };
  }

  function launchConfetti(tier) {
    if (reducedMotion()) return;
    const canvas = document.getElementById('confettiCanvas');
    if (!canvas) return;
    const { ctx, dpr, W, H } = prepOverlayCanvas(canvas);

    const palettes = {
      UR:  ['#FF4D8D', '#FF9F43', '#FFE055', '#4ADE80', '#38BDF8', '#A78BFA', '#F472B6', '#FFFFFF'],
      SSR: ['#B88625', '#F0C75E', '#FFF3C4', '#E5B44A', '#FFFFFF'],
      SR:  ['#6D4EE3', '#A78BFA', '#DDD6FE', '#C084FC', '#FFFFFF'],
      R:   ['#2B6DD6', '#5B9BFF', '#93C5FD', '#E0F2FE'],
    };
    const colors = palettes[tier] || palettes.SR;
    const isUR = tier === 'UR';
    const isSSR = tier === 'SSR';
    const count = isUR ? 120 : isSSR ? 92 : tier === 'SR' ? 52 : 34;
    const maxFrames = isUR ? 215 : isSSR ? 185 : 155;

    const makePiece = (cx, cy, spreadX, boostY) => {
      const isStar = isUR ? Math.random() < 0.34 : isSSR ? Math.random() < 0.2 : false;
      const angle = Math.random() * Math.PI * 2;
      const spd = (isUR ? 4.4 : 3.6) + Math.random() * (isUR ? 9.6 : 8.2);
      const color = colors[Math.floor(Math.random() * colors.length)];
      return {
        x: cx + (Math.random() - 0.5) * spreadX,
        y: cy + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * spd * (isStar ? 1.15 : 1),
        vy: Math.sin(angle) * spd * 0.65 - boostY - Math.random() * (isUR ? 7.2 : 5.6),
        w: (isUR ? 6.5 : 5) + Math.random() * 6.5,
        h: 3.5 + Math.random() * 4.2,
        r: (isUR ? 11 : 9) + Math.random() * 8,
        isStar,
        sprite: isStar ? getStarSprite(color) : null,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * (isUR ? 0.28 : 0.24),
        twinkle: Math.random() * Math.PI * 2,
        color,
        alpha: 1,
        age: 0,
      };
    };

    const pieces = Array.from({ length: count }, () =>
      makePiece(W * 0.5, H * 0.34, W * 0.56, isUR ? 5.8 : 4.6)
    );

    if (confRaf) cancelAnimationFrame(confRaf);
    if (tearRaf) { cancelAnimationFrame(tearRaf); tearRaf = null; tearParticles = []; tearWaves = []; }
    clearConfTimers();
    // Crisp normal-speed follow-up bursts for UR during its longer spotlight hold (skip if tab hidden)
    if (isUR) {
      confTimers.push(setTimeout(() => {
        if (document.hidden || !confRaf) return;
        for (let i = 0; i < 56; i++) {
          pieces.push(makePiece(W * (0.26 + Math.random() * 0.48), H * 0.28, W * 0.34, 6.2));
        }
      }, 420));
      confTimers.push(setTimeout(() => {
        if (document.hidden || !confRaf) return;
        for (let i = 0; i < 46; i++) {
          pieces.push(makePiece(W * (0.28 + Math.random() * 0.44), H * 0.24, W * 0.36, 5.8));
        }
      }, 880));
    }

    let elapsedFrames = 0;
    let lastT = performance.now();
    function tick(nowT) {
      const dt = Math.min(2.4, Math.max(0.25, ((nowT || performance.now()) - lastT) / 16.667));
      lastT = nowT || performance.now();
      elapsedFrames += dt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      const dragX = Math.pow(0.99, dt);
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.24 * dt;
        p.vx *= dragX;
        p.rot += p.vrot * dt;
        p.twinkle += 0.22 * dt;
        if (p.age > 90) p.alpha -= 0.017 * dt;
        if (p.alpha > 0.02 && p.y < H + 60) {
          alive++;
          const flick = p.isStar ? 0.72 + 0.28 * Math.sin(p.twinkle) : 1;
          ctx.globalAlpha = Math.max(0, p.alpha * flick);
          const cs = Math.cos(p.rot) * dpr;
          const sn = Math.sin(p.rot) * dpr;
          ctx.setTransform(cs, sn, -sn, cs, p.x * dpr, p.y * dpr);
          if (p.isStar) {
            const d = p.r;
            ctx.drawImage(p.sprite, -d, -d, d * 2, d * 2);
          } else {
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
          }
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      if (alive > 0 && elapsedFrames < maxFrames + 75) {
        confRaf = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, W, H);
        confRaf = null;
      }
    }
    confRaf = requestAnimationFrame(tick);
  }

  /* Soft luminous motes rising out of the torn envelope seam (zero shadowBlur!) */
  function launchEnvelopeMotes(colors, intensity = 'normal') {
    if (reducedMotion() || !Array.isArray(colors) || !colors.length) return;
    const canvas = document.getElementById('confettiCanvas');
    const env = document.getElementById('envelope');
    if (!canvas || !env) return;
    const rect = env.getBoundingClientRect();
    if (!rect.width) return;
    const { ctx, dpr, W, H } = prepOverlayCanvas(canvas);

    const isUR = intensity === 'UR';
    const count = isUR ? 54 : intensity === 'SSR' ? 38 : 24;
    const maxFrames = isUR ? 115 : 88;
    const seamY = rect.top + rect.height * 0.14;
    const motes = Array.from({ length: count }, () => {
      const star = isUR ? Math.random() < 0.55 : Math.random() < 0.3;
      const color = colors[Math.floor(Math.random() * colors.length)];
      return {
        x: rect.left + rect.width * (0.08 + Math.random() * 0.84),
        y: seamY + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * (isUR ? 3.8 : 2.6),
        vy: -(isUR ? 2.4 : 1.7) - Math.random() * (isUR ? 4.4 : 3.2),
        r: (isUR ? 8 : 6.5) + Math.random() * (isUR ? 9 : 6),
        sprite: star ? getStarSprite(color) : getOrbSprite(color),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.18,
        alpha: 0.95,
      };
    });

    if (confRaf) cancelAnimationFrame(confRaf);
    if (tearRaf) { cancelAnimationFrame(tearRaf); tearRaf = null; tearParticles = []; tearWaves = []; }
    clearConfTimers();
    let frame = 0;
    function tick() {
      frame++;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.x += m.vx;
        m.y += m.vy;
        m.vy *= 0.985;
        m.rot += m.vrot;
        if (frame > maxFrames * 0.45) m.alpha -= 0.024;
        if (m.alpha > 0.02 && m.y > -30) {
          alive++;
          ctx.globalAlpha = Math.max(0, m.alpha);
          const cs = Math.cos(m.rot) * dpr;
          const sn = Math.sin(m.rot) * dpr;
          ctx.setTransform(cs, sn, -sn, cs, m.x * dpr, m.y * dpr);
          ctx.drawImage(m.sprite, -m.r, -m.r, m.r * 2, m.r * 2);
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      if (alive > 0 && frame < maxFrames) confRaf = requestAnimationFrame(tick);
      else { ctx.clearRect(0, 0, W, H); confRaf = null; }
    }
    confRaf = requestAnimationFrame(tick);
  }

  /* Live torn-paper fibers & explosive snap burst along the ripped envelope perforation (zero shadowBlur!) */
  let tearParticles = [];
  let tearWaves = [];
  let tearRaf = null;

  function ensureTearLoop() {
    if (tearRaf) return;
    const canvas = document.getElementById('confettiCanvas');
    if (!canvas) return;
    const { ctx, dpr, W, H } = prepOverlayCanvas(canvas);
    let lastT = performance.now();

    function tick(nowT) {
      const dt = Math.min(2.4, Math.max(0.25, ((nowT || performance.now()) - lastT) / 16.667));
      lastT = nowT || performance.now();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      // Expanding subtle slit energy wave(s)
      for (let i = tearWaves.length - 1; i >= 0; i--) {
        const w = tearWaves[i];
        w.t += dt;
        const p = w.t / w.dur;
        if (p >= 1) { tearWaves.splice(i, 1); continue; }
        const ease = 1 - Math.pow(1 - p, 3);
        ctx.globalAlpha = (1 - ease) * w.alpha;
        const rx = w.w * (0.46 + ease * 0.52);
        const ry = 8 + ease * (w.isUR ? 52 : 34);
        const grad = ctx.createRadialGradient(w.cx, w.cy, 2, w.cx, w.cy, rx);
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.45, w.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(w.cx, w.cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Flying paper shreds + pre-rendered luminous spark sprites
      for (let i = tearParticles.length - 1; i >= 0; i--) {
        const p = tearParticles[i];
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.g * dt;
        p.vx *= Math.pow(p.drag, dt);
        p.rot += p.vrot * dt;
        p.flip += p.vflip * dt;
        if (p.age > p.fadeAt) p.alpha -= p.fadeRate * dt;
        if (p.alpha <= 0.02 || p.y > H + 50 || p.y < -80) {
          tearParticles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.alpha);
        const cs = Math.cos(p.rot) * dpr;
        const sn = Math.sin(p.rot) * dpr;
        if (p.kind === 'shred') {
          const sy = Math.max(0.22, Math.abs(Math.cos(p.flip)));
          ctx.setTransform(cs, sn, -sn * sy, cs * sy, p.x * dpr, p.y * dpr);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
        } else {
          ctx.setTransform(cs, sn, -sn, cs, p.x * dpr, p.y * dpr);
          const d = p.r;
          ctx.drawImage(p.sprite, -d, -d, d * 2, d * 2);
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      if (tearParticles.length > 0 || tearWaves.length > 0) {
        tearRaf = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, W, H);
        tearRaf = null;
      }
    }
    tearRaf = requestAnimationFrame(tick);
  }

  function spawnTearShreds(x, y, paperColor = '#F3EFE4', accentColor = '#E8C35A', count = 4) {
    if (reducedMotion()) return;
    if (confRaf) { cancelAnimationFrame(confRaf); confRaf = null; clearConfTimers(); }
    if (tearParticles.length > 240) tearParticles.splice(0, tearParticles.length - 200);
    for (let i = 0; i < count; i++) {
      const isSpark = i === count - 1 && Math.random() < 0.72;
      if (isSpark) {
        const star = Math.random() < 0.45;
        tearParticles.push({
          kind: 'spark',
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 6,
          vx: -1.5 + (Math.random() - 0.5) * 4.2,
          vy: -2.2 - Math.random() * 3.8,
          g: 0.08,
          drag: 0.97,
          r: 6 + Math.random() * 5,
          sprite: star ? getStarSprite(accentColor) : getOrbSprite(accentColor),
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.25,
          flip: 0, vflip: 0,
          color: accentColor,
          alpha: 0.95,
          age: 0,
          fadeAt: 14,
          fadeRate: 0.055,
        });
      } else {
        tearParticles.push({
          kind: 'shred',
          x: x + (Math.random() - 0.5) * 12,
          y: y + (Math.random() - 0.5) * 8,
          vx: -1.8 + (Math.random() - 0.5) * 4.8,
          vy: -2.0 - Math.random() * 4.4,
          g: 0.22,
          drag: 0.96,
          w: 4 + Math.random() * 6,
          h: 2 + Math.random() * 3.2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.32,
          flip: Math.random() * Math.PI,
          vflip: 0.16 + Math.random() * 0.22,
          color: Math.random() < 0.35 ? '#FFFFFF' : paperColor,
          alpha: 0.94,
          age: 0,
          fadeAt: 22,
          fadeRate: 0.04,
        });
      }
    }
    ensureTearLoop();
  }

  function launchTearBurst(rect, colors, tier = 'N', paperColor = '#F3EFE4') {
    if (reducedMotion() || !rect || !rect.width) return;
    if (confRaf) { cancelAnimationFrame(confRaf); confRaf = null; clearConfTimers(); }
    const palette = Array.isArray(colors) && colors.length ? colors : ['#E8C35A', '#FFFFFF'];
    const isUR = tier === 'UR';
    const isSSR = tier === 'SSR';
    const isSR = tier === 'SR';
    const seamY = rect.top + rect.height * 0.14;
    const cx = rect.left + rect.width * 0.5;

    // Pressurized horizontal light wave erupting from the ripped opening
    tearWaves.push({
      cx,
      cy: seamY,
      w: rect.width,
      color: isUR ? '#FF7AC6' : palette[0],
      isUR,
      alpha: isUR ? 0.78 : isSSR ? 0.68 : isSR ? 0.52 : 0.38,
      t: 0,
      dur: isUR ? 26 : isSSR ? 22 : 18,
    });

    // Crisp torn paper confetti flying off the snapped perforation
    const shredN = isUR ? 26 : isSSR ? 22 : 16;
    for (let i = 0; i < shredN; i++) {
      const frac = 0.05 + Math.random() * 0.92;
      const spreadVx = (frac - 0.5) * 9.5 + (Math.random() - 0.3) * 4.5;
      tearParticles.push({
        kind: 'shred',
        x: rect.left + rect.width * frac,
        y: seamY + (Math.random() - 0.5) * 10,
        vx: spreadVx,
        vy: -4.2 - Math.random() * 6.8,
        g: 0.24,
        drag: 0.965,
        w: 5 + Math.random() * 8,
        h: 2.4 + Math.random() * 4.2,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.38,
        flip: Math.random() * Math.PI,
        vflip: 0.2 + Math.random() * 0.25,
        color: Math.random() < 0.3 ? '#FFFFFF' : paperColor,
        alpha: 0.96,
        age: 0,
        fadeAt: 26,
        fadeRate: 0.032,
      });
    }

    // Pressurized upward fan of rarity sparks & starbursts (sprite-accelerated!)
    const sparkN = isUR ? 56 : isSSR ? 42 : isSR ? 28 : 18;
    for (let i = 0; i < sparkN; i++) {
      const frac = 0.06 + Math.random() * 0.88;
      const outBias = (frac - 0.5) * (isUR ? 11 : 7.5);
      const star = isUR ? Math.random() < 0.58 : isSSR ? Math.random() < 0.38 : Math.random() < 0.2;
      const color = palette[Math.floor(Math.random() * palette.length)];
      tearParticles.push({
        kind: 'spark',
        x: rect.left + rect.width * frac,
        y: seamY + (Math.random() - 0.5) * 12,
        vx: outBias + (Math.random() - 0.5) * 3.5,
        vy: -(isUR ? 4.8 : isSSR ? 4.0 : 3.0) - Math.random() * (isUR ? 7.8 : 5.4),
        g: isUR ? 0.065 : 0.085,
        drag: 0.978,
        r: (isUR ? 9 : 7) + Math.random() * (isUR ? 10 : 7),
        sprite: star ? getStarSprite(color) : getOrbSprite(color),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.24,
        flip: 0, vflip: 0,
        color,
        alpha: 0.98,
        age: 0,
        fadeAt: isUR ? 38 : 28,
        fadeRate: isUR ? 0.025 : 0.03,
      });
    }
    ensureTearLoop();
  }

  /* -------------------- 2. REAL CARD BURN TO ASH FX -------------------- */
  let ashRaf = null;
  function stopAsh() {
    if (ashRaf) {
      cancelAnimationFrame(ashRaf);
      ashRaf = null;
    }
    const canvas = document.getElementById('ashCanvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function burnCardToAsh(imgEl, onComplete) {
    stopAsh();
    const canvas = document.getElementById('ashCanvas');
    if (!canvas || !imgEl || reducedMotion()) {
      if (onComplete) onComplete();
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const W = Math.max(240, Math.round(rect.width));
    const H = Math.max(160, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pad = 26;
    const cardW = W - pad * 2;
    const cardH = H - pad * 2;

    // Offscreen card snapshot
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(cardW));
    off.height = Math.max(1, Math.round(cardH));
    const octx = off.getContext('2d');
    try {
      if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
        octx.drawImage(imgEl, 0, 0, off.width, off.height);
      } else {
        throw new Error('Image not decoded');
      }
    } catch (_) {
      octx.fillStyle = '#1E293B';
      octx.fillRect(0, 0, off.width, off.height);
    }

    const particles = [];
    const totalFrames = 92; // Deliberate, dramatic ~1.5s disintegration (normalized to 60fps)
    let frame = 0;
    let spawnAcc = 0;
    let lastT = performance.now();

    function spawnEmbers(burnX) {
      for (let i = 0; i < 9; i++) {
        const py = pad + Math.random() * cardH;
        const isEmber = Math.random() < 0.36;
        particles.push({
          x: pad + burnX + (Math.random() - 0.5) * 14,
          y: py,
          vx: 0.7 + Math.random() * 2.2,
          vy: -0.9 - Math.random() * 2.4,
          r: isEmber ? 1.6 + Math.random() * 2.2 : 1.5 + Math.random() * 3.2,
          color: isEmber
            ? (Math.random() < 0.5 ? '#FB923C' : '#EF4444')
            : (Math.random() < 0.5 ? '#64748B' : '#94A3B8'),
          alpha: 0.95,
          life: 28 + Math.random() * 34,
          age: 0,
        });
      }
    }

    function tick(nowT) {
      const dt = Math.min(2.4, Math.max(0.25, ((nowT || performance.now()) - lastT) / 16.667));
      lastT = nowT || performance.now();
      frame += dt;
      spawnAcc += dt;
      const t = Math.min(1, frame / totalFrames);
      const burnFront = cardW * (1 - t); // Burns smoothly right-to-left

      ctx.clearRect(0, 0, W, H);

      // Remaining card portion with charred glowing edge
      if (burnFront > 1) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(pad, pad, cardW, cardH, 12);
        ctx.clip();

        ctx.beginPath();
        ctx.rect(pad, pad, burnFront, cardH);
        ctx.clip();
        ctx.drawImage(off, pad, pad, cardW, cardH);

        // Charred dark rim + warm orange ember line
        const grad = ctx.createLinearGradient(pad + burnFront - 26, 0, pad + burnFront + 2, 0);
        grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
        grad.addColorStop(0.55, 'rgba(28, 25, 23, 0.84)');
        grad.addColorStop(0.86, 'rgba(234, 88, 12, 0.92)');
        grad.addColorStop(1, 'rgba(253, 186, 116, 0.98)');
        ctx.fillStyle = grad;
        ctx.fillRect(pad + burnFront - 26, pad, 28, cardH);
        ctx.restore();

        if (spawnAcc >= 2) {
          spawnAcc -= 2;
          spawnEmbers(burnFront);
        }
      }

      // Draw drifting ash & glowing embers
      let alive = 0;
      const dampY = Math.pow(0.985, dt);
      for (const p of particles) {
        p.age += dt;
        p.x += (p.vx + Math.sin(p.age * 0.18) * 0.35) * dt;
        p.y += p.vy * dt;
        p.vy *= dampY;
        const a = Math.max(0, 1 - p.age / p.life);
        if (a > 0.02) {
          alive++;
          ctx.globalAlpha = a;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      if (t < 1 || alive > 0) {
        ashRaf = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, W, H);
        ashRaf = null;
        if (onComplete) onComplete();
      }
    }

    ashRaf = requestAnimationFrame(tick);
  }

  /* -------------------- 3. OFFICIAL BANK APPROVAL LETTER PNG -------------------- */
  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function renderApprovalPNG({ card, tier, bonus, grade, creditLimit, appDate, refId, ficoScore, lang }) {
    const isEn = lang === 'en';
    const W = 1200;
    const H = 680;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const TIER_STYLES = {
      UR:  { bg: '#FFF9FB', stroke: '#EC4899', label: '#BE185D', hero: '#1B1130', accent: '#EC4899', rainbow: true },
      SSR: { bg: '#FCF6E6', stroke: '#D4A43E', label: '#9A6F18', hero: '#5C3E06', accent: '#D4A43E', rainbow: false },
      SR:  { bg: '#F4F0FF', stroke: '#8B6BFF', label: '#6242C9', hero: '#2B1B66', accent: '#8B6BFF', rainbow: false },
      R:   { bg: '#EFF6FF', stroke: '#4A8CF5', label: '#1E5BB8', hero: '#0F2E61', accent: '#4A8CF5', rainbow: false },
      N:   { bg: '#F4F5F7', stroke: '#B8BEC9', label: '#6B7280', hero: '#4B5563', accent: '#9CA3AF', rainbow: false },
    };
    const st = TIER_STYLES[tier] || TIER_STYLES.R;

    // Warm dark surround
    ctx.fillStyle = '#0B0D12';
    ctx.fillRect(0, 0, W, H);

    // Crisp Official Bank Sheet
    const mx = 42, my = 38, lw = W - mx * 2, lh = H - my * 2;
    ctx.fillStyle = '#FBF8F2';
    ctx.beginPath();
    ctx.roundRect(mx, my, lw, lh, 12);
    ctx.fill();

    // Top Institutional Accent Rule (Rainbow for UR!)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mx, my, lw, 10, [12, 12, 0, 0]);
    ctx.clip();
    if (st.rainbow) {
      const rg = ctx.createLinearGradient(mx, my, mx + lw, my);
      rg.addColorStop(0.00, '#FF5E7E');
      rg.addColorStop(0.20, '#FFAE42');
      rg.addColorStop(0.38, '#FFE45E');
      rg.addColorStop(0.55, '#4ADE80');
      rg.addColorStop(0.73, '#38BDF8');
      rg.addColorStop(0.88, '#A78BFA');
      rg.addColorStop(1.00, '#F472B6');
      ctx.fillStyle = rg;
    } else {
      ctx.fillStyle = st.accent;
    }
    ctx.fillRect(mx, my, lw, 10);
    ctx.restore();

    // Letterhead header
    const [logoImg, cardImg] = await Promise.all([
      loadImage('assets/usccg-bank-logo.png'),
      loadImage(card.img),
    ]);

    if (logoImg) {
      ctx.drawImage(logoImg, mx + 44, my + 34, 38, 25);
    }
    ctx.fillStyle = '#0F1C2E';
    ctx.font = '700 20px Inter, -apple-system, sans-serif';
    ctx.fillText('USCCG Bank, N.A.', mx + 94, my + 50);
    ctx.fillStyle = '#6C7A8F';
    ctx.font = '500 13px Inter, -apple-system, sans-serif';
    ctx.fillText('Official Approval Record · usccgbank.skytrace.uk', mx + 94, my + 69);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#6C7A8F';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillText(`${isEn ? 'Approved' : '批卡日期'}: ${appDate}`, mx + lw - 44, my + 48);
    ctx.fillText(refId || (ficoScore ? `FICO ${ficoScore}` : 'USCCG BANK'), mx + lw - 44, my + 68);
    ctx.textAlign = 'left';

    // Hairline
    ctx.strokeStyle = '#E5E0D5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mx + 44, my + 92);
    ctx.lineTo(mx + lw - 44, my + 92);
    ctx.stroke();

    // Approved Headline (Left)
    ctx.fillStyle = '#1E7A55';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(isEn ? '●  APPLICATION APPROVED' : '●  APPLICATION APPROVED · 批卡战绩认证', mx + 44, my + 132);

    ctx.fillStyle = '#0A192F';
    ctx.font = '600 50px Georgia, serif';
    ctx.fillText('Congratulations!', mx + 44, my + 190);

    ctx.fillStyle = '#0F1C2E';
    ctx.font = '600 23px Inter, -apple-system, sans-serif';
    ctx.fillText(isEn ? 'We have approved your Card!' : `恭喜获批 ${card.issuer} 信用卡！`, mx + 44, my + 228);

    ctx.fillStyle = '#4E5B70';
    ctx.font = '400 15.5px Inter, -apple-system, sans-serif';
    ctx.fillText(
      isEn ? 'Verified personal application record from USCCG Bank.' : '来自 USCCG Bank 个人卡包真实申卡记录（可分享晒欧气）',
      mx + 44, my + 258
    );

    // Massive Welcome Bonus Box
    const bx = mx + 44, by = my + 284, bw = 640, bh = 192;
    ctx.fillStyle = st.bg;
    if (st.rainbow) {
      const rBorder = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      rBorder.addColorStop(0.00, '#FF5E7E');
      rBorder.addColorStop(0.25, '#FFAE42');
      rBorder.addColorStop(0.50, '#4ADE80');
      rBorder.addColorStop(0.75, '#38BDF8');
      rBorder.addColorStop(1.00, '#A78BFA');
      ctx.strokeStyle = rBorder;
      ctx.lineWidth = 3;
    } else {
      ctx.strokeStyle = st.stroke;
      ctx.lineWidth = 2;
    }
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = st.label;
    ctx.font = '700 13.5px "JetBrains Mono", monospace';
    ctx.fillText(`WELCOME BONUS · TIER ${tier}`, bx + 26, by + 34);

    // Tier pill badge top-right of bonus box
    const pillW = 64, pillH = 26, pillX = bx + bw - pillW - 22, pillY = by + 16;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 13);
    if (st.rainbow) {
      const pg = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY);
      pg.addColorStop(0, '#FF5E7E'); pg.addColorStop(0.35, '#FFE45E'); pg.addColorStop(0.7, '#38BDF8'); pg.addColorStop(1, '#A78BFA');
      ctx.fillStyle = pg;
    } else {
      ctx.fillStyle = st.accent;
    }
    ctx.fill();
    ctx.fillStyle = (tier === 'UR' || tier === 'SSR' || tier === 'N') ? '#1A1612' : '#FFFFFF';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(tier, pillX + pillW / 2, pillY + 17.5);
    ctx.textAlign = 'left';
    ctx.restore();

    ctx.fillStyle = st.hero;
    ctx.font = '700 40px Georgia, serif';
    const rawHero = String(bonus.hero || '—');
    const heroStr = rawHero.length > 24 ? rawHero.slice(0, 24) + '…' : rawHero;
    ctx.fillText(heroStr, bx + 26, by + 98);

    const perkStr = bonus.perkLabel ? `✨ ${bonus.perkLabel}` : '';
    if (perkStr) {
      ctx.fillStyle = st.label;
      ctx.font = '600 15.5px Inter, -apple-system, sans-serif';
      const pCut = perkStr.length > 52 ? perkStr.slice(0, 52) + '…' : perkStr;
      ctx.fillText(pCut, bx + 26, by + 132);
    }

    ctx.fillStyle = '#4E5B70';
    ctx.font = '500 15px Inter, -apple-system, sans-serif';
    const valPart = bonus.val > 0 ? (isEn ? `Est. $${bonus.val.toLocaleString()}` : `估值约 $${bonus.val.toLocaleString()}`) : '';
    const subLine = bonus.sub ? String(bonus.sub) : valPart;
    const subCut = subLine.length > 56 ? subLine.slice(0, 56) + '…' : subLine;
    ctx.fillText(subCut, bx + 26, by + (perkStr ? 164 : 144));

    // Real Card Face in Top-Right
    const cx = mx + lw - 44 - 336;
    const cy = my + 124;
    const cw = 336;
    const ch = Math.round(cw / 1.586);
    if (cardImg) {
      ctx.save();
      ctx.shadowColor = card.rep === 'UR' ? 'rgba(236, 72, 153, 0.35)' : 'rgba(10, 25, 47, 0.28)';
      ctx.shadowBlur = 26;
      ctx.shadowOffsetY = 12;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, ch, 14);
      ctx.clip();
      ctx.drawImage(cardImg, cx, cy, cw, ch);
      ctx.restore();
    }
    ctx.fillStyle = '#0F1C2E';
    ctx.font = '700 17px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const cardTitle = card.name.length > 30 ? card.name.slice(0, 30) + '…' : card.name;
    ctx.fillText(cardTitle, cx + cw / 2, cy + ch + 34);
    ctx.fillStyle = '#6C7A8F';
    ctx.font = '600 13.5px "JetBrains Mono", monospace';
    ctx.fillText(
      isEn ? `Card ${card.rep} · Annual Fee $${card.af}` : `卡级 ${card.rep} · 年费 $${card.af}`,
      cx + cw / 2, cy + ch + 58
    );

    // Composite Approval Grade Seal under the card face
    if (grade && grade.title) {
      const GRADE_STYLES = {
        myth:    { bg: '#141021', fg: '#FFF6FB', sub: '#F9A8D4', stroke: '#EC4899', rainbow: true },
        hof:     { bg: '#101829', fg: '#E0F2FE', sub: '#7DD3FC', stroke: '#38BDF8', rainbow: false },
        private: { bg: '#191D26', fg: '#F3EAD8', sub: '#C7B89B', stroke: '#A89F91', rainbow: false },
        elite:   { bg: '#F4F6FA', fg: '#1E293B', sub: '#475569', stroke: '#94A3B8', rainbow: false },
        sig:     { bg: '#FBF3DE', fg: '#6E4B0B', sub: '#9A6F18', stroke: '#D4A43E', rainbow: false },
        pref:    { bg: '#EDF4FE', fg: '#163A73', sub: '#1E5BB8', stroke: '#4A8CF5', rainbow: false },
        classic: { bg: '#F1F3F6', fg: '#334155', sub: '#64748B', stroke: '#CBD5E1', rainbow: false },
        drawer:  { bg: '#EFECE6', fg: '#57534E', sub: '#78716C', stroke: '#D6D3CD', rainbow: false },
      };
      const gs = GRADE_STYLES[grade.id] || GRADE_STYLES.pref;
      const gx = cx, gy = cy + ch + 74, gw = cw, gh = 74;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(gx, gy, gw, gh, 12);
      ctx.fillStyle = gs.bg;
      ctx.fill();
      if (gs.rainbow) {
        const gr = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
        gr.addColorStop(0.00, '#FF5E7E');
        gr.addColorStop(0.28, '#FFE45E');
        gr.addColorStop(0.56, '#4ADE80');
        gr.addColorStop(0.80, '#38BDF8');
        gr.addColorStop(1.00, '#A78BFA');
        ctx.strokeStyle = gr;
        ctx.lineWidth = 2.4;
      } else {
        ctx.strokeStyle = gs.stroke;
        ctx.lineWidth = 1.6;
      }
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = gs.sub;
      ctx.font = '700 11.5px "JetBrains Mono", monospace';
      const bd = isEn
        ? `APPROVAL RATING · CARD ${card.rep} × SUB ${tier}`
        : `申卡评定 · 卡 ${card.rep} × 奖 ${tier}`;
      ctx.fillText(bd, gx + gw / 2, gy + 24);

      ctx.fillStyle = gs.fg;
      ctx.font = '700 22px Inter, -apple-system, sans-serif';
      ctx.fillText(`${grade.icon || '◆'}  ${grade.title}`, gx + gw / 2, gy + 54);
      ctx.restore();
    }
    ctx.textAlign = 'left';

    // Footer Ledger
    ctx.strokeStyle = '#E5E0D5';
    ctx.beginPath();
    ctx.moveTo(mx + 44, my + lh - 86);
    ctx.lineTo(mx + lw - 44, my + lh - 86);
    ctx.stroke();

    ctx.fillStyle = '#6C7A8F';
    ctx.font = '500 13px Inter, -apple-system, sans-serif';
    ctx.fillText(isEn ? 'OPEN DATE' : '开卡日期', mx + 44, my + lh - 56);
    ctx.fillText(isEn ? 'CREDIT LIMIT' : '批核额度', mx + 235, my + lh - 56);
    ctx.fillText(isEn ? 'CURRENT / USCCG ATH' : '当前 / USCCG 史高', mx + 435, my + lh - 56);
    if (ficoScore) {
      ctx.textAlign = 'right';
      ctx.fillText('FICO SCORE', mx + lw - 44, my + lh - 56);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = '#0F1C2E';
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText(appDate, mx + 44, my + lh - 30);
    ctx.fillText(creditLimit ? `$${Number(creditLimit).toLocaleString()}` : (isEn ? 'No Preset Limit' : '无预设额度'), mx + 235, my + lh - 30);
    const offerStr = `${card.currentOffer} / ${card.athOffer}`;
    ctx.fillText(offerStr.length > 34 ? offerStr.slice(0, 34) + '…' : offerStr, mx + 435, my + lh - 30);
    if (ficoScore) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#1E7A55';
      ctx.fillText(String(ficoScore), mx + lw - 44, my + lh - 30);
      ctx.textAlign = 'left';
    }

    return canvas.toDataURL('image/png');
  }

  // Pre-warm UR/SSR glow sprites during browser idle time so the very first UR reveal has 0ms sprite setup!
  const warmSprites = () => {
    ['#FF4D8D', '#FF9F43', '#FFE055', '#4ADE80', '#38BDF8', '#A78BFA', '#F472B6', '#F0C75E', '#FFFFFF'].forEach((c) => {
      getStarSprite(c);
      getOrbSprite(c);
    });
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(warmSprites, { timeout: 2500 });
  else setTimeout(warmSprites, 1500);

  window.USCCG_FX = {
    launchConfetti,
    launchEnvelopeMotes,
    spawnTearShreds,
    launchTearBurst,
    burnCardToAsh,
    stopAsh,
    renderApprovalPNG,
  };
})();
