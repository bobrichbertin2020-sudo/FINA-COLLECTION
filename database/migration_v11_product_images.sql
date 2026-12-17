-- Migration v11: product gallery (up to 5 images per product).
-- `image` stays the cover; `images` holds the full gallery as a JSON array.
ALTER TABLE products ADD COLUMN IF NOT EXISTS images TEXT;
UPDATE products
SET images = to_jsonb(ARRAY[image])::text
WHERE images IS NULL AND image IS NOT NULL;
