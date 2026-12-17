import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { effectivePrice, type Product } from "../types.js";

export interface CartItem { product: Product; size?: string; color?: string; quantity: number; }
export type AddToCartResult =
    | { status: "out-of-stock" }
    | { status: "limit-reached"; quantity: number }
    | { status: "added"; quantity: number }
    | { status: "increased"; quantity: number };
interface CartValue {
    items: CartItem[];
    selectedItems: CartItem[];
    selectedItemCount: number;
    selectedKeys: string[];
    isSelected: (productId: string, size?: string, color?: string) => boolean;
    toggleSelected: (productId: string, size?: string, color?: string) => void;
    selectAll: () => void;
    clearSelection: () => void;
    selectedTotal: number;
    addToCart: (product: Product, size?: string, color?: string) => AddToCartResult;
    removeFromCart: (productId: string, size?: string, color?: string) => void;
    updateQuantity: (productId: string, size: string | undefined, color: string | undefined, quantity: number) => void;
    clearCart: () => void;
    itemCount: number;
}
const CartContext = createContext<CartValue>({
    items: [],
    selectedItems: [],
    selectedItemCount: 0,
    selectedKeys: [],
    isSelected: () => false,
    toggleSelected: () => undefined,
    selectAll: () => undefined,
    clearSelection: () => undefined,
    selectedTotal: 0,
    addToCart: () => ({ status: "out-of-stock" }),
    removeFromCart: () => undefined,
    updateQuantity: () => undefined,
    clearCart: () => undefined,
    itemCount: 0
});

function keyOf(productId: string, size?: string, color?: string): string {
    return `${productId}::${size ?? ""}::${color ?? ""}`;
}

export function CartProvider({ children }: { children: ReactNode }) {
    const [items, setItems] = useState<CartItem[]>(() => {
        try {
            const saved = localStorage.getItem("ka_shopping_bag");
            if (!saved) return [];
            const parsed = JSON.parse(saved) as CartItem[];
            return Array.isArray(parsed)
                ? parsed.filter(item => item?.product?.id && Number.isFinite(item.quantity)).map(item => ({
                    ...item,
                    quantity: Math.min(
                        Math.max(1, Math.floor(item.product.stock ?? 1)),
                        Math.max(1, Math.floor(item.quantity))
                    )
                }))
                : [];
        } catch {
            return [];
        }
    });
    const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
    useEffect(() => {
        try {
            localStorage.setItem("ka_shopping_bag", JSON.stringify(items));
        } catch {
            /* storage unavailable */
        }
    }, [items]);
    useEffect(() => {
        setSelectedKeys(current => current.filter(key => items.some(item =>
            keyOf(item.product.id, item.size, item.color) === key)));
    }, [items]);
    const addToCart = useCallback((product: Product, size?: string, color?: string) => {
        const stock = Math.max(0, Math.floor(product.stock ?? 0));
        if (stock <= 0) return { status: "out-of-stock" } as AddToCartResult;
        const key = keyOf(product.id, size, color);
        const existing = items.find(item => keyOf(item.product.id, item.size, item.color) === key);
        const nextQuantity = existing ? Math.min(stock, existing.quantity + 1) : 1;
        if (existing && existing.quantity >= stock) {
            return { status: "limit-reached", quantity: existing.quantity } as AddToCartResult;
        }
        setItems(current => {
            const index = current.findIndex(item => item.product.id === product.id && item.size === size && item.color === color);
            if (index === -1) return [...current, { product, size, color, quantity: 1 }];
            return current.map((item, itemIndex) => itemIndex === index
                ? { ...item, quantity: Math.min(stock, item.quantity + 1) }
                : item);
        });
        setSelectedKeys(current => current.includes(key) ? current : [...current, key]);
        return existing
            ? { status: "increased", quantity: nextQuantity } as AddToCartResult
            : { status: "added", quantity: 1 } as AddToCartResult;
    }, [items]);
    const removeFromCart = useCallback((productId: string, size?: string, color?: string) => {
        const key = keyOf(productId, size, color);
        setSelectedKeys(current => current.filter(selectedKey => selectedKey !== key));
        setItems(current => current.filter(item => keyOf(item.product.id, item.size, item.color) !== key));
    }, []);
    const updateQuantity = useCallback((productId: string, size: string | undefined, color: string | undefined, quantity: number) => {
        const key = keyOf(productId, size, color);
        const qty = Math.floor(quantity);
        setItems(current => {
            if (!Number.isFinite(qty) || qty <= 0) return current.filter(item => keyOf(item.product.id, item.size, item.color) !== key);
            return current.map(item => keyOf(item.product.id, item.size, item.color) === key
                ? { ...item, quantity: Math.min(Math.max(1, Math.floor(item.product.stock ?? 1)), Math.max(1, qty)) }
                : item);
        });
    }, []);
    const clearCart = useCallback(() => {
        setItems([]);
        setSelectedKeys([]);
    }, []);
    const toggleSelected = useCallback((productId: string, size?: string, color?: string) => {
        const key = keyOf(productId, size, color);
        setSelectedKeys(current => current.includes(key)
            ? current.filter(selectedKey => selectedKey !== key)
            : [...current, key]);
    }, []);
    const selectAll = useCallback(() => {
        setSelectedKeys(items.map(item => keyOf(item.product.id, item.size, item.color)));
    }, [items]);
    const clearSelection = useCallback(() => setSelectedKeys([]), []);
    const isSelected = useCallback((productId: string, size?: string, color?: string) =>
        selectedKeys.includes(keyOf(productId, size, color)), [selectedKeys]);
    const selectedItems = useMemo(() => items.filter(item =>
        selectedKeys.includes(keyOf(item.product.id, item.size, item.color))), [items, selectedKeys]);
    const selectedTotal = useMemo(() => selectedItems.reduce(
        (sum, item) => sum + effectivePrice(item.product) * item.quantity, 0),
        [selectedItems]);
    const value = useMemo(() => ({
        items,
        selectedItems,
        selectedItemCount: selectedItems.length,
        selectedKeys,
        isSelected,
        toggleSelected,
        selectAll,
        clearSelection,
        selectedTotal,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        itemCount: items.reduce((total, item) => total + item.quantity, 0)
    }), [items, selectedItems, selectedKeys, isSelected, toggleSelected, selectAll, clearSelection, selectedTotal, addToCart, removeFromCart, updateQuantity, clearCart]);
    return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue { return useContext(CartContext); }
