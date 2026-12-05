import {
  json,
  readJson,
  cleanId,
  requireDb,
  getClientIp,
  checkRateLimit,
  timingSafeStrEq,
  SEQ_GRACE_MS,
} from '../_util.js';

const ROTATE_COOLDOWN_MS = 15_000; // Skip redundant D1 write if same valid token checked within 15s

/**
 * POST /api/session/verify
 * Enforces anti-save-cloning while minimizing unnecessary D1 writes:
 * - Binds each save_id strictly to one bound_device_id in D1
 * - Rate-limits brand-new save registrations per IP to stop DB flooding
 * - Atomically rotates seq_token (with a 15s dedupe window to avoid F5 write spam)
 * - Rejects saves exported into a Transfer Code (status: 'transferred')
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  if (body && body.__tooLarge) return json({ ok: false, error: 'Payload too large' }, 413);
  const saveId = cleanId(body?.saveId, 80, 8);
  const deviceId = cleanId(body?.deviceId, 80, 8);
  const seqToken = body?.seqToken ? cleanId(body.seqToken, 120, 8) : null;
  if (!saveId || !deviceId) return json({ ok: false, error: 'Missing saveId or deviceId' }, 400);

  const now = Date.now();
  const row = await db.prepare(
    'SELECT save_id, bound_device_id, seq_token, prev_seq_token, pending_transfer_hash, updated_at FROM saves WHERE save_id = ?'
  ).bind(saveId).first();

  if (!row) {
    // Tighter rate limit on creating brand-new rows in D1
    const ip = getClientIp(request);
    const regRl = checkRateLimit('new_save', ip, 8, 10 * 60_000, now);
    if (!regRl.allowed) {
      return json(
        { ok: false, status: 'rate_limited', error: 'Too many new save registrations' },
        429,
        { 'Retry-After': String(regRl.retryAfterSec) }
      );
    }

    const newSeq = crypto.randomUUID();
    try {
      await db.prepare(
        'INSERT INTO saves (save_id, bound_device_id, seq_token, prev_seq_token, created_at, updated_at) VALUES (?, ?, ?, NULL, ?, ?)'
      ).bind(saveId, deviceId, newSeq, now, now).run();
      return json({ ok: true, status: 'registered', seqToken: newSeq, serverNow: now });
    } catch (_) {
      // Concurrent first-boot tab race: re-read safely instead of throwing 500
      const raced = await db.prepare(
        'SELECT bound_device_id, pending_transfer_hash FROM saves WHERE save_id = ?'
      ).bind(saveId).first();
      if (raced && raced.pending_transfer_hash) return json({ ok: false, status: 'transferred' }, 409);
      if (raced && raced.bound_device_id !== deviceId) return json({ ok: false, status: 'cloned' }, 409);
      return json({ ok: false, status: 'desynced' }, 409);
    }
  }

  // If this save has an active exported Transfer Code, this old device must stay offline
  if (row.pending_transfer_hash) {
    return json({ ok: false, status: 'transferred' }, 409);
  }

  // Raw localStorage pasted into a different browser/device without one-time Transfer Code
  if (row.bound_device_id !== deviceId) {
    return json({ ok: false, status: 'cloned' }, 409);
  }

  // Cloned entire browser profile (same deviceId + saveId) -> seqToken desyncs immediately.
  // Allow a one-shot 4-second grace window ONLY for mid-flight F5 page refreshes.
  const isCurrent = Boolean(seqToken && row.seq_token && await timingSafeStrEq(row.seq_token, seqToken));
  const isMidFlightGrace = Boolean(
    !isCurrent &&
    seqToken &&
    row.prev_seq_token &&
    (now - Number(row.updated_at || 0)) <= SEQ_GRACE_MS &&
    await timingSafeStrEq(row.prev_seq_token, seqToken)
  );
  if (!isCurrent && !isMidFlightGrace) {
    return json({ ok: false, status: 'desynced' }, 409);
  }

  // Avoid redundant D1 writes on rapid refreshes when already holding the latest seqToken
  if (isCurrent && (now - Number(row.updated_at || 0)) < ROTATE_COOLDOWN_MS) {
    return json({ ok: true, status: 'active', seqToken: row.seq_token, serverNow: now });
  }

  const nextSeq = crypto.randomUUID();
  const nextPrev = isCurrent ? row.seq_token : null;
  const upd = await db.prepare(
    'UPDATE saves SET seq_token = ?, prev_seq_token = ?, updated_at = ? WHERE save_id = ? AND bound_device_id = ? AND seq_token = ?'
  ).bind(nextSeq, nextPrev, now, saveId, deviceId, row.seq_token).run();

  if (!upd.meta || upd.meta.changes !== 1) {
    return json({ ok: false, status: 'desynced' }, 409);
  }

  return json({ ok: true, status: 'active', seqToken: nextSeq, serverNow: now });
}
