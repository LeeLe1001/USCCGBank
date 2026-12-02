-- USCCG Bank — Cloudflare D1 Schema
-- 1) Anti-save-cloning: 1 save_id <-> 1 bound_device_id + rotating seq_token + single-use Transfer Codes
-- 2) Online Referrals: single-use REF codes + anti-self-refer + automatic approval reward payouts

CREATE TABLE IF NOT EXISTS saves (
  save_id TEXT PRIMARY KEY,
  bound_device_id TEXT NOT NULL,
  seq_token TEXT NOT NULL,
  prev_seq_token TEXT,
  pending_transfer_hash TEXT,
  pending_transfer_exp INTEGER,
  transfer_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_saves_pending_hash ON saves(pending_transfer_hash);

-- Prevents re-importing legacy/offline Transfer Codes more than once
CREATE TABLE IF NOT EXISTS redeemed_codes (
  code_hash TEXT PRIMARY KEY,
  save_id TEXT NOT NULL,
  redeemed_by_device_id TEXT NOT NULL,
  redeemed_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS referrals (
  code TEXT PRIMARY KEY,
  card_id TEXT NOT NULL,
  referrer_save_id TEXT NOT NULL,
  referrer_device_id TEXT NOT NULL,
  bonus_pts INTEGER NOT NULL DEFAULT 400,
  redeemed_by_save_id TEXT,
  redeemed_by_device_id TEXT,
  redeemed_ip_hash TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL,
  redeemed_at INTEGER,
  approved_at INTEGER,
  paid_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer_status ON referrals(referrer_save_id, status);
