/**
 * USCCG Bank — Tactile Procedural Web Audio SFX Engine
 * Zero external audio assets, 0ms latency, 100% offline/CSP-safe.
 * Crafted with damped acoustics, shaped noise envelopes, and harmonic chimes
 * tailored for envelope tearing, card flipping, UR reveals, approvals, and UI taps.
 */
(function () {
  'use strict';

  const SFX_KEY = 'usccg_bank_sfx_v1';
  let enabled = true;
  let volume = 0.68; // 0.0 .. 1.0

  try {
    const raw = JSON.parse(localStorage.getItem(SFX_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (typeof raw.enabled === 'boolean') enabled = raw.enabled;
      if (typeof raw.volume === 'number' && Number.isFinite(raw.volume)) {
        volume = Math.max(0.1, Math.min(1, raw.volume));
      }
    }
  } catch (_) {}

  function persist() {
    try { localStorage.setItem(SFX_KEY, JSON.stringify({ enabled, volume })); } catch (_) {}
  }

  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let unlocked = false;

  function getCtx() {
    if (!enabled) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      try {
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 4;
        comp.attack.value = 0.003;
        comp.release.value = 0.14;
        master = ctx.createGain();
        master.gain.value = enabled ? volume * 0.72 : 0;
        comp.connect(master);
        master.connect(ctx.destination);
        ctx._bus = comp;
      } catch (_) {
        ctx = null;
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume().catch(() => {}); } catch (_) {}
    }
    if (master) {
      master.gain.setTargetAtTime(enabled ? volume * 0.72 : 0, ctx.currentTime, 0.012);
    }
    return ctx;
  }

  function getNoise(c) {
    if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
    const len = Math.floor(c.sampleRate * 1.2);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    // Slightly pink-tilted smooth noise (warmer than harsh white noise)
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.42) * 0.9));
    }
    noiseBuf = buf;
    return buf;
  }

  function unlockAudio() {
    if (unlocked || !enabled) return;
    const c = getCtx();
    if (!c) return;
    unlocked = true;
    if (c.state === 'suspended') {
      try { c.resume().catch(() => {}); } catch (_) {}
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', unlockAudio, { capture: true });
      window.removeEventListener('keydown', unlockAudio, { capture: true });
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlockAudio, { passive: true, capture: true });
    window.addEventListener('keydown', unlockAudio, { passive: true, capture: true });
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      try {
        if (document.hidden && ctx.state === 'running') ctx.suspend().catch(() => {});
        else if (!document.hidden && enabled && ctx.state === 'suspended') ctx.resume().catch(() => {});
      } catch (_) {}
    });
  }

  // Low-level tone helper with click-free attack/release envelope
  function tone(c, opts) {
    const t0 = c.currentTime + (opts.delay || 0);
    const dur = Math.max(0.012, opts.dur || 0.12);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = opts.type || 'sine';
    const f0 = Math.max(25, opts.f0 || 440);
    osc.frequency.setValueAtTime(f0, t0);
    if (opts.f1 && opts.f1 > 20) {
      if (opts.expFreq === false) osc.frequency.linearRampToValueAtTime(opts.f1, t0 + dur);
      else osc.frequency.exponentialRampToValueAtTime(opts.f1, t0 + dur);
    }
    if (opts.detune) osc.detune.setValueAtTime(opts.detune, t0);

    const peak = Math.max(0.001, opts.gain || 0.18);
    const atk = Math.min(dur * 0.35, opts.attack ?? 0.005);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    if (opts.lp) {
      const flt = c.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(opts.lp, t0);
      osc.connect(flt);
      flt.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(c._bus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.025);
  }

  // Shaped filtered noise burst (for paper tear, card flick, stamp smack, page turn)
  function noise(c, opts) {
    const t0 = c.currentTime + (opts.delay || 0);
    const dur = Math.max(0.015, opts.dur || 0.06);
    const src = c.createBufferSource();
    src.buffer = getNoise(c);
    const offset = Math.random() * Math.max(0.05, src.buffer.duration - dur - 0.05);

    const flt = c.createBiquadFilter();
    flt.type = opts.filter || 'bandpass';
    flt.frequency.setValueAtTime(opts.f0 || 1800, t0);
    if (opts.f1) flt.frequency.exponentialRampToValueAtTime(opts.f1, t0 + dur);
    flt.Q.value = opts.q || 1.4;

    const g = c.createGain();
    const peak = Math.max(0.001, opts.gain || 0.14);
    const atk = Math.min(dur * 0.35, opts.attack ?? 0.004);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(flt);
    flt.connect(g);
    g.connect(c._bus);
    src.start(t0, offset, dur + 0.03);
  }

  // Rate limiters for ultra-clean feel
  let lastClickAt = 0;
  let lastTearAt = 0;
  let lastRollAt = 0;

  /* ---------------- 1. UI Taps & Navigation ---------------- */
  function click() {
    const now = performance.now();
    if (now - lastClickAt < 30) return;
    lastClickAt = now;
    const c = getCtx(); if (!c) return;
    // Soft damped luxury tap (wood/ceramic transient + micro sine drop)
    tone(c, { type: 'sine', f0: 760, f1: 390, dur: 0.036, gain: 0.09, attack: 0.002 });
    noise(c, { filter: 'bandpass', f0: 2600, f1: 1400, q: 1.8, dur: 0.02, gain: 0.055, attack: 0.002 });
  }

  function tab() {
    const now = performance.now();
    if (now - lastClickAt < 28) return;
    lastClickAt = now;
    const c = getCtx(); if (!c) return;
    tone(c, { type: 'triangle', f0: 580, f1: 460, dur: 0.032, gain: 0.065, attack: 0.002, lp: 2200 });
    noise(c, { filter: 'highpass', f0: 2400, q: 0.9, dur: 0.015, gain: 0.03, attack: 0.002 });
  }

  function nope() {
    const c = getCtx(); if (!c) return;
    tone(c, { type: 'triangle', f0: 210, f1: 165, dur: 0.075, gain: 0.14, lp: 900 });
    tone(c, { type: 'triangle', f0: 170, f1: 130, dur: 0.095, gain: 0.13, delay: 0.07, lp: 800 });
  }

  /* ---------------- 2. Envelope Tearing & Opening ---------------- */
  function tearTick(p) {
    const now = performance.now();
    if (now - lastTearAt < 38) return;
    lastTearAt = now;
    const c = getCtx(); if (!c) return;
    const prog = Math.max(0, Math.min(1, Number(p) || 0));
    // Crisp perforated-paper tooth rip that rises subtly in tension
    const f = 1450 + prog * 2100 + (Math.random() - 0.5) * 260;
    noise(c, { filter: 'bandpass', f0: f, f1: f * 1.18, q: 2.3, dur: 0.034, gain: 0.15 + prog * 0.07, attack: 0.002 });
    tone(c, { type: 'sine', f0: 260 + prog * 180, f1: 140, dur: 0.022, gain: 0.035, attack: 0.002 });
  }

  function tearSnap(bestTier) {
    const c = getCtx(); if (!c) return;
    // Sharp paper rip-through + hollow envelope pocket pop
    noise(c, { filter: 'bandpass', f0: 1850, f1: 4200, q: 1.5, dur: 0.11, gain: 0.28, attack: 0.003 });
    noise(c, { filter: 'highpass', f0: 3200, q: 0.8, dur: 0.075, gain: 0.12, delay: 0.025 });
    tone(c, { type: 'sine', f0: 145, f1: 56, dur: 0.11, gain: 0.22, attack: 0.003 });

    // Subtle rarity energy swell right as the envelope glows open
    if (bestTier === 'UR') {
      const notes = [587.33, 739.99, 880, 1174.66]; // D5 F#5 A5 D6
      notes.forEach((f, idx) => {
        tone(c, { type: 'triangle', f0: f, dur: 0.55, gain: 0.085, delay: 0.06 + idx * 0.055, attack: 0.02, lp: 4200 });
        tone(c, { type: 'sine', f0: f * 2, dur: 0.45, gain: 0.035, delay: 0.08 + idx * 0.055, attack: 0.02, detune: 5 });
      });
    } else if (bestTier === 'SSR') {
      [523.25, 659.25, 783.99].forEach((f, idx) => {
        tone(c, { type: 'triangle', f0: f, dur: 0.36, gain: 0.08, delay: 0.06 + idx * 0.05, attack: 0.015, lp: 3600 });
      });
    } else if (bestTier === 'SR') {
      tone(c, { type: 'sine', f0: 659.25, dur: 0.24, gain: 0.07, delay: 0.06, attack: 0.01 });
      tone(c, { type: 'sine', f0: 987.77, dur: 0.28, gain: 0.06, delay: 0.11, attack: 0.01 });
    }
  }

  /* ---------------- 3. Card Flip & Tier Reveal Fanfares ---------------- */
  function cardFlip(tier) {
    const c = getCtx(); if (!c) return;
    // Crisp card-stock flick whoosh
    noise(c, { filter: 'bandpass', f0: 950, f1: 2300, q: 1.3, dur: 0.052, gain: 0.14, attack: 0.003 });
    tone(c, { type: 'sine', f0: 320, f1: 185, dur: 0.042, gain: 0.085, attack: 0.002 });

    if (tier === 'R') {
      tone(c, { type: 'sine', f0: 659.25, dur: 0.18, gain: 0.09, delay: 0.035, attack: 0.004 });
      tone(c, { type: 'sine', f0: 987.77, dur: 0.22, gain: 0.08, delay: 0.085, attack: 0.004 });
    } else if (tier === 'SR') {
      const notes = [523.25, 659.25, 783.99, 987.77]; // C5 E5 G5 B5
      notes.forEach((f, i) => {
        tone(c, { type: 'triangle', f0: f, dur: 0.28, gain: 0.095, delay: 0.03 + i * 0.045, attack: 0.005, lp: 4000 });
      });
    } else if (tier === 'SSR') {
      // Warm golden harp arpeggio + bell sustain
      tone(c, { type: 'sine', f0: 146.83, f1: 110, dur: 0.34, gain: 0.18, delay: 0.02, attack: 0.006 });
      const notes = [587.33, 739.99, 880, 1174.66, 1479.98]; // D5 F#5 A5 D6 F#6
      notes.forEach((f, i) => {
        tone(c, { type: 'triangle', f0: f, dur: 0.56, gain: 0.115, delay: 0.03 + i * 0.052, attack: 0.006, lp: 5200 });
        tone(c, { type: 'sine', f0: f * 2, dur: 0.38, gain: 0.038, delay: 0.045 + i * 0.052, attack: 0.01, detune: 4 });
      });
    } else if (tier === 'UR') {
      // Prismatic UR Grand Fanfare: deep velvet impact + multi-octave crystalline cascade + shimmer tail
      tone(c, { type: 'sine', f0: 110, f1: 73.42, dur: 0.65, gain: 0.26, delay: 0.01, attack: 0.008 });
      tone(c, { type: 'triangle', f0: 293.66, dur: 0.85, gain: 0.11, delay: 0.03, attack: 0.02, lp: 1800 });
      const cascade = [587.33, 739.99, 880, 1108.73, 1318.51, 1479.98, 1760, 2349.32]; // Dmaj9 -> D7 sparkle
      cascade.forEach((f, i) => {
        const d = 0.03 + i * 0.058;
        tone(c, { type: 'triangle', f0: f, dur: 0.82, gain: 0.115, delay: d, attack: 0.006, lp: 6500 });
        tone(c, { type: 'sine', f0: f, dur: 0.95, gain: 0.075, delay: d + 0.012, attack: 0.01, detune: 5 });
        if (i >= 4) {
          tone(c, { type: 'sine', f0: f * 1.5, dur: 0.55, gain: 0.028, delay: d + 0.03, attack: 0.015, detune: -4 });
        }
      });
      // Airy stardust shimmer sweep
      noise(c, { filter: 'highpass', f0: 5200, f1: 8600, q: 1.0, dur: 0.45, gain: 0.055, delay: 0.16, attack: 0.08 });
    }
  }

  function card3dFlip() {
    const c = getCtx(); if (!c) return;
    // Sleek metal/plastic card spin flick
    noise(c, { filter: 'bandpass', f0: 1400, f1: 2900, q: 1.6, dur: 0.044, gain: 0.12, attack: 0.003 });
    tone(c, { type: 'sine', f0: 1950, f1: 2450, dur: 0.055, gain: 0.045, delay: 0.012, attack: 0.003 });
  }

  /* ---------------- 4. Application Decisions, Recon & Burn ---------------- */
  function approve(tier) {
    const c = getCtx(); if (!c) return;
    const isHigh = tier === 'UR' || tier === 'SSR';
    // Warm luxury bank-vault approval chord (Fmaj9)
    const chord = isHigh
      ? [349.23, 440, 523.25, 659.25, 783.99, 1046.5]
      : [349.23, 440, 523.25, 659.25];
    chord.forEach((f, i) => {
      tone(c, { type: 'triangle', f0: f, dur: isHigh ? 0.72 : 0.48, gain: 0.105, delay: i * 0.045, attack: 0.008, lp: 4600 });
      if (isHigh) {
        tone(c, { type: 'sine', f0: f * 2, dur: 0.5, gain: 0.032, delay: i * 0.045 + 0.015, attack: 0.01, detune: 4 });
      }
    });
  }

  function declineStamp() {
    const c = getCtx(); if (!c) return;
    // Heavy rubber-stamp ink thud on cardstock
    tone(c, { type: 'sine', f0: 130, f1: 42, dur: 0.16, gain: 0.30, attack: 0.002 });
    noise(c, { filter: 'bandpass', f0: 680, f1: 260, q: 1.1, dur: 0.075, gain: 0.24, attack: 0.002 });
    // Subtle somber descending minor drop
    tone(c, { type: 'triangle', f0: 277.18, f1: 246.94, dur: 0.26, gain: 0.085, delay: 0.06, attack: 0.01, lp: 1100 });
  }

  function burnAsh() {
    const c = getCtx(); if (!c) return;
    noise(c, { filter: 'highpass', f0: 2200, f1: 4600, q: 0.9, dur: 0.34, gain: 0.085, attack: 0.03 });
    noise(c, { filter: 'bandpass', f0: 1100, f1: 600, q: 1.4, dur: 0.28, gain: 0.07, delay: 0.06, attack: 0.04 });
  }

  function reconWin() {
    const c = getCtx(); if (!c) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51]; // C5 E5 G5 C6 E6
    notes.forEach((f, i) => {
      tone(c, { type: 'triangle', f0: f, dur: 0.44, gain: 0.11, delay: i * 0.055, attack: 0.006, lp: 5200 });
    });
  }

  function rollTick(pct) {
    const now = performance.now();
    if (now - lastRollAt < 42) return;
    lastRollAt = now;
    const c = getCtx(); if (!c) return;
    const p = Math.max(0, Math.min(1, Number(pct) || 0));
    tone(c, { type: 'triangle', f0: 880 + p * 640, f1: 540 + p * 320, dur: 0.026, gain: 0.075, attack: 0.002, lp: 3200 });
  }

  /* ---------------- 5. Economy, Mail Claims, Calendar & Trophies ---------------- */
  function coin() {
    const c = getCtx(); if (!c) return;
    // Crisp metallic double coin bell
    tone(c, { type: 'sine', f0: 1975.53, dur: 0.14, gain: 0.11, attack: 0.002 }); // B6
    tone(c, { type: 'sine', f0: 2637.02, dur: 0.28, gain: 0.12, delay: 0.065, attack: 0.002 }); // E7
    tone(c, { type: 'triangle', f0: 1318.51, dur: 0.24, gain: 0.06, delay: 0.065, attack: 0.004, lp: 4200 });
  }

  function claim() {
    const c = getCtx(); if (!c) return;
    // Mail bundle stack thud + crisp welcoming chime
    noise(c, { filter: 'bandpass', f0: 1200, f1: 680, q: 1.2, dur: 0.055, gain: 0.14, attack: 0.003 });
    tone(c, { type: 'sine', f0: 587.33, dur: 0.16, gain: 0.10, delay: 0.03, attack: 0.004 });
    tone(c, { type: 'sine', f0: 880, dur: 0.24, gain: 0.105, delay: 0.09, attack: 0.004 });
    tone(c, { type: 'sine', f0: 1174.66, dur: 0.30, gain: 0.085, delay: 0.15, attack: 0.005 });
  }

  function buy() {
    const c = getCtx(); if (!c) return;
    tone(c, { type: 'triangle', f0: 783.99, dur: 0.12, gain: 0.10, attack: 0.003, lp: 3600 });
    tone(c, { type: 'sine', f0: 1174.66, dur: 0.22, gain: 0.105, delay: 0.06, attack: 0.003 });
  }

  function monthFlip() {
    const c = getCtx(); if (!c) return;
    // Heavyweight desk-calendar page flip whoosh + crisp date settle ping
    noise(c, { filter: 'bandpass', f0: 560, f1: 1950, q: 1.2, dur: 0.14, gain: 0.18, attack: 0.015 });
    noise(c, { filter: 'bandpass', f0: 1600, f1: 650, q: 1.3, dur: 0.12, gain: 0.14, delay: 0.11, attack: 0.01 });
    tone(c, { type: 'sine', f0: 698.46, dur: 0.22, gain: 0.085, delay: 0.17, attack: 0.006 });
    tone(c, { type: 'sine', f0: 1046.5, dur: 0.32, gain: 0.08, delay: 0.24, attack: 0.006 });
  }

  function trophy() {
    const c = getCtx(); if (!c) return;
    const notes = [392.0, 493.88, 587.33, 783.99]; // G4 B4 D5 G5
    notes.forEach((f, i) => {
      const last = i === notes.length - 1;
      tone(c, { type: 'triangle', f0: f, dur: last ? 0.65 : 0.22, gain: last ? 0.13 : 0.105, delay: i * 0.085, attack: 0.006, lp: 4500 });
      if (last) {
        tone(c, { type: 'sine', f0: f * 2, dur: 0.55, gain: 0.045, delay: i * 0.085 + 0.01, attack: 0.01 });
      }
    });
  }

  function nllChime() {
    const c = getCtx(); if (!c) return;
    // Crisp crystalline emerald-gold arpeggio for AmEx NLL surprise drops & reveals
    const notes = [659.25, 830.61, 987.77, 1318.51]; // E5 G#5 B5 E6
    notes.forEach((f, i) => {
      const d = i * 0.055;
      const last = i === notes.length - 1;
      tone(c, { type: 'triangle', f0: f, dur: last ? 0.56 : 0.24, gain: last ? 0.115 : 0.09, delay: d, attack: 0.005, lp: 5800 });
      tone(c, { type: 'sine', f0: f * 2, dur: last ? 0.44 : 0.16, gain: last ? 0.042 : 0.025, delay: d + 0.012, attack: 0.008, detune: 5 });
    });
    noise(c, { filter: 'highpass', f0: 5400, f1: 8200, q: 1.1, dur: 0.24, gain: 0.036, delay: 0.08, attack: 0.04 });
  }

  function plasticFlip() {
    const c = getCtx(); if (!c) return;
    // Hollow light PVC plastic flick + comedic downward blip
    noise(c, { filter: 'bandpass', f0: 2900, f1: 1800, q: 2.2, dur: 0.055, gain: 0.13, attack: 0.002 });
    tone(c, { type: 'triangle', f0: 560, f1: 310, dur: 0.09, gain: 0.08, delay: 0.02, attack: 0.004 });
    tone(c, { type: 'sine', f0: 420, f1: 280, dur: 0.11, gain: 0.055, delay: 0.085, attack: 0.005 });
  }

  function plasticShred() {
    const c = getCtx(); if (!c) return;
    // Three crisp scissor snips through cheap PVC + celebratory coin ping
    [0, 0.075, 0.15].forEach((d, idx) => {
      noise(c, { filter: 'bandpass', f0: 3600 + idx * 450, f1: 1600, q: 1.8, dur: 0.06, gain: 0.17, delay: d, attack: 0.002 });
      tone(c, { type: 'sawtooth', f0: 980 - idx * 140, f1: 380, dur: 0.045, gain: 0.04, delay: d, lp: 2600 });
    });
    tone(c, { type: 'sine', f0: 880, f1: 1318.5, dur: 0.16, gain: 0.075, delay: 0.21, attack: 0.005 });
  }

  function plasticPeel() {
    const c = getCtx(); if (!c) return;
    // Stretchy rubber booger-glue peel + soft pop
    noise(c, { filter: 'bandpass', f0: 900, f1: 2800, q: 3.4, dur: 0.17, gain: 0.12, attack: 0.02 });
    tone(c, { type: 'sine', f0: 260, f1: 680, dur: 0.14, gain: 0.075, delay: 0.04, attack: 0.01 });
    tone(c, { type: 'triangle', f0: 784, dur: 0.14, gain: 0.07, delay: 0.16, attack: 0.004 });
  }

  /* ---------------- Controls ---------------- */
  function isEnabled() { return enabled; }
  function getVolume() { return volume; }
  function setEnabled(on) {
    enabled = Boolean(on);
    persist();
    if (master && ctx) {
      master.gain.setTargetAtTime(enabled ? volume * 0.72 : 0, ctx.currentTime, 0.012);
    }
    if (enabled) click();
    return enabled;
  }
  function toggle() { return setEnabled(!enabled); }
  function setVolume(v) {
    const parsed = Number(v);
    const nv = Math.max(0.1, Math.min(1, Number.isFinite(parsed) ? parsed : 0.68));
    volume = Number(nv.toFixed(2));
    if (!enabled) enabled = true;
    persist();
    if (master && ctx) {
      master.gain.setTargetAtTime(volume * 0.72, ctx.currentTime, 0.012);
    }
    claim();
    return volume;
  }

  window.USCCG_SFX = Object.freeze({
    click, tab, nope,
    tearTick, tearSnap,
    cardFlip, card3dFlip,
    approve, declineStamp, burnAsh, reconWin, rollTick,
    coin, claim, buy, monthFlip, trophy, nllChime,
    plasticFlip, plasticShred, plasticPeel,
    isEnabled, getVolume, setEnabled, toggle, setVolume,
  });
})();
