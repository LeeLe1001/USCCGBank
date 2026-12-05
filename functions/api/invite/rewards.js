import {
  json,
  readJson,
  cleanId,
  requireDb,
  verifySaveAuth,
} from '../_util.js';
import { INV_REWARD_LEGEND, withInviteSchema, getInviteStats } from './_schema.js';

export async function onRequestGet() {
  return json({ ok: false, error: 'Use POST /api/invite/rewards' }, 405, { Allow: 'POST' });
}

/**
 * POST /api/invite/rewards
 * Atomically settles all newly UR-activated friend invites for the inviter (unlimited times!).
 * Each activated friend pays 5 Legend (Holo) envelopes.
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

  const readyRes = await withInviteSchema(db, () =>
    db.prepare(
      `SELECT invitee_save_id, ur_card_id
       FROM invite_claims
       WHERE inviter_save_id = ? AND status = 'activated'
       ORDER BY activated_at ASC
       LIMIT 25`
    ).bind(saveId).all()
  );

  const readyRows = readyRes?.results || [];
  let newlyPaid = 0;

  if (readyRows.length > 0) {
    const stmts = readyRows.map((r) =>
      db.prepare(
        `UPDATE invite_claims
         SET status = 'paid', paid_at = ?
         WHERE invitee_save_id = ? AND inviter_save_id = ? AND status = 'activated'`
      ).bind(now, r.invitee_save_id, saveId)
    );
    const batchOut = await db.batch(stmts);
    for (const res of batchOut) {
      if (res && res.meta && res.meta.changes === 1) newlyPaid++;
    }
  }

  const stats = await getInviteStats(db, saveId);
  return json({
    ok: true,
    newlyPaid,
    legendEnvelopes: newlyPaid * INV_REWARD_LEGEND,
    stats,
  });
}
