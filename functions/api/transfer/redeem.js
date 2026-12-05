import {
  json,
  readJson,
  cleanId,
  cleanHash,
  requireDb,
  getClientIp,
  checkRateLimit,
} from '../_util.js';

/**
 * POST /api/transfer/redeem
 * Atomically consumes a one-time Transfer Code and rebinds save_id to newDeviceId.
 * Uses db.batch() transactions so legacy migrations cannot burn codes on partial failure,
 * and rate-limits legacy offline migrations to prevent 2x write-amplification flooding.
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  if (body && body.__tooLarge) return json({ ok: false, error: 'Payload too large' }, 413);
  const saveId = cleanId(body?.saveId, 80, 8);
  const newDeviceId = cleanId(body?.newDeviceId, 80, 8);
  const codeHash = cleanHash(body?.codeHash);
  if (!saveId || !newDeviceId || !codeHash) {
    return json({ ok: false, error: 'Missing saveId, newDeviceId, or codeHash' }, 400);
  }

  const now = Date.now();

  // Hard burn-after-import guard across all codes (online + legacy/localhost)
  const used = await db.prepare(
    'SELECT code_hash FROM redeemed_codes WHERE code_hash = ?'
  ).bind(codeHash).first();
  if (used) {
    return json({ ok: false, status: 'already_used' }, 409);
  }

  const row = await db.prepare(
    'SELECT save_id, pending_transfer_hash, pending_transfer_exp FROM saves WHERE save_id = ?'
  ).bind(saveId).first();

  const nextSeq = crypto.randomUUID();

  if (row) {
    if (!row.pending_transfer_hash || row.pending_transfer_hash !== codeHash) {
      return json({ ok: false, status: 'already_used' }, 409);
    }
    if (row.pending_transfer_exp && row.pending_transfer_exp < now) {
      return json({ ok: false, status: 'expired' }, 409);
    }

    const upd = await db.prepare(
      'UPDATE saves SET bound_device_id = ?, seq_token = ?, prev_seq_token = NULL, pending_transfer_hash = NULL, pending_transfer_exp = NULL, transfer_count = transfer_count + 1, updated_at = ? WHERE save_id = ? AND pending_transfer_hash = ? AND (pending_transfer_exp IS NULL OR pending_transfer_exp >= ?)'
    ).bind(newDeviceId, nextSeq, now, saveId, codeHash, now).run();

    if (!upd.meta || upd.meta.changes !== 1) {
      return json({ ok: false, status: 'already_used' }, 409);
    }

    // Record burned code and keep referral/invite device bindings aligned with the transferred save
    await db.batch([
      db.prepare(
        'INSERT OR IGNORE INTO redeemed_codes (code_hash, save_id, redeemed_by_device_id, redeemed_at) VALUES (?, ?, ?, ?)'
      ).bind(codeHash, saveId, newDeviceId, now),
      db.prepare(
        'UPDATE OR IGNORE referral_claims SET redeemer_device_id = ? WHERE redeemer_save_id = ?'
      ).bind(newDeviceId, saveId),
      db.prepare(
        'UPDATE referrals SET referrer_device_id = ? WHERE referrer_save_id = ?'
      ).bind(newDeviceId, saveId),
    ]);
    // Optional invite tables (may not exist on legacy DBs before first invite)
    try {
      await db.batch([
        db.prepare(
          'UPDATE OR IGNORE invite_claims SET invitee_device_id = ? WHERE invitee_save_id = ?'
        ).bind(newDeviceId, saveId),
        db.prepare(
          'UPDATE invites SET inviter_device_id = ? WHERE inviter_save_id = ?'
        ).bind(newDeviceId, saveId),
      ]);
    } catch (_) {}

    return json({ ok: true, status: 'redeemed', seqToken: nextSeq });
  }

  // First-time migration of a legacy/offline code into D1: tightly rate-limited & atomic via db.batch()
  const ip = getClientIp(request);
  const migRl = checkRateLimit('legacy_xfer_migrate', ip, 4, 10 * 60_000, now);
  if (!migRl.allowed) {
    return json(
      { ok: false, status: 'rate_limited', error: 'Too many transfer migrations' },
      429,
      { 'Retry-After': String(migRl.retryAfterSec) }
    );
  }

  try {
    await db.batch([
      db.prepare(
        'INSERT INTO redeemed_codes (code_hash, save_id, redeemed_by_device_id, redeemed_at) VALUES (?, ?, ?, ?)'
      ).bind(codeHash, saveId, newDeviceId, now),
      db.prepare(
        'INSERT INTO saves (save_id, bound_device_id, seq_token, transfer_count, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)'
      ).bind(saveId, newDeviceId, nextSeq, now, now),
    ]);
  } catch (_) {
    return json({ ok: false, status: 'already_used' }, 409);
  }

  return json({ ok: true, status: 'migrated', seqToken: nextSeq });
}
