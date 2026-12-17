/* -------------------------------------------------------------
 * KA COLLECTION - CHECKOUT MODAL (creates the buyer + order in PostgreSQL)
 * ------------------------------------------------------------- */

import { useEffect, useState } from "react";
import { fetchOrderWhatsAppNumber, placeOrder } from "../api.js";
import { useAuth } from "../context/AuthContext.js";
import { useToast } from "../context/ToastContext.js";
import { buildWhatsAppOrderUrl, formatPrice, normalizeRwPhone, validateEmail, validateRwPhone } from "../utils.js";
import { discountPercent, effectivePrice, hasDiscount, type Product } from "../types.js";

interface Props {
    product: Product | null;
    open: boolean;
    onClose: () => void;
    size?: string;
    color?: string;
}

export function CheckoutModal({ product, open, onClose, size, color }: Props) {
    const { user } = useAuth();
    const { showToast } = useToast();

    const [username, setUsername] = useState(user ? `${user.firstName} ${user.lastName}` : "");
    const [emailAddress, setEmailAddress] = useState(user?.email ?? "");
    const [contactNumber, setContactNumber] = useState("");
    const [address, setAddress] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [orderWhatsAppNumber, setOrderWhatsAppNumber] = useState("");

    useEffect(() => {
        let active = true;
        if (!open) return;
        fetchOrderWhatsAppNumber()
            .then(number => { if (active) setOrderWhatsAppNumber(number); })
            .catch(() => { if (active) setOrderWhatsAppNumber(""); });
        return () => { active = false; };
    }, [open]);

    if (!open || !product) return null;

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!product) return;
        setError(null);
        if (!username.trim() || !contactNumber.trim() || !address.trim()) {
            const message = "Please fill in your name, phone and delivery address.";
            setError(message);
            showToast(message, "error");
            return;
        }
        if (!validateEmail(emailAddress.trim())) {
            const message = "Please enter a valid email address.";
            setError(message);
            showToast(message, "error");
            return;
        }
        if (!validateRwPhone(contactNumber)) {
            const message = "Please enter a valid Rwanda phone number, e.g. +250788123456.";
            setError(message);
            showToast(message, "error");
            return;
        }

        setSubmitting(true);
        const whatsappNumber = validateRwPhone(orderWhatsAppNumber) ? orderWhatsAppNumber : "";
        let whatsappWindow: Window | null = null;
        try {
            if ((product.stock ?? 0) <= 0) {
                const message = "Sorry, this item is out of stock.";
                setError(message);
                showToast(message, "error");
                return;
            }
            whatsappWindow = whatsappNumber ? window.open("about:blank", "_blank") : null;
            if (whatsappWindow) whatsappWindow.opener = null;
            // Price/stock are resolved on the server from productId (never trust client).
            // The DB order is what the admin sees in /admin/orders.
            const order = await placeOrder({
                username: username.trim().slice(0, 100),
                contactNumber: normalizeRwPhone(contactNumber).slice(0, 20),
                emailAddress: emailAddress.trim().slice(0, 255),
                address: address.trim().slice(0, 1000),
                productId: product.id,
                quantity: 1,
                size: size?.slice(0, 16),
                color: color?.slice(0, 32)
            });
            if (whatsappNumber) {
                const url = buildWhatsAppOrderUrl(whatsappNumber, [order]);
                showToast("Order saved. Review the message and tap Send in WhatsApp.", "success");
                if (whatsappWindow && !whatsappWindow.closed) {
                    whatsappWindow.location.replace(url);
                } else {
                    window.location.assign(url);
                }
            } else {
                showToast(`Order placed! A confirmation email is on its way to ${emailAddress.trim()}. WhatsApp is not configured.`, "success");
            }
            onClose();
            setAddress("");
            setContactNumber("");
        } catch (err) {
            whatsappWindow?.close();
            // Surface the real server message inside the box (not just a toast).
            const message = err instanceof Error ? err.message : "Could not place the order.";
            setError(message);
            showToast(message, "error");
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="modal-backdrop" id="checkout-modal">
            <div className="modal-box checkout-modal-box">
                <button className="modal-close-btn" onClick={onClose}>&times;</button>
                <h3 className="modal-title">Complete your order</h3>
                <p className="modal-subtitle">
                    Ordering: <strong>{product.name}{size ? ` · Size ${size}` : ""}{color ? ` · ${color}` : ""}</strong> &mdash;{" "}
                    {hasDiscount(product) ? (
                        <><s>{formatPrice(product.price)} RWF</s> {formatPrice(effectivePrice(product))} RWF (-{discountPercent(product)}%)</>
                    ) : (
                        <>{formatPrice(effectivePrice(product))} RWF</>
                    )}
                </p>
                <p className="modal-subtitle">After the order is saved, review the prepared WhatsApp message and tap Send to contact the shop.</p>

                <form onSubmit={handleSubmit}>
                    <div className="form-row">
                        <div className="form-group">
                            <label htmlFor="checkout-name">Full Name</label>
                            <input
                                id="checkout-name"
                                className="form-control"
                                placeholder="Aline Mukamanzi"
                                value={username}
                                onChange={e => setUsername(e.target.value)}
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label htmlFor="checkout-email">Email Address</label>
                            <input
                                id="checkout-email"
                                type="email"
                                className="form-control"
                                placeholder="you@example.com"
                                value={emailAddress}
                                onChange={e => setEmailAddress(e.target.value)}
                                required
                            />
                        </div>
                    </div>

                    <div className="form-group">
                        <label htmlFor="checkout-phone">Phone Number</label>
                        <input
                            id="checkout-phone"
                            className="form-control"
                            placeholder="+250788123456"
                            inputMode="tel"
                            value={contactNumber}
                            onChange={e => setContactNumber(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="checkout-address">Delivery Address</label>
                        <textarea
                            id="checkout-address"
                            className="form-control"
                            rows={3}
                            placeholder="Sector, District, City... e.g. Kiyovu Street 14, Nyarugenge, Kigali"
                            value={address}
                            onChange={e => setAddress(e.target.value)}
                            required
                        />
                    </div>

                    {error && <div className="form-error" role="alert">{error}</div>}

                    <div className="modal-footer">
                        <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={submitting}>
                            {submitting ? "Placing Order..." : `Pay ${formatPrice(effectivePrice(product))} RWF`}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
