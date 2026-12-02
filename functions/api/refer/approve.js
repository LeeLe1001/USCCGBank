import { json, readJson, cleanId, requireDb } from '../_util.js';

const REF_RE = /^REF-[0-9A-Z]{2,3}-[0-9A-Z]{4}-[0-9A-Z]{3}$/;

/**
 * POST /api/refer/approve
 * Called when the referred player gets approved for the referred card.
 * Queues automatic reward payout for the referrer without needing an ACK code.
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
  const row = await db.prepare(
    'SELECT code, referrer_save_id, redeemed_by_save_id, status FROM referrals WHERE code = ?'
  ).bind(code).first();

  if (!row || row.referrer_save_id === 'offline') {
    return json({ ok: true, notified: false });
  }
  if (row.redeemed_by_save_id !== redeemerSaveId) {
    return json({ ok: false, status: 'mismatch' }, 403);
  }
  if (row.status === 'approved' || row.status === 'paid') {
    return json({ ok: true, notified: true });
  }
  if (row.status !== 'redeemed') {
    return json({ ok: true, notified: false });
  }

  const upd = await db.prepare(
    'UPDATE referrals SET status = ?, approved_at = ? WHERE code = ? AND redeemed_by_save_id = ? AND status = ?'
  ).bind('approved', now, code, redeemerSaveId, 'redeemed').run();

  return json({ ok: true, notified: Boolean(upd.meta && upd.meta.changes === 1) });
}
