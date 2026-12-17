/* -------------------------------------------------------------
 * KA COLLECTION - SESSION / AUTH CONTEXT
 * - Session expires after 24h (prevents permanent localStorage admin).
 * - Seller sessions REQUIRE a backend JWT (ka_auth_token). Stale
 *   tokenless sessions (e.g. from the old dev-only admin login) are
 *   discarded on load so the admin never gets stuck on 401s.
 * ------------------------------------------------------------- */

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import type { SessionUser } from "../types.js";
import { clearAuthToken, getAuthToken } from "../api.js";

const SESSION_KEY = "ka_active_session";
const SESSION_TIMEOUT_KEY = "ka_session_timeout_h";

function sessionTtlMs(): number {
    try {
        const raw = localStorage.getItem(SESSION_TIMEOUT_KEY);
        const hours = raw ? Number(raw) : 24;
        if (Number.isFinite(hours) && hours >= 1 && hours <= 720) return hours * 60 * 60 * 1000;
    } catch {
        /* ignore */
    }
    return 24 * 60 * 60 * 1000;
}

export function getSessionTimeoutHours(): number {
    return Math.round(sessionTtlMs() / (60 * 60 * 1000));
}

export function setSessionTimeoutHours(hours: number): void {
    try {
        localStorage.setItem(SESSION_TIMEOUT_KEY, String(Math.min(720, Math.max(1, Math.floor(hours)))));
    } catch {
        /* ignore */
    }
}

interface StoredSession extends SessionUser {
    expiresAt: number;
}

interface AuthContextValue {
    user: SessionUser | null;
    signIn: (user: SessionUser) => void;
    signOut: () => void;
    isAdmin: boolean;
}

function readSession(): SessionUser | null {
    try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as StoredSession | SessionUser;
        const expiresAt = (parsed as StoredSession).expiresAt;
        if (typeof expiresAt === "number" && Date.now() > expiresAt) {
            localStorage.removeItem(SESSION_KEY);
            clearAuthToken();
            return null;
        }
        // Back-compat: sessions stored without expiry get a fresh TTL.
        let user: SessionUser;
        if (typeof expiresAt !== "number") {
            user = parsed as SessionUser;
        } else {
            const { expiresAt: _omit, ...rest } = parsed as StoredSession;
            void _omit;
            user = rest;
        }
        // Seller sessions are useless without a backend JWT (every admin API
        // returns 401). Discard them so the user is asked to sign in again.
        if (user.role === "seller" && !getAuthToken()) {
            localStorage.removeItem(SESSION_KEY);
            return null;
        }
        return user;
    } catch {
        return null;
    }
}

const AuthContext = createContext<AuthContextValue>({
    user: null,
    signIn: () => undefined,
    signOut: () => undefined,
    isAdmin: false
});

export function useAuth(): AuthContextValue {
    return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<SessionUser | null>(readSession);

    const signIn = useCallback((next: SessionUser) => {
        const stored: StoredSession = { ...next, expiresAt: Date.now() + sessionTtlMs() };
        localStorage.setItem(SESSION_KEY, JSON.stringify(stored));
        setUser(next);
    }, []);

    const signOut = useCallback(() => {
        localStorage.removeItem(SESSION_KEY);
        clearAuthToken();
        setUser(null);
    }, []);

    return (
        <AuthContext.Provider value={{ user, signIn, signOut, isAdmin: user?.role === "seller" }}>
            {children}
        </AuthContext.Provider>
    );
}
