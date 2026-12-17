import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchProducts } from "../api.js";
import { Footer } from "../components/Footer.js";
import { Header } from "../components/Header.js";
import { LoginModal } from "../components/LoginModal.js";
import { useToast } from "../context/ToastContext.js";
import { useFavorites } from "../context/FavoritesContext.js";
import { useCart } from "../context/CartContext.js";
import { formatPrice } from "../utils.js";
import { discountPercent, effectivePrice, FALLBACK_CLOTHING_SIZES, hasDiscount, productImages, type Product } from "../types.js";

const PRODUCT_IMAGE_FALLBACK = "/image.jpg";

export function ProductDetailsPage() {
    const { id } = useParams();
    const { showToast } = useToast();
    const { isFavorite, toggleFavorite } = useFavorites();
    const { addToCart } = useCart();
    const [product, setProduct] = useState<Product | null>(null);
    const [loginOpen, setLoginOpen] = useState(false);
    const [selectedSize, setSelectedSize] = useState<string | null>(null);
    const [selectedColor, setSelectedColor] = useState<string | null>(null);
    const [selectedImage, setSelectedImage] = useState(0);
    const gallery = product == null ? [] : productImages(product);
    const activeImage = gallery[Math.min(selectedImage, Math.max(0, gallery.length - 1))] ?? PRODUCT_IMAGE_FALLBACK;
    // Sizes come from the admin panel; fall back to letter sizing for wearable
    // categories only when the admin set none.
    const isWearable = product == null
        ? false
        : !["bags", "footwear", "accessories"].includes(product.category.toLowerCase());
    const availableSizes = product == null
        ? []
        : (product.sizes ?? []).length > 0
            ? product.sizes!
            : isWearable ? FALLBACK_CLOTHING_SIZES : [];
    const availableColors = product == null ? [] : (product.colors ?? []);

    useEffect(() => {
        fetchProducts()
            .then(items => {
                setProduct(items.find(item => item.id === id) ?? null);
                setSelectedSize(null);
                setSelectedColor(null);
                setSelectedImage(0);
            })
            .catch(error => showToast(error instanceof Error ? error.message : "Could not load product.", "error"));
    }, [id, showToast]);

    return (
        <>
            <Header activeCategory="all" onSelectCategory={() => undefined} onOpenLogin={() => setLoginOpen(true)} />
            <main className="product-details-page">
                {!product ? (
                    <div className="product-not-found">
                        <p>Product not found.</p>
                        <Link to="/" className="details-back-link">← Back to collection</Link>
                    </div>
                ) : (
                    <div className="product-details-layout">
                        <Link to="/" className="details-back-link">← Back to collection</Link>
                        <div className="product-details-image-wrap">
                            <img
                                key={activeImage.slice(0, 48)}
                                src={activeImage}
                                alt={product.name}
                                onError={event => {
                                    const image = event.currentTarget;
                                    if (image.dataset.fallbackApplied) return;
                                    image.dataset.fallbackApplied = "true";
                                    image.src = PRODUCT_IMAGE_FALLBACK;
                                }}
                            />
                            {gallery.length > 1 && (
                                <div className="details-thumbs" role="tablist" aria-label="Product images">
                                    {gallery.map((src, i) => (
                                        <button
                                            key={`${i}-${src.slice(0, 24)}`}
                                            type="button"
                                            role="tab"
                                            aria-selected={i === Math.min(selectedImage, gallery.length - 1)}
                                            aria-label={`View image ${i + 1} of ${gallery.length}`}
                                            className={i === Math.min(selectedImage, gallery.length - 1) ? "details-thumb selected" : "details-thumb"}
                                            onClick={() => setSelectedImage(i)}
                                        >
                                            <img src={src} alt="" onError={e => {
                                                (e.target as HTMLImageElement).src = PRODUCT_IMAGE_FALLBACK;
                                            }} />
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div className="product-details-copy">
                            <span className="details-category">{product.category}</span>
                            <button className={isFavorite(product.id) ? "details-favorite selected" : "details-favorite"} onClick={() => toggleFavorite(product.id)} aria-label={isFavorite(product.id) ? "Remove from favorites" : "Add to favorites"} aria-pressed={isFavorite(product.id)}>
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78Z" /></svg>
                                {isFavorite(product.id) ? "Saved to favorites" : "Add to favorites"}
                            </button>
                            <h1>{product.name}</h1>
                            <div className="details-rating" aria-label={String(product.score) + " out of 5 stars"}>{"★".repeat(product.score)} <span>{product.score}.0 / 5</span></div>
                            {hasDiscount(product) ? (
                                <p className="details-price">
                                    <s className="price-original">{formatPrice(product.price)} <small>RWF</small></s>{" "}
                                    <span className="price-discounted">{formatPrice(effectivePrice(product))} <small>RWF</small></span>{" "}
                                    <span className="sale-badge">-{discountPercent(product)}%</span>
                                </p>
                            ) : (
                                <p className="details-price">{formatPrice(product.price)} <small>RWF</small></p>
                            )}
                            <p className="details-description">{product.description || "A carefully selected FINA Treasures piece, designed for lasting style and everyday confidence."}</p>
                            <p className="details-stock" style={{ fontWeight: 700 }}>
                                {(product.stock ?? 0) <= 0 ? "Out of stock"
                                    : (product.stock ?? 0) <= 5 ? `Only ${product.stock} left in stock`
                                    : `${product.stock} in stock`}
                            </p>
                            {availableSizes.length > 0 && (
                                <div className="size-selector">
                                    <div className="size-selector-heading"><span>Select your size</span><small>{availableSizes.length} available</small></div>
                                    <div className="size-options" role="radiogroup" aria-label="Select size">
                                        {availableSizes.map(size => (
                                            <button key={size} type="button" className={selectedSize === size ? "size-option selected" : "size-option"} onClick={() => setSelectedSize(size)} aria-pressed={selectedSize === size}>{size}</button>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {availableColors.length > 0 && (
                                <div className="size-selector">
                                    <div className="size-selector-heading"><span>Select your color</span><small>{availableColors.length} available</small></div>
                                    <div className="size-options" role="radiogroup" aria-label="Select color">
                                        {availableColors.map(color => (
                                            <button key={color} type="button" className={selectedColor === color ? "size-option selected" : "size-option"} onClick={() => setSelectedColor(color)} aria-pressed={selectedColor === color}>{color}</button>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <button
                                className="details-buy-button"
                                disabled={(product.stock ?? 0) <= 0}
                                onClick={() => {
                                    const result = addToCart(product, selectedSize ?? undefined, selectedColor ?? undefined);
                                    if (result.status === "added") showToast(`${product.name} added to bag.`, "success");
                                    else if (result.status === "increased") showToast(`${product.name} quantity increased to ×${result.quantity}.`, "success");
                                    else if (result.status === "limit-reached") showToast("Maximum available quantity reached.", "error");
                                    else showToast("This item is out of stock.", "error");
                                }}
                            >
                                {(product.stock ?? 0) <= 0 ? "Out of stock" : <>Add to bag <span>↗</span></>}
                            </button>
                            <div className="details-promises">
                                <span>Complimentary delivery in Kigali</span>
                                <span>Carefully selected materials</span>
                            </div>
                        </div>
                    </div>
                )}
            </main>
            <Footer onSelectCategory={() => undefined} />
            <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
        </>
    );
}
