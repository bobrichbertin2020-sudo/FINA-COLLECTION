/* -------------------------------------------------------------
 * KA COLLECTION - ADMIN PRODUCTS PAGE (CRUD against PostgreSQL)
 * User-added products persist in DB; stock managed here + Stock panel.
 * - Quality score: clickable star selector (1-5)
 * - Image: upload from device (PC/phone) or paste https/local URL
 * - Category: admin-defined combobox (pick existing or type a new one)
 * - Price: original price + optional discount amount (RWF off)
 * ------------------------------------------------------------- */

import { useEffect, useMemo, useRef, useState } from "react";
import { createProduct, deleteProduct, fetchProducts, updateProduct } from "../../api.js";
import { useToast } from "../../context/ToastContext.js";
import { formatPrice } from "../../utils.js";
import {
    DEFAULT_CATEGORIES,
    DEFAULT_COLORS,
    DEFAULT_SIZES,
    discountPercent,
    effectivePrice,
    hasDiscount,
    productImages,
    slugifyCategory,
    type Product
} from "../../types.js";

const EMPTY_FORM = {
    name: "",
    category: "women",
    price: "",
    discountPrice: "",
    buyingPrice: "",
    image: "",
    images: [] as string[],
    description: "",
    score: 3,
    stock: "10",
    sizes: [] as string[],
    colors: [] as string[]
};

const MAX_IMAGES = 5;

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB input; compressed below before upload

function isAllowedImage(value: string): boolean {
    const v = value.trim();
    if (v.startsWith("/")) return true;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(v)) return true;
    try {
        const url = new URL(v);
        return url.protocol === "https:";
    } catch {
        return false;
    }
}

function fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Could not read the selected image."));
        reader.readAsDataURL(file);
    });
}

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Could not read the image."));
        img.src = src;
    });
}

/** Downscale to max 1200px + recompress so API/DB payloads stay small (fast shop). */
async function compressImage(file: File): Promise<string> {
    const original = await fileToDataUrl(file);
    if (file.type === "image/gif") return original; // keep animation
    const img = await loadImage(original);
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    const scale = Math.min(1, 1200 / longest);
    if (scale === 1 && file.size <= 500 * 1024) return original; // already small
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", 0.82);
}

function StarSelector({ value, onChange }: { value: number; onChange: (stars: number) => void }) {
    return (
        <div className="star-selector" role="radiogroup" aria-label="Quality score">
            {[1, 2, 3, 4, 5].map(stars => (
                <button
                    key={stars}
                    type="button"
                    role="radio"
                    aria-checked={value === stars}
                    aria-label={`${stars} star${stars > 1 ? "s" : ""}`}
                    className={stars <= value ? "star-btn lit" : "star-btn"}
                    onClick={() => onChange(stars)}
                >
                    ★
                </button>
            ))}
            <span className="star-value">{value}/5</span>
        </div>
    );
}

export default function ProductsPage() {
    const { showToast } = useToast();
    const [products, setProducts] = useState<Product[]>([]);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState({ ...EMPTY_FORM, sizes: [...EMPTY_FORM.sizes], colors: [...EMPTY_FORM.colors] });
    const [customSize, setCustomSize] = useState("");
    const [customColor, setCustomColor] = useState("");
    const [imageUrl, setImageUrl] = useState("");
    const [uploading, setUploading] = useState(false);
    const [lowStockNotified, setLowStockNotified] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    async function reload() {
        try {
            const items = await fetchProducts();
            setProducts(items);
            return items;
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not load products.", "error");
            return [];
        }
    }

    useEffect(() => {
        void reload();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // While the product form is open, lock background scroll and hide the
    // admin footer so it never overlaps the modal.
    useEffect(() => {
        if (!modalOpen) return;
        document.body.classList.add("modal-open");
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") setModalOpen(false);
        };
        window.addEventListener("keydown", closeOnEscape);
        return () => {
            document.body.classList.remove("modal-open");
            window.removeEventListener("keydown", closeOnEscape);
        };
    }, [modalOpen]);

    // Notify the admin about products that are out or nearly out of stock.
    useEffect(() => {
        if (lowStockNotified || products.length === 0) return;
        const critical = products.filter(p => (p.stock ?? 0) <= 5);
        if (critical.length > 0) {
            const names = critical.slice(0, 3).map(p => `${p.name} (${p.stock})`).join(", ");
            const more = critical.length > 3 ? ` and ${critical.length - 3} more` : "";
            showToast(
                `Low stock alert: ${names}${more} ${critical.length === 1 ? "is" : "are"} running out. Restock soon.`,
                "error"
            );
            setLowStockNotified(true);
        }
    }, [products, lowStockNotified, showToast]);

    const knownCategories = useMemo(() => {
        const fromProducts = products.map(p => p.category).filter(Boolean);
        return [...new Set([...DEFAULT_CATEGORIES, ...fromProducts])].sort();
    }, [products]);

    const lowStock = useMemo(() => products.filter(p => (p.stock ?? 0) <= 5), [products]);

    function openAdd() {
        setEditingId(null);
        setForm({ ...EMPTY_FORM, sizes: [], colors: [], images: [] });
        setCustomSize("");
        setCustomColor("");
        setImageUrl("");
        setModalOpen(true);
    }

    function openEdit(p: Product) {
        const gallery = productImages(p);
        setEditingId(p.id);
        setForm({
            name: p.name,
            category: p.category,
            price: String(p.price),
            discountPrice: p.discountPrice != null ? String(p.discountPrice) : "",
            buyingPrice: p.buyingPrice != null ? String(p.buyingPrice) : "",
            image: p.image,
            images: gallery,
            description: p.description,
            score: p.score,
            stock: String(p.stock ?? 0),
            sizes: [...(p.sizes ?? [])],
            colors: [...(p.colors ?? [])]
        });
        setCustomSize("");
        setCustomColor("");
        setImageUrl("");
        setModalOpen(true);
    }

    function toggleSize(size: string) {
        setForm(f => ({
            ...f,
            sizes: f.sizes.includes(size) ? f.sizes.filter(s => s !== size) : [...f.sizes, size].slice(0, 20)
        }));
    }

    function addCustomSize() {
        const value = customSize.trim().slice(0, 16);
        if (!value) return;
        if (form.sizes.some(s => s.toLowerCase() === value.toLowerCase())) {
            showToast(`Size "${value}" is already selected.`, "error");
            return;
        }
        setForm(f => ({ ...f, sizes: [...f.sizes, value].slice(0, 20) }));
        setCustomSize("");
    }

    function toggleColor(color: string) {
        setForm(f => ({
            ...f,
            colors: f.colors.includes(color) ? f.colors.filter(c => c !== color) : [...f.colors, color].slice(0, 20)
        }));
    }

    function addCustomColor() {
        const value = customColor.trim().slice(0, 32);
        if (!value) return;
        if (form.colors.some(c => c.toLowerCase() === value.toLowerCase())) {
            showToast(`Color "${value}" is already selected.`, "error");
            return;
        }
        setForm(f => ({ ...f, colors: [...f.colors, value].slice(0, 20) }));
        setCustomColor("");
    }

    /** Gallery: compressed device uploads appended (max 5, first = cover). */
    async function handleFilesPicked(files: FileList | null) {
        if (!files || files.length === 0) return;
        const room = MAX_IMAGES - form.images.length;
        if (room <= 0) {
            showToast(`At most ${MAX_IMAGES} images per product. Remove one first.`, "error");
            return;
        }
        const picked = [...files].slice(0, room);
        for (const file of picked) {
            if (!file.type.startsWith("image/")) {
                showToast("Please choose image files (PNG, JPG, WebP, GIF).", "error");
                continue;
            }
            if (file.size > MAX_UPLOAD_BYTES) {
                showToast(`"${file.name}" is too large (max 10MB).`, "error");
                continue;
            }
        }
        setUploading(true);
        try {
            const fresh: string[] = [];
            for (const file of picked) {
                if (!file.type.startsWith("image/") || file.size > MAX_UPLOAD_BYTES) continue;
                fresh.push(await compressImage(file));
            }
            if (fresh.length === 0) return;
            setForm(f => {
                const gallery = [...f.images, ...fresh].slice(0, MAX_IMAGES);
                return { ...f, images: gallery, image: f.image.trim() || gallery[0] };
            });
            showToast(`${fresh.length} image${fresh.length > 1 ? "s" : ""} attached. First = cover.`, "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not read the images.", "error");
        } finally {
            setUploading(false);
        }
    }

    function addImageUrl() {
        const value = imageUrl.trim();
        if (!value) return;
        if (!isAllowedImage(value)) {
            showToast("Image must be an https:// URL or a local /path.", "error");
            return;
        }
        setForm(f => {
            if (f.images.length >= MAX_IMAGES) {
                showToast(`At most ${MAX_IMAGES} images per product.`, "error");
                return f;
            }
            if (f.images.includes(value)) {
                showToast("That image is already in the gallery.", "error");
                return f;
            }
            const gallery = [...f.images, value];
            return { ...f, images: gallery, image: f.image.trim() || gallery[0] };
        });
        setImageUrl("");
    }

    function removeImage(index: number) {
        setForm(f => {
            const gallery = f.images.filter((_, i) => i !== index);
            return { ...f, images: gallery, image: gallery[0] ?? "" };
        });
    }

    function setCover(index: number) {
        setForm(f => {
            if (index <= 0 || index >= f.images.length) return f;
            const gallery = [f.images[index], ...f.images.filter((_, i) => i !== index)];
            return { ...f, images: gallery, image: gallery[0] };
        });
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        const gallery = form.images.map(s => s.trim()).filter(Boolean);
        const cover = form.image.trim() || gallery[0] || "";
        if (!form.name.trim() || !form.price || !cover || !form.buyingPrice) {
            showToast("Name, price, buying price and at least one image are required.", "error");
            return;
        }
        if (!isAllowedImage(cover) || gallery.some(g => !isAllowedImage(g))) {
            showToast("Images must be uploads, https:// URLs or local /paths.", "error");
            return;
        }
        const category = slugifyCategory(form.category);
        if (category.length < 2) {
            showToast("Category must be at least 2 characters.", "error");
            return;
        }
        const stockNum = Math.max(0, Math.floor(Number(form.stock)));
        if (!Number.isFinite(stockNum)) {
            showToast("Stock must be a number.", "error");
            return;
        }
        const priceNum = Number(form.price);
        if (!Number.isFinite(priceNum) || priceNum < 0) {
            showToast("Original price must be a valid number.", "error");
            return;
        }
        const buyingNum = Number(form.buyingPrice);
        if (form.buyingPrice.trim() === "" || !Number.isFinite(buyingNum) || buyingNum < 0) {
            showToast("Buying price is required and must be a valid number.", "error");
            return;
        }
        let discountNum: number | null = null;
        if (form.discountPrice.trim() !== "") {
            discountNum = Number(form.discountPrice);
            if (!Number.isFinite(discountNum) || discountNum < 0) {
                showToast("Discount must be a valid number or left empty.", "error");
                return;
            }
            if (discountNum >= priceNum) {
                showToast("Discount (RWF off) must be lower than the original price (or left empty).", "error");
                return;
            }
        }
        const payload = {
            name: form.name.trim().slice(0, 255),
            category,
            price: priceNum,
            discountPrice: discountNum,
            buyingPrice: buyingNum,
            image: cover,
            images: [cover, ...gallery.filter(g => g !== cover)].slice(0, MAX_IMAGES),
            description: form.description.trim().slice(0, 2000),
            score: Number(form.score),
            stock: stockNum,
            sizes: form.sizes,
            colors: form.colors
        };
        try {
            if (editingId) {
                // Server-confirmed result: toast reports the stock actually stored,
                // so a silent non-update can never be reported as success.
                const saved = await updateProduct(editingId, payload);
                showToast(`Updated "${saved.name}" — stock is now ${saved.stock}.`, "success");
            } else {
                const saved = await createProduct(payload);
                showToast(`Published "${saved.name}" with ${saved.stock} in stock.`, "success");
            }
            setModalOpen(false);
            setLowStockNotified(false);
            await reload();
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Save failed.", "error");
        }
    }

    async function handleDelete(p: Product) {
        if (!window.confirm(`Are you sure you want to permanently delete "${p.name}"?`)) return;
        try {
            await deleteProduct(p.id);
            showToast(`Successfully deleted product: ${p.name}`, "success");
            await reload();
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Delete failed.", "error");
        }
    }

    return (
        <>
            <div className="dashboard-header">
                <div>
                    <h2 className="dashboard-title">Products Catalog</h2>
                    <p className="dashboard-subtitle">Add, modify or remove storefront product items</p>
                </div>
                <div className="dashboard-actions">
                    <button className="btn btn-primary products-add-button" onClick={openAdd}>
                        <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
                        Add Product
                    </button>
                </div>
            </div>

            {lowStock.length > 0 && (
                <div className="low-stock-banner" role="alert">
                    <strong>⚠ Low stock:</strong>{" "}
                    {lowStock.slice(0, 4).map(p => `${p.name} (${p.stock} left)`).join(" · ")}
                    {lowStock.length > 4 ? ` · +${lowStock.length - 4} more` : ""} — restock soon.
                </div>
            )}

            <div className="admin-page">
                <div className="products-catalog-wrap">
                    <div className="panel-header">
                        <h3 className="panel-title">Storefront Products Catalog</h3>
                        <span className="panel-badge highlight">{products.length} items live</span>
                    </div>
                    <div
                        className="admin-mobile-product-list"
                        role="region"
                        aria-label="Product list"
                        tabIndex={0}
                    >
                        {products.map(p => (
                            <article className="admin-mobile-product-card" key={`mobile-${p.id}`}>
                                <div className="admin-mobile-product-head">
                                    <img
                                        className="admin-mobile-product-image"
                                        src={p.image}
                                        alt={p.name}
                                        loading="lazy"
                                        onError={(e) => {
                                            (e.target as HTMLImageElement).src = "/image.jpg";
                                        }}
                                    />
                                    <div className="admin-mobile-product-copy">
                                        <span className="admin-mobile-category">{p.category}</span>
                                        <h4>{p.name}</h4>
                                        {hasDiscount(p) ? (
                                            <div className="admin-mobile-price">
                                                <s>{formatPrice(p.price)} RWF</s>
                                                <strong>{formatPrice(effectivePrice(p))} RWF</strong>
                                            </div>
                                        ) : (
                                            <strong className="admin-mobile-price">{formatPrice(p.price)} RWF</strong>
                                        )}
                                    </div>
                                </div>
                                {p.description && <p className="admin-mobile-description">{p.description}</p>}
                                <div className="admin-mobile-product-meta">
                                    <span className={`admin-stock-badge ${p.stock <= 0 ? "out" : p.stock <= 5 ? "low" : "healthy"}`}>
                                        {p.stock <= 0 ? "Out of stock" : p.stock <= 5 ? `${p.stock} low stock` : `${p.stock} in stock`}
                                    </span>
                                    {(p.sizes ?? []).length > 0 && <span>Sizes: {p.sizes!.join(", ")}</span>}
                                    {(p.colors ?? []).length > 0 && <span>Colors: {p.colors!.join(", ")}</span>}
                                </div>
                                <div className="admin-mobile-product-actions">
                                    <button type="button" className="btn-mini btn-mini-edit" onClick={() => openEdit(p)}>Edit</button>
                                    <button type="button" className="btn-mini btn-mini-delete" onClick={() => handleDelete(p)}>Delete</button>
                                </div>
                            </article>
                        ))}
                        {products.length === 0 && (
                            <p className="admin-mobile-empty">No products registered in catalog.</p>
                        )}
                    </div>
                    <div className="table-container">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Product Item Details</th>
                                    <th>Category</th>
                                    <th>Price</th>
                                    <th>Stock</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {products.map(p => (
                                    <tr key={p.id}>
                                        <td>
                                            <div className="catalogue-item-desc">
                                                <img
                                                    className="catalogue-thumbnail"
                                                    src={p.image}
                                                    alt={p.name}
                                                    loading="lazy"
                                                    onError={(e) => {
                                                        (e.target as HTMLImageElement).src = "/image.jpg";
                                                    }}
                                                />
                                                <div className="catalogue-item-info">
                                                    <span className="catalogue-item-name">{p.name}</span>
                                                    <span className="catalogue-item-sub">{p.description}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <span className="badge-item-cat">{p.category}</span>
                                            {(p.sizes ?? []).length > 0 && (
                                                <div className="catalogue-item-sub">Sizes: {p.sizes!.join(", ")}</div>
                                            )}
                                            {(p.colors ?? []).length > 0 && (
                                                <div className="catalogue-item-sub">Colors: {p.colors!.join(", ")}</div>
                                            )}
                                            <div className="catalogue-item-sub">Buy: {formatPrice(p.buyingPrice ?? 0)} RWF</div>
                                        </td>
                                        <td>
                                            {hasDiscount(p) ? (
                                                <span className="price-sale">
                                                    <s className="price-original">{formatPrice(p.price)} RWF</s>
                                                    <strong className="price-discounted">{formatPrice(effectivePrice(p))} RWF</strong>
                                                    <span className="sale-badge">-{discountPercent(p)}%</span>
                                                </span>
                                            ) : (
                                                <strong>{formatPrice(p.price)} RWF</strong>
                                            )}
                                        </td>
                                        <td>
                                            {p.stock <= 0
                                                ? <span className="short-payment-tag">Out of stock</span>
                                                : p.stock <= 5
                                                    ? <strong style={{ color: "#b45309" }}>{p.stock} left</strong>
                                                    : <strong>{p.stock}</strong>}
                                        </td>
                                        <td>
                                            <div className="btn-actions-cell">
                                                <button type="button" className="btn-mini btn-mini-edit" onClick={() => openEdit(p)}>Edit</button>
                                                <button type="button" className="btn-mini btn-mini-delete" onClick={() => handleDelete(p)}>Delete</button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {products.length === 0 && (
                                    <tr>
                                        <td colSpan={5} style={{ textAlign: "center", padding: "24px", color: "var(--text-muted)" }}>
                                            No products registered in catalog.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {modalOpen && (
                <div
                    className="modal-backdrop product-modal-backdrop"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="product-modal-title"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setModalOpen(false);
                    }}
                >
                    <div className="modal-box product-modal-box">
                        <div className="product-modal-header">
                            <h3 className="modal-title" id="product-modal-title">{editingId ? "Modify Product Details" : "Introduce New Product Item"}</h3>
                            <button className="modal-close-btn" type="button" aria-label="Close product form" onClick={() => setModalOpen(false)}>&times;</button>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label htmlFor="prod-name">Product Name</label>
                                <input
                                    id="prod-name"
                                    className="form-control"
                                    placeholder="Premium Linen Beach Shirt"
                                    value={form.name}
                                    onChange={e => setForm({ ...form, name: e.target.value })}
                                    maxLength={255}
                                    required
                                />
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label htmlFor="prod-category">Category (pick or type a new one)</label>
                                    <input
                                        id="prod-category"
                                        className="form-control"
                                        list="prod-category-options"
                                        placeholder="e.g. women, kids-shoes…"
                                        value={form.category}
                                        onChange={e => setForm({ ...form, category: e.target.value })}
                                        maxLength={30}
                                        required
                                    />
                                    <datalist id="prod-category-options">
                                        {knownCategories.map(c => (
                                            <option key={c} value={c} />
                                        ))}
                                    </datalist>
                                </div>
                                <div className="form-group">
                                    <label htmlFor="prod-price">Original Price (RWF)</label>
                                    <input
                                        id="prod-price"
                                        type="number"
                                        min={0}
                                        max={100000000}
                                        className="form-control"
                                        placeholder="28000"
                                        value={form.price}
                                        onChange={e => setForm({ ...form, price: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label htmlFor="prod-discount">Discount (RWF off, optional)</label>
                                    <input
                                        id="prod-discount"
                                        type="number"
                                        min={0}
                                        max={100000000}
                                        className="form-control"
                                        placeholder="e.g. 1000 off"
                                        value={form.discountPrice}
                                        onChange={e => setForm({ ...form, discountPrice: e.target.value })}
                                    />
                                </div>
                                <div className="form-group">
                                    <label htmlFor="prod-buying">Buying Price (RWF, required)</label>
                                    <input
                                        id="prod-buying"
                                        type="number"
                                        min={0}
                                        max={100000000}
                                        className="form-control"
                                        placeholder="e.g. 18000"
                                        value={form.buyingPrice}
                                        onChange={e => setForm({ ...form, buyingPrice: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label htmlFor="prod-stock">Stock Quantity</label>
                                    <input
                                        id="prod-stock"
                                        type="number"
                                        min={0}
                                        max={1000000}
                                        step={1}
                                        className="form-control"
                                        value={form.stock}
                                        onChange={e => setForm({ ...form, stock: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label>Quality Score</label>
                                <StarSelector value={form.score} onChange={stars => setForm({ ...form, score: stars })} />
                            </div>

                            <div className="form-group">
                                <label>Available Sizes (tick all that apply)</label>
                                <div className="size-checkbox-grid">
                                    {[...new Set([...DEFAULT_SIZES, ...form.sizes])].map(size => (
                                        <label key={size} className={form.sizes.includes(size) ? "size-check selected" : "size-check"}>
                                            <input
                                                type="checkbox"
                                                checked={form.sizes.includes(size)}
                                                onChange={() => toggleSize(size)}
                                            />
                                            {size}
                                        </label>
                                    ))}
                                </div>
                                <div className="custom-size-row">
                                    <input
                                        className="form-control"
                                        placeholder="Custom size (e.g. 40, 3XL)…"
                                        value={customSize}
                                        maxLength={16}
                                        onChange={e => setCustomSize(e.target.value)}
                                        onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustomSize(); } }}
                                    />
                                    <button type="button" className="btn btn-outline" onClick={addCustomSize}>Add</button>
                                </div>
                                {form.sizes.length > 0 && (
                                    <small className="form-hint" style={{ color: "var(--text-muted)" }}>
                                        Selected: {form.sizes.join(", ")} — leave all unticked for no specific sizes.
                                    </small>
                                )}
                            </div>

                            <div className="form-group">
                                <label>Available Colors (tick all that apply)</label>
                                <div className="size-checkbox-grid">
                                    {[...new Set([...DEFAULT_COLORS, ...form.colors])].map(color => (
                                        <label key={color} className={form.colors.includes(color) ? "size-check selected" : "size-check"}>
                                            <input
                                                type="checkbox"
                                                checked={form.colors.includes(color)}
                                                onChange={() => toggleColor(color)}
                                            />
                                            {color}
                                        </label>
                                    ))}
                                </div>
                                <div className="custom-size-row">
                                    <input
                                        className="form-control"
                                        placeholder="Custom color (e.g. Teal)…"
                                        value={customColor}
                                        maxLength={32}
                                        onChange={e => setCustomColor(e.target.value)}
                                        onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustomColor(); } }}
                                    />
                                    <button type="button" className="btn btn-outline" onClick={addCustomColor}>Add</button>
                                </div>
                                {form.colors.length > 0 && (
                                    <small className="form-hint" style={{ color: "var(--text-muted)" }}>
                                        Selected: {form.colors.join(", ")} — leave all unticked for no specific colors.
                                    </small>
                                )}
                            </div>

                            <div className="form-group">
                                <label>Product Images (up to {MAX_IMAGES} — first = cover)</label>
                                {form.images.length > 0 && (
                                    <div className="gallery-thumbs">
                                        {form.images.map((src, i) => (
                                            <div key={`${i}-${src.slice(0, 24)}`} className="gallery-thumb">
                                                <img
                                                    src={src}
                                                    alt={`Product view ${i + 1}`}
                                                    onError={(e) => {
                                                        (e.target as HTMLImageElement).src = "/image.jpg";
                                                    }}
                                                />
                                                {i === 0 && <span className="gallery-cover-badge">Cover</span>}
                                                <div className="gallery-thumb-actions">
                                                    {i > 0 && (
                                                        <button type="button" className="btn-mini btn-mini-edit" onClick={() => setCover(i)}>Cover</button>
                                                    )}
                                                    <button type="button" className="btn-mini btn-mini-delete" onClick={() => removeImage(i)}>✕</button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <div className="image-upload-row">
                                    <button
                                        type="button"
                                        className="btn btn-outline"
                                        disabled={uploading || form.images.length >= MAX_IMAGES}
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        {uploading ? "Reading…" : "Upload from device"}
                                    </button>
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/gif"
                                        multiple
                                        hidden
                                        onChange={e => {
                                            void handleFilesPicked(e.target.files);
                                            e.target.value = "";
                                        }}
                                    />
                                    <small className="form-hint">{form.images.length}/{MAX_IMAGES} images</small>
                                </div>
                                <label htmlFor="prod-image" style={{ marginTop: 8 }}>Or paste an image URL (https:// or /image.jpg)</label>
                                <div className="custom-size-row">
                                    <input
                                        id="prod-image"
                                        className="form-control"
                                        placeholder="https://... or /image.jpg"
                                        value={imageUrl}
                                        onChange={e => setImageUrl(e.target.value)}
                                        maxLength={5000000}
                                    />
                                    <button type="button" className="btn btn-outline" onClick={addImageUrl}>Add</button>
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="prod-desc">Item Description</label>
                                <textarea
                                    id="prod-desc"
                                    className="form-control"
                                    rows={3}
                                    placeholder="Sartorial sophistication crafted with premium fabrics..."
                                    value={form.description}
                                    onChange={e => setForm({ ...form, description: e.target.value })}
                                    maxLength={2000}
                                    required
                                />
                            </div>

                            <div className="modal-footer">
                                <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
                                <button type="submit" className="btn btn-primary">
                                    {editingId ? "Save Changes" : "Add to Stock"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}
