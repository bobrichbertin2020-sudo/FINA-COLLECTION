/* -------------------------------------------------------------
 * KA COLLECTION - API CLIENT (talks to the Spring Boot + PostgreSQL backend)
 * - Products are user-added via admin panel and persisted in DB.
 * - Prices are authoritative on the server; checkout sends productId only.
 * ------------------------------------------------------------- */

import type { Order, OrderStatus, Product } from "./types.js";

type RawProduct = Omit<Product, "stock" | "discountPrice" | "sizes" | "colors" | "buyingPrice" | "images" | "createdAt"> & {
    stock?: number;
    stockQuantity?: number;
    discountPrice?: number | null;
    discount_price?: number | null;
    buyingPrice?: number | null;
    buying_price?: number | null;
    sizes?: string[] | string | null;
    colors?: string[] | string | null;
    images?: string[] | null;
    createdAt?: string | null;
    created_at?: string | null;
};

function toFiniteNumber(value: unknown): number | null {
    const n = typeof value === "string" && value.trim() === "" ? NaN : Number(value);
    return Number.isFinite(n) ? n : null;
}

function normalizeSizes(value: unknown): string[] {
    const list: string[] = Array.isArray(value)
        ? value.map(v => String(v ?? "").trim())
        : typeof value === "string"
            ? value.split(",").map(s => s.trim())
            : [];
    return [...new Set(list.filter(s => s.length > 0 && s.length <= 16))].slice(0, 20);
}

function normalizeColors(value: unknown): string[] {
    const list: string[] = Array.isArray(value)
        ? value.map(v => String(v ?? "").trim())
        : typeof value === "string"
            ? value.split(",").map(s => s.trim())
            : [];
    return [...new Set(list.filter(s => s.length > 0 && s.length <= 32))].slice(0, 20);
}

function normalizeProduct(raw: RawProduct): Product {
    const stock = typeof raw.stock === "number"
        ? raw.stock
        : typeof raw.stockQuantity === "number" ? raw.stockQuantity : 0;
    const discountRaw = raw.discountPrice ?? raw.discount_price ?? null;
    const discount = toFiniteNumber(discountRaw);
    const price = toFiniteNumber((raw as { price?: unknown }).price) ?? 0;
    const buyingRaw = (raw as { buyingPrice?: unknown }).buyingPrice
        ?? (raw as { buying_price?: unknown }).buying_price ?? null;
    const buying = toFiniteNumber(buyingRaw) ?? 0;
    const validDiscount = discount !== null && discount >= 0 && discount < price ? discount : null;
    return {
        ...raw,
        price,
        discountPrice: validDiscount,
        buyingPrice: Number.isFinite(buying) ? Math.max(0, buying) : 0,
        stock: Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : 0,
        sizes: normalizeSizes((raw as { sizes?: unknown }).sizes),
        colors: normalizeColors((raw as { colors?: unknown }).colors),
        images: Array.isArray(raw.images)
            ? [...new Set(raw.images.filter(i => typeof i === "string").map(i => i.trim()).filter(Boolean))].slice(0, 5)
            : [],
        createdAt: (raw.createdAt ?? (raw as { created_at?: string | null }).created_at ?? null) as string | null
    };
}

/** Plain-language fallback when the server gives no usable message. Never leaks tech detail. */
function friendlyStatus(status: number): string {
    if (status === 401) return "Please sign in again to continue.";
    if (status === 403) return "You don't have permission to do that.";
    if (status === 404) return "That item was not found. It may have been removed.";
    if (status === 409) return "That conflicts with existing records. Please review and try again.";
    if (status === 422) return "Some details look invalid. Please review and try again.";
    if (status === 429) return "Too many tries. Please wait a little while, then try again.";
    if (status >= 500) return "Something went wrong on our side. Please try again in a moment.";
    return "Something went wrong. Please try again.";
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
    // Production: VITE_API_URL is the backend origin; local dev/VPS: empty
    // so calls go same-origin (/api proxy or nginx).
    const base = ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL ?? "")
        .trim().replace(/\/$/, "");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const token = getAuthToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
    let res: Response;
    try {
        res = await fetch(base + url, {
            ...options,
            headers: { ...headers, ...((options.headers as Record<string, string>) ?? {}) }
        });
    } catch {
        throw new Error("Could not reach the shop. Check your internet connection and try again.");
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
        // Prefer the server's own message (already user-friendly); otherwise translate.
        const message = (data as { error?: string; message?: string } | null)?.error
            ?? (data as { message?: string } | null)?.message
            ?? friendlyStatus(res.status);
        throw new Error(message);
    }
    return data as T;
}

const TOKEN_KEY = "ka_auth_token";

export function getAuthToken(): string | null {
    try {
        return localStorage.getItem(TOKEN_KEY);
    } catch {
        return null;
    }
}

export function setAuthToken(token: string): void {
    try {
        if (token) localStorage.setItem(TOKEN_KEY, token);
    } catch {
        /* storage unavailable */
    }
}

export function clearAuthToken(): void {
    try {
        localStorage.removeItem(TOKEN_KEY);
    } catch {
        /* ignore */
    }
}

/* ============ PRODUCTS (persisted in PostgreSQL, user-added) ============ */

export interface PageResponse<T> {
    content: T[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
}

function unwrapPage<T>(raw: T[] | PageResponse<T>): T[] {
    if (Array.isArray(raw)) return raw;
    if (raw && Array.isArray((raw as PageResponse<T>).content)) return (raw as PageResponse<T>).content;
    return [];
}

export async function fetchProducts(): Promise<Product[]> {
    const raw = await request<RawProduct[] | PageResponse<RawProduct>>("/api/products");
    return unwrapPage(raw).map(normalizeProduct);
}

export async function fetchProductsPaged(page = 0, size = 20): Promise<PageResponse<Product>> {
    const raw = await request<PageResponse<RawProduct>>(
        `/api/products?page=${encodeURIComponent(String(page))}&size=${encodeURIComponent(String(size))}`);
    return {
        content: (raw.content ?? []).map(normalizeProduct),
        page: raw.page ?? page,
        size: raw.size ?? size,
        totalElements: raw.totalElements ?? 0,
        totalPages: raw.totalPages ?? 0
    };
}

export async function fetchLowStock(threshold = 5): Promise<Product[]> {
    const raw = await request<RawProduct[]>(`/api/products/low-stock?threshold=${encodeURIComponent(String(threshold))}`);
    return (Array.isArray(raw) ? raw : []).map(normalizeProduct);
}

export async function createProduct(payload: Omit<Product, "id" | "createdAt">): Promise<Product> {
    const body = { ...payload, discountPrice: payload.discountPrice ?? null };
    const raw = await request<RawProduct>("/api/products", { method: "POST", body: JSON.stringify(body) });
    return normalizeProduct(raw);
}

export async function updateProduct(id: string, payload: Partial<Omit<Product, "id" | "createdAt">>): Promise<Product> {
    // discountPrice: null clears the discount, undefined leaves it unchanged.
    const raw = await request<RawProduct>(`/api/products/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(payload)
    });
    return normalizeProduct(raw);
}

export async function updateStock(id: string, stock: number): Promise<Product> {
    const raw = await request<RawProduct>(`/api/products/${encodeURIComponent(id)}/stock`, {
        method: "PATCH",
        body: JSON.stringify({ stock })
    });
    return normalizeProduct(raw);
}

export function deleteProduct(id: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/products/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/* ============ ORDERS (server derives price/stock from productId) ============ */

export async function fetchOrders(): Promise<Order[]> {
    const raw = await request<Order[] | PageResponse<Order>>("/api/orders");
    return unwrapPage(raw);
}

export async function fetchOrdersPaged(page = 0, size = 20): Promise<PageResponse<Order>> {
    const raw = await request<PageResponse<Order>>(
        `/api/orders?page=${encodeURIComponent(String(page))}&size=${encodeURIComponent(String(size))}`);
    return {
        content: raw.content ?? [],
        page: raw.page ?? page,
        size: raw.size ?? size,
        totalElements: raw.totalElements ?? 0,
        totalPages: raw.totalPages ?? 0
    };
}

export interface PlaceOrderPayload {
    username: string;
    contactNumber: string;
    emailAddress: string;
    address: string;
    productId: string;
    quantity?: number;
    size?: string;
    color?: string;
}

export function placeOrder(payload: PlaceOrderPayload): Promise<Order> {
    return request<Order>("/api/orders", { method: "POST", body: JSON.stringify(payload) });
}

export interface BatchOrderItem {
    productId: string;
    quantity?: number;
    size?: string;
    color?: string;
}

export function placeOrdersBatch(payload: {
    username: string;
    contactNumber: string;
    emailAddress: string;
    address: string;
    items: BatchOrderItem[];
}): Promise<Order[]> {
    return request<Order[]>("/api/orders/batch", { method: "POST", body: JSON.stringify(payload) });
}

export async function fetchOrderWhatsAppNumber(): Promise<string> {
    const result = await request<{ phoneNumber: string }>("/api/storefront/order-whatsapp");
    return result.phoneNumber;
}

export async function fetchAdminOrderWhatsAppNumber(): Promise<string> {
    const result = await request<{ phoneNumber: string }>("/api/admin/settings/order-whatsapp");
    return result.phoneNumber;
}

export async function saveAdminOrderWhatsAppNumber(phoneNumber: string): Promise<string> {
    const result = await request<{ phoneNumber: string }>("/api/admin/settings/order-whatsapp", {
        method: "PUT",
        body: JSON.stringify({ phoneNumber })
    });
    return result.phoneNumber;
}

export function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
    return request<Order>(`/api/orders/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
    });
}

export function deleteOrder(id: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/orders/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/* ============ USERS ============ */

export interface AuthResponse {
    id: number;
    username: string;
    emailAddress: string;
    role: string;
    token: string;
    emailVerified: boolean;
}

function persistToken(res: AuthResponse): AuthResponse {
    if (res && typeof res.token === "string" && res.token.length > 0) setAuthToken(res.token);
    return res;
}

export function fetchUsers(): Promise<{
    id: number;
    username: string;
    contactNumber: string;
    emailAddress: string;
    role: string;
    createdAt: string;
}[]> {
    return request("/api/users");
}

export interface MyProfile {
    id: number;
    username: string;
    contactNumber: string;
    emailAddress: string;
    role: string;
    createdAt: string;
}

export function fetchMe(): Promise<MyProfile> {
    return request("/api/users/me");
}

export function updateMe(payload: { username?: string; contactNumber?: string }): Promise<MyProfile> {
    return request("/api/users/me", { method: "PATCH", body: JSON.stringify(payload) });
}

export function deleteMe(): Promise<{ ok: boolean }> {
    return request("/api/users/me", { method: "DELETE" });
}

export function changePassword(payload: {
    currentPassword?: string;
    newPassword: string;
}): Promise<{ message: string }> {
    return request("/api/auth/change-password", { method: "POST", body: JSON.stringify(payload) });
}

export function setUserRole(id: number, role: string): Promise<MyProfile> {
    return request(`/api/users/${encodeURIComponent(String(id))}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role })
    });
}

export interface AdminUserView {
    id: number;
    username: string;
    contactNumber: string;
    emailAddress: string;
    role: string;
    disabled: boolean;
    emailVerified: boolean;
    createdAt: string;
}

export function fetchAdminUsers(): Promise<AdminUserView[]> {
    return request("/api/admin/users");
}

export function setUserDisabled(id: number, disabled: boolean): Promise<{
    id: number;
    emailAddress: string;
    disabled: boolean;
}> {
    return request(`/api/users/${encodeURIComponent(String(id))}/disabled`, {
        method: "PATCH",
        body: JSON.stringify({ disabled })
    });
}

export function deleteUserAccount(id: number): Promise<{ ok: boolean }> {
    return request(`/api/users/${encodeURIComponent(String(id))}`, { method: "DELETE" });
}

export async function verifyCode(payload: { email: string; code: string }): Promise<AuthResponse> {
    const res = await request<AuthResponse>("/api/auth/verify-code", {
        method: "POST",
        body: JSON.stringify(payload)
    });
    return persistToken(res);
}

export function resendCode(email: string): Promise<{ message: string }> {
    return request("/api/auth/resend-code", {
        method: "POST",
        body: JSON.stringify({ email })
    });
}

export async function loginBuyer(payload: {
    email: string;
    firstName: string;
    lastName: string;
}): Promise<AuthResponse> {
    const res = await request<AuthResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(payload)
    });
    return persistToken(res);
}

export async function registerBuyer(payload: {
    email: string;
    firstName: string;
    lastName: string;
    password: string;
    contactNumber?: string;
}): Promise<AuthResponse> {
    const res = await request<AuthResponse>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(payload)
    });
    return persistToken(res);
}

export async function loginWithPassword(payload: {
    email: string;
    password: string;
}): Promise<AuthResponse> {
    const res = await request<AuthResponse>("/api/auth/login-password", {
        method: "POST",
        body: JSON.stringify(payload)
    });
    return persistToken(res);
}

export function forgotPassword(email: string): Promise<{ message: string }> {
    return request("/api/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email })
    });
}

export function resetPassword(payload: { token: string; newPassword: string }): Promise<{ message: string }> {
    return request<{ message: string }>("/api/reset-password", {
        method: "POST",
        body: JSON.stringify(payload)
    });
}

export async function googleLogin(payload: {
    idToken?: string;
    credential?: string;
    email?: string;
    firstName?: string;
    lastName?: string;
}): Promise<AuthResponse> {
    const res = await request<AuthResponse>("/api/auth/google", {
        method: "POST",
        body: JSON.stringify(payload)
    });
    return persistToken(res);
}

export function getGoogleClientId(): string {
    const env = (import.meta as unknown as { env?: Record<string, string> }).env ?? {};
    return (env.VITE_GOOGLE_CLIENT_ID ?? "").trim();
}
