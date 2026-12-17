/* -------------------------------------------------------------
 * KA COLLECTION - ADMIN DASHBOARD PAGE
 * ------------------------------------------------------------- */

import { useEffect, useState } from "react";
import { fetchOrders, fetchProducts } from "../../api.js";
import { useToast } from "../../context/ToastContext.js";
import { formatPrice } from "../../utils.js";
import type { Order, Product } from "../../types.js";

export default function DashboardPage() {
    const { showToast } = useToast();
    const [orders, setOrders] = useState<Order[]>([]);
    const [products, setProducts] = useState<Product[]>([]);

    useEffect(() => {
        fetchOrders().then(setOrders).catch(err => showToast(err.message, "error"));
        fetchProducts()
            .then(items => {
                setProducts(items);
                const critical = items.filter(p => (p.stock ?? 0) <= 5);
                if (critical.length > 0) {
                    const names = critical.slice(0, 3).map(p => `${p.name} (${p.stock})`).join(", ");
                    const more = critical.length > 3 ? ` and ${critical.length - 3} more` : "";
                    showToast(`Stock alert: ${names}${more} will soon be out of stock.`, "error");
                }
            })
            .catch(err => showToast(err.message, "error"));
    }, [showToast]);

    const revenue = orders.reduce((sum, o) => sum + o.amountPaid, 0);
    const completed = orders.filter(o => o.status === "Completed").length;
    const pending = orders.filter(o => o.status === "Pending").length;
    const lowCount = products.filter(p => (p.stock ?? 0) <= 5).length;

    return (
        <>
            <div className="dashboard-header">
                <div>
                    <h2 className="dashboard-title">Dashboard Overview</h2>
                    <p className="dashboard-subtitle">Monitor store performance across Rwanda at a glance.</p>
                </div>
            </div>

            <div className="metrics-grid">
                <div className="metric-card">
                    <div className="metric-icon metric-icon-revenue" aria-hidden="true">
                        <svg viewBox="0 0 24 24"><path d="M12 2v20M17 5.5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
                    </div>
                    <div className="metric-info">
                        <span className="metric-label">Total Revenue</span>
                        <h3 className="metric-valueRWF">{formatPrice(revenue)} RWF</h3>
                    </div>
                </div>
                <div className="metric-card">
                    <div className="metric-icon metric-icon-orders" aria-hidden="true">
                        <svg viewBox="0 0 24 24"><path d="M6 2h12l3 4v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6l3-4zM3 6h18M9 10a3 3 0 0 0 6 0" /></svg>
                    </div>
                    <div className="metric-info">
                        <span className="metric-label">Orders Completed</span>
                        <h3 className="metric-value">{completed}</h3>
                    </div>
                </div>
                <div className="metric-card">
                    <div className="metric-icon metric-icon-products" aria-hidden="true">
                        <svg viewBox="0 0 24 24"><path d="M21 16V8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8" /></svg>
                    </div>
                    <div className="metric-info">
                        <span className="metric-label">Products Active</span>
                        <h3 className="metric-value">{products.length}</h3>
                    </div>
                </div>
                <div className="metric-card">
                    <div className="metric-icon metric-icon-pending" aria-hidden="true">
                        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                    </div>
                    <div className="metric-info">
                        <span className="metric-label">Pending Orders</span>
                        <h3 className="metric-value">{pending}</h3>
                    </div>
                </div>
            </div>

            {lowCount > 0 && (
                <div className="low-stock-banner" role="alert">
                    <strong>⚠ Stock alert:</strong> {lowCount} product{lowCount > 1 ? "s" : ""} at
                    5 units or fewer — restock soon from the Stock panel.
                </div>
            )}

            <div className="orders-history-wrap dashboard-recent-orders-wrap">
                <div className="panel-header">
                    <h3 className="panel-title">Recent Order Activity</h3>
                    <span className="panel-badge highlight">Latest 5 Orders</span>
                </div>
                <div
                    className="table-container dashboard-recent-orders-list"
                    role="region"
                    aria-label="Recent order list"
                    tabIndex={0}
                >
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Buyer</th>
                                <th>Product</th>
                                <th>Paid</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {orders.slice(0, 5).map(o => (
                                <tr key={o.id}>
                                    <td>
                                        <div className="buyer-desc">
                                            <span className="buyer-name">{o.buyerName}</span>
                                            <span className="buyer-contact-line">{o.buyerPhone}</span>
                                        </div>
                                    </td>
                                    <td><strong>{o.productName}</strong></td>
                                    <td><strong>{formatPrice(o.amountPaid)} RWF</strong></td>
                                    <td><span className={`status-check-pill status-${o.status.toLowerCase()}`}>{o.status}</span></td>
                                </tr>
                            ))}
                            {orders.length === 0 && (
                                <tr>
                                    <td colSpan={4} style={{ textAlign: "center", padding: "24px", color: "var(--text-muted)" }}>
                                        No orders recorded yet.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    );
}
