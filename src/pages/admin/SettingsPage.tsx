/* -------------------------------------------------------------
 * KA COLLECTION - ADMIN SETTINGS (one page per category).
 * Preferences are stored on this device. Two-factor authentication
 * is not offered yet because it needs a backend flow first.
 * ------------------------------------------------------------- */

import { useEffect, useState } from "react";
import { getSessionTimeoutHours, setSessionTimeoutHours } from "../../context/AuthContext.js";
import { useToast } from "../../context/ToastContext.js";
import { fetchAdminOrderWhatsAppNumber, saveAdminOrderWhatsAppNumber } from "../../api.js";
import { normalizeRwPhone, validateRwPhone } from "../../utils.js";
import {
    DEFAULT_SETTINGS,
    loadStoreSettings,
    saveStoreSettings,
    type StoreSettings
} from "../../storeSettings.js";

type Section = "general" | "shipping" | "notifications" | "policies" | "integrations" | "security";

const SECTIONS: { value: Section; label: string }[] = [
    { value: "general", label: "General" },
    { value: "shipping", label: "Shipping" },
    { value: "notifications", label: "Notifications" },
    { value: "policies", label: "Policies" },
    { value: "integrations", label: "Integrations" },
    { value: "security", label: "Security" }
];

const TITLES: Record<Section, { title: string; subtitle: string }> = {
    general: { title: "General", subtitle: "Store name, logo, contact info and currency" },
    shipping: { title: "Shipping", subtitle: "Zones, rates and free-shipping threshold" },
    notifications: { title: "Notifications", subtitle: "Which admin emails get alerted" },
    policies: { title: "Policies", subtitle: "Return policy, terms and privacy text" },
    integrations: { title: "Integrations", subtitle: "Analytics and SMS provider keys" },
    security: { title: "Security", subtitle: "Admin session timeout" }
};

function readFileAsDataUrl(file: File, maxBytes: number): Promise<string> {
    return new Promise((resolve, reject) => {
        if (file.size > maxBytes) {
            reject(new Error(`Image must be under ${Math.round(maxBytes / 1024)}KB.`));
            return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Could not read image."));
        reader.readAsDataURL(file);
    });
}

/** Save one slice, keeping the other stored sections untouched. */
function saveSlice(patch: Partial<StoreSettings>) {
    saveStoreSettings({ ...loadStoreSettings(), ...patch });
}

const TIMEZONES = ["Africa/Kigali", "Africa/Nairobi", "UTC", "Europe/London", "America/New_York"];

function GeneralSection() {
    const { showToast } = useToast();
    const [s, setS] = useState(loadStoreSettings);

    function save(e: React.FormEvent) {
        e.preventDefault();
        saveSlice({
            storeName: s.storeName.trim() || DEFAULT_SETTINGS.storeName,
            supportPhone: s.supportPhone.trim(),
            supportEmail: s.supportEmail.trim(),
            address: s.address.trim(),
            timezone: s.timezone,
            currency: s.currency.trim() || DEFAULT_SETTINGS.currency,
            orderPrefix: s.orderPrefix.trim().toUpperCase() || "FINA",
            logo: s.logo,
            favicon: s.favicon
        });
        showToast("General settings saved.", "success");
    }

    async function handleFile(file: File | undefined, key: "logo" | "favicon") {
        if (!file) return;
        try {
            const url = await readFileAsDataUrl(file, 500 * 1024);
            setS(prev => ({ ...prev, [key]: url }));
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not read image.", "error");
        }
    }

    return (
        <form onSubmit={save}>
            <div className="form-row">
                <div className="form-group">
                    <label htmlFor="g-name">Store Name</label>
                    <input id="g-name" className="form-control" value={s.storeName} onChange={e => setS({ ...s, storeName: e.target.value })} maxLength={80} />
                </div>
                <div className="form-group">
                    <label htmlFor="g-phone">Contact Phone</label>
                    <input id="g-phone" className="form-control" value={s.supportPhone} onChange={e => setS({ ...s, supportPhone: e.target.value })} maxLength={20} />
                </div>
            </div>
            <div className="form-row">
                <div className="form-group">
                    <label htmlFor="g-email">Contact Email</label>
                    <input id="g-email" type="email" className="form-control" value={s.supportEmail} onChange={e => setS({ ...s, supportEmail: e.target.value })} maxLength={255} />
                </div>
                <div className="form-group">
                    <label htmlFor="g-address">Address</label>
                    <input id="g-address" className="form-control" value={s.address} onChange={e => setS({ ...s, address: e.target.value })} maxLength={255} />
                </div>
            </div>
            <div className="form-row">
                <div className="form-group">
                    <label htmlFor="g-tz">Timezone</label>
                    <select id="g-tz" className="form-control" value={s.timezone} onChange={e => setS({ ...s, timezone: e.target.value })}>
                        {TIMEZONES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                </div>
                <div className="form-group">
                    <label htmlFor="g-currency">Currency</label>
                    <input id="g-currency" className="form-control" value={s.currency} onChange={e => setS({ ...s, currency: e.target.value })} maxLength={8} />
                </div>
                <div className="form-group">
                    <label htmlFor="g-prefix">Order ID Prefix</label>
                    <input id="g-prefix" className="form-control" value={s.orderPrefix} onChange={e => setS({ ...s, orderPrefix: e.target.value })} maxLength={8} />
                </div>
            </div>
            <div className="form-row">
                <div className="form-group">
                    <label htmlFor="g-logo">Logo (image file)</label>
                    <input id="g-logo" type="file" accept="image/*" className="form-control" onChange={e => { void handleFile(e.target.files?.[0], "logo"); }} />
                    {s.logo && <img src={s.logo} alt="Logo preview" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 10, marginTop: 8 }} />}
                </div>
                <div className="form-group">
                    <label htmlFor="g-favicon">Favicon (image file)</label>
                    <input id="g-favicon" type="file" accept="image/*" className="form-control" onChange={e => { void handleFile(e.target.files?.[0], "favicon"); }} />
                    {s.favicon && <img src={s.favicon} alt="Favicon preview" style={{ width: 24, height: 24, marginTop: 8 }} />}
                </div>
            </div>
            <button type="submit" className="btn btn-primary">Save General</button>
        </form>
    );
}

function ShippingSection() {
    const { showToast } = useToast();
    const [threshold, setThreshold] = useState(loadStoreSettings().freeShippingThreshold);
    const [zones, setZones] = useState(loadStoreSettings().shippingZones);
    const currency = loadStoreSettings().currency;

    function save(e: React.FormEvent) {
        e.preventDefault();
        saveSlice({
            freeShippingThreshold: Math.max(0, Math.floor(threshold) || 0),
            shippingZones: zones
                .map(z => ({ name: z.name.trim(), rate: Math.max(0, Math.floor(z.rate) || 0) }))
                .filter(z => z.name.length > 0)
                .slice(0, 20)
        });
        showToast("Shipping settings saved.", "success");
    }

    return (
        <form onSubmit={save}>
            <div className="form-group">
                <label htmlFor="s-threshold">Free-shipping threshold ({currency})</label>
                <input id="s-threshold" type="number" min={0} className="form-control" value={threshold} onChange={e => setThreshold(Number(e.target.value))} />
            </div>
            <div className="form-group">
                <label>Shipping zones &amp; rates ({currency})</label>
                {zones.map((z, i) => (
                    <div className="form-row" key={i}>
                        <div className="form-group">
                            <input className="form-control" placeholder="Zone name" value={z.name} maxLength={60}
                                onChange={e => setZones(zones.map((old, j) => j === i ? { ...old, name: e.target.value } : old))} />
                        </div>
                        <div className="form-group">
                            <input className="form-control" type="number" min={0} placeholder="Rate" value={z.rate}
                                onChange={e => setZones(zones.map((old, j) => j === i ? { ...old, rate: Number(e.target.value) } : old))} />
                        </div>
                        <div className="form-group" style={{ maxWidth: 120 }}>
                            <button type="button" className="btn btn-outline btn-mini" onClick={() => setZones(zones.filter((_, j) => j !== i))}>Remove</button>
                        </div>
                    </div>
                ))}
                <button type="button" className="btn btn-outline btn-mini" onClick={() => setZones([...zones, { name: "", rate: 0 }])}>+ Add zone</button>
            </div>
            <button type="submit" className="btn btn-primary" style={{ marginTop: 12 }}>Save Shipping</button>
        </form>
    );
}

function NotificationsSection() {
    const { showToast } = useToast();
    const current = loadStoreSettings();
    const [emails, setEmails] = useState(current.alertEmails);
    const [newOrder, setNewOrder] = useState(current.alertNewOrder);
    const [lowStock, setLowStock] = useState(current.alertLowStock);
    const [newUser, setNewUser] = useState(current.alertNewUser);
    const [threshold, setThreshold] = useState(current.lowStockThreshold);

    function save(e: React.FormEvent) {
        e.preventDefault();
        saveSlice({
            alertEmails: emails,
            alertNewOrder: newOrder,
            alertLowStock: lowStock,
            alertNewUser: newUser,
            lowStockThreshold: Math.min(100, Math.max(1, Math.floor(threshold) || 5))
        });
        showToast("Notification settings saved.", "success");
    }

    return (
        <form onSubmit={save}>
            <div className="form-group">
                <label htmlFor="n-emails">Admin emails for alerts (comma separated)</label>
                <input id="n-emails" className="form-control" value={emails} onChange={e => setEmails(e.target.value)} placeholder="manager@shop.com, owner@shop.com" maxLength={500} />
            </div>
            <div className="form-group">
                <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input type="checkbox" checked={newOrder} onChange={e => setNewOrder(e.target.checked)} /> New order alerts
                </label>
            </div>
            <div className="form-group">
                <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input type="checkbox" checked={lowStock} onChange={e => setLowStock(e.target.checked)} /> Low stock alerts
                </label>
            </div>
            <div className="form-group">
                <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input type="checkbox" checked={newUser} onChange={e => setNewUser(e.target.checked)} /> New account alerts
                </label>
            </div>
            <div className="form-group">
                <label htmlFor="n-threshold">Low-stock threshold</label>
                <input id="n-threshold" type="number" min={1} max={100} className="form-control" value={threshold} onChange={e => setThreshold(Number(e.target.value))} />
            </div>
            <button type="submit" className="btn btn-primary">Save Notifications</button>
        </form>
    );
}

function PoliciesSection() {
    const { showToast } = useToast();
    const current = loadStoreSettings();
    const [returnPolicy, setReturnPolicy] = useState(current.returnPolicy);
    const [terms, setTerms] = useState(current.terms);
    const [privacy, setPrivacy] = useState(current.privacyPolicy);

    function save(e: React.FormEvent) {
        e.preventDefault();
        saveSlice({ returnPolicy, terms, privacyPolicy: privacy });
        showToast("Policies saved.", "success");
    }

    return (
        <form onSubmit={save}>
            <div className="form-group">
                <label htmlFor="p-return">Return policy</label>
                <textarea id="p-return" className="form-control" rows={4} value={returnPolicy} onChange={e => setReturnPolicy(e.target.value)} maxLength={5000} />
            </div>
            <div className="form-group">
                <label htmlFor="p-terms">Terms of service</label>
                <textarea id="p-terms" className="form-control" rows={4} value={terms} onChange={e => setTerms(e.target.value)} maxLength={5000} />
            </div>
            <div className="form-group">
                <label htmlFor="p-privacy">Privacy policy</label>
                <textarea id="p-privacy" className="form-control" rows={4} value={privacy} onChange={e => setPrivacy(e.target.value)} maxLength={5000} />
            </div>
            <button type="submit" className="btn btn-primary">Save Policies</button>
        </form>
    );
}

function IntegrationsSection() {
    const { showToast } = useToast();
    const current = loadStoreSettings();
    const [ga, setGa] = useState(current.googleAnalyticsId);
    const [sms, setSms] = useState(current.smsApiKey);

    function save(e: React.FormEvent) {
        e.preventDefault();
        saveSlice({ googleAnalyticsId: ga.trim(), smsApiKey: sms });
        showToast("Integration keys saved.", "success");
    }

    return (
        <>
            <form onSubmit={save}>
                <div className="form-group">
                    <label htmlFor="i-ga">Google Analytics ID</label>
                    <input id="i-ga" className="form-control" value={ga} onChange={e => setGa(e.target.value)} placeholder="G-XXXXXXX" maxLength={40} />
                </div>
                <div className="form-group">
                    <label htmlFor="i-sms">SMS provider key</label>
                    <input id="i-sms" type="password" className="form-control" value={sms} onChange={e => setSms(e.target.value)} maxLength={255} autoComplete="off" />
                </div>
                <div className="form-group">
                    <label htmlFor="i-mail">Order email sender (set on the server, shown here for reference)</label>
                    <input id="i-mail" className="form-control" value="izabayoeloi2@gmail.com" disabled />
                </div>
                <button type="submit" className="btn btn-primary">Save Integrations</button>
            </form>
            <OrderWhatsAppSettings />
        </>
    );
}

function OrderWhatsAppSettings() {
    const { showToast } = useToast();
    const [phoneNumber, setPhoneNumber] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        fetchAdminOrderWhatsAppNumber()
            .then(number => { if (active) setPhoneNumber(number); })
            .catch(err => showToast(err instanceof Error ? err.message : "Could not load the WhatsApp number.", "error"))
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [showToast]);

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (!validateRwPhone(phoneNumber)) {
            showToast("Enter a valid Rwanda WhatsApp number, for example +250790240654.", "error");
            return;
        }
        setSaving(true);
        try {
            const savedNumber = await saveAdminOrderWhatsAppNumber(normalizeRwPhone(phoneNumber));
            setPhoneNumber(savedNumber);
            showToast("Order WhatsApp number saved for all customers.", "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not save the WhatsApp number.", "error");
        } finally {
            setSaving(false);
        }
    }

    return (
        <form onSubmit={save} style={{ marginTop: 24 }}>
            <h3 className="panel-title">WhatsApp order destination</h3>
            <p className="dashboard-subtitle">Customers will review a prepared order message and tap Send in WhatsApp. This number is shared across the storefront.</p>
            <div className="form-group">
                <label htmlFor="i-order-whatsapp">WhatsApp number</label>
                <input
                    id="i-order-whatsapp"
                    className="form-control"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+250790240654"
                    value={phoneNumber}
                    onChange={e => setPhoneNumber(e.target.value)}
                    maxLength={20}
                    disabled={loading || saving}
                    required
                />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading || saving}>
                {saving ? "Saving…" : "Save WhatsApp number"}
            </button>
        </form>
    );
}

function SecuritySection() {
    const { showToast } = useToast();
    const [hours, setHours] = useState(getSessionTimeoutHours);

    function apply() {
        const safe = Math.min(720, Math.max(1, Math.floor(hours) || 24));
        setHours(safe);
        setSessionTimeoutHours(safe);
        showToast(`Admin sessions now expire after ${safe} hour${safe === 1 ? "" : "s"}. Applies at next sign-in.`, "success");
    }

    return (
        <>
            <div className="form-row">
                <div className="form-group">
                    <label htmlFor="sec-timeout">Admin session timeout (hours)</label>
                    <input id="sec-timeout" type="number" min={1} max={720} className="form-control" value={hours} onChange={e => setHours(Number(e.target.value))} />
                </div>
                <div className="form-group" style={{ alignSelf: "flex-end" }}>
                    <button type="button" className="btn btn-primary" onClick={apply}>Apply</button>
                </div>
            </div>
            <p className="dashboard-subtitle">Two-factor authentication needs a backend authenticator flow and is not available yet.</p>
        </>
    );
}

export default function SettingsPage() {
    const [section, setSection] = useState<Section>("general");

    return (
        <>
            <div className="dashboard-header">
                <div>
                    <h2 className="dashboard-title">Portal Settings</h2>
                    <p className="dashboard-subtitle">{TITLES[section].subtitle}</p>
                </div>
            </div>

            <div className="catalog-categories settings-section-tabs" style={{ marginBottom: 16 }}>
                {SECTIONS.map(s => (
                    <button
                        key={s.value}
                        type="button"
                        className={section === s.value ? "catalog-tab active" : "catalog-tab"}
                        onClick={() => setSection(s.value)}
                    >
                        {s.label}
                    </button>
                ))}
            </div>

            <div className="admin-page">
                <div className="settings-wrap">
                    <div className="panel-header">
                        <h3 className="panel-title">{TITLES[section].title}</h3>
                        <span className="panel-badge highlight">Saved on this device</span>
                    </div>
                    {section === "general" && <GeneralSection />}
                    {section === "shipping" && <ShippingSection />}
                    {section === "notifications" && <NotificationsSection />}
                    {section === "policies" && <PoliciesSection />}
                    {section === "integrations" && <IntegrationsSection />}
                    {section === "security" && <SecuritySection />}
                </div>
            </div>
        </>
    );
}
