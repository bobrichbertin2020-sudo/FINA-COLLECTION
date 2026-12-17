import { isPaidInFull, type Order, type OrderStatus } from "../../types.js";

export function calculateReportMetrics(orders: Order[], from: string, to: string) {
    const ordersInRange = orders.filter(
        order => typeof order.date === "string" && order.date >= from && order.date <= to
    );
    const completedOrders = ordersInRange.filter(order => order.status === "Completed");
    const completedOrdersWithCost = completedOrders.filter(order => order.costBasisKnown === true);
    const statusCounts: Record<OrderStatus, number> = {
        Completed: 0,
        Pending: 0,
        Terminated: 0
    };

    ordersInRange.forEach(order => {
        statusCounts[order.status] += 1;
    });

    const categoryRevenue = new Map<string, number>();
    completedOrders.forEach(order => {
        categoryRevenue.set(
            order.category,
            (categoryRevenue.get(order.category) ?? 0) + order.amountPaid
        );
    });
    const categories = [...categoryRevenue.entries()].sort((a, b) => b[1] - a[1]);

    return {
        ordersInRange,
        completedOrders,
        completedOrdersWithCost,
        statusCounts,
        paidInFullRate: ordersInRange.length > 0
            ? Math.round((ordersInRange.filter(isPaidInFull).length / ordersInRange.length) * 100)
            : 0,
        periodSales: completedOrders.reduce((sum, order) => sum + order.amountPaid, 0),
        recordedCostProfit: completedOrdersWithCost.reduce(
            (sum, order) => sum + (order.amountPaid - order.costPrice),
            0
        ),
        categories,
        maxCategoryRevenue: categories.length > 0 ? categories[0][1] : 0
    };
}
