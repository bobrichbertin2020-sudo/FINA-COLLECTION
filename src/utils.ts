/* -------------------------------------------------------------
 * KA COLLECTION - SHARED UTILITIES
 * ------------------------------------------------------------- */

import type { Order } from "./types.js";

export function formatPrice(value: number): string {
    return new Intl.NumberFormat("en-US").format(Math.round(value));
}

export function validateEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Rwanda-only phone: +250XXXXXXXXX or local 0XXXXXXXXX (9 digits). Spaces/dashes tolerated. */
export function normalizeRwPhone(raw: string): string {
    const digits = raw.trim().replace(/[\s\-()]/g, "");
    return digits.startsWith("0") ? `+250${digits.slice(1)}` : digits;
}

export function validateRwPhone(raw: string): boolean {
    return /^(?:\+250|0)\d{9}$/.test(raw.trim().replace(/[\s\-()]/g, ""));
}

export function buildWhatsAppOrderUrl(phoneNumber: string, orders: Order[]): string {
    if (!validateRwPhone(phoneNumber)) {
        throw new Error("The shop WhatsApp number is not configured correctly.");
    }
    if (orders.length === 0) {
        throw new Error("There are no saved order details to send.");
    }

    const first = orders[0];
    const itemLines = orders.map(order => {
        const options = [order.size ? `Size ${order.size}` : "", order.color ? `Color ${order.color}` : ""]
            .filter(Boolean)
            .join(", ");
        return `- ${order.productName}${options ? ` (${options})` : ""} x${order.quantity}: ${formatPrice(order.amountPaid)} RWF`;
    });
    const total = orders.reduce((sum, order) => sum + order.amountPaid, 0);
    const details = [
        "Hello, I placed this order on the FINA Collection website.",
        `Order reference${orders.length === 1 ? "" : "s"}: ${orders.map(order => order.id).join(", ")}`,
        `Customer: ${first.buyerName}`,
        `Phone: ${first.buyerPhone}`,
        `Delivery: ${first.address}`,
        "Items:",
        ...itemLines,
        `Total: ${formatPrice(total)} RWF`
    ].join("\n");

    const message = details.length <= 1800
        ? details
        : [
            "Hello, I placed an order on the FINA Collection website.",
            `Order reference${orders.length === 1 ? "" : "s"}: ${orders.map(order => order.id).join(", ")}`,
            `Customer: ${first.buyerName.slice(0, 100)}`,
            `Phone: ${first.buyerPhone}`,
            `Delivery: ${first.address.slice(0, 250)}`,
            `Items: ${orders.length} line(s); see the order references in the admin order list.`,
            `Total: ${formatPrice(total)} RWF`
        ].join("\n");
    const digits = normalizeRwPhone(phoneNumber).replace(/^\+/, "");
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** Products running low: out of stock (0) or nearly out (1-5). */
export function lowStockProducts<T extends { stock?: number | null }>(items: T[]): T[] {
    return items.filter(p => (p.stock ?? 0) <= 5);
}

const THEME_KEY = "ka_theme_v3";

export function getSavedTheme(): "light" | "dark" {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
}

export function applyTheme(theme: "light" | "dark"): void {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
}
