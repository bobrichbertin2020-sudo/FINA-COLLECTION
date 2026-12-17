/* -------------------------------------------------------------
 * KA COLLECTION - STOREFRONT PAGE
 * ------------------------------------------------------------- */

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchProducts } from "../api.js";
import { Header } from "../components/Header.js";
import { Footer } from "../components/Footer.js";
import { LoginModal } from "../components/LoginModal.js";
import { useCart } from "../context/CartContext.js";
import { useToast } from "../context/ToastContext.js";
import { formatPrice } from "../utils.js";
import { discountPercent, effectivePrice, hasDiscount, productImages, type Product } from "../types.js";
import heroImage from "../../african-bags-beautiful-happy-girl.jpg";

const HERO_IMAGE = heroImage;
const HERO_FALLBACK_IMAGE = "/bga.jpeg";
const CARD_FALLBACK_IMAGE = "/image.jpg";

function ProductCardImageSlider({ product }: { product: Product }) {
    const productGallery = productImages(product);
    const images = productGallery.length > 0 ? productGallery : [CARD_FALLBACK_IMAGE];
    const [activeIndex, setActiveIndex] = useState(0);
    const [stopped, setStopped] = useState(false);

    useEffect(() => {
        if (images.length < 2 || stopped || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const timer = window.setInterval(() => {
            setActiveIndex(index => (index + 1) % images.length);
        }, 5000);

        return () => window.clearInterval(timer);
    }, [images.length, stopped]);

    return (
        <Link
            to={`/products/${product.id}`}
            className="card-product-link"
            aria-label={`View details for ${product.name}`}
            onClick={() => setStopped(true)}
        >
            <div className="card-img-wrapper">
                <div
                    className="product-card-image-track"
                    style={{
                        width: `${images.length * 100}%`,
                        transform: `translateX(-${activeIndex * 100 / images.length}%)`
                    }}
                >
                    {images.map((image, index) => (
                        <div
                            className="product-card-image-slide"
                            key={`${image}-${index}`}
                            style={{ width: `${100 / images.length}%` }}
                        >
                            <img
                                src={image}
                                alt={index === activeIndex ? product.name : ""}
                                aria-hidden={index !== activeIndex}
                                loading="lazy"
                                onError={event => {
                                    event.currentTarget.src = CARD_FALLBACK_IMAGE;
                                }}
                            />
                        </div>
                    ))}
                </div>
            </div>
        </Link>
    );
}

export function StorefrontPage() {
    const { showToast } = useToast();
    const [products, setProducts] = useState<Product[]>([]);
    const [category, setCategory] = useState("all");
    const [loginOpen, setLoginOpen] = useState(false);
    const { addToCart } = useCart();
    const [sort, setSort] = useState<"featured" | "price-low" | "price-high">("featured");
    // Emailed reset link (/?resetToken=...): open sign-in on the forgot view
    // with the token prefilled, then clean the URL.
    const [resetTokenParam, setResetTokenParam] = useState<string | null>(null);
    useEffect(() => {
        const token = new URLSearchParams(window.location.search).get("resetToken");
        if (token) {
            setResetTokenParam(token);
            setLoginOpen(true);
            window.history.replaceState(null, "", window.location.pathname);
        }
    }, []);

    useEffect(() => {
        fetchProducts()
            .then(setProducts)
            .catch(err => showToast(err.message, "error"));
    }, [showToast]);

    // Admin-defined categories flow straight into the storefront tabs.
    const tabs = useMemo(() => {
        const seen = [...new Set(products.map(p => p.category).filter(Boolean))];
        const pinned = ["men", "women"].filter(c => seen.includes(c));
        const rest = seen.filter(c => c !== "men" && c !== "women").sort();
        return [{ key: "all", label: "All products" },
            ...pinned.map(key => ({ key, label: key.charAt(0).toUpperCase() + key.slice(1) })),
            ...rest.map(key => ({ key, label: key.charAt(0).toUpperCase() + key.slice(1) }))];
    }, [products]);

    const visible = [...(category === "all" ? products : products.filter(p => p.category === category))]
        .sort((a, b) => sort === "price-low" ? effectivePrice(a) - effectivePrice(b)
            : sort === "price-high" ? effectivePrice(b) - effectivePrice(a) : 0);

    return (
        <>
            <Header
                activeCategory={category}
                onSelectCategory={setCategory}
                onOpenLogin={() => setLoginOpen(true)}
            />

            <main className="app-main-content">
                {/* FEATURED SHOWROOM */}
                <section className="hero-section featured-showroom" id="hero-banner" aria-label="Featured products">
                    <>
                            <img
                                className="featured-showroom-image"
                                src={HERO_IMAGE}
                                alt="FINA Collection quality fashion editorial"
                                onError={(event) => {
                                    const image = event.currentTarget;
                                    if (image.dataset.fallbackApplied) return;
                                    image.dataset.fallbackApplied = "true";
                                    image.src = HERO_FALLBACK_IMAGE;
                                }}
                            />
                            <div className="featured-showroom-shade" />
                            <div className="featured-showroom-content">
                                <p className="featured-showroom-kicker">FINA COLLECTION · A Promise of Quality</p>
                                <h1>Your satisfaction,<br /><em>Our commitment.</em></h1>
                                <p className="featured-showroom-description">
                                    Enjoy a shopping experience built on trust, style, and a promise
                                </p>
                                <div className="featured-showroom-actions">
                                    <button className="hero-shop-button" onClick={() => document.getElementById("shop-grid-section")?.scrollIntoView({ behavior: "smooth" })}>
                                        Shop the collection <span aria-hidden="true">↗</span>
                                    </button>
                                </div>
                            </div>
                    </>
                </section>

                {/* SHOPPING GRID VIEW */}
                <section className="shop-section" id="shop-grid-section">
                    <div className="catalog-toolbar">
                        <div className="catalog-categories" aria-label="Product categories">
                            {tabs.map(item => (
                                <button key={item.key} className={category === item.key ? "catalog-tab active" : "catalog-tab"} onClick={() => setCategory(item.key)}>
                                    {item.label}
                                </button>
                            ))}
                        </div>
                        <div className="catalog-actions">
                            <label className="sort-control">Sort by
                                <select value={sort} onChange={e => setSort(e.target.value as typeof sort)} aria-label="Sort products">
                                    <option value="featured">Featured</option>
                                    <option value="price-low">Price: low to high</option>
                                    <option value="price-high">Price: high to low</option>
                                </select>
                            </label>
                            <button className="filter-control" onClick={() => setCategory("all")}>
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg> Filter
                            </button>
                        </div>
                    </div>

                    {visible.length === 0 ? (
                        <p style={{ textAlign: "center", padding: "40px", color: "var(--text-muted)" }}>
                            No items catalogued in this category yet.
                        </p>
                    ) : (
                        <div className="products-grid">
                                {visible.map(p => (
                                    <article className="prod-card" key={p.id}>
                                        <ProductCardImageSlider product={p} />
                                        <div className="card-content">
                                            <div className="card-rating" aria-label={`${p.score ?? 0} out of 5 stars`}>
                                                <span className="card-stars" aria-hidden="true">
                                                    {[1, 2, 3, 4, 5].map(star => (
                                                        <b key={star} className={star <= (p.score ?? 0) ? "star-filled" : "star-empty"}>★</b>
                                                    ))}
                                                </span>
                                                <span className="card-rating-count">({p.score ?? 0})</span>
                                            </div>
                                            <Link to={`/products/${p.id}`} className="prod-name-title">{p.name}</Link>
                                            {hasDiscount(p) && (
                                                <div className="card-price-line">
                                                    <s className="price-original">{formatPrice(p.price)} RWF</s>
                                                    <span className="sale-badge">-{discountPercent(p)}%</span>
                                                </div>
                                            )}
                                            <button
                                                type="button"
                                                className="btn-buy-now"
                                                disabled={(p.stock ?? 0) <= 0}
                                                onClick={() => {
                                                    if ((p.stock ?? 0) <= 0) {
                                                        showToast("This item is out of stock.", "error");
                                                        return;
                                                    }
                                                    const result = addToCart(p);
                                                    if (result.status === "added") {
                                                        showToast(`${p.name} added to bag.`, "success");
                                                    } else if (result.status === "increased") {
                                                        showToast(`${p.name} quantity increased to ×${result.quantity}.`, "success");
                                                    } else if (result.status === "limit-reached") {
                                                        showToast("Maximum available quantity reached.", "error");
                                                    } else {
                                                        showToast("This item is out of stock.", "error");
                                                    }
                                                }}
                                            >
                                                {(p.stock ?? 0) <= 0 ? "Out of stock" : <>Buy · {formatPrice(effectivePrice(p))} RWF</>}
                                            </button>
                                        </div>
                                    </article>
                                ))}
                        </div>
                    )}
                </section>
            </main>

            <Footer onSelectCategory={setCategory} />

            <LoginModal open={loginOpen} onClose={() => { setLoginOpen(false); setResetTokenParam(null); }} initialView={resetTokenParam ? "forgot" : undefined} initialResetToken={resetTokenParam ?? undefined} />
        </>
    );
}
