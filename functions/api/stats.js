import { json, requireDb } from './_util.js';

const MILESTONES = [50, 100, 200, 500, 1000];
const CACHE_TTL_MS = 60_000; // 60s in-isolate cache prevents D1 read amplification

let cachedPayload = null;
let cachedAt = 0;

function pickNextMilestone(count) {
  for (const m of MILESTONES) {
    if (count < m) return m;
  }
  return MILESTONES[MILESTONES.length - 1];
}

/**
 * GET /api/stats
 * Returns live cumulative play counts & unique players from D1 `saves` table,
 * cached for 60s per isolate to keep D1 read volume minimal.
 */
export async function onRequestGet({ env }) {
  const now = Date.now();
  if (cachedPayload && (now - cachedAt) < CACHE_TTL_MS) {
    return json(cachedPayload);
  }

  const db = requireDb(env);
  if (!db) return json({ ok: false, error: 'Database unavailable' }, 503);

  try {
    const since24h = now - 24 * 60 * 60 * 1000;
    const row = await db.prepare(
      `SELECT
         COUNT(*) AS totalPlays,
         COUNT(DISTINCT bound_device_id) AS uniquePlayers,
         COALESCE(SUM(CASE WHEN updated_at >= ? THEN 1 ELSE 0 END), 0) AS active24h
       FROM saves`
    ).bind(since24h).first();

    const totalPlays = Number(row?.totalPlays || 0);
    const uniquePlayers = Number(row?.uniquePlayers || 0);
    const active24h = Number(row?.active24h || 0);

    cachedPayload = {
      ok: true,
      totalPlays,
      uniquePlayers,
      active24h,
      nextMilestone: pickNextMilestone(totalPlays),
      milestones: MILESTONES,
      asOf: now,
    };
    cachedAt = now;
    return json(cachedPayload);
  } catch (_) {
    return json({ ok: false, error: 'Stats temporarily unavailable' }, 500);
  }
}
