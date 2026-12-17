// Regression tests for: existing shared utility behavior
import { describe, expect, it } from "vitest";
import { buildWhatsAppOrderUrl, formatPrice, lowStockProducts, normalizeRwPhone, validateEmail, validateRwPhone } from "./utils";

describe("shared utilities", () => {
    it("formats prices as whole US-style numbers", () => {
        expect(formatPrice(1234.6)).toBe("1,235");
    });

    it("validates email addresses", () => {
        expect(validateEmail("customer@example.com")).toBe(true);
        expect(validateEmail("not-an-email")).toBe(false);
    });

    it("normalizes Rwanda phone numbers", () => {
        expect(normalizeRwPhone("0788 123 456")).toBe("+250788123456");
        expect(validateRwPhone("+250788123456")).toBe(true);
        expect(validateRwPhone("0788123456")).toBe(true);
    });

    it("builds a WhatsApp order link with server-returned order details", () => {
        const link = buildWhatsAppOrderUrl("+250790240654", [{
            id: "order-abc123",
            userId: 7,
            productId: "prod-1",
            productName: "Leather Boots",
            category: "footwear",
            address: "Kigali",
            amountPaid: 55000,
            costPrice: 30000,
            costBasisKnown: true,
            status: "Pending",
            date: "2026-12-17",
            buyerName: "Aline",
            buyerPhone: "+250788123456",
            buyerEmail: "aline@example.com",
            quantity: 2,
            size: "39",
            color: "Brown",
            unitPrice: 27500
        }]);

        const url = new URL(link);
        expect(url.origin + url.pathname).toBe("https://wa.me/250790240654");
        expect(url.searchParams.get("text")).toContain("order-abc123");
        expect(url.searchParams.get("text")).toContain("Leather Boots (Size 39, Color Brown) x2: 55,000 RWF");
    });

    it("keeps oversized cart messages compact while retaining all order references", () => {
        const orders = Array.from({ length: 10 }, (_, index) => ({
            id: `order-${index}`,
            userId: 7,
            productId: `prod-${index}`,
            productName: "A".repeat(300),
            category: "footwear",
            address: "Kigali",
            amountPaid: 1000,
            costPrice: 500,
            costBasisKnown: true,
            status: "Pending" as const,
            date: "2026-12-17",
            buyerName: "Aline",
            buyerPhone: "+250788123456",
            buyerEmail: "aline@example.com",
            quantity: 1,
            unitPrice: 1000
        }));

        const message = new URL(buildWhatsAppOrderUrl("+250790240654", orders)).searchParams.get("text") ?? "";
        expect(message).toContain("order-9");
        expect(message).toContain("10 line(s)");
        expect(message.length).toBeLessThanOrEqual(1800);
    });

    it("finds out-of-stock and low-stock products", () => {
        expect(lowStockProducts([{ stock: 0 }, { stock: 3 }, { stock: 8 }])).toEqual([
            { stock: 0 },
            { stock: 3 }
        ]);
    });
});
