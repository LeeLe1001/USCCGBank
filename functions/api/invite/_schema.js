import { isMissingTableError } from '../_util.js';

// Shared Friend-Invite schema & constants for USCCG Bank Cloudflare Pages Functions

export const INV_RE = /^INV-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;
export const INV_STARTER_STANDARD = 10; // Invitee gets 10 Standard envelopes (a 10-pull!)
export const INV_REWARD_LEGEND = 5;     // Inviter gets 5 Legend (Holo) envelopes per UR-activated friend (unlimited!)

let schemaEnsured = false;

/**
 * Self-healing one-time schema bootstrap per Worker isolate (no-op once tables exist in D1).
 */
export async function ensureInviteSchema(db) {
  if (schemaEnsured) return;
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS invites (
        code TEXT PRIMARY KEY,
        inviter_save_id TEXT NOT NULL UNIQUE,
        inviter_device_id TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS invite_claims (
        invitee_save_id TEXT PRIMARY KEY,
        invitee_device_id TEXT NOT NULL UNIQUE,
        code TEXT NOT NULL,
        inviter_save_id TEXT NOT NULL,
        redeemed_ip_hash TEXT,
        ur_card_id TEXT,
        status TEXT NOT NULL DEFAULT 'redeemed',
        redeemed_at INTEGER NOT NULL,
        activated_at INTEGER,
        paid_at INTEGER
      )`
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_inv_claims_inviter_status ON invite_claims(inviter_save_id, status)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_inv_claims_ip_time ON invite_claims(redeemed_ip_hash, redeemed_at)'),
  ]);
  schemaEnsured = true;
}

export async function withInviteSchema(db, fn) {
  try {
    return await fn();
  } catch (err) {
    if (!isMissingTableError(err)) throw err;
    schemaEnsured = false;
    await ensureInviteSchema(db);
    return await fn();
  }
}

export async function getInviteStats(db, inviterSaveId) {
  const row = await db.prepare(
    `SELECT
       COUNT(*) AS total_invited,
       SUM(CASE WHEN status IN ('activated', 'paid') THEN 1 ELSE 0 END) AS total_activated,
       SUM(CASE WHEN status = 'redeemed' THEN 1 ELSE 0 END) AS pending_activation,
       SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS total_paid
     FROM invite_claims
     WHERE inviter_save_id = ?`
  ).bind(inviterSaveId).first();
  const totalPaid = Number(row?.total_paid || 0);
  return {
    totalInvited: Number(row?.total_invited || 0),
    totalActivated: Number(row?.total_activated || 0),
    pendingActivation: Number(row?.pending_activation || 0),
    totalLegendPaid: totalPaid * INV_REWARD_LEGEND,
  };
}
