import {
  json,
  readJson,
  cleanId,
  cleanHash,
  requireDb,
  getClientIp,
  checkRateLimit,
  timingSafeStrEq,
  SEQ_GRACE_MS,
} from '../_util.js';

const TRANSFER_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/**
 * POST /api/transfer/issue
 * Registers a one-time SHA-256 transfer hash for a save and marks the current
 * device as transferred (offline), preventing raw cloning or multi-use exports.
 * Strictly enforces seqToken verification when the save is already registered.
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  if (body && body.__tooLarge) return json({ ok: false, error: 'Payload too large' }, 413);
  const saveId = cleanId(body?.saveId, 80, 8);
  const deviceId = cleanId(body?.deviceId, 80, 8);
  const seqToken = body?.seqToken ? cleanId(body.seqToken, 120, 8) : null;
  const codeHash = cleanHash(body?.codeHash);
  if (!saveId || !deviceId || !codeHash) {
    return json({ ok: false, error: 'Missing saveId, deviceId, or codeHash' }, 400);
  }

  const now = Date.now();
  const exp = now + TRANSFER_TTL_MS;
  const row = await db.prepare(
    'SELECT save_id, bound_device_id, seq_token, prev_seq_token, pending_transfer_hash, updated_at FROM saves WHERE save_id = ?'
  ).bind(saveId).first();

  if (!row) {
    const ip = getClientIp(request);
    const regRl = checkRateLimit('new_save', ip, 8, 10 * 60_000, now);
    if (!regRl.allowed) {
      return json(
        { ok: false, status: 'rate_limited', error: 'Too many transfer issue requests' },
        429,
        { 'Retry-After': String(regRl.retryAfterSec) }
      );
    }

    const newSeq = crypto.randomUUID();
    try {
      await db.prepare(
        'INSERT INTO saves (save_id, bound_device_id, seq_token, pending_transfer_hash, pending_transfer_exp, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).bind(saveId, deviceId, newSeq, codeHash, exp, now, now).run();
      return json({ ok: true, status: 'issued' });
    } catch (_) {
      return json({ ok: false, status: 'conflict' }, 409);
    }
  }

  if (row.bound_device_id !== deviceId) {
    return json({ ok: false, status: 'cloned' }, 409);
  }
  if (row.pending_transfer_hash && row.pending_transfer_hash !== codeHash) {
    return json({ ok: false, status: 'transferred' }, 409);
  }

  // Strictly require valid seqToken (no empty-token bypass!)
  const isCurrent = Boolean(seqToken && row.seq_token && await timingSafeStrEq(row.seq_token, seqToken));
  const isGrace = Boolean(
    !isCurrent &&
    seqToken &&
    row.prev_seq_token &&
    (now - Number(row.updated_at || 0)) <= SEQ_GRACE_MS &&
    await timingSafeStrEq(row.prev_seq_token, seqToken)
  );
  if (!isCurrent && !isGrace) {
    return json({ ok: false, status: 'desynced' }, 409);
  }

  const upd = await db.prepare(
    'UPDATE saves SET pending_transfer_hash = ?, pending_transfer_exp = ?, updated_at = ? WHERE save_id = ? AND bound_device_id = ? AND seq_token = ?'
  ).bind(codeHash, exp, now, saveId, deviceId, row.seq_token).run();

  if (!upd.meta || upd.meta.changes !== 1) {
    return json({ ok: false, status: 'conflict' }, 409);
  }
  return json({ ok: true, status: 'issued' });
}
