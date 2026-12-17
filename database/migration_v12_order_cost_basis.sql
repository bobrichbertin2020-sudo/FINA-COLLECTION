-- KA Collection - migration v12: verified buying-cost snapshots on orders
-- Run once on existing DBs (safe to re-run). Fresh installs should use schema.sql instead.
--
-- Existing cost_price values were stored from the product's listed price, not its buying
-- price. Keep those values intact but mark their cost basis as unknown.
--
--   psql -d ka_collection_db -f kaCollection_backend/database/migration_v12_order_cost_basis.sql

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS cost_basis_known BOOLEAN NOT NULL DEFAULT FALSE;
