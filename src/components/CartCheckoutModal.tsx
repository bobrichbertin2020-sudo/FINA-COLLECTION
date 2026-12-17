import { useEffect, useState } from "react";
import { useCart } from "../context/CartContext.js";
import { useToast } from "../context/ToastContext.js";
import { useAuth } from "../context/AuthContext.js";
import { fetchOrderWhatsAppNumber, placeOrdersBatch } from "../api.js";
import { buildWhatsAppOrderUrl, formatPrice, normalizeRwPhone, validateEmail, validateRwPhone } from "../utils.js";
import { effectivePrice } from "../types.js";

interface Props { open: boolean; onClose: () => void; }

export function CartCheckoutModal({ open, onClose }: Props) {
    const { selectedItems, removeFromCart, updateQuantity, clearSelection } = useCart();
    const { showToast } = useToast();
    const { user } = useAuth();
    const [name, setName] = useState(user ? `${user.firstName} ${user.lastName}` : "");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState(user?.email ?? "");
    const [location, setLocation] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [orderWhatsAppNumber, setOrderWhatsAppNumber] = useState("");
    useEffect(() => {
        if (!open) return;
        setName(current => current.trim() ? current : user ? `${user.firstName} ${user.lastName}` : "");
        setEmail(current => current.trim() ? current : user?.email ?? "");
        document.body.classList.add("modal-open");
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape" && !submitting) onClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => {
            document.body.classList.remove("modal-open");
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [open, onClose, submitting]);
    useEffect(() => {
        let active = true;
        if (!open) return;
        fetchOrderWhatsAppNumber()
            .then(number => { if (active) setOrderWhatsAppNumber(number); })
            .catch(() => { if (active) setOrderWhatsAppNumber(""); });
        return () => { active = false; };
    }, [open]);
    if (!open) return null;

    const total = selectedItems.reduce((sum, item) => sum + effectivePrice(item.product) * item.quantity, 0);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setError(null);
        if (selectedItems.length === 0) {
            const message = "Select at least one item from your bag.";
            setError(message);
            showToast(message, "error");
            return;
        }
        if (!name.trim() || !phone.trim() || !email.trim() || !location.trim()) {
            const message = "Please fill in your name, phone, email and delivery location.";
            setError(message);
            showToast(message, "error");
            return;
        }
        if (!validateEmail(email.trim())) {
            const message = "Please enter a valid email address.";
            setError(message);
            showToast(message, "error");
            return;
        }
        if (!validateRwPhone(phone)) {
            const message = "Please enter a valid Rwanda phone number, e.g. +250788123456.";
            setError(message);
            showToast(message, "error");
            return;
        }
        setSubmitting(true);
        const whatsappNumber = validateRwPhone(orderWhatsAppNumber) ? orderWhatsAppNumber : "";
        const whatsappWindow = whatsappNumber ? window.open("about:blank", "_blank") : null;
        if (whatsappWindow) whatsappWindow.opener = null;
        try {
            // One backend call for the whole bag. The backend records every line
            // as a real order AND emails the shop admin plus your confirmation,
            // so there is nothing extra to send.
            const orders = await placeOrdersBatch({
                username: name.trim().slice(0, 100),
                contactNumber: normalizeRwPhone(phone).slice(0, 20),
                emailAddress: email.trim().slice(0, 255),
                address: location.trim().slice(0, 1000),
                items: selectedItems.map(item => ({
                    productId: item.product.id,
                    quantity: item.quantity,
                    size: item.size?.slice(0, 16),
                    color: item.color?.slice(0, 32)
                }))
            });
            const orderedCount = selectedItems.length;
            if (whatsappNumber) {
                const url = buildWhatsAppOrderUrl(whatsappNumber, orders);
                showToast(`Order saved (${orderedCount} item${orderedCount > 1 ? "s" : ""}). Review the message and tap Send in WhatsApp.`, "success");
                if (whatsappWindow && !whatsappWindow.closed) {
                    whatsappWindow.location.replace(url);
                } else {
                    window.location.assign(url);
                }
            } else {
                showToast(`Order placed (${orderedCount} item${orderedCount > 1 ? "s" : ""})! A confirmation email is on its way to ${email.trim()}. WhatsApp is not configured.`, "success");
            }
            selectedItems.forEach(item => removeFromCart(item.product.id, item.size, item.color));
            clearSelection();
            onClose();
        } catch (err) {
            whatsappWindow?.close();
            // Bag is kept intact so the buyer can fix quantities and retry.
            // The real server message stays visible inside the box.
            const message = err instanceof Error ? err.message : "Could not record the order.";
            setError(message);
            showToast(message, "error");
        } finally {
            setSubmitting(false);
        }
    }

    return <div className="modal-backdrop checkout-backdrop" role="dialog" aria-modal="true" aria-labelledby="cart-checkout-title" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
        <div className="modal-box cart-checkout-box">
            <button className="modal-close-btn" onClick={onClose} aria-label="Close checkout">&times;</button>
            <h3 className="modal-title" id="cart-checkout-title">Confirm your order</h3>
            <p className="modal-subtitle">Review every item, confirm quantities, then enter delivery details. After saving, review the prepared WhatsApp message and tap Send to contact the shop.</p>
            {selectedItems.length > 0 && (
                <div className="bag-review-list" style={{ marginBottom: 12 }}>
                    {selectedItems.map(item => (
                        <div className="bag-review-item" key={`${item.product.id}-${item.size ?? "none"}-${item.color ?? "none"}`}>
                            <img
                                className="bag-review-image"
                                src={item.product.image || "/image.jpg"}
                                alt={item.product.name}
                                onError={(event) => { event.currentTarget.src = "/image.jpg"; }}
                            />
                            <div className="bag-review-details">
                                <strong>{item.product.name}</strong>
                                {(item.size || item.color) && (
                                    <span>{[item.size ? `Size ${item.size}` : "", item.color ? `Color ${item.color}` : ""].filter(Boolean).join(" · ")}</span>
                                )}
                                <b>{formatPrice(effectivePrice(item.product))} RWF</b>
                            </div>
                            <div className="bag-review-actions">
                                <div className="bag-quantity-control" aria-label={`Quantity for ${item.product.name}`}>
                                    <button type="button" className="btn btn-outline btn-mini" aria-label="Decrease quantity" onClick={() => updateQuantity(item.product.id, item.size, item.color, item.quantity - 1)}>−</button>
                                    <b aria-live="polite">×{item.quantity}</b>
                                    <button type="button" className="btn btn-outline btn-mini" aria-label="Increase quantity" disabled={item.quantity >= (item.product.stock ?? 1)} onClick={() => updateQuantity(item.product.id, item.size, item.color, item.quantity + 1)}>+</button>
                                </div>
                                <button type="button" className="bag-remove-button" aria-label={`Remove ${item.product.name}`} onClick={() => removeFromCart(item.product.id, item.size, item.color)}>Remove</button>
                            </div>
                        </div>
                    ))}
                    <div className="bag-review-total"><span>Order total</span><strong>{formatPrice(total)} RWF</strong></div>
                </div>
            )}
            <form onSubmit={submit}>
                <div className="form-group"><label htmlFor="cart-name">Full name</label><input id="cart-name" className="form-control" value={name} onChange={e => setName(e.target.value)} required /></div>
                <div className="form-row"><div className="form-group"><label htmlFor="cart-phone">Phone number</label><input id="cart-phone" className="form-control" placeholder="+250788123456" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} required /></div><div className="form-group"><label htmlFor="cart-email">Email</label><input id="cart-email" type="email" className="form-control" value={email} onChange={e => setEmail(e.target.value)} required /></div></div>
                <div className="form-group"><label htmlFor="cart-location">Delivery location</label><textarea id="cart-location" className="form-control" rows={3} value={location} onChange={e => setLocation(e.target.value)} placeholder="Street, sector, district, city" required /></div>
                {error && <div className="form-error" role="alert">{error}</div>}
                <div className="modal-footer"><button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary" disabled={submitting || selectedItems.length === 0}>{submitting ? "Placing order…" : `Place order (${formatPrice(total)} RWF)`}</button></div>
            </form>
        </div>
    </div>;
}
