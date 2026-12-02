import { json, readJson, cleanId, requireDb } from '../_util.js';

/**
 * POST /api/session/verify
 * Enforces anti-save-cloning:
 * - Binds each save_id strictly to one bound_device_id in D1
 * - Atomically rotates seq_token so raw localStorage clones immediately desync & lock out
 * - Rejects saves that were exported into a Transfer Code (status: 'transferred')
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  const saveId = cleanId(body?.saveId);
  const deviceId = cleanId(body?.deviceId);
  const seqToken = cleanId(body?.seqToken || '', 120);
  if (!saveId || !deviceId) return json({ ok: false, error: 'Missing saveId or deviceId' }, 400);

  const now = Date.now();
  const row = await db.prepare(
    'SELECT save_id, bound_device_id, seq_token, prev_seq_token, pending_transfer_hash, updated_at FROM saves WHERE save_id = ?'
  ).bind(saveId).first();

  if (!row) {
    const newSeq = crypto.randomUUID();
    await db.prepare(
      'INSERT INTO saves (save_id, bound_device_id, seq_token, prev_seq_token, created_at, updated_at) VALUES (?, ?, ?, NULL, ?, ?)'
    ).bind(saveId, deviceId, newSeq, now, now).run();
    return json({ ok: true, status: 'registered', seqToken: newSeq });
  }

  // If this save has an active exported Transfer Code, this old device must stay offline
  if (row.pending_transfer_hash) {
    return json({ ok: false, status: 'transferred' }, 409);
  }

  // Raw localStorage pasted into a different browser/device without one-time Transfer Code!
  if (row.bound_device_id !== deviceId) {
    return json({ ok: false, status: 'cloned' }, 409);
  }

  // Cloned entire browser profile (same deviceId + saveId) -> seqToken desyncs immediately!
  // Allow a one-shot 4-second grace window ONLY for mid-flight F5 page refreshes (clears prev_seq_token).
  const isCurrent = Boolean(seqToken && row.seq_token === seqToken);
  const isMidFlightGrace = Boolean(
    !isCurrent && seqToken && row.prev_seq_token && row.prev_seq_token === seqToken && (now - Number(row.updated_at || 0)) <= 4000
  );
  if (!isCurrent && !isMidFlightGrace) {
    return json({ ok: false, status: 'desynced' }, 409);
  }

  const nextSeq = crypto.randomUUID();
  const nextPrev = isCurrent ? row.seq_token : null;
  const upd = await db.prepare(
    'UPDATE saves SET seq_token = ?, prev_seq_token = ?, updated_at = ? WHERE save_id = ? AND bound_device_id = ? AND seq_token = ?'
  ).bind(nextSeq, nextPrev, now, saveId, deviceId, row.seq_token).run();

  if (!upd.meta || upd.meta.changes !== 1) {
    return json({ ok: false, status: 'desynced' }, 409);
  }

  return json({ ok: true, status: 'active', seqToken: nextSeq });
}
