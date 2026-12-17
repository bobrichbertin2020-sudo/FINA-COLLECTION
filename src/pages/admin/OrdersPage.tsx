/* -------------------------------------------------------------
 * KA COLLECTION - ADMIN ORDERS PAGE (status updates via PATCH)
 * ------------------------------------------------------------- */

import { useEffect, useState } from "react";
import { deleteOrder, fetchOrders, updateOrderStatus } from "../../api.js";
import { useToast } from "../../context/ToastContext.js";
import { formatPrice } from "../../utils.js";
import { ORDER_STATUSES, isPaidInFull, type Order, type OrderStatus } from "../../types.js";

export default function OrdersPage() {
    const { showToast } = useToast();
    const [orders, setOrders] = useState<Order[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
    const hasExpandedOrder = orders.some(order => order.id === expandedOrderId);

    useEffect(() => {
        fetchOrders()
            .then(setOrders)
            .catch(err => showToast(err.message, "error"))
            .finally(() => setLoaded(true));
    }, [showToast]);

    async function handleStatusChange(order: Order, status: OrderStatus) {
        try {
            await updateOrderStatus(order.id, status);
            setOrders(prev => prev.map(o => (o.id === order.id ? { ...o, status } : o)));
            showToast(`Order for ${order.buyerName} marked as ${status}.`, "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Status update failed.", "error");
        }
    }

    /** Only finished orders (Completed/Terminated) can be deleted — pending ones must be resolved first. */
    async function handleDelete(order: Order) {
        if (order.status !== "Completed" && order.status !== "Terminated") {
            showToast("Only Completed or Terminated orders can be deleted.", "error");
            return;
        }
        if (!window.confirm(`Permanently delete the ${order.status.toLowerCase()} order for "${order.buyerName}" (${order.productName})?`)) return;
        try {
            await deleteOrder(order.id);
            setOrders(prev => prev.filter(o => o.id !== order.id));
            showToast("Order deleted.", "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Delete failed.", "error");
        }
    }

    return (
        <>
            <div className="dashboard-header">
                <div>
                    <h2 className="dashboard-title">Orders Management</h2>
                    <p className="dashboard-subtitle">Review buyer purchases and update order statuses</p>
                </div>
            </div>

            <div className="admin-page">
                <div className="orders-history-wrap">
                    <div className="panel-header">
                        <h3 className="panel-title">Buyer Contact &amp; Purchase Log</h3>
                        <span className="panel-badge highlight">{orders.length} orders in database</span>
                    </div>
                    <section
                        className={hasExpandedOrder ? "admin-mobile-order-list is-expanded" : "admin-mobile-order-list"}
                        aria-label="Buyer orders"
                        tabIndex={0}
                    >
                        {orders.map(o => {
                            const paidEnough = isPaidInFull(o);
                            const qty = o.quantity > 0 ? o.quantity : 1;
                            const isExpanded = expandedOrderId === o.id;
                            const detailsId = `order-details-${encodeURIComponent(o.id)}`;
                            return (
                                <article
                                    className={isExpanded ? "admin-mobile-order-card is-expanded" : "admin-mobile-order-card"}
                                    key={`mobile-${o.id}`}
                                >
                                    <button
                                        type="button"
                                        className="admin-mobile-order-toggle"
                                        aria-expanded={isExpanded}
                                        aria-controls={detailsId}
                                        onClick={() => setExpandedOrderId(current => current === o.id ? null : o.id)}
                                    >
                                        <span className="admin-mobile-order-heading">
                                            <strong>{o.buyerName}</strong>
                                            <span>{o.productName}</span>
                                            <small>{o.category}</small>
                                        </span>
                                        <span className="admin-mobile-order-summary">
                                            <span>
                                                <span className="admin-mobile-order-label">Paid</span>
                                                <strong>{formatPrice(o.amountPaid)} RWF</strong>
                                            </span>
                                            <span className="admin-mobile-order-summary-status">
                                                <span className="admin-mobile-order-label">Status</span>
                                                <strong className={`status-check-pill status-${o.status.toLowerCase()}`}>{o.status}</strong>
                                            </span>
                                        </span>
                                        <span className="admin-mobile-order-action">
                                            {isExpanded ? "Hide details" : "View all details"}
                                            <span className="admin-mobile-order-indicator" aria-hidden="true" />
                                        </span>
                                    </button>
                                    <div id={detailsId} className="admin-mobile-order-expanded" hidden={!isExpanded}>
                                        <dl className="admin-mobile-order-details">
                                            <div>
                                                <dt>Phone</dt>
                                                <dd>{o.buyerPhone || "—"}</dd>
                                            </div>
                                            <div>
                                                <dt>Email</dt>
                                                <dd>{o.buyerEmail || "—"}</dd>
                                            </div>
                                            <div className="admin-mobile-order-detail-wide">
                                                <dt>Address</dt>
                                                <dd>{o.address || "—"}</dd>
                                            </div>
                                            <div className="admin-mobile-order-detail-wide">
                                                <dt>Product</dt>
                                                <dd>{o.category} · {o.productName}</dd>
                                            </div>
                                            <div>
                                                <dt>Quantity</dt>
                                                <dd>{qty}</dd>
                                            </div>
                                            <div>
                                                <dt>Size</dt>
                                                <dd>{o.size || "—"}</dd>
                                            </div>
                                            <div>
                                                <dt>Buying cost</dt>
                                                <dd>{o.costBasisKnown === true ? `${formatPrice(o.costPrice)} RWF` : "Not recorded"}</dd>
                                            </div>
                                            <div>
                                                <dt>Amount paid</dt>
                                                <dd>{formatPrice(o.amountPaid)} RWF</dd>
                                            </div>
                                            <div className="admin-mobile-order-detail-wide">
                                                <dt>Payment</dt>
                                                <dd>
                                                    {paidEnough
                                                        ? <span className="gold-star-indicator" aria-label="Full payment completed">&#9733; <span className="gold-star-text">Gold Star</span></span>
                                                        : <span className="short-payment-tag">Short Payment</span>}
                                                </dd>
                                            </div>
                                        </dl>
                                        <div className="admin-mobile-order-controls">
                                            <label htmlFor={`mobile-order-status-${encodeURIComponent(o.id)}`}>Update status</label>
                                            <select
                                                id={`mobile-order-status-${encodeURIComponent(o.id)}`}
                                                className="order-status-select"
                                                aria-label={`Update status for order ${o.id}`}
                                                value={o.status}
                                                onChange={e => handleStatusChange(o, e.target.value as OrderStatus)}
                                            >
                                                {ORDER_STATUSES.map(s => (
                                                    <option key={s} value={s}>{s}</option>
                                                ))}
                                            </select>
                                            {(o.status === "Completed" || o.status === "Terminated")
                                                ? <button type="button" className="btn-mini btn-mini-delete" onClick={() => handleDelete(o)}>Delete</button>
                                                : <span className="admin-mobile-order-locked" aria-label="Finish the order before deleting">Locked</span>}
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                        {loaded && orders.length === 0 && (
                            <p className="admin-mobile-order-empty">No history logs recorded.</p>
                        )}
                    </section>
                    <div className="table-container orders-table-container">
                        <table className="data-table" id="transactions-table">
                            <thead>
                                <tr>
                                    <th>Buyer Name &amp; Details</th>
                                    <th>Product Category &amp; Name</th>
                                    <th>Amount Paid</th>
                                    <th>Payment &amp; Order Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {orders.map(o => {
                                    const paidEnough = isPaidInFull(o);
                                    const qty = o.quantity > 0 ? o.quantity : 1;
                                    return (
                                        <tr key={o.id}>
                                            <td>
                                                <div className="buyer-desc">
                                                    <span className="buyer-name">{o.buyerName}</span>
                                                    <span className="buyer-contact-line">{o.buyerPhone} | {o.buyerEmail}</span>
                                                    <span className="buyer-contact-line buyer-address">{o.address}</span>
                                                </div>
                                            </td>
                                            <td>
                                                <div>
                                                    <span className="badge-item-cat">{o.category}</span>
                                                    <strong>{o.productName}</strong>
                                                    <div className="catalogue-item-sub">
                                                        Qty ×{qty}{o.size ? ` · Size ${o.size}` : ""}
                                                    </div>
                                                    <div className="catalogue-item-sub">
                                                        Buying cost: {o.costBasisKnown === true ? `${formatPrice(o.costPrice)} RWF` : "Not recorded"}
                                                    </div>
                                                </div>
                                            </td>
                                            <td><strong>{formatPrice(o.amountPaid)} RWF</strong></td>
                                            <td>
                                                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                                    <div>
                                                        {paidEnough
                                                            ? <span className="gold-star-indicator" aria-label="Full payment completed">&#9733; <span className="gold-star-text">Gold Star</span></span>
                                                            : <span className="short-payment-tag">Short Payment</span>}
                                                    </div>
                                                    <div><span className={`status-check-pill status-${o.status.toLowerCase()}`}>{o.status}</span></div>
                                                    <select
                                                        className="order-status-select"
                                                        aria-label={`Update status for order ${o.id}`}
                                                        value={o.status}
                                                        onChange={e => handleStatusChange(o, e.target.value as OrderStatus)}
                                                    >
                                                        {ORDER_STATUSES.map(s => (
                                                            <option key={s} value={s}>{s}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            </td>
                                            <td>
                                                {(o.status === "Completed" || o.status === "Terminated")
                                                    ? <button type="button" className="btn-mini btn-mini-delete" onClick={() => handleDelete(o)}>Delete</button>
                                                    : <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }} aria-label="Finish the order before deleting">Locked</span>}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {loaded && orders.length === 0 && (
                                    <tr>
                                        <td colSpan={5} style={{ textAlign: "center", padding: "24px", color: "var(--text-muted)" }}>
                                            No history logs recorded.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </>
    );
}
