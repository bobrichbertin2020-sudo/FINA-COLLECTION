-- Migration v13: shared WhatsApp destination for website orders.
-- Safe to re-run; existing admin changes are preserved.
-- Fresh installs should use schema.sql instead.
--
--   psql -d ka_collection_db -f database/migration_v13_order_whatsapp.sql

CREATE TABLE IF NOT EXISTS store_settings (
    setting_key   VARCHAR(64) PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

INSERT INTO store_settings (setting_key, setting_value)
VALUES ('order_whatsapp_number', '+250790240654')
ON CONFLICT (setting_key) DO NOTHING;
