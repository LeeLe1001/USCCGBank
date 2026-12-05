import {
  json,
  readJson,
  cleanId,
  requireDb,
  verifySaveAuth,
} from '../_util.js';
import { INV_RE, withInviteSchema, getInviteStats } from './_schema.js';

/**
 * POST /api/invite/register
 * Registers (or returns) a player's permanent personal Friend Invite code (INV-XXXX-XXXX).
 * Unlimited friends can redeem this code; each friend who obtains a non-refer UR card
 * activates 5 Legend envelopes for the inviter!
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  if (body && body.__tooLarge) return json({ ok: false, error: 'Payload too large' }, 413);
  const code = String(body?.code || '').trim().toUpperCase();
  const saveId = cleanId(body?.saveId, 80, 8);
  const deviceId = cleanId(body?.deviceId, 80, 8);
  const seqToken = body?.seqToken ? cleanId(body.seqToken, 120, 8) : null;

  if (!INV_RE.test(code) || !saveId || !deviceId) {
    return json({ ok: false, error: 'Invalid invite registration payload' }, 400);
  }

  const now = Date.now();
  const auth = await verifySaveAuth(db, saveId, deviceId, seqToken, now);
  if (!auth.ok) {
    return json({ ok: false, status: auth.status }, auth.httpStatus);
  }

  // Return existing personal code if already registered for this save
  const mine = await withInviteSchema(db, () =>
    db.prepare(
      'SELECT code FROM invites WHERE inviter_save_id = ?'
    ).bind(saveId).first()
  );
  if (mine) {
    const stats = await getInviteStats(db, saveId);
    return json({ ok: true, code: mine.code, stats });
  }

  try {
    await db.prepare(
      'INSERT INTO invites (code, inviter_save_id, inviter_device_id, created_at) VALUES (?, ?, ?, ?)'
    ).bind(code, saveId, deviceId, now).run();
  } catch (_) {
    // Handle code collision cleanly
    const existingBySave = await db.prepare(
      'SELECT code FROM invites WHERE inviter_save_id = ?'
    ).bind(saveId).first();
    if (existingBySave) {
      const stats = await getInviteStats(db, saveId);
      return json({ ok: true, code: existingBySave.code, stats });
    }
    return json({ ok: false, status: 'code_taken' }, 409);
  }

  const stats = await getInviteStats(db, saveId);
  return json({ ok: true, code, stats });
}
