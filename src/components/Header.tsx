/* -------------------------------------------------------------
 * KA COLLECTION - STOREFRONT HEADER COMPONENT
 * ------------------------------------------------------------- */

import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.js";
import { ThemeToggle } from "./ThemeToggle.js";
import { useFavorites } from "../context/FavoritesContext.js";
import { useCart } from "../context/CartContext.js";
import { useToast } from "../context/ToastContext.js";
import { fetchProducts } from "../api.js";
import { formatPrice } from "../utils.js";
import { effectivePrice } from "../types.js";
import type { Product } from "../types.js";
import { CartCheckoutModal } from "./CartCheckoutModal.js";

const DEFAULT_NAV = [
    { key: "all", label: "All Shop" },
    { key: "women", label: "Women" },
    { key: "men", label: "Men" },
    { key: "bags", label: "Bags" },
    { key: "footwear", label: "Footwear" },
    { key: "accessories", label: "Accessories" },
    { key: "seasonal", label: "Seasonal" }
];

interface Props {
    activeCategory: string;
    onSelectCategory: (category: string) => void;
    onOpenLogin: () => void;
}

export function Header({ activeCategory, onSelectCategory, onOpenLogin }: Props) {
    const { user, isAdmin, signOut } = useAuth();
    const { showToast } = useToast();
    const { favoriteIds } = useFavorites();
    const {
        items,
        itemCount,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        isSelected,
        toggleSelected,
        selectAll,
        clearSelection,
        selectedItemCount,
        selectedTotal
    } = useCart();
    const navigate = useNavigate();
    const [popOpen, setPopOpen] = useState(false);
    const [activePanel, setActivePanel] = useState<"cart" | "favorites" | null>(null);
    const [checkoutOpen, setCheckoutOpen] = useState(false);
    const [favoriteProducts, setFavoriteProducts] = useState<Product[]>([]);
    const [navCategories, setNavCategories] = useState(DEFAULT_NAV);
    const popRef = useRef<HTMLDivElement>(null);
    const actionRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function onClickOutside(e: MouseEvent) {
            if (popRef.current && !popRef.current.contains(e.target as Node)) setPopOpen(false);
            if (actionRef.current && !actionRef.current.contains(e.target as Node)) setActivePanel(null);
        }
        document.addEventListener("mousedown", onClickOutside);
        return () => document.removeEventListener("mousedown", onClickOutside);
    }, []);

    useEffect(() => {
        if (activePanel !== "favorites") return;
        fetchProducts().then(products => setFavoriteProducts(products.filter(product => favoriteIds.includes(product.id)))).catch(() => setFavoriteProducts([]));
    }, [activePanel, favoriteIds]);

    // Admin-defined categories appear in the nav automatically.
    useEffect(() => {
        fetchProducts()
            .then(products => {
                const seen = [...new Set(products.map(p => p.category).filter(Boolean))];
                const known = new Set(DEFAULT_NAV.map(c => c.key));
                const custom = seen.filter(c => !known.has(c)).sort()
                    .map(key => ({ key, label: key.charAt(0).toUpperCase() + key.slice(1) }));
                const present = new Set(seen);
                setNavCategories([...DEFAULT_NAV.filter(c => c.key === "all" || present.has(c.key)), ...custom]);
            })
            .catch(() => setNavCategories(DEFAULT_NAV));
    }, []);

    const initials = user
        ? `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()
        : "";

    return (
        <>
        <header className="app-header">
            <div className="header-container">
                <Link to="/" className="brand-logo" onClick={() => onSelectCategory("all")}>
                    <img src="/logo-mark.jpeg" alt="FINA Treasures Logo" className="brand-logo-img" />
                    <div className="logo-text">
                        <span className="logo-main">FINA</span>
                        <span className="logo-sub">TREASURES</span>
                    </div>
                </Link>

                <nav className="main-nav" id="buyer-nav">
                    {navCategories.map(cat => (
                        <button
                            key={cat.key}
                            className={`nav-link ${activeCategory === cat.key ? "active" : ""}`}
                            onClick={() => onSelectCategory(cat.key)}
                        >
                            {cat.label}
                        </button>
                    ))}
                </nav>

                <div className="header-controls" ref={actionRef}>
                    <div className="header-action-wrap">
                    <button className="header-icon-btn" type="button" aria-label="View favorites" onClick={() => setActivePanel(activePanel === "favorites" ? null : "favorites")}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78Z" /></svg>
                        <span className="header-icon-badge">{favoriteIds.length}</span>
                    </button>
                    {activePanel === "favorites" && <div className="header-popover"><strong>Your favorites</strong>{favoriteProducts.length ? <div className="header-favorite-items">{favoriteProducts.map(product => <div className="header-favorite-row" key={product.id}><Link to={`/products/${product.id}`} className="header-favorite-item"><span>{product.name}</span><b>{formatPrice(effectivePrice(product))} RWF</b></Link><button className="favorite-to-bag" onClick={() => {
                        const result = addToCart(product);
                        if (result.status === "added") showToast(`${product.name} added to bag.`, "success");
                        else if (result.status === "increased") showToast(`${product.name} quantity increased to ×${result.quantity}.`, "success");
                        else if (result.status === "limit-reached") showToast("Maximum available quantity reached.", "error");
                        else showToast("This item is out of stock.", "error");
                    }}>Move to bag</button></div>)}</div> : <p>Save pieces you love and find them here later.</p>}</div>}
                    </div>
                    <div className="header-action-wrap">
                    <button className="header-icon-btn" type="button" aria-label="View shopping bag" onClick={() => setActivePanel(activePanel === "cart" ? null : "cart")}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l1 13H5L6 8Z" /><path d="M9 8a3 3 0 0 1 6 0" /></svg>
                        <span className="header-icon-badge">{itemCount}</span>
                    </button>
                    {activePanel === "cart" && (
                        <div className="header-popover bag-popover">
                            <strong>Your shopping bag</strong>
                            {items.length ? (
                                <>
                                    <div className="bag-selection-actions">
                                        <button type="button" onClick={selectAll}>Select all</button>
                                        <button type="button" onClick={clearSelection}>Clear selection</button>
                                    </div>
                                    <div className="header-cart-items">
                                        {items.map(item => {
                                            const selected = isSelected(item.product.id, item.size, item.color);
                                            return (
                                                <div className={`header-cart-item bag-cart-item${selected ? " selected" : ""}`} key={`${item.product.id}-${item.size ?? "none"}-${item.color ?? "none"}`}>
                                                    <input
                                                        type="checkbox"
                                                        checked={selected}
                                                        aria-label={`Select ${item.product.name}`}
                                                        onChange={() => toggleSelected(item.product.id, item.size, item.color)}
                                                    />
                                                    <span className="bag-cart-name">{item.product.name}{item.size ? ` · ${item.size}` : ""}{item.color ? ` · ${item.color}` : ""}</span>
                                                    <div className="bag-cart-controls">
                                                        <button type="button" aria-label={`Decrease ${item.product.name}`} onClick={() => updateQuantity(item.product.id, item.size, item.color, item.quantity - 1)}>−</button>
                                                        <b>×{item.quantity}</b>
                                                        <button type="button" aria-label={`Increase ${item.product.name}`} disabled={item.quantity >= (item.product.stock ?? 1)} onClick={() => updateQuantity(item.product.id, item.size, item.color, item.quantity + 1)}>+</button>
                                                    </div>
                                                    <b className="bag-cart-price">{formatPrice(effectivePrice(item.product) * item.quantity)} RWF</b>
                                                    <button className="favorite-to-bag bag-cart-remove" aria-label={`Remove ${item.product.name} from bag`} onClick={() => removeFromCart(item.product.id, item.size, item.color)}>Remove</button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <div className="bag-selected-total">
                                        <span>{selectedItemCount} selected</span>
                                        <strong>{formatPrice(selectedTotal)} RWF</strong>
                                    </div>
                                    <button
                                        className="cart-buy-button"
                                        disabled={selectedItemCount === 0}
                                        onClick={() => {
                                            setActivePanel(null);
                                            setCheckoutOpen(true);
                                        }}
                                    >
                                        Buy selected items <span>↗</span>
                                    </button>
                                    <button className="favorite-to-bag" style={{ marginTop: 8 }} onClick={clearCart}>Clear bag</button>
                                </>
                            ) : (
                                <p>Your bag is empty. Add a piece from the collection to begin.</p>
                            )}
                        </div>
                    )}
                    </div>
                    <ThemeToggle />

                    {user ? (
                        <div className="profile-layout" ref={popRef}>
                            <div className={`user-avatar-wrap${popOpen ? " pop-open" : ""}`}>
                                <button
                                    className="avatar-circle avatar-trigger"
                                    onClick={(e) => { e.stopPropagation(); setPopOpen(v => !v); }}
                                    aria-expanded={popOpen}
                                    aria-label="Account menu"
                                >
                                    {initials}
                                </button>
                                {popOpen && (
                                <div className="user-detail-pop open" onClick={(e) => e.stopPropagation()}>
                                    <div className="user-detail-pop-header">
                                        <div className="user-detail-pop-avatar">{initials}</div>
                                        <div className="user-detail-pop-info">
                                            <span className="user-display-name">{user.firstName} {user.lastName}</span>
                                            <span className="user-display-email">{user.email}</span>
                                            <span className="user-role-pill">{isAdmin ? "Admin" : "Buyer"}</span>
                                        </div>
                                    </div>
                                    <div className="user-detail-pop-body">
                                        {!isAdmin && (
                                            <button
                                                className="sign-out-btn"
                                                onClick={() => { setPopOpen(false); navigate("/account"); }}
                                            >
                                                My Account
                                            </button>
                                        )}
                                        {isAdmin && (
                                            <button
                                                className="sign-out-btn"
                                                onClick={() => { setPopOpen(false); navigate("/admin"); }}
                                            >
                                                Admin Portal
                                            </button>
                                        )}
                                        <button
                                            className="sign-out-btn"
                                            onClick={() => {
                                                signOut();
                                                setPopOpen(false);
                                            }}
                                        >
                                            Log Out
                                        </button>
                                    </div>
                                </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <button className="header-icon-btn sign-in-icon-btn" onClick={onOpenLogin} aria-label="Sign in">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="3.5" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></svg>
                        </button>
                    )}
                </div>
            </div>
        </header>
        <CartCheckoutModal open={checkoutOpen} onClose={() => setCheckoutOpen(false)} />
        </>
    );
}
