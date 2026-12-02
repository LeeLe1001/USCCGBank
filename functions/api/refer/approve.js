import { json, readJson, cleanId, requireDb } from '../_util.js';

const REF_RE = /^REF-[0-9A-Z]{2,3}-[0-9A-Z]{4}-[0-9A-Z]{3}$/;

/**
 * POST /api/refer/approve
 * Called when a referred friend gets approved for the referred card.
 * Marks THAT friend's claim in referral_claims as 'approved' so the referrer
 * automatically receives a payout for every approved friend!
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  const code = String(body?.code || '').trim().toUpperCase();
  const redeemerSaveId = cleanId(body?.redeemerSaveId);

  if (!REF_RE.test(code) || !redeemerSaveId) {
    return json({ ok: false, error: 'Invalid referral approval payload' }, 400);
  }

  const now = Date.now();
  const refRow = await db.prepare(
    'SELECT code, referrer_save_id FROM referrals WHERE code = ?'
  ).bind(code).first();

  if (!refRow || refRow.referrer_save_id === 'offline') {
    return json({ ok: true, notified: false });
  }

  const claim = await db.prepare(
    'SELECT status FROM referral_claims WHERE code = ? AND redeemer_save_id = ?'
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

  const upd = await db.prepare(
    'UPDATE referral_claims SET status = ?, approved_at = ? WHERE code = ? AND redeemer_save_id = ? AND status = ?'
  ).bind('approved', now, code, redeemerSaveId, 'redeemed').run();

  return json({ ok: true, notified: Boolean(upd.meta && upd.meta.changes === 1) });
}
