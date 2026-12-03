import { json, requireDb } from './_util.js';
import {
  ensureMilestoneSchema,
  serializeMilestonesForCount,
  serializeAutoGiftsForCount,
  pickNextMilestoneTarget,
} from './_milestones.js';

const CACHE_TTL_MS = 45_000; // 45s in-isolate cache prevents D1 read amplification

let cachedPayload = null;
let cachedAt = 0;

export function invalidateStatsCache() {
  cachedPayload = null;
  cachedAt = 0;
}

/**
 * GET /api/stats
 * Returns live unique qualified player count (at least 1 card drawn, 1 per device)
 * plus milestone unlock status (hiding locked codes until reached).
 */
export async function onRequestGet({ env }) {
  const now = Date.now();
  if (cachedPayload && (now - cachedAt) < CACHE_TTL_MS) {
    return json(cachedPayload);
  }

  const db = requireDb(env);
  if (!db) return json({ ok: false, error: 'Database unavailable' }, 503);

  try {
    await ensureMilestoneSchema(db);
    const since24h = now - 24 * 60 * 60 * 1000;
    const [qRow, sRow] = await db.batch([
      db.prepare('SELECT COUNT(*) AS qualifiedPlayers FROM qualified_players'),
      db.prepare(
        `SELECT
           COUNT(*) AS totalPlays,
           COUNT(DISTINCT bound_device_id) AS uniqueDevices,
           COALESCE(SUM(CASE WHEN updated_at >= ? THEN 1 ELSE 0 END), 0) AS active24h
         FROM saves`
      ).bind(since24h),
    ]);

    const qualifiedPlayers = Number(qRow?.results?.[0]?.qualifiedPlayers || 0);
    const totalPlays = Number(sRow?.results?.[0]?.totalPlays || 0);
    const uniqueDevices = Number(sRow?.results?.[0]?.uniqueDevices || 0);
    const active24h = Number(sRow?.results?.[0]?.active24h || 0);

    cachedPayload = {
      ok: true,
      qualifiedPlayers,
      totalPlays,
      uniquePlayers: uniqueDevices,
      active24h,
      nextMilestone: pickNextMilestoneTarget(qualifiedPlayers),
      milestones: serializeMilestonesForCount(qualifiedPlayers),
      autoGifts: serializeAutoGiftsForCount(qualifiedPlayers),
      asOf: now,
    };
    cachedAt = now;
    return json(cachedPayload);
  } catch (_) {
    return json({ ok: false, error: 'Stats temporarily unavailable' }, 500);
  }
}
