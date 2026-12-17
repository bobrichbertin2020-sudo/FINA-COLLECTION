-- KA Collection - migration v9: password reset tokens (30-min, single-use)
-- Run once on existing DBs (safe to re-run). Only the token SHA-256 hash is
-- stored; the raw token is emailed once and never persisted.
--
--   psql -d ka_collection_db -f kaCollection_backend/database/migration_v9_reset_tokens.sql

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_hash VARCHAR(128) PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reset_tokens_user ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_reset_tokens_expiry ON password_reset_tokens(expires_at);
