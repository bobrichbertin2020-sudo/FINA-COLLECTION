import { describe, expect, it } from "vitest";
import type { Order } from "../../types.js";
import { calculateReportMetrics } from "./reportMetrics.js";

function makeOrder(overrides: Partial<Order>): Order {
    return {
        id: "order-1",
        userId: 1,
        productId: "product-1",
        productName: "Test product",
        category: "bags",
        address: "Kigali",
        amountPaid: 180,
        costPrice: 100,
        costBasisKnown: true,
        status: "Completed",
        date: "2026-12-10",
        buyerName: "Test buyer",
        buyerPhone: "+250700000000",
        buyerEmail: "buyer@example.com",
        quantity: 2,
        size: null,
        color: null,
        unitPrice: 90,
        ...overrides
    };
}

describe("calculateReportMetrics", () => {
    it("filters by date, counts all statuses, and calculates sales and verified profit", () => {
        const orders = [
            makeOrder({ id: "complete", costBasisKnown: true }),
            makeOrder({
                id: "legacy-complete",
                category: "women",
                amountPaid: 300,
                costPrice: 250,
                costBasisKnown: false
            }),
            makeOrder({
                id: "pending",
                status: "Pending",
                amountPaid: 40,
                unitPrice: 50,
                quantity: 1
            }),
            makeOrder({
                id: "terminated",
                status: "Terminated",
                amountPaid: 30,
                unitPrice: 30,
                quantity: 1
            }),
            makeOrder({ id: "outside-range", date: "2026-11-30" })
        ];

        const metrics = calculateReportMetrics(orders, "2026-12-01", "2026-12-31");

        expect(metrics.ordersInRange).toHaveLength(4);
        expect(metrics.completedOrders).toHaveLength(2);
        expect(metrics.completedOrdersWithCost).toHaveLength(1);
        expect(metrics.statusCounts).toEqual({ Completed: 2, Pending: 1, Terminated: 1 });
        expect(metrics.periodSales).toBe(480);
        expect(metrics.recordedCostProfit).toBe(80);
        expect(metrics.paidInFullRate).toBe(75);
        expect(metrics.categories).toEqual([["women", 300], ["bags", 180]]);
    });

    it("does not claim profit when no completed order has a recorded buying cost", () => {
        const metrics = calculateReportMetrics([
            makeOrder({ costBasisKnown: false, costPrice: 0 })
        ], "2026-12-01", "2026-12-31");

        expect(metrics.completedOrdersWithCost).toHaveLength(0);
        expect(metrics.recordedCostProfit).toBe(0);
    });
});
