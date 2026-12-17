-- KA Collection - migration v10: account suspension + email verification
-- Run once on existing DBs (safe to re-run).
-- Existing accounts are grandfathered as verified so nobody gets locked out.
--
--   psql -d ka_collection_db -f kaCollection_backend/database/migration_v10_moderation.sql

-- Suspend misbehaving accounts (login rejected while TRUE).
ALTER TABLE users ADD COLUMN IF NOT EXISTS disabled BOOLEAN NOT NULL DEFAULT FALSE;
-- Email approval: new signups must confirm the code mailed to them.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verify_code_hash VARCHAR(128);
ALTER TABLE users ADD COLUMN IF NOT EXISTS verify_expires_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_users_disabled ON users(disabled);
