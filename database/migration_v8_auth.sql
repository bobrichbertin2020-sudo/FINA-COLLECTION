-- KA Collection - migration v8: password auth for normal users (buyers)
-- Run once on existing DBs (safe to re-run). Fresh installs should use schema.sql instead.
--
--   psql -d ka_collection_db -f kaCollection_backend/database/migration_v8_auth.sql

-- Password hash (BCrypt). NULL = legacy passwordless account, must register/set password.
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
-- Role: buyer (default) — seller accounts stay frontend env-based, but column allows growth.
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(16) NOT NULL DEFAULT 'buyer';
DO $$ BEGIN
  BEGIN
    ALTER TABLE users ADD CONSTRAINT chk_users_role CHECK (role IN ('buyer', 'seller'));
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
