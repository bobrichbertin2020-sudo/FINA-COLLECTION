/* -------------------------------------------------------------
 * KA COLLECTION - BUYER ACCOUNT SETTINGS (/account)
 * One tab per category. Profile + password live on the server;
 * addresses, MoMo details and notification prefs stay on this device.
 * ------------------------------------------------------------- */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    changePassword,
    deleteMe,
    fetchMe,
    updateMe,
    type MyProfile
} from "../api.js";
import { Footer } from "../components/Footer.js";
import { Header } from "../components/Header.js";
import { LoginModal } from "../components/LoginModal.js";
import { normalizeRwPhone, validateRwPhone } from "../utils.js";
import { useAuth } from "../context/AuthContext.js";
import { useToast } from "../context/ToastContext.js";

type Tab = "profile" | "password" | "addresses" | "payment" | "notifications" | "privacy";

const TABS: { value: Tab; label: string }[] = [
    { value: "profile", label: "Profile" },
    { value: "password", label: "Password" },
    { value: "addresses", label: "Addresses" },
    { value: "payment", label: "Payment" },
    { value: "notifications", label: "Notifications" },
    { value: "privacy", label: "Privacy" }
];

const TITLES: Record<Tab, string> = {
    profile: "Name, phone, photo and email",
    password: "Change your sign-in password",
    addresses: "Saved delivery addresses on this device",
    payment: "Mobile Money details on this device",
    notifications: "What the shop may send you",
    privacy: "Your data, marketing consent and account deletion"
};

const PHOTO_KEY = "ka_buyer_profile_photo";
const ADDRESSES_KEY = "ka_addresses";
const MOMO_KEY = "ka_momo";
const NOTIFS_KEY = "ka_buyer_notifs";

interface SavedAddress {
    id: string;
    label: string;
    address: string;
}

function readJson<T>(key: string, fallback: T): T {
    try {
        const raw = localStorage.getItem(key);
        return raw ? { ...fallback, ...(JSON.parse(raw) as Partial<T>) } as T : fallback;
    } catch {
        return fallback;
    }
}

function readList(key: string): SavedAddress[] {
    try {
        const raw = localStorage.getItem(key);
        const list = raw ? (JSON.parse(raw) as SavedAddress[]) : [];
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

function EyeButton({ show, onToggle }: { show: boolean; onToggle: () => void }) {
    return (
        <button type="button" aria-label={show ? "Hide password" : "Show password"}
            onClick={onToggle}
            style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", padding: 4 }}>
            {show ? "🙈" : "👁"}
        </button>
    );
}

function ProfileTab() {
    const { showToast } = useToast();
    const { user } = useAuth();
    const [profile, setProfile] = useState<MyProfile | null>(null);
    const [username, setUsername] = useState("");
    const [phone, setPhone] = useState("");
    const [photo, setPhoto] = useState(() => {
        try {
            return localStorage.getItem(PHOTO_KEY) ?? "";
        } catch {
            return "";
        }
    });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        fetchMe()
            .then(me => {
                setProfile(me);
                setUsername(me.username);
                setPhone(me.contactNumber === "Not provided" ? "" : me.contactNumber);
            })
            .catch(err => showToast(err instanceof Error ? err.message : "Could not load profile.", "error"));
    }, [showToast]);

    async function handlePhoto(file: File | undefined) {
        if (!file) return;
        if (file.size > 500 * 1024) {
            showToast("Photo must be under 500KB.", "error");
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const url = String(reader.result ?? "");
            setPhoto(url);
            try {
                localStorage.setItem(PHOTO_KEY, url);
            } catch {
                /* ignore */
            }
        };
        reader.readAsDataURL(file);
    }

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (username.trim().length < 2) {
            showToast("Name must be at least 2 characters.", "error");
            return;
        }
        if (phone.trim() && !validateRwPhone(phone)) {
            showToast("Please enter a valid Rwanda phone number, e.g. +250788123456.", "error");
            return;
        }
        setSaving(true);
        try {
            const me = await updateMe({ username: username.trim(), contactNumber: phone.trim() ? normalizeRwPhone(phone) : "Not provided" });
            setProfile(me);
            showToast("Profile updated.", "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not update profile.", "error");
        } finally {
            setSaving(false);
        }
    }

    return (
        <form onSubmit={save}>
            <div className="form-row">
                <div className="form-group" style={{ maxWidth: 140 }}>
                    <label>Photo</label>
                    {photo
                        ? <img src={photo} alt="Profile" style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover" }} />
                        : <div className="user-detail-pop-avatar" style={{ width: 72, height: 72, fontSize: 28 }}>
                            {(username || user?.email || "?").slice(0, 1).toUpperCase()}
                        </div>}
                    <input type="file" accept="image/*" className="form-control" style={{ marginTop: 8 }}
                        onChange={e => { void handlePhoto(e.target.files?.[0]); }} />
                </div>
                <div className="form-group">
                    <label htmlFor="acct-name">Full Name</label>
                    <input id="acct-name" className="form-control" value={username} onChange={e => setUsername(e.target.value)} maxLength={100} required />
                </div>
            </div>
            <div className="form-row">
                <div className="form-group">
                    <label htmlFor="acct-email">Email (cannot be changed)</label>
                    <input id="acct-email" className="form-control" value={profile?.emailAddress ?? user?.email ?? ""} disabled />
                </div>
                <div className="form-group">
                    <label htmlFor="acct-phone">Phone</label>
                    <input id="acct-phone" className="form-control" value={phone} onChange={e => setPhone(e.target.value)} maxLength={20} placeholder="+250788123456" />
                </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving…" : "Save Profile"}
            </button>
        </form>
    );
}

function PasswordTab() {
    const { showToast } = useToast();
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [showCurrent, setShowCurrent] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [saving, setSaving] = useState(false);

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (newPassword.length < 8) {
            showToast("New password must be at least 8 characters.", "error");
            return;
        }
        setSaving(true);
        try {
            const res = await changePassword({ currentPassword: currentPassword || undefined, newPassword });
            showToast(res.message || "Password updated.", "success");
            setCurrentPassword("");
            setNewPassword("");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not change password.", "error");
        } finally {
            setSaving(false);
        }
    }

    return (
        <form onSubmit={save}>
            <div className="form-group">
                <label htmlFor="acct-current">Current Password (leave empty for first-time setup)</label>
                <div style={{ position: "relative" }}>
                    <input id="acct-current" type={showCurrent ? "text" : "password"} className="form-control"
                        value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} style={{ paddingRight: 40 }} autoComplete="current-password" />
                    <EyeButton show={showCurrent} onToggle={() => setShowCurrent(v => !v)} />
                </div>
            </div>
            <div className="form-group">
                <label htmlFor="acct-new">New Password (min 8 characters)</label>
                <div style={{ position: "relative" }}>
                    <input id="acct-new" type={showNew ? "text" : "password"} className="form-control"
                        value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={8} maxLength={128}
                        style={{ paddingRight: 40 }} autoComplete="new-password" required />
                    <EyeButton show={showNew} onToggle={() => setShowNew(v => !v)} />
                </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Updating…" : "Change Password"}
            </button>
        </form>
    );
}

function AddressesTab() {
    const { showToast } = useToast();
    const [addresses, setAddresses] = useState<SavedAddress[]>(() => readList(ADDRESSES_KEY));
    const [label, setLabel] = useState("");
    const [value, setValue] = useState("");

    useEffect(() => {
        try {
            localStorage.setItem(ADDRESSES_KEY, JSON.stringify(addresses));
        } catch {
            /* ignore */
        }
    }, [addresses]);

    function add(e: React.FormEvent) {
        e.preventDefault();
        if (!label.trim() || value.trim().length < 5) {
            showToast("Give the address a label and at least 5 characters.", "error");
            return;
        }
        setAddresses(prev => [...prev,
            { id: `addr-${Date.now()}`, label: label.trim().slice(0, 40), address: value.trim().slice(0, 500) }]);
        setLabel("");
        setValue("");
    }

    return (
        <>
            {addresses.map(a => (
                <div className="form-row" key={a.id}>
                    <div className="form-group"><strong>{a.label}</strong><div className="catalogue-item-sub">{a.address}</div></div>
                    <div className="form-group" style={{ maxWidth: 120 }}>
                        <button type="button" className="btn btn-outline btn-mini"
                            onClick={() => setAddresses(prev => prev.filter(x => x.id !== a.id))}>Remove</button>
                    </div>
                </div>
            ))}
            {addresses.length === 0 && <p className="dashboard-subtitle">No saved addresses yet.</p>}
            <form onSubmit={add}>
                <div className="form-row">
                    <div className="form-group">
                        <label htmlFor="acct-addr-label">Label</label>
                        <input id="acct-addr-label" className="form-control" value={label} onChange={e => setLabel(e.target.value)} placeholder="Home" maxLength={40} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="acct-addr">Address</label>
                        <input id="acct-addr" className="form-control" value={value} onChange={e => setValue(e.target.value)} placeholder="Street, sector, district, city" maxLength={500} />
                    </div>
                    <div className="form-group" style={{ maxWidth: 140, alignSelf: "flex-end" }}>
                        <button type="submit" className="btn btn-primary btn-mini">Add</button>
                    </div>
                </div>
            </form>
        </>
    );
}

function PaymentTab() {
    const [momo, setMomo] = useState(() => readJson(MOMO_KEY, { name: "", number: "" }));
    const { showToast } = useToast();

    function save(e: React.FormEvent) {
        e.preventDefault();
        try {
            localStorage.setItem(MOMO_KEY, JSON.stringify(momo));
            showToast("Mobile Money details saved on this device.", "success");
        } catch {
            showToast("Could not save.", "error");
        }
    }

    return (
        <form onSubmit={save}>
            <div className="form-row">
                <div className="form-group">
                    <label htmlFor="acct-momo-name">Account Name</label>
                    <input id="acct-momo-name" className="form-control" value={momo.name} onChange={e => setMomo({ ...momo, name: e.target.value })} maxLength={100} />
                </div>
                <div className="form-group">
                    <label htmlFor="acct-momo-number">MoMo Number</label>
                    <input id="acct-momo-number" className="form-control" value={momo.number} onChange={e => setMomo({ ...momo, number: e.target.value })} maxLength={20} />
                </div>
            </div>
            <p className="dashboard-subtitle">Only the name/number are kept for faster checkout — no PINs, ever. Card payments are not stored.</p>
            <button type="submit" className="btn btn-primary">Save Payment Details</button>
        </form>
    );
}

function NotificationsTab() {
    const { showToast } = useToast();
    const [notifs, setNotifs] = useState(() =>
        readJson(NOTIFS_KEY, { orderUpdates: true, promotions: false, newsletter: false }));

    function save(e: React.FormEvent) {
        e.preventDefault();
        try {
            localStorage.setItem(NOTIFS_KEY, JSON.stringify(notifs));
            showToast("Notification preferences saved.", "success");
        } catch {
            showToast("Could not save.", "error");
        }
    }

    return (
        <form onSubmit={save}>
            {([
                ["orderUpdates", "Order updates"],
                ["promotions", "Promotions"],
                ["newsletter", "Newsletter emails"]
            ] as const).map(([key, label]) => (
                <div className="form-group" key={key}>
                    <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <input type="checkbox" checked={notifs[key]} onChange={e => setNotifs({ ...notifs, [key]: e.target.checked })} /> {label}
                    </label>
                </div>
            ))}
            <button type="submit" className="btn btn-primary">Save Preferences</button>
        </form>
    );
}

function PrivacyTab() {
    const { showToast } = useToast();
    const { signOut } = useAuth();
    const navigate = useNavigate();
    const [consent, setConsent] = useState(() => readJson(NOTIFS_KEY, { marketingConsent: false }).marketingConsent);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);

    function saveConsent(e: React.FormEvent) {
        e.preventDefault();
        try {
            const current = readJson(NOTIFS_KEY, { orderUpdates: true, promotions: false, newsletter: false, marketingConsent: false });
            localStorage.setItem(NOTIFS_KEY, JSON.stringify({ ...current, marketingConsent: consent }));
            showToast("Marketing consent saved.", "success");
        } catch {
            showToast("Could not save.", "error");
        }
    }

    function handleExport() {
        const data = {
            addresses: readList(ADDRESSES_KEY),
            momo: readJson(MOMO_KEY, { name: "", number: "" }),
            notifs: readJson(NOTIFS_KEY, {}),
            exportedAt: new Date().toISOString()
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "ka-collection-my-data.json";
        a.click();
        URL.revokeObjectURL(url);
    }

    async function handleDelete() {
        if (!confirmDelete) {
            setConfirmDelete(true);
            return;
        }
        setDeleting(true);
        try {
            await deleteMe();
            signOut();
            navigate("/", { replace: true });
            showToast("Your account was deleted.", "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not delete account.", "error");
        } finally {
            setDeleting(false);
        }
    }

    return (
        <>
            <form onSubmit={saveConsent}>
                <div className="form-group">
                    <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> I agree to marketing messages
                    </label>
                </div>
                <button type="submit" className="btn btn-primary">Save Consent</button>
            </form>
            <div className="form-row" style={{ marginTop: 16 }}>
                <div className="form-group">
                    <button type="button" className="btn btn-outline" onClick={handleExport}>Download My Data</button>
                </div>
                <div className="form-group">
                    <button type="button" className="btn btn-outline" disabled={deleting}
                        style={{ color: confirmDelete ? "#b91c1c" : undefined }}
                        onClick={() => { void handleDelete(); }}>
                        {deleting ? "Deleting…" : confirmDelete ? "Click again to confirm deletion" : "Delete My Account"}
                    </button>
                            {confirmDelete && !deleting && (
                                <p className="dashboard-subtitle">Accounts with pending orders cannot be deleted — contact support instead.</p>
                            )}
                </div>
            </div>
        </>
    );
}

export function AccountPage() {
    const { user, isAdmin } = useAuth();
    const navigate = useNavigate();
    const [tab, setTab] = useState<Tab>("profile");
    const [loginOpen, setLoginOpen] = useState(false);

    useEffect(() => {
        if (!user) navigate("/", { replace: true });
    }, [user, navigate]);

    if (!user) return null;

    return (
        <>
            <Header activeCategory="all" onSelectCategory={() => navigate("/")} onOpenLogin={() => setLoginOpen(true)} />
            <main className="account-page">
                <div className="account-hero">
                    <div className="account-avatar">
                        {(user.firstName || user.email).slice(0, 1).toUpperCase()}
                    </div>
                    <div className="account-hero-info">
                        <h2>{user.firstName} {user.lastName}</h2>
                        <p>{user.email}</p>
                        <span className={`user-role-pill${isAdmin ? " admin" : ""}`}>{isAdmin ? "Admin" : "Buyer"}</span>
                    </div>
                    {isAdmin && (
                        <button className="btn btn-outline" onClick={() => navigate("/admin")}>Admin Portal</button>
                    )}
                </div>

                <div className="account-tabs" role="tablist" aria-label="Account sections">
                    {TABS.map(t => (
                        <button
                            key={t.value}
                            type="button"
                            role="tab"
                            aria-selected={tab === t.value}
                            className={tab === t.value ? "account-tab active" : "account-tab"}
                            onClick={() => setTab(t.value)}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <section className="account-panel">
                    <div className="account-panel-head">
                        <div>
                            <h3>{TABS.find(t => t.value === tab)?.label}</h3>
                            <p>{TITLES[tab]}</p>
                        </div>
                        {(tab === "profile" || tab === "password")
                            ? <span className="panel-badge highlight">Saved on server</span>
                            : <span className="panel-badge highlight">This device</span>}
                    </div>
                    {tab === "profile" && <ProfileTab />}
                    {tab === "password" && <PasswordTab />}
                    {tab === "addresses" && <AddressesTab />}
                    {tab === "payment" && <PaymentTab />}
                    {tab === "notifications" && <NotificationsTab />}
                    {tab === "privacy" && <PrivacyTab />}
                </section>
            </main>
            <Footer onSelectCategory={() => navigate("/")} />
            <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
        </>
    );
}
