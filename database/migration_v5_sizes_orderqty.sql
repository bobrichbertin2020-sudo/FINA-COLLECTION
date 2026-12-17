-- KA Collection - migration v5: product sizes + order quantity/size/unit price
-- Run once on existing DBs (safe to re-run). Fresh installs should use schema.sql instead.
--
--   psql -d ka_collection_db -f kaCollection_backend/database/migration_v5_sizes_orderqty.sql

-- 1. Product sizes: admin-set available sizes, comma-separated TEXT (NULL = none set).
ALTER TABLE products ADD COLUMN IF NOT EXISTS sizes TEXT;

-- 2. Orders: quantity + chosen size + charged unit price (WhatsApp/cart checkouts land here too).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1;
DO $$ BEGIN
  BEGIN
    ALTER TABLE orders ADD CONSTRAINT chk_orders_quantity CHECK (quantity >= 1 AND quantity <= 100);
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS size VARCHAR(16);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS unit_price NUMERIC(12, 2);
-- Backfill unit_price for pre-v5 rows (single-unit orders charged in full).
UPDATE orders SET unit_price = amount_paid WHERE unit_price IS NULL;
UPDATE orders SET quantity = 1 WHERE quantity IS NULL OR quantity < 1;
CREATE INDEX IF NOT EXISTS idx_products_sizes ON products(sizes);
