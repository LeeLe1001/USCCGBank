import {
  json,
  readJson,
  cleanId,
  requireDb,
  verifySaveAuth,
} from '../_util.js';
import {
  ensureMilestoneSchema,
  findMilestoneByCode,
} from '../_milestones.js';

/**
 * POST /api/promo/milestone
 * Server-authoritative redemption for community milestone codes (50/100/200/500/1000):
 * - Verifies authenticated session
 * - Verifies live D1 qualified_players count >= milestone.target
 * - Enforces strictly 1 claim per save AND per device in D1 `milestone_claims`
 */
export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, status: 'no_db' }, 503);

  const body = await readJson(request);
  if (body && body.__tooLarge) return json({ ok: false, error: 'Payload too large' }, 413);
  const saveId = cleanId(body?.saveId, 80, 8);
  const deviceId = cleanId(body?.deviceId, 80, 8);
  const seqToken = body?.seqToken ? cleanId(body.seqToken, 120, 8) : null;
  const code = String(body?.code || '').trim().toUpperCase();

  if (!saveId || !deviceId || !code || code.length > 32) {
    return json({ ok: false, error: 'Invalid redemption payload' }, 400);
  }

  const m = findMilestoneByCode(code);
  if (!m) {
    return json({ ok: false, status: 'not_found' }, 404);
  }

  const now = Date.now();
  const auth = await verifySaveAuth(db, saveId, deviceId, seqToken, now);
  if (!auth.ok) {
    return json({ ok: false, status: auth.status }, auth.httpStatus);
  }

  await ensureMilestoneSchema(db);

  const qRow = await db.prepare('SELECT COUNT(*) AS cnt FROM qualified_players').first();
  const qualifiedPlayers = Number(qRow?.cnt || 0);
  if (qualifiedPlayers < m.target) {
    return json({
      ok: false,
      status: 'locked',
      target: m.target,
      current: qualifiedPlayers,
    }, 403);
  }

  const existing = await db.prepare(
    'SELECT 1 AS hit FROM milestone_claims WHERE code = ? AND (save_id = ? OR device_id = ?) LIMIT 1'
  ).bind(m.code, saveId, deviceId).first();

  if (existing) {
    return json({ ok: false, status: 'already_claimed', code: m.code }, 409);
  }

  try {
    await db.prepare(
      'INSERT INTO milestone_claims (save_id, code, device_id, claimed_at) VALUES (?, ?, ?, ?)'
    ).bind(saveId, m.code, deviceId, now).run();
  } catch (_) {
    return json({ ok: false, status: 'already_claimed', code: m.code }, 409);
  }

  return json({
    ok: true,
    status: 'redeemed',
    code: m.code,
    target: m.target,
    pts: m.pts,
    envelopes: m.envelopes,
    items: m.items,
  });
}
