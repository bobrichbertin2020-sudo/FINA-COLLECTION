-- KA Collection - migration v7: product buying price (procurement cost per unit)
-- Run once on existing DBs (safe to re-run). Fresh installs should use schema.sql instead.
--
--   psql -d ka_collection_db -f kaCollection_backend/database/migration_v7_buying_price.sql

-- Buying price per unit (RWF). Required going forward; existing rows default to 0
-- so the admin can correct them in Products -> Edit.
ALTER TABLE products ADD COLUMN IF NOT EXISTS buying_price NUMERIC(12, 2) NOT NULL DEFAULT 0;
DO $$ BEGIN
  BEGIN
    ALTER TABLE products ADD CONSTRAINT chk_products_buying_price CHECK (buying_price >= 0);
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
UPDATE products SET buying_price = 0 WHERE buying_price IS NULL;
