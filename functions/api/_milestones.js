import { isMissingTableError } from './_util.js';

// Shared authoritative milestone catalog & D1 schema helpers for USCCG Bank.
// Codes are NEVER shipped to the client until qualifiedPlayers >= target!

export const MILESTONES = [
  {
    target: 50,
    code: 'CHASE524',
    pts: 5000,
    envelopes: { bank: 3 },
    items: {},
  },
  {
    target: 100,
    code: 'CENTURION100',
    pts: 10000,
    envelopes: { premium: 2, legend: 1 },
    items: {},
  },
  {
    target: 200,
    code: 'SUB200K',
    pts: 18000,
    envelopes: { archive: 2, legend: 2 },
    items: { reconBoost: 1 },
  },
  {
    target: 500,
    code: 'PRIVATE500',
    pts: 30000,
    envelopes: { premium: 3, legend: 3 },
    items: { reconBoost: 2 },
  },
  {
    target: 1000,
    code: 'USCCG1000',
    pts: 50000,
    envelopes: { legend: 5, archive: 3, bank: 3 },
    items: {},
  },
];

// Recurring automatic community gifts (unlimited scaling beyond 1,000!)
// - Every +50 qualified players  -> +1 Standard Envelope (standard)
// - Every +100 qualified players -> +1 Century Wax-Seal Envelope (jubilee)
export const AUTO_GIFT_STANDARD_EVERY = 50;
export const AUTO_GIFT_JUBILEE_EVERY = 100;

let schemaReady = false;

export async function ensureMilestoneSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS qualified_players (
        device_id TEXT PRIMARY KEY,
        first_save_id TEXT NOT NULL,
        qualified_at INTEGER NOT NULL
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS milestone_claims (
        save_id TEXT NOT NULL,
        code TEXT NOT NULL,
        device_id TEXT NOT NULL,
        claimed_at INTEGER NOT NULL,
        PRIMARY KEY (save_id, code)
      )
    `),
    db.prepare(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_milestone_claims_dev_code
      ON milestone_claims(device_id, code)
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS milestone_auto_grants (
        device_id TEXT PRIMARY KEY,
        last_save_id TEXT NOT NULL,
        last_step50 INTEGER NOT NULL DEFAULT 0,
        last_step100 INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      )
    `),
  ]);
  schemaReady = true;
}

/**
 * Runs a D1 query function without hot-path DDL; lazily initializes tables ONLY if D1 reports missing table.
 */
export async function withMilestoneSchema(db, fn) {
  try {
    return await fn();
  } catch (err) {
    if (!isMissingTableError(err)) throw err;
    schemaReady = false;
    await ensureMilestoneSchema(db);
    return await fn();
  }
}

export function findMilestoneByCode(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  return MILESTONES.find((m) => m.code === code) || null;
}

export function serializeMilestonesForCount(qualifiedPlayers) {
  const count = Math.max(0, Number(qualifiedPlayers || 0));
  return MILESTONES.map((m) => {
    const unlocked = count >= m.target;
    return {
      target: m.target,
      unlocked,
      // Keep locked future codes strictly hidden on the server until milestone is reached!
      code: unlocked ? m.code : null,
      pts: m.pts,
      envelopes: m.envelopes,
      items: m.items,
    };
  });
}

export function serializeAutoGiftsForCount(qualifiedPlayers) {
  const count = Math.max(0, Math.floor(Number(qualifiedPlayers || 0)));
  const step50 = Math.floor(count / AUTO_GIFT_STANDARD_EVERY);
  const step100 = Math.floor(count / AUTO_GIFT_JUBILEE_EVERY);
  return {
    standardEvery: AUTO_GIFT_STANDARD_EVERY,
    jubileeEvery: AUTO_GIFT_JUBILEE_EVERY,
    step50,
    step100,
    next50At: (step50 + 1) * AUTO_GIFT_STANDARD_EVERY,
    next100At: (step100 + 1) * AUTO_GIFT_JUBILEE_EVERY,
  };
}

export function pickNextMilestoneTarget(qualifiedPlayers) {
  const count = Math.max(0, Number(qualifiedPlayers || 0));
  for (const m of MILESTONES) {
    if (count < m.target) return m.target;
  }
  return MILESTONES[MILESTONES.length - 1].target;
}
