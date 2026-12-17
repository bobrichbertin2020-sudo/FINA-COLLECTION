/* -------------------------------------------------------------
 * KA COLLECTION - SITE FOOTER COMPONENT
 * ------------------------------------------------------------- */

import { useEffect, useState } from "react";
import { fetchProducts } from "../api.js";
import { DEFAULT_CATEGORIES } from "../types.js";

export function Footer({ onSelectCategory }: { onSelectCategory: (category: string) => void }) {
    const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);

    useEffect(() => {
        fetchProducts()
            .then(products => {
                const seen = [...new Set(products.map(p => p.category).filter(Boolean))];
                if (seen.length > 0) setCategories(seen.sort());
            })
            .catch(() => undefined);
    }, []);

    return (
        <footer className="site-footer">
            <div className="footer-inner">
                <div className="footer-brand-col">
                    <div className="footer-logo-wrap">
                        <img src="/logo-mark.jpeg" alt="FINA Treasures" className="footer-logo-img" />
                        <div>
                            <span className="footer-brand-name">FINA TREASURES</span>
                            <span className="footer-brand-tagline">FINA · A Promise of Quality</span>
                        </div>
                    </div>
                    <p className="footer-about-text">
                        Modern lifestyle brand offering carefully selected, stylish, high-quality pieces
                        for customers across Rwanda and online.
                    </p>
                    <p className="footer-location">Rwanda &amp; Online Orders</p>
                </div>

                <div className="footer-col">
                    <h5 className="footer-col-title">Shop</h5>
                    <ul className="footer-links">
                        {categories.map(cat => (
                            <li key={cat}>
                                <a
                                    href="#"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        onSelectCategory(cat);
                                        window.scrollTo({ top: 0, behavior: "smooth" });
                                    }}
                                >
                                    {cat.charAt(0).toUpperCase() + cat.slice(1)}'s Fashion
                                </a>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="footer-col">
                    <h5 className="footer-col-title">Contact Us</h5>
                    <ul className="footer-links">
                        <li><a href="https://wa.me/250791750757" target="_blank" rel="noreferrer">WhatsApp: +250 791 750 757</a></li>
                        <li><a href="https://www.instagram.com/" target="_blank" rel="noreferrer">Instagram: FINA Treasures</a></li>
                        <li><a href="https://www.tiktok.com/" target="_blank" rel="noreferrer">TikTok: FINA Treasures</a></li>
                    </ul>
                </div>

                <div className="footer-col footer-social-col">
                    <h5 className="footer-col-title">Follow Us</h5>
                    <p className="footer-social-cta">Stay updated on new arrivals &amp; exclusive deals!</p>
                    <div className="footer-social-icons" aria-label="FINA Treasures social media pages">
                        <a className="social-icon-btn instagram-btn" href="https://www.instagram.com/" target="_blank" rel="noreferrer" aria-label="Follow FINA Treasures on Instagram">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
                        </a>
                        <a className="social-icon-btn tiktok-btn" href="https://www.tiktok.com/" target="_blank" rel="noreferrer" aria-label="Follow FINA Treasures on TikTok">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4c.3 2.5 1.7 4 4 4v3c-1.5 0-2.8-.4-4-1.2V15a5 5 0 1 1-4.3-4.9v3.1a2 2 0 1 0 1.3 1.8V4H15Z" fill="currentColor" stroke="none" /></svg>
                        </a>
                        <a className="social-icon-btn whatsapp-btn" href="https://wa.me/250791750757" target="_blank" rel="noreferrer" aria-label="Chat with FINA Treasures on WhatsApp">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5Z" /><path d="M8.5 8.2c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4-.1.6l-.5.6c.5 1 1.3 1.8 2.3 2.3l.6-.5c.2-.2.4-.2.6-.1l1.6.7c.3.1.4.3.4.5v.5c0 .3-.1.5-.4.7-.5.3-1.1.4-1.7.2-2.8-.7-5-2.9-5.7-5.7-.2-.6-.1-1.2.2-1.7Z" fill="currentColor" stroke="none" /></svg>
                        </a>
                    </div>
                </div>
            </div>

            <div className="footer-bottom">
                <p className="footer-copy">&copy; 2026 FINA Treasures. All rights reserved. Rwanda &amp; East Africa.</p>
            </div>
        </footer>
    );
}
