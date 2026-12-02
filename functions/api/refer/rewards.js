import { json, cleanId, requireDb } from '../_util.js';

/**
 * GET /api/refer/rewards?saveId=...&deviceId=...
 * Atomically claims all approved referral bonuses for the referrer's save.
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

  const { results } = await db.prepare(
    'SELECT code, card_id, bonus_pts FROM referrals WHERE referrer_save_id = ? AND status = ? ORDER BY approved_at ASC LIMIT 25'
  ).bind(saveId, 'approved').all();

  if (!results || !results.length) {
    return json({ ok: true, rewards: [] });
  }

  const now = Date.now();
  const claimed = [];
  for (const r of results) {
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
