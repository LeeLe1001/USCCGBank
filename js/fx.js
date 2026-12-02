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

  /* -------------------- 1. CONFETTI CELEBRATION -------------------- */
  let confRaf = null;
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
      UR:  ['#C69A45', '#F3D282', '#0A192F', '#0052A5', '#FFFFFF'],
      SSR: ['#0E6F4E', '#34D399', '#0052A5', '#C69A45', '#FFFFFF'],
      SR:  ['#0052A5', '#5DA3F6', '#0A192F', '#E2E8F0'],
    };
    const colors = palettes[tier] || palettes.SR;
    const count = tier === 'UR' ? 115 : tier === 'SSR' ? 76 : 44;

    const pieces = Array.from({ length: count }, () => ({
      x: W * (0.2 + Math.random() * 0.6),
      y: H * (0.28 + Math.random() * 0.14),
      vx: (Math.random() - 0.5) * 11,
      vy: -6 - Math.random() * 8.5,
      w: 5 + Math.random() * 6,
      h: 3 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.24,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
    }));

    if (confRaf) cancelAnimationFrame(confRaf);
    let frame = 0;
    function tick() {
      frame++;
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.26;
        p.vx *= 0.99;
        p.rot += p.vrot;
        if (frame > 75) p.alpha -= 0.016;
        if (p.alpha > 0.02 && p.y < H + 40) {
          alive++;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      }
      if (alive > 0 && frame < 180) {
        confRaf = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, W, H);
        confRaf = null;
      }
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

  async function renderApprovalPNG({ card, tier, bonus, creditLimit, appDate, refId }) {
    const W = 1200;
    const H = 680;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Warm editorial surround
    ctx.fillStyle = '#0A192F';
    ctx.fillRect(0, 0, W, H);

    // Crisp White Official Letterhead
    const mx = 42, my = 38, lw = W - mx * 2, lh = H - my * 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(mx, my, lw, lh, 10);
    ctx.fill();

    // Top Institutional Accent Rule
    ctx.fillStyle = tier === 'UR' ? '#C69A45' : '#0052A5';
    ctx.fillRect(mx, my, lw, 6);

    // Letterhead header
    const [logoImg, cardImg] = await Promise.all([
      loadImage('assets/usccg-bank-logo.png'),
      loadImage(card.img),
    ]);

    if (logoImg) {
      ctx.drawImage(logoImg, mx + 44, my + 32, 38, 25);
    }
    ctx.fillStyle = '#0F1C2E';
    ctx.font = '700 20px Inter, -apple-system, sans-serif';
    ctx.fillText('USCCG Bank, N.A.', mx + 94, my + 48);
    ctx.fillStyle = '#6C7A8F';
    ctx.font = '500 13px Inter, -apple-system, sans-serif';
    ctx.fillText('Credit Card Underwriting · Wilmington, DE', mx + 94, my + 67);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#6C7A8F';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillText(`Application Date: ${appDate}`, mx + lw - 44, my + 46);
    ctx.fillText(refId, mx + lw - 44, my + 66);
    ctx.textAlign = 'left';

    // Hairline
    ctx.strokeStyle = '#E5E2DC';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mx + 44, my + 90);
    ctx.lineTo(mx + lw - 44, my + 90);
    ctx.stroke();

    // Approved Headline (Left)
    ctx.fillStyle = '#0E6F4E';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('●  APPLICATION APPROVED', mx + 44, my + 132);

    ctx.fillStyle = '#0A192F';
    ctx.font = '600 54px Georgia, serif';
    ctx.fillText('Congratulations!', mx + 44, my + 194);

    ctx.fillStyle = '#0F1C2E';
    ctx.font = '600 26px Inter, -apple-system, sans-serif';
    ctx.fillText('We have approved your Card!', mx + 44, my + 234);

    ctx.fillStyle = '#42526B';
    ctx.font = '400 17px Inter, -apple-system, sans-serif';
    ctx.fillText("You'll receive your card within 5–7 business days.", mx + 44, my + 266);

    // Massive Welcome Bonus Box
    const bx = mx + 44, by = my + 296, bw = 640, bh = 178;
    ctx.fillStyle = tier === 'UR' ? '#FBF7EE' : tier === 'SSR' ? '#EEF8F4' : '#F4F7FB';
    ctx.strokeStyle = tier === 'UR' ? '#C69A45' : tier === 'SSR' ? '#9AD7C0' : '#CBD9EB';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = tier === 'UR' ? '#9E7429' : tier === 'SSR' ? '#0E6F4E' : '#0052A5';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(`WELCOME BONUS · TIER ${tier}`, bx + 26, by + 36);

    ctx.fillStyle = tier === 'UR' ? '#7C5310' : tier === 'N' ? '#64748B' : '#0A192F';
    ctx.font = '700 42px Georgia, serif';
    const heroStr = bonus.hero.length > 22 ? bonus.hero.slice(0, 22) + '…' : bonus.hero;
    ctx.fillText(heroStr, bx + 26, by + 104);

    ctx.fillStyle = '#42526B';
    ctx.font = '500 16px Inter, -apple-system, sans-serif';
    ctx.fillText(`${bonus.sub}${bonus.val > 0 ? ` · 估值约 $${bonus.val.toLocaleString()}` : ''}`, bx + 26, by + 146);

    // Real Card Face in Top-Right
    const cx = mx + lw - 44 - 336;
    const cy = my + 126;
    const cw = 336;
    const ch = Math.round(cw / 1.586);
    if (cardImg) {
      ctx.save();
      ctx.shadowColor = 'rgba(10, 25, 47, 0.25)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 12;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, ch, 14);
      ctx.clip();
      ctx.drawImage(cardImg, cx, cy, cw, ch);
      ctx.restore();
    }
    ctx.fillStyle = '#0F1C2E';
    ctx.font = '700 18px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(card.name, cx + cw / 2, cy + ch + 34);
    ctx.fillStyle = '#6C7A8F';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillText(`美卡论坛口碑 ${card.rep} · 年费 $${card.af}`, cx + cw / 2, cy + ch + 58);
    ctx.textAlign = 'left';

    // Footer Ledger
    ctx.strokeStyle = '#E5E2DC';
    ctx.beginPath();
    ctx.moveTo(mx + 44, my + lh - 86);
    ctx.lineTo(mx + lw - 44, my + lh - 86);
    ctx.stroke();

    ctx.fillStyle = '#6C7A8F';
    ctx.font = '500 13px Inter, -apple-system, sans-serif';
    ctx.fillText('开卡日期', mx + 44, my + lh - 56);
    ctx.fillText('批核额度', mx + 250, my + lh - 56);
    ctx.fillText('当前 / USCCG 史高', mx + 450, my + lh - 56);

    ctx.fillStyle = '#0F1C2E';
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText(appDate, mx + 44, my + lh - 30);
    ctx.fillText(`$${creditLimit.toLocaleString()}`, mx + 250, my + lh - 30);
    ctx.fillText(`${card.currentOffer} / ${card.athOffer}`, mx + 450, my + lh - 30);

    return canvas.toDataURL('image/png');
  }

  window.USCCG_FX = {
    launchConfetti,
    burnCardToAsh,
    stopAsh,
    renderApprovalPNG,
  };
})();
