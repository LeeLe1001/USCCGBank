import { json, readJson, cleanId, sha256Hex, requireDb } from '../_util.js';

const REF_RE = /^REF-[0-9A-Z]{2,3}-[0-9A-Z]{4}-[0-9A-Z]{3}$/;

/**
 * POST /api/refer/redeem
 * Claims a referral code once per code and blocks self-referral (same saveId or deviceId).
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  const code = String(body?.code || '').trim().toUpperCase();
  const cardId = cleanId(body?.cardId || 'unknown', 120);
  const redeemerSaveId = cleanId(body?.redeemerSaveId);
  const redeemerDeviceId = cleanId(body?.redeemerDeviceId);

  if (!REF_RE.test(code) || !redeemerSaveId || !redeemerDeviceId) {
    return json({ ok: false, error: 'Invalid referral redeem payload' }, 400);
  }

  const now = Date.now();
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const ipHash = ip ? (await sha256Hex(ip)).slice(0, 24) : null;

  const row = await db.prepare(
    'SELECT code, card_id, referrer_save_id, referrer_device_id, bonus_pts, status FROM referrals WHERE code = ?'
  ).bind(code).first();

  if (!row) {
    // Offline-created legacy REF code: allow strictly first redemption online
    try {
      await db.prepare(
        'INSERT INTO referrals (code, card_id, referrer_save_id, referrer_device_id, bonus_pts, redeemed_by_save_id, redeemed_by_device_id, redeemed_ip_hash, status, created_at, redeemed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(code, cardId, 'offline', 'offline', 400, redeemerSaveId, redeemerDeviceId, ipHash, 'redeemed', now, now).run();
      return json({ ok: true, status: 'redeemed_offline', onlineTracked: false });
    } catch (_) {
      return json({ ok: false, status: 'already_redeemed' }, 409);
    }
  }

  if (row.referrer_save_id === redeemerSaveId || row.referrer_device_id === redeemerDeviceId) {
    return json({ ok: false, status: 'self_refer' }, 403);
  }
  if (row.status !== 'open') {
    return json({ ok: false, status: 'already_redeemed' }, 409);
  }

  const upd = await db.prepare(
    'UPDATE referrals SET status = ?, redeemed_by_save_id = ?, redeemed_by_device_id = ?, redeemed_ip_hash = ?, redeemed_at = ? WHERE code = ? AND status = ?'
  ).bind('redeemed', redeemerSaveId, redeemerDeviceId, ipHash, now, code, 'open').run();

  if (!upd.meta || upd.meta.changes !== 1) {
    return json({ ok: false, status: 'already_redeemed' }, 409);
  }

  return json({
    ok: true,
    status: 'redeemed',
    onlineTracked: row.referrer_save_id !== 'offline',
    cardId: row.card_id,
    bonusPts: row.bonus_pts,
  });
}
