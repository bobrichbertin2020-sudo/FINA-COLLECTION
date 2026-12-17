-- KA Collection - migration v4: admin-defined categories + discount price + larger images
-- Run once on existing DBs (safe to re-run). Fresh installs should use schema.sql instead.
--
--   psql -d ka_collection_db -f kaCollection_backend/database/migration_v4_category_discount.sql

-- 1. Categories: product_category enum -> free-text VARCHAR (admin can add new categories).
ALTER TABLE products ALTER COLUMN category TYPE VARCHAR(64) USING category::text;
ALTER TABLE orders ALTER COLUMN category TYPE VARCHAR(64) USING category::text;
DROP TYPE IF EXISTS product_category;

-- 2. Discount price: optional sale price (NULL = no discount).
ALTER TABLE products ADD COLUMN IF NOT EXISTS discount_price NUMERIC(12, 2);
DO $$ BEGIN
  BEGIN
    ALTER TABLE products ADD CONSTRAINT chk_discount_below_price
      CHECK (discount_price IS NULL OR discount_price < price);
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
CREATE INDEX IF NOT EXISTS idx_products_discount ON products(discount_price);
