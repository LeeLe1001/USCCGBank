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
CREATE INDEX IF NOT EXISTS idx_saves_updated_at ON saves(updated_at);
CREATE INDEX IF NOT EXISTS idx_saves_bound_device ON saves(bound_device_id);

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
CREATE INDEX IF NOT EXISTS idx_referrals_referrer_created ON referrals(referrer_save_id, created_at);

-- Multi-friend referral claims: 1 REF code can be shared to many friends,
-- while blocking self-refer and limiting each friend (save or device) to 1 claim per code.
CREATE TABLE IF NOT EXISTS referral_claims (
  code TEXT NOT NULL,
  redeemer_save_id TEXT NOT NULL,
  redeemer_device_id TEXT NOT NULL,
  redeemed_ip_hash TEXT,
  status TEXT NOT NULL DEFAULT 'redeemed',
  redeemed_at INTEGER NOT NULL,
  approved_at INTEGER,
  paid_at INTEGER,
  PRIMARY KEY (code, redeemer_save_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ref_claims_code_dev ON referral_claims(code, redeemer_device_id);
CREATE INDEX IF NOT EXISTS idx_ref_claims_code_status ON referral_claims(code, status);
CREATE INDEX IF NOT EXISTS idx_ref_claims_code_status_app ON referral_claims(code, status, approved_at);
CREATE INDEX IF NOT EXISTS idx_ref_claims_ip_time ON referral_claims(redeemed_ip_hash, redeemed_at);

-- 3) Friend Invite Program (unlimited invites):
-- Invitee redeems INV code -> gets 10 Standard envelopes immediately.
-- Once invitee owns >=1 non-refer UR card -> activates 5 Legend envelopes for inviter!
CREATE TABLE IF NOT EXISTS invites (
  code TEXT PRIMARY KEY,
  inviter_save_id TEXT NOT NULL UNIQUE,
  inviter_device_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS invite_claims (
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
);

CREATE INDEX IF NOT EXISTS idx_inv_claims_inviter_status ON invite_claims(inviter_save_id, status);
CREATE INDEX IF NOT EXISTS idx_inv_claims_ip_time ON invite_claims(redeemed_ip_hash, redeemed_at);

-- 4) Qualified Players (drew >= 1 card, strictly 1 count per unique device) & Server-Gated Milestone Claims
CREATE TABLE IF NOT EXISTS qualified_players (
  device_id TEXT PRIMARY KEY,
  first_save_id TEXT NOT NULL,
  qualified_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS milestone_claims (
  save_id TEXT NOT NULL,
  code TEXT NOT NULL,
  device_id TEXT NOT NULL,
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY (save_id, code)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_milestone_claims_dev_code ON milestone_claims(device_id, code);

-- Recurring automatic community gifts (+50 standard x1, +100 jubilee wax-seal x1)
CREATE TABLE IF NOT EXISTS milestone_auto_grants (
  device_id TEXT PRIMARY KEY,
  last_save_id TEXT NOT NULL,
  last_step50 INTEGER NOT NULL DEFAULT 0,
  last_step100 INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
