import { json } from './_util.js';

/**
 * GET /api/time
 * Zero-D1-cost authoritative UTC wall-clock endpoint for anti-speed-hack & cooldown gating.
 * - Uses Cloudflare edge wall-clock (immune to browser 99x speed extensions & OS clock jumps).
 * - Never touches D1 (0 reads, 0 writes) and inherits _middleware.js rate-limit + no-store headers.
 */
export async function onRequestGet() {
  const now = Date.now();
  return json({
    ok: true,
    serverNow: now,
    utcDate: new Date(now).toISOString().slice(0, 10),
  });
}
