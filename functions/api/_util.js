// Shared helpers for USCCG Bank Cloudflare Pages Functions

export const MAX_JSON_BYTES = 4096;
export const SEQ_GRACE_MS = 4000;
export const REF_RE = /^REF-[0-9A-Z]{2,3}-[0-9A-Z]{4}-[0-9A-Z]{3}$/;

const API_SECURITY_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

export function json(data, status = 200, extraHeaders = null) {
  const headers = extraHeaders ? { ...API_SECURITY_HEADERS, ...extraHeaders } : API_SECURITY_HEADERS;
  return new Response(JSON.stringify(data), { status, headers });
}

export function logApiError(scope, err, extra = null) {
  try {
    console.error(JSON.stringify({
      level: 'error',
      scope,
      error: err instanceof Error ? err.message : String(err || 'unknown'),
      ...(extra || {}),
    }));
  } catch (_) {}
}

export function isMissingTableError(err) {
  const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
  return msg.includes('no such table') || msg.includes('no such column');
}

export async function readJson(request, maxBytes = MAX_JSON_BYTES) {
  try {
    const cl = request.headers.get('Content-Length');
    if (cl !== null && Number(cl) > maxBytes) return { __tooLarge: true };

    let text = '';
    if (request.body && typeof request.body.getReader === 'function') {
      const reader = request.body.getReader();
      const chunks = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
          try { await reader.cancel(); } catch (_) {}
          return { __tooLarge: true };
        }
        chunks.push(value);
      }
      if (total === 0) return null;
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      text = new TextDecoder().decode(merged);
    } else {
      text = await request.text();
      if (new TextEncoder().encode(text).byteLength > maxBytes) return { __tooLarge: true };
      if (!text) return null;
    }

    const body = JSON.parse(text);
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch (_) {
    return null;
  }
}

export function cleanId(val, maxLen = 80, minLen = 1) {
  const s = String(val ?? '').trim();
  if (s.length < minLen || s.length > maxLen) return null;
  if (!/^[A-Za-z0-9_\-:]+$/.test(s)) return null;
  return s;
}

export function cleanHash(val) {
  const s = String(val ?? '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(s)) return null;
  return s;
}

export function getClientIp(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text || '')));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

let warnedDefaultIpSalt = false;

export async function hashClientIp(request, env) {
  const ip = getClientIp(request);
  if (!ip || ip === 'unknown') return null;
  const hasSecret = Boolean(env && env.IP_HASH_SALT);
  if (!hasSecret && !warnedDefaultIpSalt) {
    warnedDefaultIpSalt = true;
    try {
      const host = new URL(request.url).hostname;
      if (host !== 'localhost' && host !== '127.0.0.1') {
        console.warn(JSON.stringify({ level: 'warn', scope: 'ip_hash', message: 'IP_HASH_SALT secret is not configured; using fallback salt' }));
      }
    } catch (_) {}
  }
  const secret = hasSecret ? String(env.IP_HASH_SALT) : 'usccgbank-ip-v1-set-IP_HASH_SALT-env';
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(ip));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

export async function timingSafeStrEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(ha, hb);
  }
  const ua = new Uint8Array(ha);
  const ub = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < ua.length; i++) diff |= (ua[i] ^ ub[i]);
  return diff === 0;
}

export function requireDb(env) {
  if (!env || !env.DB) return null;
  return env.DB;
}

/**
 * Verifies that a save_id is registered in D1, not transferred, bound to deviceId,
 * and presents the current seq_token (or prev_seq_token within the 4s mid-flight refresh grace window).
 */
export async function verifySaveAuth(db, saveId, deviceId, seqToken, now = Date.now()) {
  const row = await db.prepare(
    'SELECT save_id, bound_device_id, seq_token, prev_seq_token, pending_transfer_hash, updated_at FROM saves WHERE save_id = ?'
  ).bind(saveId).first();

  if (!row) {
    return { ok: false, status: 'unregistered', httpStatus: 403, row: null };
  }
  if (row.pending_transfer_hash) {
    return { ok: false, status: 'transferred', httpStatus: 409, row };
  }
  if (row.bound_device_id !== deviceId) {
    return { ok: false, status: 'cloned', httpStatus: 409, row };
  }
  const isCurrent = Boolean(seqToken && row.seq_token && await timingSafeStrEq(row.seq_token, seqToken));
  const isGrace = Boolean(
    !isCurrent &&
    seqToken &&
    row.prev_seq_token &&
    (now - Number(row.updated_at || 0)) <= SEQ_GRACE_MS &&
    await timingSafeStrEq(row.prev_seq_token, seqToken)
  );
  if (!isCurrent && !isGrace) {
    return { ok: false, status: 'desynced', httpStatus: 409, row };
  }
  return { ok: true, status: 'active', httpStatus: 200, row, isCurrent, isGrace };
}

/**
 * Zero-D1-cost best-effort in-isolate rate limiter (defense-in-depth per edge PoP).
 * Pair with Cloudflare Dashboard WAF Rate Limiting Rules for global edge enforcement.
 */
const RL_BUCKETS = new Map();
const MAX_RL_ENTRIES = 2000;

export function checkRateLimit(bucketName, key, maxRequests, windowMs, now = Date.now()) {
  const k = `${bucketName}:${key || 'unknown'}`;
  let entry = RL_BUCKETS.get(k);
  if (!entry || now >= entry.resetAt) {
    if (RL_BUCKETS.size >= MAX_RL_ENTRIES) {
      // Evict expired entries first, then oldest
      for (const [ek, ev] of RL_BUCKETS) {
        if (now >= ev.resetAt) RL_BUCKETS.delete(ek);
        if (RL_BUCKETS.size < MAX_RL_ENTRIES) break;
      }
      if (RL_BUCKETS.size >= MAX_RL_ENTRIES) {
        const firstKey = RL_BUCKETS.keys().next().value;
        if (firstKey !== undefined) RL_BUCKETS.delete(firstKey);
      }
    }
    entry = { count: 1, resetAt: now + windowMs };
    RL_BUCKETS.set(k, entry);
    return { allowed: true, remaining: maxRequests - 1, retryAfterSec: 0 };
  }
  if (entry.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  entry.count += 1;
  return { allowed: true, remaining: maxRequests - entry.count, retryAfterSec: 0 };
}

export function resetRateLimitsForTest() {
  RL_BUCKETS.clear();
}
