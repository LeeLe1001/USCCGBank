import {
  json,
  readJson,
  cleanId,
  hashClientIp,
  requireDb,
  verifySaveAuth,
  REF_RE,
} from '../_util.js';
import { getCardBonusPts } from '../_card_bonus.js';

const IP_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_IP_CLAIMS_24H = 10;
const MAX_CLAIMS_PER_CODE = 50;

/**
 * POST /api/refer/redeem
 * Allows ONE registered referral code to be shared with MULTIPLE different friends while:
 * - Authenticating redeemerSaveId + redeemerDeviceId + seqToken against D1 saves
 * - NEVER inserting junk 'offline' rows for unknown/forged codes (zero write amplification)
 * - Blocking self-referral by saveId, deviceId, and salted HMAC IP hash
 * - Capping per-IP daily claims and per-code total claims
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
    return json({ ok: false, error: 'Invalid referral redeem payload' }, 400);
  }

  const now = Date.now();
  const auth = await verifySaveAuth(db, redeemerSaveId, redeemerDeviceId, seqToken, now);
  if (!auth.ok) {
    return json({ ok: false, status: auth.status }, auth.httpStatus);
  }

  const row = await db.prepare(
    'SELECT code, card_id, referrer_save_id, referrer_device_id, bonus_pts FROM referrals WHERE code = ?'
  ).bind(code).first();

  // Do NOT insert junk rows for unknown or legacy offline codes (prevents 2x write spam!)
  if (!row || row.referrer_save_id === 'offline') {
    return json({
      ok: true,
      status: 'offline_code',
      onlineTracked: false,
    });
  }

  if (row.referrer_save_id === redeemerSaveId || row.referrer_device_id === redeemerDeviceId) {
    return json({ ok: false, status: 'self_refer' }, 403);
  }

  // Salted HMAC IP check: max 10 claims/24h per IP, and max 1 claim per code per IP within 24h
  const ipHash = await hashClientIp(request, env);
  if (ipHash) {
    const recentByIp = await db.prepare(
      'SELECT code FROM referral_claims WHERE redeemed_ip_hash = ? AND redeemed_at > ? LIMIT ?'
    ).bind(ipHash, now - IP_WINDOW_MS, MAX_IP_CLAIMS_24H).all();
    const list = recentByIp?.results || [];
    if (list.some((r) => r.code === code)) {
      return json({ ok: false, status: 'self_refer' }, 403);
    }
    if (list.length >= MAX_IP_CLAIMS_24H) {
      return json({ ok: false, status: 'rate_limited', error: 'Daily referral claim limit reached' }, 429);
    }
  }

  // Cap total claims per referral code to bound DB growth
  const codeClaims = await db.prepare(
    'SELECT COUNT(*) AS cnt FROM referral_claims WHERE code = ?'
  ).bind(code).first();
  if (Number(codeClaims?.cnt || 0) >= MAX_CLAIMS_PER_CODE) {
    return json({ ok: false, status: 'already_redeemed' }, 409);
  }

  try {
    await db.prepare(
      'INSERT INTO referral_claims (code, redeemer_save_id, redeemer_device_id, redeemed_ip_hash, status, redeemed_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(code, redeemerSaveId, redeemerDeviceId, ipHash, 'redeemed', now).run();
  } catch (_) {
    return json({ ok: false, status: 'already_redeemed' }, 409);
  }

  const authoritativePts = getCardBonusPts(row.card_id) ?? Math.min(1300, Math.max(250, Number(row.bonus_pts || 400)));
  return json({
    ok: true,
    status: 'redeemed',
    onlineTracked: true,
    cardId: row.card_id,
    bonusPts: authoritativePts,
  });
}
