import {
  json,
  readJson,
  cleanId,
  requireDb,
  verifySaveAuth,
} from '../_util.js';
import { isUrCard } from '../_card_bonus.js';
import { ensureInviteSchema } from './_schema.js';

/**
 * POST /api/invite/activate
 * Called when an invited player owns >= 1 non-refer UR card.
 * Server validates cardId against the authoritative UR card catalog, then transitions
 * the invite claim from 'redeemed' -> 'activated' so the inviter receives 5 Legend envelopes!
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  if (body && body.__tooLarge) return json({ ok: false, error: 'Payload too large' }, 413);
  const inviteeSaveId = cleanId(body?.inviteeSaveId, 80, 8);
  const inviteeDeviceId = cleanId(body?.inviteeDeviceId, 80, 8);
  const seqToken = body?.seqToken ? cleanId(body.seqToken, 120, 8) : null;
  const cardId = cleanId(body?.cardId, 120, 2);

  if (!inviteeSaveId || !inviteeDeviceId || !cardId || !isUrCard(cardId)) {
    return json({ ok: false, error: 'Invalid UR activation payload' }, 400);
  }

  const now = Date.now();
  const auth = await verifySaveAuth(db, inviteeSaveId, inviteeDeviceId, seqToken, now);
  if (!auth.ok) {
    return json({ ok: false, status: auth.status }, auth.httpStatus);
  }

  await ensureInviteSchema(db);

  const claim = await db.prepare(
    'SELECT status, invitee_device_id FROM invite_claims WHERE invitee_save_id = ?'
  ).bind(inviteeSaveId).first();

  if (!claim) {
    return json({ ok: true, activated: false, status: 'no_invite' });
  }
  if (claim.invitee_device_id !== inviteeDeviceId) {
    return json({ ok: false, status: 'mismatch' }, 403);
  }
  if (claim.status === 'activated' || claim.status === 'paid') {
    return json({ ok: true, activated: true, already: true });
  }

  const upd = await db.prepare(
    `UPDATE invite_claims
     SET status = 'activated', ur_card_id = ?, activated_at = ?
     WHERE invitee_save_id = ? AND invitee_device_id = ? AND status = 'redeemed'`
  ).bind(cardId, now, inviteeSaveId, inviteeDeviceId).run();

  return json({
    ok: true,
    activated: Boolean(upd.meta && upd.meta.changes === 1),
  });
}
