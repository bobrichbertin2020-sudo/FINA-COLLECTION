# KA Collection — Full System Documentation

Version: 2.2.0 · Stack: React 19 + Vite 8 frontend · Spring Boot 3.5.4 (Java 25) + JdbcTemplate backend · PostgreSQL

## 1. Overview

KA Collection is a fashion e-commerce system for Rwanda (women, men, bags, footwear, accessories, seasonal):

- **Storefront (public):** hero banner (`public/image.jpg`), product grid, product details (`/products/:id`), favorites, cart, checkout modal (DB order, discounted price charged), WhatsApp cart checkout (also records DB orders), login modal, branding logo (`public/logo.jpeg`). Categories, original/discounted prices, sizes flow from the DB. Product images fit their containers (`object-fit: contain`, never cropped).
- **Admin portal (`/admin`, role `seller` only):** Dashboard (with low-stock alerts), Products (user-added, DB-persisted CRUD with star rating, device image upload, custom categories, discount price, available-size checkboxes), Stock Management (server-confirmed updates), Orders (qty/size per order), Reports, Settings. Admin footer pinned to the bottom.
- **Backend:** REST API under `/api`, PostgreSQL-backed, bean validation, server-authoritative pricing + atomic stock decrement, restricted CORS, security headers, generic error envelope `{"error": "..."}`.

## 2. Repository layout

```
bertin/
├── kaCollection/                  # frontend (Vite + React + TS)
│   ├── public/
│   │   ├── image.jpg              # home hero + image fallback
│   │   ├── logo.jpeg              # header / footer / admin / favicon / login
│   │   ├── logo.png / bg.jpeg     # legacy assets (not used)
│   ├── src/
│   │   ├── main.tsx               # routes (/, /products/:id, /admin/*)
│   │   ├── api.ts                 # fetch wrapper + product/order/user calls
│   │   ├── types.ts               # Category (free text), OrderStatus, Product (+discountPrice), price helpers
│   │   ├── context/               # Auth, Toast, Favorites, Cart
│   │   ├── components/            # Header (dynamic nav), Footer (dynamic), LoginModal, CheckoutModal,
│   │   │                          # CartCheckoutModal, ThemeToggle
│   │   └── pages/
│   │       ├── StorefrontPage.tsx   # dynamic tabs, original/discount display
│   │       ├── ProductDetailsPage.tsx # discount display, wearable size heuristic
│   │       └── admin/             # AdminLayout, Dashboard, Products,
│   │                              # Stock, Orders, Report, Settings
│   ├── index.html                 # favicon /logo.jpeg, referrer no-referrer
│   ├── vite.config.ts             # dev port 5173, proxy /api -> :4000
│   ├── .env / .env.example        # VITE_ADMIN_PASSWORD, VITE_ADMIN_EMAIL
│   └── SYSTEM_DOCUMENTATION.md    # this file
└── kaCollection_backend/          # backend (Spring Boot + JdbcTemplate)
    ├── src/main/java/com/kacollection/
    │   ├── KaCollectionApplication.java
    │   ├── controller/
    │   │   ├── ApiController.java         # all /api routes + DTOs
    │   │   ├── GlobalExceptionHandler.java# uniform {"error"} responses
    │   │   └── SecurityHeadersFilter.java # CSP, DENY, nosniff, etc.
    │   ├── service/StoreService.java      # validation, UUID ids, pricing (discount), stock
    │   ├── repository/
    │   │   ├── CatalogRepository.java     # products + stock ops (VARCHAR category)
    │   │   └── OrderRepository.java       # orders + users
    │   └── model/                         # Product (+discountPrice), Order, AppUser, LoginRequest
    ├── src/main/resources/application.properties
    ├── database/
    │   ├── schema.sql                     # full rebuild (VARCHAR category + discount_price + sizes + qty)
    │   ├── migration_v3_stock.sql         # ALTER existing DB -> add stock
    │   ├── migration_v4_category_discount.sql # enum -> VARCHAR, add discount_price
    │   └── migration_v5_sizes_orderqty.sql   # add sizes, quantity/size/unit_price
    └── .env.example
```

## 3. Features by route

### 3.1 Public storefront

| Route | File | Behaviour |
|---|---|---|
| `/` | `StorefrontPage.tsx` | Hero image `/image.jpg`, category tabs (derived from live products, so admin-added categories appear automatically), sort (featured/effective-price), grid cards with original + discounted price (`-X%` badge) when a discount is set, product images fitted uncropped, `CheckoutModal` on Buy (charges discounted price, records DB order). Products come from `GET /api/products` (DB). |
| `/products/:id` | `ProductDetailsPage.tsx` | Finds product client-side from `fetchProducts()`. Shows category, rating, original + discounted price when set, description, size selector from admin-set sizes (fallback letter sizing for wearable categories), fitted uncropped image, stock line (`Out of stock` / `Only X left` / `X in stock`), Add-to-bag disabled at 0. Image fallback `/image.jpg`. |
| header/footer | `Header.tsx`, `Footer.tsx` | Logo `/logo.jpeg`. Nav categories (Header/Footer build from live products + defaults, so new categories appear automatically), favorites popover, cart popover → `CartCheckoutModal` (records one DB order per bag line with qty/size, then WhatsApp summary, clears cart). Footer links: WhatsApp, Instagram, TikTok. |

State: `AuthContext` (session + `isAdmin = role === "seller"`), `CartContext` (items/quantity), `FavoritesContext` (ids in localStorage), `ToastContext` (error/success toasts).

### 3.2 Admin portal (`/admin`)

Guard: `AdminLayout.tsx` redirects to `/` unless `user && isAdmin`. Sidebar: Dashboard, Products, Stock, Orders, Report, Settings. Header logo `/logo.jpeg`.

| Page | File | Behaviour |
|---|---|---|
| Dashboard `/admin` | `DashboardPage.tsx` | Totals from `fetchOrders()` + `fetchProducts()`: revenue, completed, active products, pending, latest 5 orders. Shows a low-stock banner + warning toast when any product is at ≤5 units. |
| Products `/admin/products` | `ProductsPage.tsx` | **User-added products, persisted in `products` table.** Add/Edit modal: name, category combobox (pick existing or type a new one, slugified), original price, optional discount price (< original, empty = none), stock, clickable 1-5 star quality selector, available-size checkboxes (XS–XXL/One Size + custom) stored in `sizes`, image via device upload (PC/phone → data URL) or `https://`/local `/...` URL with preview. Table shows original vs discounted price + sizes + stock badges. Low-stock banner + one-time warning toast for products at ≤5. Update toasts report the server-confirmed stock. |
| Stock `/admin/stock` | `StockPage.tsx` | Inventory panel: total units, out-of-stock count, low (≤5) count, search, `−1/+1/+10`, numeric set + Save → `PATCH /api/products/{id}/stock`. `Low stock only` → `GET /api/products/low-stock?threshold=5`. Every save re-reads the server and toasts the confirmed value (no false success). Low-stock banner + warning toast (out vs nearly-out counts). |
| Orders `/admin/orders` | `OrdersPage.tsx` | Buyer + product + qty/size + paid + status pill + status `<select>` → `PATCH /api/orders/{id}/status`. Bag/WhatsApp checkouts land here too (one row per bag line). Gold-star = paid full asking price (discount-aware). |
| Report `/admin/report` | `ReportPage.tsx` | Total/avg sales, order count, gold-star rate (paid ≥ cost), revenue by category bars, fulfilment breakdown. |
| Settings `/admin/settings` | `SettingsPage.tsx` | Local-only store prefs in `localStorage` (`ka_store_settings`): storeName, supportPhone/Email, orderPrefix. Per-device, not in DB. |

## 4. Data model (PostgreSQL `ka_collection_db`)

Categories are **admin-defined free text** (`VARCHAR(64)` slug, e.g. `kids-shoes`) — no `product_category` enum.
`order_status (Completed|Terminated|Pending)` enum remains.

**`users`** — auto-created on checkout/login if email unknown.
`id SERIAL PK, username VARCHAR(255), contact_number VARCHAR(50), email_address VARCHAR(255) UNIQUE, created_at`.

**`products`** — user-added catalog, stock-managed.
`id VARCHAR(64) PK (prod-<12 hex> or seed prod-w1...), name VARCHAR(255), category VARCHAR(64), price NUMERIC(12,2) ≥0, discount_price NUMERIC(12,2) NULL (optional sale price, must be < price), image TEXT (https://, /path, or data:image/... upload), description TEXT, score SMALLINT 1-5, stock_quantity INT ≥0 DEFAULT 0, sizes TEXT NULL (comma-separated admin sizes), created_at`. Index on `category`, `stock_quantity`.
`CHECK (discount_price IS NULL OR discount_price < price)`.

**`orders`** — one row per checkout (single-buy AND every shopping-bag line).
`id VARCHAR(64) PK (order-<12 hex>), user_id INT FK users ON DELETE CASCADE, product_id VARCHAR(64) FK products ON DELETE SET NULL, product_name VARCHAR(255), category VARCHAR(64), address TEXT, amount_paid ≥0 (= unit_price × quantity), cost_price ≥0 (= original total), unit_price (charged per unit, discounted when set), quantity 1-100, size VARCHAR(16) NULL, status order_status DEFAULT Pending, date DATE DEFAULT CURRENT_DATE, created_at`. Indexes on `user_id, product_id, status, date`.

Seed: 8 products (with `stock_quantity` 7–25) + 3 users + 3 orders. See `database/schema.sql`. Existing DBs, in order: `migration_v3_stock.sql` (adds `stock_quantity`, backfills 0 → 10), `migration_v4_category_discount.sql` (enum → VARCHAR, adds `discount_price`), `migration_v5_sizes_orderqty.sql` (adds `sizes` + `quantity/size/unit_price`, backfills).

## 5. Backend API reference

Base: `http://localhost:4000/api` (dev proxied via Vite `/api`). JSON in/out. Errors: `{"error": "message"}` with proper status (400/404/409/500, never stack traces).

### Products

- `GET /api/products` → `Product[]` `{id,name,category,price,discountPrice,image,description,score,stock}` (`stock` from `stock_quantity`, `discountPrice` from `discount_price`, null = no discount).
- `GET /api/products/low-stock?threshold=5` → products with `stock_quantity <= threshold`.
- `GET /api/products/{id}` → single product or 404.
- `POST /api/products` body `ProductCreate {name 2-255, category slug 2-30 [letters/digits/spaces/dashes], price ≥0, discountPrice optional ≥0 and < price, image ≤5MB (https://, /..., or data:image/... upload), description ≤2000, score 1-5, stock 0-1000000, sizes optional array ≤20 of ≤16 chars}` → 201 product. ID generated `prod-<uuid12>`. Category is slugified (`Kids Shoes` → `kids-shoes`).
- `PUT /api/products/{id}` body raw-JSON partial (same rules; `discountPrice: null`/empty clears the discount, omitted key leaves it unchanged; `sizes` omitted → unchanged, `null`/`[]` → clears sizes) → updated product or 404. Returns 404 (never false success) when the id does not exist.
- `PATCH /api/products/{id}/stock` body `{stock: 0-1000000}` → product with new stock (Stock panel). 404 when the id does not exist.
- `DELETE /api/products/{id}` → `{ok: true}` or 404.

curl:
```bash
curl http://localhost:4000/api/products
curl -X POST http://localhost:4000/api/products -H 'Content-Type: application/json' \
  -d '{"name":"Test Shirt","category":"kids-shoes","price":25000,"discountPrice":20000,"image":"/image.jpg","description":"Cotton","score":4,"stock":10}'
curl -X PATCH http://localhost:4000/api/products/prod-xxx/stock -H 'Content-Type: application/json' -d '{"stock":15}'
# clear a discount:
curl -X PUT http://localhost:4000/api/products/prod-xxx -H 'Content-Type: application/json' -d '{"discountPrice":null}'
```

### Orders (price/stock are server-authoritative)

- `GET /api/orders` → orders joined with buyer `buyerName/buyerPhone/buyerEmail`.
- `POST /api/orders` body `{username 2-100, contactNumber 7-20, emailAddress valid ≤255, address 5-1000, productId required, quantity 1-100 default 1, size optional ≤16}` → 201 order. Server looks up product, sets `unitPrice` = discounted price when valid else original, `amountPaid` = `unitPrice × quantity`, `costPrice` = original × quantity, atomically decrements stock by quantity (`UPDATE ... WHERE stock_quantity >= quantity`), 404 if product missing, **409 if not enough stock**. Every shopping-bag line is posted here (then WhatsApp opens), so bag orders appear in `/admin/orders`. Legacy `amountPaid/costPrice/productName/category` if sent are ignored.
- `PATCH /api/orders/{id}/status` body `{status: Completed|Terminated|Pending}` → updated order.

curl:
```bash
curl -X POST http://localhost:4000/api/orders -H 'Content-Type: application/json' \
  -d '{"username":"Aline M","contactNumber":"+250788123456","emailAddress":"a@example.com","address":"Kiyovu, Kigali","productId":"prod-m1"}'
```

### Users / auth

- `GET /api/users` → all users (admin use; no pagination yet).
- `POST /api/auth/login` body `{email, firstName 2-50, lastName 2-50}` → existing user by email or newly inserted (`contact_number="Not provided"`). No password (see §7 limitations).

## 6. Frontend API client (`src/api.ts`)

`request()` throws `Error(message)` from `{"error"}` envelope. `normalizeProduct()` maps backend `stock`/`stockQuantity` → frontend `stock: number` (default 0), `discountPrice`/`discount_price` → `discountPrice: number | null` (invalid discounts become null), and `sizes` (array or comma string) → `string[]`. Exports: `fetchProducts, fetchLowStock, createProduct, updateProduct, updateStock, deleteProduct, fetchOrders, placeOrder({username,contactNumber,emailAddress,address,productId,quantity?,size?}), updateOrderStatus, fetchUsers, loginBuyer`. Price helpers in `types.ts`: `effectivePrice(p)`, `hasDiscount(p)`, `discountPercent(p)`, `slugifyCategory(s)`, `isPaidInFull(o)`.

## 7. Auth, sessions, security

- **Roles:** `SessionUser {email, firstName, lastName, role: buyer|seller}` in `localStorage ka_active_session` with 24h `expiresAt` (`AuthContext.tsx`). `isAdmin = role === "seller"`.
- **Admin login:** `LoginModal.tsx` two-step. Buyer: email + names → `POST /api/auth/login`. Admin: only `@kacollection.com` / `admin@kacollection.com` prompts password, compared against `VITE_ADMIN_PASSWORD` (see `getAdminPassword()`), 5-attempt lockout (5 min), no demo hint, `navigate("/admin")`. Empty env → admin login disabled with message.
 - **Hardening already applied:** restricted `@CrossOrigin` (5173/3000 only), `SecurityHeadersFilter` (CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`), `GlobalExceptionHandler` (no SQL/stack leak, `server.error.include-* = never`), bean validation + service-level checks (email/phone regex, length caps, image scheme allowlist incl. device-upload `data:image/`, price/discount/stock ranges, dynamic category slugs, UUID ids), atomic stock decrement, strict 404 on unknown product ids (no false-success updates).
- **Known limitation (roadmap):** no JWT/bcrypt yet — product-write and user/order reads are CORS-restricted but not token-gated. Next step: Spring Security + password_hash + `hasRole(ADMIN)`.

## 8. Configuration

Frontend `kaCollection/.env` (gitignored, see `.env.example`):
```
VITE_ADMIN_PASSWORD=change-me-to-a-long-random-password
VITE_ADMIN_EMAIL=admin@kacollection.com
```

Backend `application.properties` (env-driven, no hardcoded secret):
```
server.port=${PORT:4000}
spring.datasource.url=${DB_URL:jdbc:postgresql://localhost:5432/${PGDATABASE:ka_collection_db}}
spring.datasource.username=${DB_USER:${PGUSER:postgres}}
spring.datasource.password=${DB_PASSWORD:${PGPASSWORD:changeme-in-env}}
app.cors.allowed-origins=${CORS_ORIGINS:http://localhost:5173,http://localhost:3000}
app.admin.email=${ADMIN_EMAIL:admin@kacollection.com}
```
Backend `.env.example` documents `PGUSER/PGHOST/PGDATABASE/PGPASSWORD/PGPORT/PORT/DB_URL/DB_USER/DB_PASSWORD/CORS_ORIGINS/ADMIN_EMAIL`.

## 9. Setup & run

Prereqs: Node 20+, Java 25, Maven 3.9+, PostgreSQL 14+.

```bash
# 1. Database
createdb ka_collection_db
psql -d ka_collection_db -f kaCollection_backend/database/schema.sql
# existing DB instead (in order):
psql -d ka_collection_db -f kaCollection_backend/database/migration_v3_stock.sql
psql -d ka_collection_db -f kaCollection_backend/database/migration_v4_category_discount.sql

# 2. Env
cp kaCollection/.env.example kaCollection/.env              # set VITE_ADMIN_PASSWORD
# backend: export DB_PASSWORD=... (or create .env per .env.example)

# 3. Run (from kaCollection/)
npm install
npm run dev        # concurrently: vite :5173 + spring-boot :4000

# 4. Build / verify
npm run build      # tsc + vite build -> dist/
cd ../kaCollection_backend && mvn -q compile -DskipTests
```

Vite proxies `/api` → `http://localhost:4000`, so frontend uses relative `/api/*` in dev and prod.

## 10. Validation & errors (quick ref)

Product: name 2-255, category slug 2-30 (`[A-Za-z0-9][A-Za-z0-9\- ]{1,29}`, slugified to lowercase-dashes), price 0–100M, discountPrice empty or 0–100M and < price, image `https://...`, `/...` or `data:image/...` upload ≤5MB (rejects `javascript:/vbscript:` and non-image `data:`), description ≤2000, score 1-5, stock 0–1M, sizes ≤20 entries of ≤16 chars, id ≤64. Order: username 2-100, phone `^[+0-9][0-9\s\-()]{6,19}$`, email RFC-ish ≤255, address 5-1000, productId required, quantity 1-100, size ≤16. Login: email valid, names 2-50. All failures → `400 {"error": "..."}`; out-of-stock → `409`; missing → `404` (PUT/PATCH on unknown product id return 404, never a false success).

## 11. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Product is out of stock` (409) | Set stock via Products or `/admin/stock`. |
| `image must be an https:// URL, a local /path, or an uploaded image` | Upload from device, or use `https://...` / `/image.jpg`, not `http:`/`data:` (non-image). Uploads over ~3MB are rejected client-side. |
| `discountPrice must be lower than the original price` | Clear the discount field or set it below the original price. |
| `category must be 2-30 letters...` | Use 2–30 letters/numbers/spaces/dashes; it is slugified automatically. |
| Stock toast says updated but value looks old | Fixed in 2.1.0: toasts now report the server-confirmed value after re-read; if you still see this, check the backend logs / `GET /api/products/{id}`. |
| Admin login `not configured` | Set `VITE_ADMIN_PASSWORD` in `kaCollection/.env`, restart Vite. |
| DB auth fail | Export `DB_PASSWORD` (default placeholder is intentionally invalid). |
| Old DB missing `stock_quantity` | Run `migration_v3_stock.sql`, then `migration_v4_category_discount.sql`. |
| Old DB rejects new categories / has no discount | Run `migration_v4_category_discount.sql` (drops `product_category` enum, adds `discount_price`). |
| `Too many attempts` | Wait 5 min (admin lockout) or restart (in-memory counter). |

## 12. Key files map

Backend: `controller/ApiController.java` (routes+DTOs), `service/StoreService.java` (rules/pricing incl. discounts/quantity/sizes/stock), `repository/CatalogRepository.java` (products/stock/sizes SQL), `repository/OrderRepository.java` (orders/users SQL), `model/*`, `controller/GlobalExceptionHandler.java`, `controller/SecurityHeadersFilter.java`, `database/migration_v5_sizes_orderqty.sql`. Frontend: `api.ts`, `types.ts` (price/size helpers), `main.tsx`, `context/AuthContext.tsx`, `components/LoginModal.tsx`, `components/CheckoutModal.tsx`, `components/CartCheckoutModal.tsx` (DB orders + WhatsApp), `pages/StorefrontPage.tsx`, `pages/ProductDetailsPage.tsx`, `pages/admin/{AdminLayout,DashboardPage,ProductsPage,StockPage,OrdersPage,ReportPage,SettingsPage}.tsx`, `public/image.jpg`, `public/logo.jpeg`.
