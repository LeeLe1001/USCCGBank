import {
  json,
  readJson,
  cleanId,
  requireDb,
  verifySaveAuth,
  REF_RE,
} from '../_util.js';

/**
 * POST /api/refer/approve
 * Called when an authenticated referred friend gets approved for the referred card.
 * Requires saveId + deviceId + seqToken matching both saves and referral_claims.
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  if (body && body.__tooLarge) return json({ ok: false, error: 'Payload too large' }, 413);
  const code = String(body?.code || '').trim().toUpperCase();
  const redeemerSaveId = cleanId(body?.redeemerSaveId, 80, 8);
  const redeemerDeviceId = cleanId(body?.redeemerDeviceId, 80, 8);
  const seqToken = body?.seqToken ? cleanId(body.seqToken, 120, 8) : null;

  if (!REF_RE.test(code) || !redeemerSaveId || !redeemerDeviceId) {
    return json({ ok: false, error: 'Invalid referral approval payload' }, 400);
  }

  const now = Date.now();
  const auth = await verifySaveAuth(db, redeemerSaveId, redeemerDeviceId, seqToken, now);
  if (!auth.ok) {
    return json({ ok: false, status: auth.status }, auth.httpStatus);
  }

  const refRow = await db.prepare(
    'SELECT code, referrer_save_id FROM referrals WHERE code = ?'
  ).bind(code).first();

  if (!refRow || refRow.referrer_save_id === 'offline') {
    return json({ ok: true, notified: false });
  }

  const claim = await db.prepare(
    'SELECT status, redeemer_device_id FROM referral_claims WHERE code = ? AND redeemer_save_id = ?'
  ).bind(code, redeemerSaveId).first();

  if (!claim) {
    return json({ ok: false, status: 'mismatch' }, 403);
  }
  if (claim.status === 'approved' || claim.status === 'paid') {
    return json({ ok: true, notified: true });
  }
  if (claim.status !== 'redeemed') {
    return json({ ok: true, notified: false });
  }

  // verifySaveAuth() already proved the caller owns redeemerSaveId (including after device transfer)
  const upd = await db.prepare(
    'UPDATE referral_claims SET status = ?, approved_at = ? WHERE code = ? AND redeemer_save_id = ? AND status = ?'
  ).bind('approved', now, code, redeemerSaveId, 'redeemed').run();

  return json({ ok: true, notified: Boolean(upd.meta && upd.meta.changes === 1) });
}
