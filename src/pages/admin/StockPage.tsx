/* -------------------------------------------------------------
 * KA COLLECTION - ADMIN STOCK / INVENTORY PANEL (read-only)
 * Stock quantities are changed in Products (edit a product).
 * - Total buying  = buyingPrice x stock on hand
 * - Total selling = SUM(amountPaid) for Completed orders of the product
 * - Profit        = Total selling - buyingPrice x soldQty(Completed)
 * ------------------------------------------------------------- */

import { useEffect, useMemo, useState } from "react";
import { fetchLowStock, fetchOrders, fetchProducts } from "../../api.js";
import { useToast } from "../../context/ToastContext.js";
import { formatPrice } from "../../utils.js";
import { effectivePrice } from "../../types.js";
import type { Order, Product } from "../../types.js";

function formatDate(value?: string | null): string {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
    return d.toISOString().slice(0, 10);
}

export default function StockPage() {
    const { showToast } = useToast();
    const [products, setProducts] = useState<Product[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [query, setQuery] = useState("");
    const [onlyLow, setOnlyLow] = useState(false);
    const [notified, setNotified] = useState(false);
    const [expandedInventoryProductId, setExpandedInventoryProductId] = useState<string | null>(null);

    async function reloadAll() {
        try {
            const [items, allOrders] = await Promise.all([fetchProducts(), fetchOrders()]);
            setProducts(items);
            setOrders(allOrders);
            setOnlyLow(false);
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not load stock.", "error");
        }
    }

    useEffect(() => {
        void reloadAll();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Proactive warning: products that will soon be out of stock.
    useEffect(() => {
        if (notified || products.length === 0) return;
        const critical = products.filter(p => (p.stock ?? 0) <= 5);
        if (critical.length > 0) {
            const out = critical.filter(p => (p.stock ?? 0) <= 0).length;
            const low = critical.length - out;
            const names = critical.slice(0, 3).map(p => `${p.name} (${p.stock})`).join(", ");
            const more = critical.length > 3 ? ` and ${critical.length - 3} more` : "";
            showToast(
                `Stock alert: ${names}${more} — ${out} out of stock, ${low} nearly out. Restock in Products.`,
                "error"
            );
            setNotified(true);
        }
    }, [products, notified, showToast]);

    async function showLowOnly() {
        if (!onlyLow) {
            try {
                setProducts(await fetchLowStock(5));
            } catch (err) {
                showToast(err instanceof Error ? err.message : "Could not load low stock.", "error");
                return;
            }
        } else {
            try {
                setProducts(await fetchProducts());
            } catch (err) {
                showToast(err instanceof Error ? err.message : "Could not load stock.", "error");
                return;
            }
        }
        setOnlyLow(v => !v);
    }

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        return products.filter(p => (!q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)));
    }, [products, query]);

    const rows = useMemo(() => {
        const completedByProduct = new Map<string, { soldQty: number; totalSelling: number }>();
        for (const o of orders) {
            if (o.status !== "Completed" || !o.productId) continue;
            const prev = completedByProduct.get(o.productId) ?? { soldQty: 0, totalSelling: 0 };
            prev.soldQty += o.quantity > 0 ? o.quantity : 1;
            prev.totalSelling += o.amountPaid;
            completedByProduct.set(o.productId, prev);
        }
        return visible.map(p => {
            const buying = p.buyingPrice ?? 0;
            const qty = p.stock ?? 0;
            const totalBuying = buying * qty;
            const agg = completedByProduct.get(p.id) ?? { soldQty: 0, totalSelling: 0 };
            const profit = agg.totalSelling - buying * agg.soldQty;
            return { product: p, buying, qty, totalBuying, ...agg, profit };
        });
    }, [visible, orders]);
    const hasExpandedInventoryProduct = rows.some(({ product }) => product.id === expandedInventoryProductId);

    const totalUnits = useMemo(() => products.reduce((s, p) => s + (p.stock ?? 0), 0), [products]);
    const outCount = useMemo(() => products.filter(p => (p.stock ?? 0) <= 0).length, [products]);
    const lowCount = useMemo(() => products.filter(p => (p.stock ?? 0) > 0 && (p.stock ?? 0) <= 5).length, [products]);
    const totalBuyingValue = useMemo(
        () => products.reduce((s, p) => s + (p.buyingPrice ?? 0) * (p.stock ?? 0), 0), [products]);
    const totalSellingValue = useMemo(
        () => orders.filter(o => o.status === "Completed").reduce((s, o) => s + o.amountPaid, 0), [orders]);

    return (
        <>
            <div className="dashboard-header stock-dashboard-header">
                <div>
                    <h2 className="dashboard-title">Stock Management</h2>
                    <p className="dashboard-subtitle">Inventory overview — quantities are updated in Products</p>
                </div>
                <div className="dashboard-actions">
                    <button className="btn btn-outline" onClick={showLowOnly}>{onlyLow ? "Show all" : "Low stock only"}</button>
                    <button className="btn btn-primary" onClick={() => { void reloadAll(); }}>Refresh</button>
                </div>
            </div>

            {(outCount > 0 || lowCount > 0) && (
                <div className="low-stock-banner" role="alert">
                    <strong>⚠ Stock alert:</strong> {outCount} out of stock
                    {lowCount > 0 ? `, ${lowCount} nearly out (≤5)` : ""} — update quantities in Products.
                </div>
            )}

            <div className="metrics-grid stock-metrics-grid">
                <div className="metric-card"><div className="metric-info"><span className="metric-label">Total Units</span><h3 className="metric-value">{totalUnits}</h3></div></div>
                <div className="metric-card"><div className="metric-info"><span className="metric-label">Inventory Buying Value</span><h3 className="metric-value">{formatPrice(totalBuyingValue)} RWF</h3></div></div>
                <div className="metric-card"><div className="metric-info"><span className="metric-label">Sold (Completed)</span><h3 className="metric-value">{formatPrice(totalSellingValue)} RWF</h3></div></div>
                <div className="metric-card"><div className="metric-info"><span className="metric-label">Out of Stock</span><h3 className="metric-value">{outCount}</h3></div></div>
                <div className="metric-card"><div className="metric-info"><span className="metric-label">Low (≤5)</span><h3 className="metric-value">{lowCount}</h3></div></div>
            </div>

            <div className="admin-page">
                <div className="products-catalog-wrap stock-inventory-wrap">
                    <div className="panel-header stock-inventory-header">
                        <h3 className="panel-title">Inventory</h3>
                        <input
                            className="form-control"
                            style={{ maxWidth: 260 }}
                            placeholder="Search name or id..."
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                        />
                    </div>
                    <div
                        className={hasExpandedInventoryProduct
                            ? "admin-mobile-inventory-list is-expanded"
                            : "admin-mobile-inventory-list"}
                        role="region"
                        aria-label="Inventory list"
                        tabIndex={0}
                    >
                        {rows.map(({ product: p, buying, qty, totalBuying, soldQty, totalSelling, profit }) => (
                            <article
                                className={expandedInventoryProductId === p.id
                                    ? "admin-mobile-inventory-card is-expanded"
                                    : "admin-mobile-inventory-card"}
                                key={`mobile-${p.id}`}
                            >
                                <button
                                    type="button"
                                    className="admin-mobile-inventory-toggle"
                                    aria-expanded={expandedInventoryProductId === p.id}
                                    aria-controls={`inventory-details-${encodeURIComponent(p.id)}`}
                                    onClick={() => setExpandedInventoryProductId(current => current === p.id ? null : p.id)}
                                >
                                    <span className="admin-mobile-inventory-product">
                                        <strong>{p.name}</strong>
                                        <span>{p.id} · {p.category}</span>
                                    </span>
                                    <span className="admin-mobile-inventory-summary">
                                        <span>
                                            <span className="admin-mobile-inventory-label">Quantity</span>
                                            <strong>{qty}{soldQty > 0 ? ` · ${soldQty} sold` : ""}</strong>
                                        </span>
                                        <span className="admin-mobile-inventory-summary-status">
                                            <span className="admin-mobile-inventory-label">Status</span>
                                            <strong className={`admin-stock-badge ${qty <= 0 ? "out" : qty <= 5 ? "low" : "healthy"}`}>
                                                {qty <= 0 ? "Out of stock" : qty <= 5 ? `${qty} low` : `${qty} in stock`}
                                            </strong>
                                        </span>
                                        <span>
                                            <span className="admin-mobile-inventory-label">Total selling</span>
                                            <strong>{formatPrice(totalSelling)} RWF</strong>
                                        </span>
                                        <span>
                                            <span className="admin-mobile-inventory-label">Profit</span>
                                            <strong className={profit < 0 ? "negative" : profit > 0 ? "positive" : ""}>
                                                {formatPrice(profit)} RWF
                                            </strong>
                                        </span>
                                    </span>
                                    <span className="admin-mobile-inventory-action">
                                        {expandedInventoryProductId === p.id ? "Hide details" : "View all details"}
                                        <span className="admin-mobile-inventory-indicator" aria-hidden="true" />
                                    </span>
                                </button>
                                <div
                                    id={`inventory-details-${encodeURIComponent(p.id)}`}
                                    className="admin-mobile-inventory-expanded"
                                    hidden={expandedInventoryProductId !== p.id}
                                >
                                    <dl className="admin-mobile-inventory-details">
                                        <div><dt>Date added</dt><dd>{formatDate(p.createdAt)}</dd></div>
                                        <div><dt>Sold quantity</dt><dd>{soldQty}</dd></div>
                                        <div><dt>Buying</dt><dd>{formatPrice(buying)} RWF</dd></div>
                                        <div><dt>Total buying</dt><dd>{formatPrice(totalBuying)} RWF</dd></div>
                                    </dl>
                                </div>
                            </article>
                        ))}
                        {rows.length === 0 && <p className="admin-mobile-empty">No products found.</p>}
                    </div>
                    <div className="table-container">
                        <table className="data-table">
                            <thead><tr>
                                <th>Product</th><th>Date Added</th><th>Qty</th>
                                <th>Buying</th><th>Total Buying</th><th>Total Selling</th><th>Profit</th><th>Status</th>
                            </tr></thead>
                            <tbody>
                                {rows.map(({ product: p, buying, qty, totalBuying, soldQty, totalSelling, profit }) => (
                                    <tr key={p.id}>
                                        <td>
                                            <div className="catalogue-item-desc">
                                                <img
                                                    className="catalogue-thumbnail"
                                                    src={p.image}
                                                    alt={p.name}
                                                    loading="lazy"
                                                    onError={(e) => { (e.target as HTMLImageElement).src = "/image.jpg"; }}
                                                />
                                                <div className="catalogue-item-info">
                                                    <span className="catalogue-item-name">{p.name}</span>
                                                    <span className="catalogue-item-sub">{p.id} · {p.category}</span>
                                                    <span className="catalogue-item-sub">
                                                        Sell: {formatPrice(effectivePrice(p))} RWF
                                                        {(p.sizes ?? []).length > 0 ? ` · Sizes: ${p.sizes!.join(", ")}` : ""}
                                                        {(p.colors ?? []).length > 0 ? ` · Colors: ${p.colors!.join(", ")}` : ""}
                                                    </span>
                                                </div>
                                            </div>
                                        </td>
                                        <td>{formatDate(p.createdAt)}</td>
                                        <td>
                                            <strong>{qty}</strong>{soldQty > 0 && <div className="catalogue-item-sub">sold {soldQty}</div>}
                                        </td>
                                        <td>{formatPrice(buying)} RWF</td>
                                        <td><strong>{formatPrice(totalBuying)} RWF</strong></td>
                                        <td>{formatPrice(totalSelling)} RWF</td>
                                        <td><strong style={{ color: profit < 0 ? "#b91c1c" : profit > 0 ? "var(--primary-orange)" : undefined }}>
                                            {formatPrice(profit)} RWF
                                        </strong></td>
                                        <td>
                                            {p.stock <= 0 ? <span className="short-payment-tag">Out of stock</span>
                                                : p.stock <= 5 ? <strong style={{ color: "#b45309" }}>{p.stock} low</strong>
                                                : <strong>{p.stock}</strong>}
                                        </td>
                                    </tr>
                                ))}
                                {rows.length === 0 && (
                                    <tr><td colSpan={8} style={{ textAlign: "center", padding: 24 }}>No products found.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </>
    );
}
