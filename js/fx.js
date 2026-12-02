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

  /* -------------------- 1. CONFETTI & PRISMATIC STARBURST FX -------------------- */
  let confRaf = null;
  let confTimers = [];
  function clearConfTimers() {
    while (confTimers.length) clearTimeout(confTimers.pop());
  }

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

  function launchConfetti(tier) {
    if (reducedMotion()) return;
    const canvas = document.getElementById('confettiCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const palettes = {
      UR:  ['#FF4D8D', '#FF9F43', '#FFE055', '#4ADE80', '#38BDF8', '#A78BFA', '#F472B6', '#FFFFFF'],
      SSR: ['#B88625', '#F0C75E', '#FFF3C4', '#E5B44A', '#FFFFFF'],
      SR:  ['#6D4EE3', '#A78BFA', '#DDD6FE', '#C084FC', '#FFFFFF'],
      R:   ['#2B6DD6', '#5B9BFF', '#93C5FD', '#E0F2FE'],
    };
    const colors = palettes[tier] || palettes.SR;
    const isUR = tier === 'UR';
    const isSSR = tier === 'SSR';
    const count = isUR ? 210 : isSSR ? 120 : tier === 'SR' ? 60 : 36;
    const maxFrames = isUR ? 340 : isSSR ? 245 : 170;
    const fadeStart = isUR ? 195 : isSSR ? 130 : 85;

    const makePiece = (cx, cy, spreadX, boostY) => {
      const isStar = isUR ? Math.random() < 0.32 : isSSR ? Math.random() < 0.18 : false;
      const angle = Math.random() * Math.PI * 2;
      const spd = (isUR ? 4.5 : 3.5) + Math.random() * (isUR ? 10.5 : 8.5);
      return {
        x: cx + (Math.random() - 0.5) * spreadX,
        y: cy + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * spd * (isStar ? 1.15 : 1),
        vy: Math.sin(angle) * spd * 0.65 - boostY - Math.random() * (isUR ? 7.5 : 5.5),
        w: (isUR ? 6.5 : 5) + Math.random() * 6.5,
        h: 3.5 + Math.random() * 4.2,
        r: (isUR ? 5.5 : 4.5) + Math.random() * 5.5,
        isStar,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * (isUR ? 0.30 : 0.24),
        twinkle: Math.random() * Math.PI * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 1,
      };
    };

    const pieces = Array.from({ length: count }, () =>
      makePiece(W * 0.5, H * 0.34, W * 0.56, isUR ? 5.5 : 4.5)
    );

    if (confRaf) cancelAnimationFrame(confRaf);
    clearConfTimers();
    // Second celebratory starburst wave for UR so the spectacle feels lush and unhurried!
    if (isUR) {
      confTimers.push(setTimeout(() => {
        for (let i = 0; i < 95; i++) {
          pieces.push(makePiece(W * (0.28 + Math.random() * 0.44), H * 0.26, W * 0.32, 6.2));
        }
      }, 480));
    }

    let frame = 0;
    function tick() {
      frame++;
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += isUR ? 0.17 : isSSR ? 0.21 : 0.24;
        p.vx *= 0.991;
        p.rot += p.vrot;
        p.twinkle += 0.22;
        if (frame > fadeStart) p.alpha -= isUR ? 0.0085 : isSSR ? 0.012 : 0.016;
        if (p.alpha > 0.02 && p.y < H + 60) {
          alive++;
          ctx.save();
          const flick = p.isStar ? 0.72 + 0.28 * Math.sin(p.twinkle) : 1;
          ctx.globalAlpha = Math.max(0, p.alpha * flick);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          if (p.isStar) {
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 10;
            drawStar(ctx, p.r);
          } else {
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          }
          ctx.restore();
        }
      }
      if (alive > 0 && frame < maxFrames) {
        confRaf = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, W, H);
        confRaf = null;
      }
    }
    confRaf = requestAnimationFrame(tick);
  }

  /* Soft luminous motes rising out of the torn envelope seam (rainbow for UR, mixed palette for multi-pull!) */
  function launchEnvelopeMotes(colors, intensity = 'normal') {
    if (reducedMotion() || !Array.isArray(colors) || !colors.length) return;
    const canvas = document.getElementById('confettiCanvas');
    const env = document.getElementById('envelope');
    if (!canvas || !env) return;
    const rect = env.getBoundingClientRect();
    if (!rect.width) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isUR = intensity === 'UR';
    const count = isUR ? 78 : intensity === 'SSR' ? 46 : 28;
    const maxFrames = isUR ? 130 : 95;
    const seamY = rect.top + rect.height * 0.14;
    const motes = Array.from({ length: count }, () => ({
      x: rect.left + rect.width * (0.08 + Math.random() * 0.84),
      y: seamY + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * (isUR ? 3.8 : 2.6),
      vy: -(isUR ? 2.4 : 1.7) - Math.random() * (isUR ? 4.4 : 3.2),
      r: (isUR ? 3.2 : 2.4) + Math.random() * (isUR ? 4.8 : 3.4),
      star: isUR ? Math.random() < 0.55 : Math.random() < 0.3,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.18,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 0.95,
    }));

    if (confRaf) cancelAnimationFrame(confRaf);
    clearConfTimers();
    let frame = 0;
    function tick() {
      frame++;
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const m of motes) {
        m.x += m.vx;
        m.y += m.vy;
        m.vy *= 0.985;
        m.rot += m.vrot;
        if (frame > maxFrames * 0.45) m.alpha -= 0.022;
        if (m.alpha > 0.02 && m.y > -30) {
          alive++;
          ctx.save();
          ctx.globalAlpha = Math.max(0, m.alpha);
          ctx.translate(m.x, m.y);
          ctx.rotate(m.rot);
          ctx.fillStyle = m.color;
          ctx.shadowColor = m.color;
          ctx.shadowBlur = isUR ? 14 : 9;
          if (m.star) drawStar(ctx, m.r);
          else { ctx.beginPath(); ctx.arc(0, 0, m.r * 0.55, 0, Math.PI * 2); ctx.fill(); }
          ctx.restore();
        }
      }
      if (alive > 0 && frame < maxFrames) confRaf = requestAnimationFrame(tick);
      else { ctx.clearRect(0, 0, W, H); confRaf = null; }
    }
    confRaf = requestAnimationFrame(tick);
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
      octx.drawImage(imgEl, 0, 0, off.width, off.height);
    } catch (_) {
      octx.fillStyle = '#1E293B';
      octx.fillRect(0, 0, off.width, off.height);
    }

    const particles = [];
    const totalFrames = 92; // Deliberate, dramatic ~1.5s disintegration
    let frame = 0;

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

    function tick() {
      frame++;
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

        if (frame % 2 === 0) spawnEmbers(burnFront);
      }

      // Draw drifting ash & glowing embers
      let alive = 0;
      for (const p of particles) {
        p.age++;
        p.x += p.vx + Math.sin(p.age * 0.18) * 0.35;
        p.y += p.vy;
        p.vy *= 0.985;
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
        myth:    { bg: '#161124', fg: '#FFF6FB', sub: '#F9A8D4', stroke: '#EC4899', rainbow: true },
        hof:     { bg: '#1A1610', fg: '#F8E3B4', sub: '#D9A84E', stroke: '#D4A43E', rainbow: false },
        private: { bg: '#171C26', fg: '#F3EAD8', sub: '#C7B89B', stroke: '#B89B64', rainbow: false },
        elite:   { bg: '#FBF3DE', fg: '#6E4B0B', sub: '#9A6F18', stroke: '#D4A43E', rainbow: false },
        sig:     { bg: '#F3EEFF', fg: '#3C1E8A', sub: '#6242C9', stroke: '#8B6BFF', rainbow: false },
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

  window.USCCG_FX = {
    launchConfetti,
    launchEnvelopeMotes,
    burnCardToAsh,
    stopAsh,
    renderApprovalPNG,
  };
})();
