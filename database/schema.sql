-- -------------------------------------------------------------
-- KA COLLECTION - POSTGRESQL DATABASE SCHEMA
-- Database: ka_collection_db
-- User:     postgres
--
-- Design:
--   users    -> created automatically when a buyer places an order (checkout form)
--   products -> storefront catalog items
--   orders   -> order details, referencing the buyer (user) and the product
-- -------------------------------------------------------------

-- ============ ENUM TYPES ============
-- NOTE: product categories are admin-defined free text (VARCHAR), so there is
-- no product_category enum anymore. order_status stays an enum.

DROP TYPE IF EXISTS product_category CASCADE;
DROP TYPE IF EXISTS order_status CASCADE;
CREATE TYPE order_status AS ENUM ('Completed', 'Terminated', 'Pending');

-- ============ TABLES ============
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS store_settings CASCADE;
DROP TABLE IF EXISTS app_users CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- Buyers - a row is inserted here whenever someone fills the order/checkout form
CREATE TABLE users (
    id             SERIAL PRIMARY KEY,
    username       VARCHAR(255) NOT NULL,
    contact_number VARCHAR(50)  NOT NULL,
    email_address  VARCHAR(255) NOT NULL UNIQUE,
    password_hash  TEXT,
    role           VARCHAR(16) NOT NULL DEFAULT 'buyer' CHECK (role IN ('buyer', 'seller')),
    created_at     TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Products catalog (user-added products persist here; stock managed from admin Stock panel)
-- category is admin-defined free text; discount_price is optional (NULL = no discount);
-- sizes/colors are admin-defined comma-separated options (NULL = none set);
-- buying_price is the procurement cost per unit (required, used for profit).
CREATE TABLE products (
    id          VARCHAR(64) PRIMARY KEY,
    name        VARCHAR(255) NOT NULL,
    category    VARCHAR(64) NOT NULL,
    price       NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    discount_price NUMERIC(12, 2) CHECK (discount_price IS NULL OR discount_price >= 0),
    buying_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (buying_price >= 0),
    image       TEXT NOT NULL,
    description TEXT,
    score       SMALLINT CHECK (score BETWEEN 1 AND 5),
    stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    sizes       TEXT,
    colors      TEXT,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_discount_below_price CHECK (discount_price IS NULL OR discount_price < price)
);

-- Orders - one row per placed order (order details)
-- amount_paid = total charged; cost_price = buying-cost snapshot total when known.
-- cost_basis_known is false for historical orders whose actual buying cost is unavailable.
CREATE TABLE orders (
    id          VARCHAR(64) PRIMARY KEY,
    user_id     INTEGER      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id  VARCHAR(64)  REFERENCES products(id) ON DELETE SET NULL,
    product_name VARCHAR(255) NOT NULL,
    category    VARCHAR(64) NOT NULL,
    address     TEXT         NOT NULL,
    amount_paid NUMERIC(12, 2) NOT NULL CHECK (amount_paid >= 0),
    cost_price  NUMERIC(12, 2) NOT NULL CHECK (cost_price >= 0),
    cost_basis_known BOOLEAN NOT NULL DEFAULT FALSE,
    status      order_status NOT NULL DEFAULT 'Pending',
    quantity    INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1 AND quantity <= 100),
    size        VARCHAR(16),
    color       VARCHAR(32),
    unit_price  NUMERIC(12, 2) CHECK (unit_price IS NULL OR unit_price >= 0),
    date        DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Store-wide settings shared by the admin portal and public storefront.
CREATE TABLE store_settings (
    setting_key   VARCHAR(64) PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ============ INDEXES ============
CREATE INDEX idx_users_email ON users(email_address);
CREATE INDEX idx_products_category ON products(category);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_product_id ON orders(product_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_date ON orders(date);

-- ============ SEED DATA ============

INSERT INTO store_settings (setting_key, setting_value)
VALUES ('order_whatsapp_number', '+250790240654');

-- Products - mirrors src/data/default-products.ts (with initial stock)
INSERT INTO products (id, name, category, price, image, description, score, stock_quantity) VALUES
    ('prod-w1', 'Aline Velvet Evening Gown', 'women', 45000, 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=600&auto=format&fit=crop&q=80', 'Elegant silk velvet blend gown styled with detailed side cuts, perfect for special gala evenings and luxury dinners in Kigali.', 4, 12),
    ('prod-w2', 'Terracotta Wrap Maxi Dress', 'women', 32000, 'https://images.unsplash.com/photo-1539008885128-40d24b6b66dd?w=600&auto=format&fit=crop&q=80', 'Sophisticated wrap dress using pure cotton threads. Breathable, vibrant orange tone, and designed for day-to-day fashion confidence.', 4, 15),
    ('prod-m1', 'Classic Charcoal Trench Suit', 'men', 65000, 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=600&auto=format&fit=crop&q=80', 'Tailored luxury charcoal trench blazer jacket coupled with tapered matching trousers. Crafted for modern gentlemen.', 5, 8),
    ('prod-m2', 'Burnt Orange Casual Knitwear', 'men', 24000, 'https://images.unsplash.com/photo-1614975058789-41316d0e2e9c?w=600&auto=format&fit=crop&q=80', 'Soft blended organic knit wool sweater in dark orange. Classic comfort designed for seasonal collections and cool evenings.', 3, 20),
    ('prod-b1', 'Signature Matte Leather Handbag', 'bags', 38000, 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=600&auto=format&fit=crop&q=80', 'Premium unstructured leather bag with high-grade metal accents, matching inner pouches, and secure modern handles.', 5, 10),
    ('prod-f1', 'Nyarugenge Modern Calfskin Boots', 'footwear', 55000, 'https://images.unsplash.com/photo-1520639888713-7851133b1ed0?w=600&auto=format&fit=crop&q=80', 'Durable block-heel boots shaped from finest calfskin leather. Ideal premium streetwear footwear for both elegance and comfort.', 4, 7),
    ('prod-a1', 'Elegance Gold Frame Sunglasses', 'accessories', 15000, 'https://images.unsplash.com/photo-1577803645773-f96470509666?w=600&auto=format&fit=crop&q=80', 'Thin golden rimmed lightweight glasses using polarization lenses. Complements casual, holiday, and formal styles.', 3, 25),
    ('prod-s1', 'Linen Lightweight Safari Shirt', 'seasonal', 28000, 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=600&auto=format&fit=crop&q=80', 'Part of our special seasonal Rwanda Summer Collection. Premium linen, short sleeve cut, providing exceptional comfort.', 4, 18);

-- Seed buyers (these would normally be auto-created from the checkout form)
INSERT INTO users (username, contact_number, email_address) VALUES
    ('Diane Gakire', '+250785123456', 'diane@gmail.com'),
    ('Innocent Kabera', '+250788223344', 'innocent.kabera@yahoo.com'),
    ('Grace Uwera', '+250791750000', 'uwera.grace@outlook.com');

-- Orders - mirrors src/data/default-orders.ts
INSERT INTO orders (id, user_id, product_id, product_name, category, address, amount_paid, cost_price, status, date, quantity, size, unit_price) VALUES
    ('order-1', (SELECT id FROM users WHERE email_address = 'diane@gmail.com'), 'prod-w1', 'Aline Velvet Evening Gown', 'women', 'Kiyovu Street 14, Nyarugenge, Kigali, Rwanda (GPS Verified)', 45000, 45000, 'Completed', '2026-06-29', 1, 'M', 45000),
    ('order-2', (SELECT id FROM users WHERE email_address = 'innocent.kabera@yahoo.com'), 'prod-m1', 'Classic Charcoal Trench Suit', 'men', 'Kacyiru Sector, Gasabo District, Kigali', 65000, 65000, 'Completed', '2026-06-30', 1, 'L', 65000),
    ('order-3', (SELECT id FROM users WHERE email_address = 'uwera.grace@outlook.com'), 'prod-b1', 'Signature Matte Leather Handbag', 'bags', 'Kimironko Rd, REMERA, Gasabo, Kigali', 35000, 38000, 'Pending', '2026-06-30', 1, NULL, 35000);
