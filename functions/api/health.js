import { json, requireDb } from './_util.js';

export async function onRequestGet({ env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, error: 'DB binding missing' }, 503);
  try {
    const row = await db.prepare('SELECT COUNT(*) AS cnt FROM saves').first();
    return json({ ok: true, db: 'connected', saves: Number(row?.cnt || 0) });
  } catch (err) {
    return json({ ok: false, error: String(err?.message || err) }, 500);
  }
}
