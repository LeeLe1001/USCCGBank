import {
  json,
  readJson,
  cleanId,
  requireDb,
  verifySaveAuth,
} from '../_util.js';
import {
  withMilestoneSchema,
  AUTO_GIFT_STANDARD_EVERY,
  AUTO_GIFT_JUBILEE_EVERY,
} from '../_milestones.js';

/**
 * POST /api/stats/auto-gifts
 * Server-authoritative automatic community milestone envelopes:
 * - Every +50 qualified players  -> +1 standard envelope
 * - Every +100 qualified players -> +1 jubilee (Century Wax-Seal) envelope
 * Atomically tracks per-device progress in D1 `milestone_auto_grants` AND respects
 * clientStep50 / clientStep100 (for transferred saves) so players never double-claim
 * and never miss a milestone crossed while offline.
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
    return json({ ok: false, error: 'Invalid auto-gift payload' }, 400);
  }

  const now = Date.now();
  const auth = await verifySaveAuth(db, saveId, deviceId, seqToken, now);
  if (!auth.ok) {
    return json({ ok: false, status: auth.status }, auth.httpStatus);
  }

  const [qRes, exRes] = await withMilestoneSchema(db, () =>
    db.batch([
      db.prepare('SELECT COUNT(*) AS cnt FROM qualified_players'),
      db.prepare('SELECT last_step50, last_step100 FROM milestone_auto_grants WHERE device_id = ?').bind(deviceId),
    ])
  );
  const qRow = qRes?.results?.[0];
  const existing = exRes?.results?.[0] || null;
  const qualifiedPlayers = Math.max(0, Math.floor(Number(qRow?.cnt || 0)));
  const target50 = Math.floor(qualifiedPlayers / AUTO_GIFT_STANDARD_EVERY);
  const target100 = Math.floor(qualifiedPlayers / AUTO_GIFT_JUBILEE_EVERY);

  const db50 = Math.max(0, Math.floor(Number(existing?.last_step50 || 0)));
  const db100 = Math.max(0, Math.floor(Number(existing?.last_step100 || 0)));
  const cli50 = Math.max(0, Math.min(target50, Math.floor(Number(body?.clientStep50 || 0))));
  const cli100 = Math.max(0, Math.min(target100, Math.floor(Number(body?.clientStep100 || 0))));

  const base50 = Math.max(db50, cli50);
  const base100 = Math.max(db100, cli100);
  const delta50 = Math.max(0, target50 - base50);
  const delta100 = Math.max(0, target100 - base100);

  if (delta50 === 0 && delta100 === 0) {
    // Record transferred-device baseline so a fresh device cannot reset clientStep and double-claim later
    if (!existing && (cli50 > 0 || cli100 > 0)) {
      await db.prepare(
        `INSERT OR IGNORE INTO milestone_auto_grants
           (device_id, last_save_id, last_step50, last_step100, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      ).bind(deviceId, saveId, cli50, cli100, now).run();
    }
    return json({
      ok: true,
      qualifiedPlayers,
      step50: Math.max(db50, target50),
      step100: Math.max(db100, target100),
      granted: { standard: 0, jubilee: 0 },
    });
  }

  const next50 = Math.max(db50, target50);
  const next100 = Math.max(db100, target100);

  let won = false;
  if (!existing) {
    const ins = await db.prepare(
      `INSERT OR IGNORE INTO milestone_auto_grants
         (device_id, last_save_id, last_step50, last_step100, updated_at)
       VALUES (?, ?, ?, ?, ?)`
    ).bind(deviceId, saveId, next50, next100, now).run();
    won = Number(ins?.meta?.changes || 0) > 0;
  } else {
    const upd = await db.prepare(
      `UPDATE milestone_auto_grants
          SET last_save_id = ?, last_step50 = ?, last_step100 = ?, updated_at = ?
        WHERE device_id = ? AND last_step50 = ? AND last_step100 = ?`
    ).bind(saveId, next50, next100, now, deviceId, db50, db100).run();
    won = Number(upd?.meta?.changes || 0) > 0;
  }

  return json({
    ok: true,
    qualifiedPlayers,
    step50: next50,
    step100: next100,
    granted: won ? { standard: delta50, jubilee: delta100 } : { standard: 0, jubilee: 0 },
  });
}
