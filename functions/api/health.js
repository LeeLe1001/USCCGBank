import { json, requireDb, logApiError } from './_util.js';

/**
 * GET /api/health
 * Lightweight DB connectivity probe:
 * - Executes SELECT 1 (0 table rows read -> eliminates full-table COUNT(*) billing amplification)
 * - Never exposes user counts or raw internal database error messages
 */
export async function onRequestGet({ env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, error: 'Database unavailable' }, 503);
  try {
    const row = await db.prepare('SELECT 1 AS ok').first();
    if (!row || Number(row.ok) !== 1) {
      return json({ ok: false, error: 'Database unavailable' }, 503);
    }
    return json({ ok: true, db: 'connected' });
  } catch (err) {
    logApiError('health', err);
    return json({ ok: false, error: 'Database unavailable' }, 503);
  }
}
