/* -------------------------------------------------------------
 * KA COLLECTION - REACT APPLICATION ENTRY POINT
 * ------------------------------------------------------------- */

import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "../style.css";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ToastProvider } from "./context/ToastContext.js";
import { AuthProvider } from "./context/AuthContext.js";
import { FavoritesProvider } from "./context/FavoritesContext.js";
import { CartProvider } from "./context/CartContext.js";
import { StorefrontPage } from "./pages/StorefrontPage.js";
import { ProductDetailsPage } from "./pages/ProductDetailsPage.js";
// Shopper bundle stays lean: admin + account load on demand (separate chunks).
const AccountPage = lazy(() =>
    import("./pages/AccountPage.js").then(m => ({ default: m.AccountPage })));
const AdminLayout = lazy(() => import("./pages/admin/AdminLayout.js"));
const DashboardPage = lazy(() => import("./pages/admin/DashboardPage.js"));
const ProductsPage = lazy(() => import("./pages/admin/ProductsPage.js"));
const StockPage = lazy(() => import("./pages/admin/StockPage.js"));
const OrdersPage = lazy(() => import("./pages/admin/OrdersPage.js"));
const ReportPage = lazy(() => import("./pages/admin/ReportPage.js"));
const UsersPage = lazy(() => import("./pages/admin/UsersPage.js"));
const SettingsPage = lazy(() => import("./pages/admin/SettingsPage.js"));
import { applyBranding } from "./storeSettings.js";

applyBranding();

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("FINA Treasures: missing #root element");

createRoot(rootElement).render(
    <StrictMode>
        <BrowserRouter>
            <ToastProvider>
                <AuthProvider>
                    <FavoritesProvider>
                    <CartProvider>
                    <Routes>
                        <Route path="/" element={<StorefrontPage />} />
                        <Route path="/products/:id" element={<ProductDetailsPage />} />
                        <Route path="/account" element={
                            <Suspense fallback={<div className="page-loading">Loading…</div>}>
                                <AccountPage />
                            </Suspense>
                        } />
                        <Route path="/admin" element={
                            <Suspense fallback={<div className="page-loading">Loading…</div>}>
                                <AdminLayout />
                            </Suspense>
                        }>
                            <Route index element={<DashboardPage />} />
                            <Route path="products" element={<ProductsPage />} />
                            <Route path="stock" element={<StockPage />} />
                            <Route path="orders" element={<OrdersPage />} />
                            <Route path="report" element={<ReportPage />} />
                            <Route path="users" element={<UsersPage />} />
                            <Route path="settings" element={<SettingsPage />} />
                        </Route>
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                    </CartProvider>
                    </FavoritesProvider>
                </AuthProvider>
            </ToastProvider>
        </BrowserRouter>
    </StrictMode>
);
