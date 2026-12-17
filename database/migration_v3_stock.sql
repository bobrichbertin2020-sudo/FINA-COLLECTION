-- KA Collection - migration: add stock management to existing DB (run once, safe to re-run)
ALTER TABLE products ADD COLUMN IF NOT EXISTS stock_quantity INTEGER NOT NULL DEFAULT 0;
DO $$ BEGIN
  BEGIN
    ALTER TABLE products ADD CONSTRAINT chk_products_stock_nonneg CHECK (stock_quantity >= 0);
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
CREATE INDEX IF NOT EXISTS idx_products_stock ON products(stock_quantity);
-- Backfill: give existing rows a sane default so storefront does not show "out of stock"
UPDATE products SET stock_quantity = 10 WHERE stock_quantity = 0;
