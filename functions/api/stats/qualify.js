import {
  json,
  readJson,
  cleanId,
  requireDb,
  verifySaveAuth,
} from '../_util.js';
import { withMilestoneSchema } from '../_milestones.js';
import { invalidateStatsCache } from '../stats.js';

/**
 * POST /api/stats/qualify
 * Marks the authenticated device_id as a valid qualified player (drew >= 1 card).
 * Strictly deduplicated by device_id PRIMARY KEY (1 device = 1 count forever).
 */
export async function onRequestPost(context) {
  const { request, env } = context;
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  if (body && body.__tooLarge) return json({ ok: false, error: 'Payload too large' }, 413);
  const saveId = cleanId(body?.saveId, 80, 8);
  const deviceId = cleanId(body?.deviceId, 80, 8);
  const seqToken = body?.seqToken ? cleanId(body.seqToken, 120, 8) : null;
  if (!saveId || !deviceId) {
    return json({ ok: false, error: 'Invalid payload' }, 400);
  }

  const now = Date.now();
  const auth = await verifySaveAuth(db, saveId, deviceId, seqToken, now);
  if (!auth.ok) {
    return json({ ok: false, status: auth.status }, auth.httpStatus);
  }

  const ins = await withMilestoneSchema(db, () =>
    db.prepare(
      'INSERT OR IGNORE INTO qualified_players (device_id, first_save_id, qualified_at) VALUES (?, ?, ?)'
    ).bind(deviceId, saveId, now).run()
  );

  const newlyQualified = Boolean(ins.meta && ins.meta.changes === 1);
  if (newlyQualified) {
    invalidateStatsCache(request.url, typeof context.waitUntil === 'function' ? (p) => context.waitUntil(p) : null);
  }

  return json({
    ok: true,
    qualified: true,
    newlyQualified,
  });
}
