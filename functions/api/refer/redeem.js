import { json, readJson, cleanId, sha256Hex, requireDb } from '../_util.js';

const REF_RE = /^REF-[0-9A-Z]{2,3}-[0-9A-Z]{4}-[0-9A-Z]{3}$/;

/**
 * POST /api/refer/redeem
 * Allows ONE referral code to be shared with MULTIPLE different friends,
 * while strictly blocking self-referral and preventing the same friend (save or device)
 * from claiming the same code more than once.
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

  let row = await db.prepare(
    'SELECT code, card_id, referrer_save_id, referrer_device_id, bonus_pts FROM referrals WHERE code = ?'
  ).bind(code).first();

  if (!row) {
    // Offline-created legacy REF code: create parent record as 'offline'
    await db.prepare(
      'INSERT OR IGNORE INTO referrals (code, card_id, referrer_save_id, referrer_device_id, bonus_pts, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(code, cardId, 'offline', 'offline', 400, 'open', now).run();
    row = {
      code,
      card_id: cardId,
      referrer_save_id: 'offline',
      referrer_device_id: 'offline',
      bonus_pts: 400,
    };
  }

  if (
    row.referrer_save_id !== 'offline' &&
    (row.referrer_save_id === redeemerSaveId || row.referrer_device_id === redeemerDeviceId)
  ) {
    return json({ ok: false, status: 'self_refer' }, 403);
  }

  try {
    await db.prepare(
      'INSERT INTO referral_claims (code, redeemer_save_id, redeemer_device_id, redeemed_ip_hash, status, redeemed_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(code, redeemerSaveId, redeemerDeviceId, ipHash, 'redeemed', now).run();
  } catch (_) {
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
