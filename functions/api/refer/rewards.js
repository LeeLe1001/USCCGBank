import { json, cleanId, requireDb } from '../_util.js';

/**
 * GET /api/refer/rewards?saveId=...&deviceId=...
 * Atomically claims all approved multi-friend referral bonuses for the referrer's save.
 */
export async function onRequestGet({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const url = new URL(request.url);
  const saveId = cleanId(url.searchParams.get('saveId'));
  const deviceId = cleanId(url.searchParams.get('deviceId'));
  if (!saveId || !deviceId) {
    return json({ ok: false, error: 'Missing saveId or deviceId' }, 400);
  }

  const saveRow = await db.prepare(
    'SELECT bound_device_id, pending_transfer_hash FROM saves WHERE save_id = ?'
  ).bind(saveId).first();

  if (saveRow) {
    if (saveRow.pending_transfer_hash) return json({ ok: false, status: 'transferred' }, 409);
    if (saveRow.bound_device_id !== deviceId) return json({ ok: false, status: 'cloned' }, 409);
  }

  const now = Date.now();
  const claimed = [];

  // 1) Multi-friend claims (new referral_claims table)
  const { results } = await db.prepare(
    `SELECT c.code, c.redeemer_save_id, r.card_id, r.bonus_pts
     FROM referral_claims c
     JOIN referrals r ON r.code = c.code
     WHERE r.referrer_save_id = ? AND c.status = ?
     ORDER BY c.approved_at ASC LIMIT 25`
  ).bind(saveId, 'approved').all();

  for (const r of (results || [])) {
    const upd = await db.prepare(
      'UPDATE referral_claims SET status = ?, paid_at = ? WHERE code = ? AND redeemer_save_id = ? AND status = ?'
    ).bind('paid', now, r.code, r.redeemer_save_id, 'approved').run();
    if (upd.meta && upd.meta.changes === 1) {
      claimed.push({
        code: r.code,
        cardId: r.card_id,
        bonusPts: Number(r.bonus_pts || 400),
      });
    }
  }

  // 2) Legacy single-claim rows already marked 'approved' on referrals before upgrade
  const legacy = await db.prepare(
    'SELECT code, card_id, bonus_pts FROM referrals WHERE referrer_save_id = ? AND status = ? ORDER BY approved_at ASC LIMIT 25'
  ).bind(saveId, 'approved').all();

  for (const r of (legacy.results || [])) {
    const upd = await db.prepare(
      'UPDATE referrals SET status = ?, paid_at = ? WHERE code = ? AND referrer_save_id = ? AND status = ?'
    ).bind('paid', now, r.code, saveId, 'approved').run();
    if (upd.meta && upd.meta.changes === 1) {
      claimed.push({
        code: r.code,
        cardId: r.card_id,
        bonusPts: Number(r.bonus_pts || 400),
      });
    }
  }

  return json({ ok: true, rewards: claimed });
}
