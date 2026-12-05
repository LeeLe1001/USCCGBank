import { json, requireDb, logApiError } from './_util.js';
import {
  withMilestoneSchema,
  serializeMilestonesForCount,
  serializeAutoGiftsForCount,
  pickNextMilestoneTarget,
} from './_milestones.js';

const CACHE_TTL_SEC = 45;
const CACHE_TTL_MS = CACHE_TTL_SEC * 1000; // 45s PoP + isolate cache prevents D1 read amplification

let cachedPayload = null;
let cachedAt = 0;

function statsEdgeCacheKey(requestUrl) {
  try {
    const u = new URL(requestUrl);
    return new Request(`${u.origin}/api/stats?__edge_cache=v1`, { method: 'GET' });
  } catch (_) {
    return null;
  }
}

export function invalidateStatsCache(requestUrl = null, waitUntil = null) {
  cachedPayload = null;
  cachedAt = 0;
  if (requestUrl && typeof caches !== 'undefined' && caches.default) {
    const key = statsEdgeCacheKey(requestUrl);
    if (key) {
      const p = caches.default.delete(key).catch(() => {});
      if (typeof waitUntil === 'function') waitUntil(p);
    }
  }
}

/**
 * GET /api/stats
 * Returns live unique qualified player count (at least 1 card drawn, 1 per device)
 * plus milestone unlock status (hiding locked codes until reached).
 */
export async function onRequestGet(context) {
  const { request, env } = context;
  const now = Date.now();
  if (cachedPayload && (now - cachedAt) < CACHE_TTL_MS) {
    return json(cachedPayload);
  }

  // Check Cloudflare PoP-wide Cache API before touching D1
  const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const cacheKey = edgeCache && request ? statsEdgeCacheKey(request.url) : null;
  if (edgeCache && cacheKey) {
    try {
      const hit = await edgeCache.match(cacheKey);
      if (hit) {
        const data = await hit.json();
        if (data && data.ok) {
          cachedPayload = data;
          cachedAt = now;
          return json(data);
        }
      }
    } catch (_) {}
  }

  const db = requireDb(env);
  if (!db) return json({ ok: false, error: 'Database unavailable' }, 503);

  try {
    const since24h = now - 24 * 60 * 60 * 1000;
    const [qRow, sRow, aRow] = await withMilestoneSchema(db, () =>
      db.batch([
        db.prepare('SELECT COUNT(*) AS qualifiedPlayers FROM qualified_players'),
        db.prepare(
          'SELECT COUNT(*) AS totalPlays, COUNT(DISTINCT bound_device_id) AS uniqueDevices FROM saves'
        ),
        db.prepare('SELECT COUNT(*) AS active24h FROM saves WHERE updated_at >= ?').bind(since24h),
      ])
    );

    const qualifiedPlayers = Number(qRow?.results?.[0]?.qualifiedPlayers || 0);
    const totalPlays = Number(sRow?.results?.[0]?.totalPlays || 0);
    const uniqueDevices = Number(sRow?.results?.[0]?.uniqueDevices || 0);
    const active24h = Number(aRow?.results?.[0]?.active24h || 0);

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

    if (edgeCache && cacheKey) {
      const cacheRes = new Response(JSON.stringify(cachedPayload), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': `public, max-age=${CACHE_TTL_SEC}`,
        },
      });
      const putPromise = edgeCache.put(cacheKey, cacheRes).catch(() => {});
      if (typeof context.waitUntil === 'function') context.waitUntil(putPromise);
    }

    return json(cachedPayload);
  } catch (err) {
    logApiError('stats', err);
    return json({ ok: false, error: 'Stats temporarily unavailable' }, 500);
  }
}
