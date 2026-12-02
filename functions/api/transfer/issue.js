import { json, readJson, cleanId, cleanHash, requireDb } from '../_util.js';

const TRANSFER_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/**
 * POST /api/transfer/issue
 * Registers a one-time SHA-256 transfer hash for a save and marks the current
 * device as transferred (offline), preventing raw cloning or multi-use exports.
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  const saveId = cleanId(body?.saveId);
  const deviceId = cleanId(body?.deviceId);
  const seqToken = cleanId(body?.seqToken || '', 120);
  const codeHash = cleanHash(body?.codeHash);
  if (!saveId || !deviceId || !codeHash) {
    return json({ ok: false, error: 'Missing saveId, deviceId, or codeHash' }, 400);
  }

  const now = Date.now();
  const exp = now + TRANSFER_TTL_MS;
  const row = await db.prepare(
    'SELECT save_id, bound_device_id, seq_token, pending_transfer_hash FROM saves WHERE save_id = ?'
  ).bind(saveId).first();

  if (!row) {
    const newSeq = crypto.randomUUID();
    await db.prepare(
      'INSERT INTO saves (save_id, bound_device_id, seq_token, pending_transfer_hash, pending_transfer_exp, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(saveId, deviceId, newSeq, codeHash, exp, now, now).run();
    return json({ ok: true, status: 'issued' });
  }

  if (row.bound_device_id !== deviceId) {
    return json({ ok: false, status: 'cloned' }, 409);
  }
  if (row.pending_transfer_hash && row.pending_transfer_hash !== codeHash) {
    return json({ ok: false, status: 'transferred' }, 409);
  }
  if (seqToken && row.seq_token !== seqToken) {
    return json({ ok: false, status: 'desynced' }, 409);
  }

  const upd = await db.prepare(
    'UPDATE saves SET pending_transfer_hash = ?, pending_transfer_exp = ?, updated_at = ? WHERE save_id = ? AND bound_device_id = ?'
  ).bind(codeHash, exp, now, saveId, deviceId).run();

  if (!upd.meta || upd.meta.changes !== 1) {
    return json({ ok: false, status: 'conflict' }, 409);
  }
  return json({ ok: true, status: 'issued' });
}
