import {
  json,
  readJson,
  cleanId,
  hashClientIp,
  requireDb,
  verifySaveAuth,
} from '../_util.js';
import { INV_RE, INV_STARTER_STANDARD, withInviteSchema } from './_schema.js';

const IP_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_IP_INVITES_24H = 3;

/**
 * POST /api/invite/redeem
 * Lets a player redeem a friend's INV-XXXX-XXXX code ONCE per save/device:
 * - Grants the invitee 10 Standard envelopes immediately (a guaranteed-SR+ 10-pull!)
 * - Records status = 'redeemed' until the invitee obtains >= 1 non-refer UR card
 *   (which triggers /api/invite/activate -> 5 Legend envelopes for the inviter, unlimited times!)
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  if (body && body.__tooLarge) return json({ ok: false, error: 'Payload too large' }, 413);
  const code = String(body?.code || '').trim().toUpperCase();
  const inviteeSaveId = cleanId(body?.inviteeSaveId, 80, 8);
  const inviteeDeviceId = cleanId(body?.inviteeDeviceId, 80, 8);
  const seqToken = body?.seqToken ? cleanId(body.seqToken, 120, 8) : null;

  if (!INV_RE.test(code) || !inviteeSaveId || !inviteeDeviceId) {
    return json({ ok: false, error: 'Invalid invite redeem payload' }, 400);
  }

  const now = Date.now();
  const auth = await verifySaveAuth(db, inviteeSaveId, inviteeDeviceId, seqToken, now);
  if (!auth.ok) {
    return json({ ok: false, status: auth.status }, auth.httpStatus);
  }

  const inv = await withInviteSchema(db, () =>
    db.prepare(
      'SELECT code, inviter_save_id, inviter_device_id FROM invites WHERE code = ?'
    ).bind(code).first()
  );
  if (!inv) {
    return json({ ok: false, status: 'not_found' }, 400);
  }

  // Block self-invite by saveId or deviceId
  if (inv.inviter_save_id === inviteeSaveId || inv.inviter_device_id === inviteeDeviceId) {
    return json({ ok: false, status: 'self_invite' }, 403);
  }

  // Each save / device can only claim 1 friend invite welcome 10-pull ever
  const existing = await db.prepare(
    'SELECT code, status FROM invite_claims WHERE invitee_save_id = ? OR invitee_device_id = ?'
  ).bind(inviteeSaveId, inviteeDeviceId).first();
  if (existing) {
    return json({ ok: false, status: 'already_claimed' }, 409);
  }

  // IP anti-farm cap (max 3 invite redemptions per IP per 24h)
  const ipHash = await hashClientIp(request, env);
  if (ipHash) {
    const ipRow = await db.prepare(
      'SELECT COUNT(*) AS cnt FROM invite_claims WHERE redeemed_ip_hash = ? AND redeemed_at > ?'
    ).bind(ipHash, now - IP_WINDOW_MS).first();
    if (Number(ipRow?.cnt || 0) >= MAX_IP_INVITES_24H) {
      return json({ ok: false, status: 'rate_limited' }, 429);
    }
  }

  try {
    await db.prepare(
      `INSERT INTO invite_claims
         (invitee_save_id, invitee_device_id, code, inviter_save_id, redeemed_ip_hash, status, redeemed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(inviteeSaveId, inviteeDeviceId, inv.code, inv.inviter_save_id, ipHash, 'redeemed', now).run();
  } catch (_) {
    return json({ ok: false, status: 'already_claimed' }, 409);
  }

  return json({
    ok: true,
    status: 'redeemed',
    code: inv.code,
    starterStandard: INV_STARTER_STANDARD,
  });
}
