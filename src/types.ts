/* -------------------------------------------------------------
 * KA COLLECTION - SHARED TYPES (mirrors ka_collection_db schema)
 * Categories are admin-defined free text (any slug), not a fixed enum.
 * ------------------------------------------------------------- */

/** Admin-defined category slug, e.g. "women", "men", "kids-shoes". */
export type Category = string;

export type OrderStatus = "Completed" | "Terminated" | "Pending";

export const ORDER_STATUSES: OrderStatus[] = ["Completed", "Terminated", "Pending"];

/** Suggested categories for the admin combobox / storefront defaults. */
export const DEFAULT_CATEGORIES: Category[] = ["women", "men", "bags", "footwear", "accessories", "seasonal"];

/** Suggested sizes for the admin size checkboxes (admin can also add custom ones). */
export const DEFAULT_SIZES: string[] = ["XS", "S", "M", "L", "XL", "XXL", "One Size"];

/** Suggested colors for the admin color checkboxes (admin can also add custom ones). */
export const DEFAULT_COLORS: string[] = [
    "Black", "White", "Red", "Blue", "Green", "Yellow", "Pink", "Beige", "Brown", "Grey", "Orange", "Purple"
];

/** Fallback sizes for wearable products when the admin set none. */
export const FALLBACK_CLOTHING_SIZES: string[] = ["XS", "S", "M", "L", "XL"];

/** Back-compat alias (was a fixed union). */
export const CATEGORIES: Category[] = DEFAULT_CATEGORIES;

export interface Product {
    id: string;
    name: string;
    category: Category;
    /** Original price (RWF). */
    price: number;
    /** Optional discount amount taken OFF the price (RWF). Null/undefined = no discount. */
    discountPrice?: number | null;
    /** Procurement/buying price per unit (RWF). Required on create. */
    buyingPrice: number;
    /** Gallery (up to 5). Empty = cover image only. First entry is the cover. */
    images: string[];
    image: string;
    description: string;
    score: number;
    stock: number;
    /** Admin-set available sizes (empty = none set). */
    sizes?: string[];
    /** Admin-set available colors (empty = none set). */
    colors?: string[];
    /** When the product was added (ISO string from server). */
    createdAt?: string | null;
}

/** Price the buyer actually pays (original minus discount amount, else original). */
export function effectivePrice(p: Pick<Product, "price" | "discountPrice">): number {
    const d = p.discountPrice;
    if (typeof d === "number" && Number.isFinite(d) && d >= 0 && d < p.price) return p.price - d;
    return p.price;
}

/** True when a valid discount amount is set (0 <= discount < original). */
export function hasDiscount(p: Pick<Product, "price" | "discountPrice">): boolean {
    return effectivePrice(p) < p.price;
}

/** Discount percent, e.g. 20 for -20%. */
export function discountPercent(p: Pick<Product, "price" | "discountPrice">): number {
    if (!hasDiscount(p) || p.price <= 0) return 0;
    return Math.round(((p.price - effectivePrice(p)) / p.price) * 100);
}

/** All viewable images: gallery when set, else the cover alone. */
export function productImages(p: Pick<Product, "image" | "images">): string[] {
    const gallery = Array.isArray(p.images) ? p.images.filter(i => typeof i === "string" && i.trim()) : [];
    if (gallery.length > 0) return gallery.slice(0, 5);
    return typeof p.image === "string" && p.image.trim() ? [p.image] : [];
}

/** Normalize any admin input into a category slug. */
export function slugifyCategory(raw: string): string {
    return raw.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 30);
}

export interface AppUser {
    id?: number;
    username: string;
    contactNumber: string;
    emailAddress: string;
    role?: string;
}

export interface Order {
    id: string;
    userId: number;
    productId: string | null;
    productName: string;
    category: Category;
    address: string;
    amountPaid: number;
    costPrice: number;
    costBasisKnown: boolean;
    status: OrderStatus;
    date: string;
    buyerName: string;
    buyerPhone: string;
    buyerEmail: string;
    quantity: number;
    size?: string | null;
    color?: string | null;
    unitPrice: number;
}

/** True when the buyer paid the full asking price (discounts included). */
export function isPaidInFull(o: Pick<Order, "amountPaid" | "quantity" | "unitPrice">): boolean {
    const qty = o.quantity > 0 ? o.quantity : 1;
    const expected = (o.unitPrice > 0 ? o.unitPrice : o.amountPaid) * qty;
    return o.amountPaid + 0.005 >= expected;
}

/** Session stored in localStorage after sign-in. */
export interface SessionUser {
    email: string;
    firstName: string;
    lastName: string;
    role: "buyer" | "seller";
}
