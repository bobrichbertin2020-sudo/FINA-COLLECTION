-- KA Collection - migration v6: product colors + order color
-- Run once on existing DBs (safe to re-run). Fresh installs should use schema.sql instead.
--
--   psql -d ka_collection_db -f kaCollection_backend/database/migration_v6_colors.sql

-- 1. Product colors: admin-set available colors, comma-separated TEXT (NULL = none set).
ALTER TABLE products ADD COLUMN IF NOT EXISTS colors TEXT;

-- 2. Orders: chosen color (optional, max 32 chars to allow custom names).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS color VARCHAR(32);

CREATE INDEX IF NOT EXISTS idx_products_colors ON products(colors);
