-- Migration 003: Google OAuth 2.0 Account Storage
-- Compatible with PostgreSQL 13+ and PGlite

ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255) UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(30) DEFAULT 'local';

CREATE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id);
