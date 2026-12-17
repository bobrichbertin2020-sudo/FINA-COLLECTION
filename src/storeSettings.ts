/* -------------------------------------------------------------
 * KA COLLECTION - STORE SETTINGS (shared by admin Settings page,
 * header logo, page title and analytics snippet).
 * Stored per device in localStorage; applied to the document on load.
 * ------------------------------------------------------------- */

export interface ShippingZone {
    name: string;
    rate: number;
}

export interface StoreSettings {
    storeName: string;
    supportPhone: string;
    supportEmail: string;
    address: string;
    timezone: string;
    currency: string;
    orderPrefix: string;
    logo: string;
    favicon: string;
    freeShippingThreshold: number;
    shippingZones: ShippingZone[];
    alertNewOrder: boolean;
    alertLowStock: boolean;
    alertNewUser: boolean;
    alertEmails: string;
    lowStockThreshold: number;
    returnPolicy: string;
    terms: string;
    privacyPolicy: string;
    googleAnalyticsId: string;
    smsApiKey: string;
}

const KEY = "ka_store_settings";

export const DEFAULT_SETTINGS: StoreSettings = {
    storeName: "FINA Collection",
    supportPhone: "+250788000000",
    supportEmail: "support@finatreasures.com",
    address: "Kigali, Rwanda",
    timezone: "Africa/Kigali",
    currency: "RWF",
    orderPrefix: "FINA",
    logo: "",
    favicon: "",
    freeShippingThreshold: 100000,
    shippingZones: [
        { name: "Kigali", rate: 2000 },
        { name: "Outside Kigali", rate: 5000 }
    ],
    alertNewOrder: true,
    alertLowStock: true,
    alertNewUser: false,
    alertEmails: "",
    lowStockThreshold: 5,
    returnPolicy: "",
    terms: "",
    privacyPolicy: "",
    googleAnalyticsId: "",
    smsApiKey: ""
};

export function loadStoreSettings(): StoreSettings {
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return { ...DEFAULT_SETTINGS };
        const parsed = JSON.parse(raw) as Partial<StoreSettings>;
        return { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
}

export function saveStoreSettings(settings: StoreSettings): void {
    localStorage.setItem(KEY, JSON.stringify(settings));
    applyBranding(settings);
}

/** Apply store name, favicon and analytics snippet to the document. */
export function applyBranding(settings?: StoreSettings): void {
    try {
        const s = settings ?? loadStoreSettings();
        document.title = s.storeName;
        if (s.favicon) {
            let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
            if (!link) {
                link = document.createElement("link");
                link.rel = "icon";
                document.head.appendChild(link);
            }
            link.href = s.favicon;
        }
        const existing = document.querySelector<HTMLScriptElement>("script[data-ka-ga]");
        if (s.googleAnalyticsId.trim()) {
            if (!existing || existing.dataset.gaId !== s.googleAnalyticsId.trim()) {
                existing?.remove();
                const script = document.createElement("script");
                script.async = true;
                script.dataset.kaGa = "1";
                script.dataset.gaId = s.googleAnalyticsId.trim();
                script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(s.googleAnalyticsId.trim())}`;
                document.head.appendChild(script);
            }
        } else {
            existing?.remove();
        }
    } catch {
        /* document unavailable */
    }
}

export function storeLogo(): string {
    return loadStoreSettings().logo || "/logo-mark.jpeg";
}
