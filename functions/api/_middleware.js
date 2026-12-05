import { json, getClientIp, checkRateLimit, logApiError, MAX_JSON_BYTES } from './_util.js';

const ALLOWED_METHODS = new Set(['GET', 'POST']);

/**
 * Unified API defense middleware (runs ONLY on /api/* via _routes.json):
 * 1) Strict HTTP method & Content-Type enforcement
 * 2) Same-origin & Sec-Fetch-Site checks (blocks cross-site quota-draining & CSRF)
 * 3) Request body size cap (4 KB max)
 * 4) Zero-D1-cost edge rate limiting (supports CF Workers Rate Limit binding + in-isolate limiter)
 * 5) Global error boundary (never leaks raw SQLite/D1 internals)
 */
export async function onRequest(context) {
  const { request, env, next } = context;

  // 1) Method guard
  if (!ALLOWED_METHODS.has(request.method)) {
    return json({ ok: false, error: 'Method not allowed' }, 405, { Allow: 'GET, POST' });
  }

  // 2) Cross-site / CSRF origin guard
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) {
    return json({ ok: false, error: 'Cross-origin request denied' }, 403);
  }
  const fetchSite = (request.headers.get('Sec-Fetch-Site') || '').toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return json({ ok: false, error: 'Cross-site request denied' }, 403);
  }

  // 3) POST Content-Type & payload size guard (before touching D1)
  if (request.method === 'POST') {
    const ct = (request.headers.get('Content-Type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      return json({ ok: false, error: 'Content-Type must be application/json' }, 415);
    }
    const cl = request.headers.get('Content-Length');
    if (cl !== null && Number(cl) > MAX_JSON_BYTES) {
      return json({ ok: false, error: 'Payload too large' }, 413);
    }
  }

  // 4) Zero-D1-cost rate limiting
  const ip = getClientIp(request);
  if (env && env.API_LIMITER && typeof env.API_LIMITER.limit === 'function') {
    try {
      const outcome = await env.API_LIMITER.limit({ key: `api:${ip}` });
      if (!outcome.success) {
        return json({ ok: false, status: 'rate_limited', error: 'Too many requests' }, 429, { 'Retry-After': '60' });
      }
    } catch (_) {
      // Fall through to in-isolate limiter if binding fails
    }
  }
  const rl = checkRateLimit('api_global', ip, 40, 60_000);
  if (!rl.allowed) {
    return json(
      { ok: false, status: 'rate_limited', error: 'Too many requests' },
      429,
      { 'Retry-After': String(rl.retryAfterSec) }
    );
  }

  // 5) Global error boundary & mandatory API security headers
  try {
    const res = await next();
    const headers = new Headers(res.headers);
    headers.set('Cache-Control', 'no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  } catch (err) {
    logApiError('middleware', err, { method: request.method, path: url.pathname });
    return json({ ok: false, error: 'Internal server error' }, 500);
  }
}
