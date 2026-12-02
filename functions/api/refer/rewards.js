import {
  json,
  readJson,
  cleanId,
  requireDb,
  verifySaveAuth,
} from '../_util.js';
import { getCardBonusPts } from '../_card_bonus.js';

/**
 * Reject GET so rewards can never be consumed via cross-site <img>/prefetch requests.
 */
export async function onRequestGet() {
  return json({ ok: false, error: 'Use POST /api/refer/rewards' }, 405, { Allow: 'POST' });
}

/**
 * POST /api/refer/rewards
 * Atomically claims approved multi-friend referral bonuses for an authenticated referrer save.
 * - Requires registered save + matching deviceId + valid seqToken
 * - Uses db.batch() to eliminate N+1 sequential UPDATE round-trips
 * - Clamps payouts to authoritative server-side card tier bonuses
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  if (body && body.__tooLarge) return json({ ok: false, error: 'Payload too large' }, 413);
  const saveId = cleanId(body?.saveId, 80, 8);
  const deviceId = cleanId(body?.deviceId, 80, 8);
  const seqToken = body?.seqToken ? cleanId(body.seqToken, 120, 8) : null;
  if (!saveId || !deviceId) {
    return json({ ok: false, error: 'Missing saveId or deviceId' }, 400);
  }

  const now = Date.now();
  const auth = await verifySaveAuth(db, saveId, deviceId, seqToken, now);
  if (!auth.ok) {
    return json({ ok: false, status: auth.status }, auth.httpStatus);
  }

  // 1) Fetch approved multi-friend claims and legacy single-claim rows in one round-trip
  const [claimsRes, legacyRes] = await db.batch([
    db.prepare(
      `SELECT c.code, c.redeemer_save_id, r.card_id, r.bonus_pts
       FROM referral_claims c
       JOIN referrals r ON r.code = c.code
       WHERE r.referrer_save_id = ? AND c.status = ?
       ORDER BY c.approved_at ASC LIMIT 25`
    ).bind(saveId, 'approved'),
    db.prepare(
      'SELECT code, card_id, bonus_pts FROM referrals WHERE referrer_save_id = ? AND status = ? ORDER BY approved_at ASC LIMIT 25'
    ).bind(saveId, 'approved'),
  ]);

  const claimRows = claimsRes?.results || [];
  const legacyRows = legacyRes?.results || [];
  if (!claimRows.length && !legacyRows.length) {
    return json({ ok: true, rewards: [] });
  }

  // 2) Batch all state transitions in a single transactional db.batch() call (no N+1!)
  const stmts = [];
  const meta = [];

  for (const r of claimRows) {
    stmts.push(
      db.prepare(
        'UPDATE referral_claims SET status = ?, paid_at = ? WHERE code = ? AND redeemer_save_id = ? AND status = ?'
      ).bind('paid', now, r.code, r.redeemer_save_id, 'approved')
    );
    meta.push(r);
  }
  for (const r of legacyRows) {
    stmts.push(
      db.prepare(
        'UPDATE referrals SET status = ?, paid_at = ? WHERE code = ? AND referrer_save_id = ? AND status = ?'
      ).bind('paid', now, r.code, saveId, 'approved')
    );
    meta.push(r);
  }

  const batchOut = await db.batch(stmts);
  const claimed = [];
  for (let i = 0; i < batchOut.length; i++) {
    const res = batchOut[i];
    if (res && res.meta && res.meta.changes === 1) {
      const r = meta[i];
      const pts = getCardBonusPts(r.card_id) ?? Math.min(1300, Math.max(250, Number(r.bonus_pts || 400)));
      claimed.push({
        code: r.code,
        cardId: r.card_id,
        bonusPts: pts,
      });
    }
  }

  return json({ ok: true, rewards: claimed });
}
