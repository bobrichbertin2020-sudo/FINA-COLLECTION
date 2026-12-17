/* -------------------------------------------------------------
 * KA COLLECTION - ADMIN REPORT PAGE
 * Completed-orders report with day / week / month / custom range
 * filter and Excel download (SheetJS).
 * ------------------------------------------------------------- */

import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchOrders } from "../../api.js";
import { useToast } from "../../context/ToastContext.js";
import { formatPrice } from "../../utils.js";
import type { Order } from "../../types.js";
import { calculateReportMetrics } from "./reportMetrics.js";
import * as XLSX from "xlsx";

type Preset = "today" | "week" | "days7" | "month" | "year" | "custom";

function isoDay(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function rangeFor(preset: Preset, customFrom: string, customTo: string): { from: string; to: string; label: string } {
    const today = new Date();
    const todayStr = isoDay(today);
    switch (preset) {
        case "today":
            return { from: todayStr, to: todayStr, label: "Today" };
        case "week": {
            const monday = new Date(today);
            const dow = (today.getDay() + 6) % 7;
            monday.setDate(today.getDate() - dow);
            return { from: isoDay(monday), to: todayStr, label: "This week" };
        }
        case "days7": {
            const start = new Date(today);
            start.setDate(today.getDate() - 6);
            return { from: isoDay(start), to: todayStr, label: "Last 7 days" };
        }
        case "year":
            return { from: `${today.getFullYear()}-01-01`, to: todayStr, label: `This year` };
        case "custom": {
            const from = customFrom || todayStr;
            const to = customTo || todayStr;
            return { from: from <= to ? from : to, to: from <= to ? to : from, label: `${from} → ${to}` };
        }
        case "month":
        default:
            return {
                from: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`,
                to: todayStr,
                label: "This month"
            };
    }
}

const PRESETS: { value: Preset; label: string }[] = [
    { value: "today", label: "Today" },
    { value: "week", label: "This week" },
    { value: "days7", label: "Last 7 days" },
    { value: "month", label: "This month" },
    { value: "year", label: "This year" },
    { value: "custom", label: "Custom" }
];

export default function ReportPage() {
    const { showToast } = useToast();
    const [orders, setOrders] = useState<Order[]>([]);
    const [preset, setPreset] = useState<Preset>("month");
    const [customFrom, setCustomFrom] = useState("");
    const [customTo, setCustomTo] = useState("");
    const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
    const [exporting, setExporting] = useState(false);
    const [refreshing, setRefreshing] = useState(true);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

    const refreshOrders = useCallback(async () => {
        setRefreshing(true);
        try {
            setOrders(await fetchOrders());
            setLastUpdated(new Date());
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not load report orders.", "error");
        } finally {
            setRefreshing(false);
        }
    }, [showToast]);

    useEffect(() => {
        void refreshOrders();
    }, [refreshOrders]);

    const range = useMemo(() => rangeFor(preset, customFrom, customTo), [preset, customFrom, customTo]);
    const stats = useMemo(
        () => calculateReportMetrics(orders, range.from, range.to),
        [orders, range.from, range.to]
    );
    const updatedAt = lastUpdated?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const refreshStatus = lastUpdated
        ? `Updated ${updatedAt}`
        : refreshing ? "Loading orders…" : "Not updated";

    function downloadExcel() {
        if (stats.completedOrders.length === 0) {
            showToast(`No Completed orders in this period to export.`, "error");
            return;
        }
        setExporting(true);
        try {
            const rows = stats.completedOrders.map(o => ({
                Order: o.id,
                Date: o.date,
                Buyer: o.buyerName,
                Phone: o.buyerPhone,
                Email: o.buyerEmail,
                Product: o.productName,
                Category: o.category,
                Size: o.size ?? "",
                Color: (o as { color?: string | null }).color ?? "",
                Qty: o.quantity,
                "Unit Price": o.unitPrice,
                "Amount Paid": o.amountPaid,
                "Buying Cost": o.costBasisKnown === true ? o.costPrice : "",
                "Buying Cost Recorded": o.costBasisKnown === true ? "Yes" : "No",
                Profit: o.costBasisKnown === true ? o.amountPaid - o.costPrice : "",
                Status: o.status,
                Address: o.address
            }));
            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.json_to_sheet(rows);
            ws["!cols"] = [{ wch: 18 }, { wch: 12 }, { wch: 20 }, { wch: 16 }, { wch: 26 }, { wch: 30 },
                { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 6 }, { wch: 12 }, { wch: 13 }, { wch: 18 },
                { wch: 14 }, { wch: 12 }, { wch: 11 }, { wch: 30 }];
            XLSX.utils.book_append_sheet(wb, ws, `Orders ${range.label}`);
            const summary = XLSX.utils.json_to_sheet([
                { Metric: "Period", Value: `${range.from} to ${range.to}` },
                { Metric: "Completed orders", Value: stats.completedOrders.length },
                { Metric: "Orders with recorded buying cost", Value: stats.completedOrdersWithCost.length },
                { Metric: "Total sales", Value: stats.periodSales },
                {
                    Metric: "Profit from recorded costs only",
                    Value: stats.completedOrdersWithCost.length > 0 ? stats.recordedCostProfit : "Unavailable"
                }
            ]);
            XLSX.utils.book_append_sheet(wb, summary, "Summary");
            XLSX.writeFile(wb, `FINA-report-${range.from}-to-${range.to}.xlsx`);
            showToast(`Exported ${stats.completedOrders.length} Completed orders.`, "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Excel export failed.", "error");
        } finally {
            setExporting(false);
        }
    }

    return (
        <>
            <div className="dashboard-header report-dashboard-header">
                <div>
                    <h2 className="dashboard-title">Sales Reports</h2>
                    <p className="dashboard-subtitle">Analyze revenue, fulfilment and category performance</p>
                </div>
                <div className="dashboard-actions report-dashboard-actions" style={{ flexWrap: "wrap", gap: 8 }}>
                    <div className="catalog-categories" style={{ marginBottom: 0 }}>
                        {PRESETS.map(p => (
                            <button
                                key={p.value}
                                type="button"
                                className={preset === p.value ? "catalog-tab active" : "catalog-tab"}
                                onClick={() => setPreset(p.value)}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                    {preset === "custom" && (
                        <>
                            <input
                                type="date"
                                className="form-control"
                                style={{ maxWidth: 160 }}
                                value={customFrom}
                                max={customTo || undefined}
                                onChange={e => setCustomFrom(e.target.value)}
                                aria-label="From date"
                            />
                            <input
                                type="date"
                                className="form-control"
                                style={{ maxWidth: 160 }}
                                value={customTo}
                                min={customFrom || undefined}
                                onChange={e => setCustomTo(e.target.value)}
                                aria-label="To date"
                            />
                        </>
                    )}
                    <button className="btn btn-primary" onClick={downloadExcel} disabled={exporting}>
                        {exporting ? "Exporting…" : `Download Excel (${stats.completedOrders.length})`}
                    </button>
                    <div className="report-refresh-control">
                        <button
                            type="button"
                            className="btn btn-outline report-refresh-button"
                            onClick={() => void refreshOrders()}
                            disabled={refreshing}
                        >
                            {refreshing ? "Refreshing…" : "Refresh"}
                        </button>
                        <span className="report-refresh-status" role="status">
                            {refreshStatus}
                        </span>
                    </div>
                </div>
            </div>

            <div className="metrics-grid">
                <div className="metric-card">
                    <div className="metric-info">
                        <span className="metric-label">Sales ({range.label})</span>
                        <h3 className="metric-valueRWF">{formatPrice(stats.periodSales)} RWF</h3>
                    </div>
                </div>
                <div className="metric-card">
                    <div className="metric-info">
                        <span className="metric-label">Profit ({range.label})</span>
                        <h3 className="metric-valueRWF">
                            {stats.completedOrdersWithCost.length > 0
                                ? `${formatPrice(stats.recordedCostProfit)} RWF`
                                : "Unavailable"}
                        </h3>
                        <small className="report-metric-note">
                            {stats.completedOrders.length === 0
                                ? "No completed orders in this period"
                                : `${stats.completedOrdersWithCost.length} of ${stats.completedOrders.length} completed orders have recorded buying costs`}
                        </small>
                    </div>
                </div>
                <div className="metric-card">
                    <div className="metric-info">
                        <span className="metric-label">Orders Logged ({range.label})</span>
                        <h3 className="metric-value">{stats.ordersInRange.length}</h3>
                    </div>
                </div>
                <div className="metric-card">
                    <div className="metric-info">
                        <span className="metric-label">Paid-in-full rate ({range.label})</span>
                        <h3 className="metric-value">{stats.paidInFullRate}%</h3>
                    </div>
                </div>
            </div>

            <div className="admin-page">
                <div className="products-catalog-wrap report-orders-panel">
                    <div className="panel-header">
                        <h3 className="panel-title">Report — {range.label} ({range.from} to {range.to})</h3>
                        <span className="panel-badge highlight">
                            {stats.completedOrders.length} completed orders · {formatPrice(stats.periodSales)} RWF
                        </span>
                    </div>
                    <div className="table-container">
                        <table className="data-table">
                            <thead><tr>
                                <th>Order</th><th>Date</th><th>Buyer</th><th>Product</th>
                                <th>Size/Color</th><th>Qty</th><th>Paid</th><th>Profit</th>
                            </tr></thead>
                            <tbody>
                                {stats.completedOrders.map(o => (
                                    <tr key={o.id}>
                                        <td><strong>{o.id}</strong><div className="catalogue-item-sub">{o.category}</div></td>
                                        <td>{o.date}</td>
                                        <td><strong>{o.buyerName}</strong><div className="catalogue-item-sub">{o.buyerPhone} · {o.buyerEmail}</div></td>
                                        <td>{o.productName}</td>
                                        <td>{[o.size, (o as { color?: string | null }).color].filter(Boolean).join(" · ") || "—"}</td>
                                        <td>{o.quantity}</td>
                                        <td><strong>{formatPrice(o.amountPaid)} RWF</strong></td>
                                        <td>
                                            {o.costBasisKnown === true
                                                ? `${formatPrice(o.amountPaid - o.costPrice)} RWF`
                                                : "Unavailable"}
                                        </td>
                                    </tr>
                                ))}
                                {stats.completedOrders.length === 0 && (
                                    <tr><td colSpan={8} style={{ textAlign: "center", padding: 24 }}>
                                        No Completed orders in this period yet.
                                    </td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    <section
                        className="report-order-cards"
                        aria-label="Completed order list"
                        tabIndex={0}
                    >
                        {stats.completedOrders.map(o => {
                            const sizeAndColor = [o.size, (o as { color?: string | null }).color]
                                .filter(Boolean)
                                .join(" · ") || "—";
                            const detailsId = `report-order-details-${encodeURIComponent(o.id)}`;
                            const isExpanded = expandedOrderId === o.id;
                            return (
                                <article className={isExpanded ? "report-order-card is-expanded" : "report-order-card"} key={o.id}>
                                    <button
                                        type="button"
                                        className="report-order-card-toggle"
                                        aria-expanded={isExpanded}
                                        aria-controls={detailsId}
                                        onClick={() => setExpandedOrderId(current => current === o.id ? null : o.id)}
                                    >
                                        <span className="report-order-card-heading">
                                            <span>
                                            <span className="report-order-card-label">Order</span>
                                            <strong>{o.id}</strong>
                                            </span>
                                            <span>
                                            <span className="report-order-card-label">Date</span>
                                            <time dateTime={o.date}>{o.date}</time>
                                            </span>
                                        </span>
                                        <span className="report-order-card-product">
                                            <span className="report-order-card-product-name">{o.productName}</span>
                                            <span className="report-order-card-category">{o.category}</span>
                                        </span>
                                        <span className="report-order-card-summary">
                                            <span className="report-order-card-summary-item">
                                                <span className="report-order-card-label">Buyer</span>
                                                <strong>{o.buyerName}</strong>
                                            </span>
                                            <span className="report-order-card-summary-item report-order-card-paid">
                                                <span className="report-order-card-label">Paid</span>
                                                <strong>{formatPrice(o.amountPaid)} RWF</strong>
                                            </span>
                                            <span className="report-order-card-action">
                                                {isExpanded ? "Hide details" : "View details"}
                                                <span className="report-order-card-indicator" aria-hidden="true" />
                                            </span>
                                        </span>
                                    </button>
                                    <div id={detailsId} className="report-order-card-expanded" hidden={!isExpanded}>
                                        <dl className="report-order-card-details">
                                            <div className="report-order-card-detail report-order-card-detail-wide">
                                                <dt>Phone</dt>
                                                <dd>{o.buyerPhone || "—"}</dd>
                                            </div>
                                            <div className="report-order-card-detail report-order-card-detail-wide">
                                                <dt>Email</dt>
                                                <dd>{o.buyerEmail || "—"}</dd>
                                            </div>
                                            <div className="report-order-card-detail">
                                                <dt>Size / color</dt>
                                                <dd>{sizeAndColor}</dd>
                                            </div>
                                            <div className="report-order-card-detail">
                                                <dt>Quantity</dt>
                                                <dd>{o.quantity}</dd>
                                            </div>
                                            <div className="report-order-card-detail report-order-card-detail-wide">
                                                <dt>Profit</dt>
                                                <dd>
                                                    {o.costBasisKnown === true
                                                        ? `${formatPrice(o.amountPaid - o.costPrice)} RWF`
                                                        : "Unavailable"}
                                                </dd>
                                            </div>
                                        </dl>
                                    </div>
                                </article>
                            );
                        })}
                        {stats.completedOrders.length === 0 && (
                            <p className="report-order-cards-empty">
                                No Completed orders in this period yet.
                            </p>
                        )}
                    </section>
                </div>
            </div>

            <div className="dashboard-columns">
                <div className="orders-history-wrap">
                    <div className="panel-header">
                        <h3 className="panel-title">Sales by Category ({range.label})</h3>
                        <span className="panel-badge highlight">{refreshStatus}</span>
                    </div>
                    <div className="report-bars">
                        {stats.categories.map(([cat, revenue]) => (
                            <div key={cat} className="report-bar-row">
                                <div className="report-bar-head">
                                    <span className="badge-item-cat">{cat}</span>
                                    <strong>{formatPrice(revenue)} RWF</strong>
                                </div>
                                <div className="report-bar-track">
                                    <div
                                        className="report-bar-fill"
                                        style={{ width: `${stats.maxCategoryRevenue > 0 ? Math.round((revenue / stats.maxCategoryRevenue) * 100) : 0}%` }}
                                    />
                                </div>
                            </div>
                        ))}
                        {stats.categories.length === 0 && (
                            <p style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>No sales data available yet.</p>
                        )}
                    </div>
                </div>

                <div className="products-catalog-wrap">
                    <div className="panel-header">
                        <h3 className="panel-title">Fulfilment Summary ({range.label})</h3>
                        <span className="panel-badge highlight">Order Status Breakdown</span>
                    </div>
                    <ul className="report-summary-list">
                        <li><span>Completed Orders</span><strong className="status-check-pill status-completed">{stats.statusCounts.Completed}</strong></li>
                        <li><span>Pending Orders</span><strong className="status-check-pill status-pending">{stats.statusCounts.Pending}</strong></li>
                        <li><span>Terminated Orders</span><strong className="status-check-pill status-terminated">{stats.statusCounts.Terminated}</strong></li>
                    </ul>
                </div>
            </div>
        </>
    );
}
