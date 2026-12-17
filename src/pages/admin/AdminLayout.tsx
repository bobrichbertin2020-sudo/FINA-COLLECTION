/* -------------------------------------------------------------
 * KA COLLECTION - ADMIN LAYOUT (guard + sidebar  shell).
 * ------------------------------------------------------------- */

import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.js";
import { useToast } from "../../context/ToastContext.js";
import { getAuthToken } from "../../api.js";
import { ThemeToggle } from "../../components/ThemeToggle.js";

const NAV_ITEMS = [
    { to: "/admin", label: "Dashboard", end: true, icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="9" /><rect x="14" y="3" width="7" height="5" /><rect x="14" y="12" width="7" height="9" /><rect x="3" y="16" width="7" height="5" /></svg>
    ) },
    { to: "/admin/products", label: "Products", end: false, icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><polyline points="3.27 6.96 12 12.01 20.73 6.96" /><line x1="12" y1="22.08" x2="12" y2="12" /></svg>
    ) },
    { to: "/admin/stock", label: "Stock", end: false, icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" /><path d="M3 8l9 5 9-5" /><path d="M12 13v8" /></svg>
    ) },
    { to: "/admin/orders", label: "Orders", end: false, icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>
    ) },
    { to: "/admin/report", label: "Report", end: false, icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>
    ) },
    { to: "/admin/users", label: "Users", end: false, icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
    ) },
    { to: "/admin/settings", label: "Settings", end: false, icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" /></svg>
    ) }
];

export default function AdminLayout() {
    const { user, isAdmin, signOut } = useAuth();
    const { showToast } = useToast();
    const navigate = useNavigate();
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [profileMenuOpen, setProfileMenuOpen] = useState(false);
    const profileMenuRef = useRef<HTMLDivElement>(null);
    const profileTriggerRef = useRef<HTMLButtonElement>(null);

    // Guard: only signed-in admins WITH a backend token may stay here.
    // Without the JWT every seller-only API answers 401, so bounce early
    // with a clear message instead of showing empty tables.
    useEffect(() => {
        if (!user || !isAdmin) {
            navigate("/", { replace: true });
            return;
        }
        if (!getAuthToken()) {
            signOut();
            showToast("Your admin session expired. Please sign in again.", "error");
            navigate("/", { replace: true });
        }
    }, [user, isAdmin, navigate, signOut, showToast]);

    useEffect(() => {
        if (!sidebarOpen) return;
        document.body.classList.add("modal-open");
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") setSidebarOpen(false);
        };
        window.addEventListener("keydown", closeOnEscape);
        return () => {
            document.body.classList.remove("modal-open");
            window.removeEventListener("keydown", closeOnEscape);
        };
    }, [sidebarOpen]);

    useEffect(() => {
        if (!profileMenuOpen) return;
        const closeOnOutsideClick = (event: PointerEvent) => {
            if (event.target instanceof Node && !profileMenuRef.current?.contains(event.target)) {
                setProfileMenuOpen(false);
            }
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setProfileMenuOpen(false);
                profileTriggerRef.current?.focus();
            }
        };
        document.addEventListener("pointerdown", closeOnOutsideClick);
        document.addEventListener("keydown", closeOnEscape);
        return () => {
            document.removeEventListener("pointerdown", closeOnOutsideClick);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [profileMenuOpen]);

    if (!isAdmin) return null;

    const initials = `${user!.firstName.charAt(0)}${user!.lastName.charAt(0)}`.toUpperCase();

    return (
        <>
            <header className="app-header admin-mode">
                <div className="header-container">
                    <button
                        type="button"
                        className="admin-menu-button"
                        aria-label={sidebarOpen ? "Close admin navigation" : "Open admin navigation"}
                        aria-expanded={sidebarOpen}
                        onClick={() => setSidebarOpen(open => !open)}
                    >
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <line x1="4" y1="6" x2="20" y2="6" />
                            <line x1="4" y1="12" x2="20" y2="12" />
                            <line x1="4" y1="18" x2="20" y2="18" />
                        </svg>
                    </button>
                    <NavLink to="/" className="brand-logo" aria-label="Back to storefront">
                        <img src="/logo-mark.jpeg" alt="FINA Treasures Logo" className="brand-logo-img" />
                        <div className="logo-text">
                            <span className="logo-main">FINA</span>
                            <span className="logo-sub">COLLECTION</span>
                        </div>
                    </NavLink>
                    <div className="header-controls">
                        <ThemeToggle />
                        <NavLink to="/" className="footer-lang-btn admin-back-link">Storefront</NavLink>
                        <div className="profile-layout">
                            <div className="avatar-circle">{initials}</div>
                            <div className="admin-user-meta">
                                <span className="user-display-name">{user!.firstName} {user!.lastName}</span>
                                <span className="user-display-email">{user!.email}</span>
                            </div>
                            <button
                                className="sign-out-btn"
                                onClick={() => {
                                    signOut();
                                    navigate("/", { replace: true });
                                }}
                            >
                                Log Out
                            </button>
                        </div>
                        <div className="admin-mobile-profile" ref={profileMenuRef}>
                            <button
                                type="button"
                                ref={profileTriggerRef}
                                className="avatar-circle admin-mobile-profile-trigger"
                                aria-label={profileMenuOpen ? "Close admin profile menu" : "Open admin profile menu"}
                                aria-expanded={profileMenuOpen}
                                aria-controls="admin-mobile-profile-menu"
                                onClick={() => setProfileMenuOpen(open => !open)}
                            >
                                {initials}
                            </button>
                            {profileMenuOpen && (
                                <div
                                    id="admin-mobile-profile-menu"
                                    className="admin-mobile-profile-menu"
                                    aria-label="Admin profile"
                                >
                                    <div className="admin-mobile-profile-identity">
                                        <strong>{user!.firstName} {user!.lastName}</strong>
                                        <span>{user!.email}</span>
                                        <span className="user-role-pill admin">Admin</span>
                                    </div>
                                    <button
                                        type="button"
                                        className="admin-mobile-profile-action"
                                        onClick={() => {
                                            setProfileMenuOpen(false);
                                            navigate("/account");
                                        }}
                                    >
                                        Manage account
                                    </button>
                                    <button
                                        type="button"
                                        className="admin-mobile-profile-action logout"
                                        onClick={() => {
                                            signOut();
                                            setProfileMenuOpen(false);
                                            navigate("/", { replace: true });
                                        }}
                                    >
                                        Log out
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            <main className="app-main-content">
                <section className="seller-dashboard">
                    <div className="admin-shell">
                        <button
                            type="button"
                            className={`admin-sidebar-backdrop${sidebarOpen ? " open" : ""}`}
                            aria-label="Close admin navigation"
                            onClick={() => setSidebarOpen(false)}
                        />
                        <aside className={`admin-sidebar${sidebarOpen ? " open" : ""}`}>
                            <div className="sidebar-brand">
                                <div className="logo-accent">FT</div>
                                <div className="sidebar-brand-text">
                                    <strong>FINA Treasures</strong>
                                    <span>Admin Portal</span>
                                </div>
                            </div>
                            <nav className="sidebar-nav">
                                {NAV_ITEMS.map(item => (
                                    <NavLink
                                        key={item.to}
                                        to={item.to}
                                        end={item.end}
                                        className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
                                        onClick={() => setSidebarOpen(false)}
                                    >
                                        {item.icon}
                                        {item.label}
                                    </NavLink>
                                ))}
                            </nav>
                        </aside>

                        <div className="admin-main">
                            <Outlet />
                        </div>
                    </div>
                </section>
            </main>

            <footer className="site-footer admin-footer">
                <div className="footer-bottom">
                    <p className="footer-copy">&copy; 2026 FINA Treasures. Staff access only.</p>
                    <NavLink to="/" className="footer-lang-btn footer-admin-link">Return to Storefront</NavLink>
                </div>
            </footer>
        </>
    );
}
