/* -------------------------------------------------------------
 * KA COLLECTION - LOGIN MODAL
 * Single-screen auth: email + password sign-in, create account,
 * forgot password (reset via emailed/logged token) and email approval codes.
 * Admin (@finatreasures.com) signs in with the same form; the backend
 * returns role seller + JWT and the UI routes to /admin.
 * ------------------------------------------------------------- */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.js";
import { useToast } from "../context/ToastContext.js";
import { normalizeRwPhone, validateEmail, validateRwPhone } from "../utils.js";
import {
    forgotPassword,
    loginWithPassword,
    registerBuyer,
    resendCode,
    resetPassword,
    verifyCode
} from "../api.js";

interface Props {
    open: boolean;
    onClose: () => void;
    initialView?: View;
    initialResetToken?: string;
}

type View = "signin" | "signup" | "forgot" | "verify";

function EyeIcon() {
    return (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    );
}

function EyeOffIcon() {
    return (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
            <path d="M10.73 5.08A10.4 10.4 0 0 1 12 5c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
            <path d="M6.61 6.61A13.5 13.5 0 0 0 1 12s4 8 11 8a9.7 9.7 0 0 0 5.39-1.61" />
            <line x1="2" y1="2" x2="22" y2="22" />
        </svg>
    );
}

export function LoginModal({ open, onClose, initialView, initialResetToken }: Props) {
    const { signIn } = useAuth();
    const { showToast } = useToast();
    const navigate = useNavigate();

    const [view, setView] = useState<View>("signin");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [contactNumber, setContactNumber] = useState("");
    const [resetToken, setResetToken] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [resetSent, setResetSent] = useState(false);
    const [busy, setBusy] = useState(false);
    const [showSignInPassword, setShowSignInPassword] = useState(false);
    const [showSignUpPassword, setShowSignUpPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [approvalCode, setApprovalCode] = useState("");
    const isAdminEmail = email.trim().toLowerCase() === "admin@finatreasures.com"
        || email.trim().toLowerCase().endsWith("@finatreasures.com");

    // Deep link from the emailed reset link (/?resetToken=...): land on the
    // forgot view with the token prefilled.
    useEffect(() => {
        if (!open) return;
        if (initialResetToken) {
            setResetToken(initialResetToken);
            setView("forgot");
            setResetSent(true);
        } else if (initialView) {
            setView(initialView);
        }
    }, [open, initialView, initialResetToken]);

    function reset() {
        setView("signin");
        setEmail("");
        setPassword("");
        setFirstName("");
        setLastName("");
        setContactNumber("");
        setResetToken("");
        setNewPassword("");
        setConfirmPassword("");
        setResetSent(false);
        setApprovalCode("");
        setShowSignInPassword(false);
        setShowSignUpPassword(false);
        setShowNewPassword(false);
        setShowConfirmPassword(false);
    }

    function splitName(username: string): { first: string; last: string } {
        const parts = username.trim().split(/\s+/).filter(Boolean);
        if (parts.length === 0) return { first: "", last: "" };
        if (parts.length === 1) return { first: parts[0], last: parts[0] };
        return { first: parts[0], last: parts.slice(1).join(" ") };
    }

    function applyAuth(me: { emailAddress?: string; username?: string; role?: string }, fallbackEmail: string) {
        const { first, last } = splitName(me.username || "");
        const role = me.role === "seller" ? "seller" : "buyer";
        signIn({
            email: me.emailAddress || fallbackEmail,
            firstName: first || fallbackEmail.split("@")[0] || "Shopper",
            lastName: last || first || "Shopper",
            role
        });
        return role;
    }

    async function handleSignIn(e?: React.FormEvent) {
        e?.preventDefault();
        if (!validateEmail(email.trim())) {
            showToast("Please enter a valid email address.", "error");
            return;
        }
        if (!password) {
            showToast("Please enter your password.", "error");
            return;
        }
        setBusy(true);
        try {
            const me = await loginWithPassword({ email: email.trim(), password });
            const role = applyAuth(me, email.trim());
            if (role === "seller") {
                showToast("Access granted. Opening the admin portal...", "success");
                reset();
                onClose();
                navigate("/admin");
                return;
            }
            showToast("Welcome back! Happy shopping.", "success");
            reset();
            onClose();
        } catch (err) {
            const message = err instanceof Error ? err.message : "Could not sign in.";
            if (/verify your email/i.test(message)) {
                setApprovalCode("");
                setView("verify");
                showToast("Your email is not verified yet. Enter the approval code we sent you.", "error");
                return;
            }
            // Staff accounts need ADMIN_EMAIL + ADMIN_PASSWORD configured on the server.
            showToast(
                isAdminEmail && /invalid email or password/i.test(message)
                    ? "Invalid admin credentials (check ADMIN_EMAIL / ADMIN_PASSWORD on the server)."
                    : message,
                "error"
            );
        } finally {
            setBusy(false);
        }
    }

    async function handleSignUp(e?: React.FormEvent) {
        e?.preventDefault();
        if (!firstName.trim() || !lastName.trim()) {
            showToast("Please fill in both first name and last name.", "error");
            return;
        }
        if (!validateEmail(email.trim())) {
            showToast("Please enter a valid email address.", "error");
            return;
        }
        if (password.length < 8) {
            showToast("Password must be at least 8 characters.", "error");
            return;
        }
        if (contactNumber.trim() && !validateRwPhone(contactNumber)) {
            showToast("Please enter a valid Rwanda phone number, e.g. +250788123456.", "error");
            return;
        }
        setBusy(true);
        try {
            const me = await registerBuyer({
                email: email.trim(),
                firstName: firstName.trim().slice(0, 50),
                lastName: lastName.trim().slice(0, 50),
                password,
                contactNumber: contactNumber.trim() ? normalizeRwPhone(contactNumber) : undefined
            });
            if (!me.emailVerified) {
                // New account: approval code mailed, complete verification first.
                setApprovalCode("");
                setView("verify");
                showToast("Account created! Enter the 6-digit approval code sent to your email.", "success");
                return;
            }
            const role = applyAuth(me, email.trim());
            showToast(`Welcome, ${firstName.trim()}! Your account is ready.`, "success");
            reset();
            onClose();
            if (role === "seller") navigate("/admin");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not create account.", "error");
        } finally {
            setBusy(false);
        }
    }

    async function handleForgotSend(e?: React.FormEvent) {
        e?.preventDefault();
        if (!validateEmail(email.trim())) {
            showToast("Enter the email of the account you want to recover.", "error");
            return;
        }
        setBusy(true);
        try {
            const res = await forgotPassword(email.trim());
            setResetSent(true);
            showToast(res.message || "If an account exists, a reset link was sent to your email.", "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not send reset link.", "error");
        } finally {
            setBusy(false);
        }
    }

    async function handleResetConfirm(e?: React.FormEvent) {
        e?.preventDefault();
        if (!resetToken.trim()) {
            showToast("Open the reset link from your email to continue.", "error");
            return;
        }
        if (newPassword.length < 8) {
            showToast("Choose a password of 8+ characters.", "error");
            return;
        }
        if (newPassword !== confirmPassword) {
            showToast("The two passwords do not match.", "error");
            return;
        }
        setBusy(true);
        try {
            const res = await resetPassword({ token: resetToken.trim(), newPassword });
            showToast(res.message || "Password updated. Please sign in with your new password.", "success");
            setView("signin");
            setResetToken("");
            setNewPassword("");
            setConfirmPassword("");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Reset link is invalid or expired.", "error");
        } finally {
            setBusy(false);
        }
    }

    async function handleVerify(e?: React.FormEvent) {
        e?.preventDefault();
        const code = approvalCode.trim().replace(/\s+/g, "");
        if (!/^\d{6}$/.test(code)) {
            showToast("Enter the 6-digit approval code from your email.", "error");
            return;
        }
        if (!validateEmail(email.trim())) {
            showToast("Enter your account email above first.", "error");
            return;
        }
        setBusy(true);
        try {
            const me = await verifyCode({ email: email.trim(), code });
            const role = applyAuth(me, email.trim());
            showToast("Email verified. Welcome!", "success");
            reset();
            onClose();
            if (role === "seller") navigate("/admin");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Code is invalid or expired.", "error");
        } finally {
            setBusy(false);
        }
    }

    async function handleResend() {
        if (!validateEmail(email.trim())) {
            showToast("Enter your account email first.", "error");
            return;
        }
        setBusy(true);
        try {
            const res = await resendCode(email.trim());
            showToast(res.message || "A new code was sent.", "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not resend code.", "error");
        } finally {
            setBusy(false);
        }
    }

    if (!open) return null;

    return (
        <div className="modal-backdrop" id="login-modal">
            <div className="modal-box login-modal-box">
                <button className="modal-close-btn" onClick={() => { reset(); onClose(); }}>&times;</button>

                <div className="login-brand-header">
                    <img src="/logo-mark.jpeg" alt="FINA Treasures" style={{ width: 48, height: 48, borderRadius: 10, objectFit: "cover", background: "#fff" }} />
                    <h3>{view === "forgot" ? "Reset your password" : view === "verify" ? "Verify your email" : "Sign in to FINA Treasures"}</h3>
                    <p className="login-desc">
                        {view === "forgot"
                            ? "Enter your account email and we will send you a reset link."
                            : view === "verify"
                                ? `Enter the 6-digit approval code sent to ${email.trim() || "your email"}.`
                                : isAdminEmail
                                    ? "Staff sign-in. Use your admin email and password."
                                    : "Shop faster with an account — sign in or create one."}
                    </p>
                </div>

                {(view === "signin" || view === "signup") && (
                    <div className="catalog-categories" style={{ marginBottom: 12 }}>
                        <button type="button" className={view === "signin" ? "catalog-tab active" : "catalog-tab"} onClick={() => setView("signin")}>Sign in</button>
                        <button type="button" className={view === "signup" ? "catalog-tab active" : "catalog-tab"} onClick={() => setView("signup")}>Create account</button>
                    </div>
                )}

                {view === "signin" && (
                    <form onSubmit={handleSignIn}>
                        <div className="form-group">
                            <label htmlFor="login-email">Email Address</label>
                            <input
                                type="email"
                                id="login-email"
                                className="form-control"
                                placeholder="example@domain.com"
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                maxLength={255}
                                autoComplete="email"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label htmlFor="login-password">Password</label>
                            <div style={{ position: "relative" }}>
                                <input
                                    type={showSignInPassword ? "text" : "password"}
                                    id="login-password"
                                    className="form-control"
                                    placeholder="********"
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    autoComplete="current-password"
                                    style={{ paddingRight: 40 }}
                                    required
                                />
                                <button
                                    type="button"
                                    aria-label={showSignInPassword ? "Hide password" : "Show password"}
                                    onClick={() => setShowSignInPassword(v => !v)}
                                    style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", padding: 4, display: "flex", color: "var(--text-muted)" }}
                                >
                                    {showSignInPassword ? <EyeOffIcon /> : <EyeIcon />}
                                </button>
                            </div>
                        </div>
                        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
                            <button type="button" className="favorite-to-bag" onClick={() => setView("forgot")}>
                                Forgot password?
                            </button>
                        </div>
                        <div className="login-actions">
                            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                                {busy ? "Please wait…" : "Sign in"}
                            </button>
                        </div>
                    </form>
                )}

                {view === "signup" && (
                    <form onSubmit={handleSignUp}>
                        <div className="form-row">
                            <div className="form-group">
                                <label htmlFor="su-first">First Name</label>
                                <input type="text" id="su-first" className="form-control" placeholder="Aline" value={firstName} onChange={e => setFirstName(e.target.value)} maxLength={50} autoComplete="given-name" required />
                            </div>
                            <div className="form-group">
                                <label htmlFor="su-last">Last Name</label>
                                <input type="text" id="su-last" className="form-control" placeholder="Mukamanzi" value={lastName} onChange={e => setLastName(e.target.value)} maxLength={50} autoComplete="family-name" required />
                            </div>
                        </div>
                        <div className="form-group">
                            <label htmlFor="su-email">Email Address</label>
                            <input type="email" id="su-email" className="form-control" placeholder="example@domain.com" value={email} onChange={e => setEmail(e.target.value)} maxLength={255} autoComplete="email" required />
                        </div>
                        <div className="form-group">
                            <label htmlFor="su-phone">Phone (optional)</label>
                            <input type="text" id="su-phone" className="form-control" placeholder="+250788123456" value={contactNumber} onChange={e => setContactNumber(e.target.value)} maxLength={20} autoComplete="tel" />
                        </div>
                        <div className="form-group">
                            <label htmlFor="su-password">Password (min 8 characters)</label>
                            <div style={{ position: "relative" }}>
                                <input type={showSignUpPassword ? "text" : "password"} id="su-password" className="form-control" placeholder="********" value={password} onChange={e => setPassword(e.target.value)} minLength={8} maxLength={128} autoComplete="new-password" style={{ paddingRight: 40 }} required />
                                <button
                                    type="button"
                                    aria-label={showSignUpPassword ? "Hide password" : "Show password"}
                                    onClick={() => setShowSignUpPassword(v => !v)}
                                    style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", padding: 4, display: "flex", color: "var(--text-muted)" }}
                                >
                                    {showSignUpPassword ? <EyeOffIcon /> : <EyeIcon />}
                                </button>
                            </div>
                        </div>
                        <div className="login-actions">
                            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                                {busy ? "Please wait…" : "Create account"}
                            </button>
                        </div>
                    </form>
                )}

                {view === "forgot" && (
                    <>
                        {!resetSent ? (
                            <form onSubmit={handleForgotSend}>
                                <div className="form-group">
                                    <label htmlFor="fp-email">Account email</label>
                                    <input type="email" id="fp-email" className="form-control" placeholder="example@domain.com" value={email} onChange={e => setEmail(e.target.value)} maxLength={255} autoComplete="email" required />
                                </div>
                                <div className="login-actions">
                                    <button type="button" className="btn btn-outline" onClick={() => setView("signin")}>Back to sign in</button>
                                    <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                                        {busy ? "Sending…" : "Send reset link"}
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <form onSubmit={handleResetConfirm}>
                                <p className="login-desc">Choose a new password for your account.</p>
                                <input type="hidden" value={resetToken} readOnly aria-hidden="true" tabIndex={-1} />
                                <div className="form-group">
                                    <label htmlFor="fp-new">New password (min 8 characters)</label>
                                    <div style={{ position: "relative" }}>
                                        <input type={showNewPassword ? "text" : "password"} id="fp-new" className="form-control" placeholder="********" value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={8} maxLength={128} autoComplete="new-password" style={{ paddingRight: 40 }} required />
                                        <button
                                            type="button"
                                            aria-label={showNewPassword ? "Hide password" : "Show password"}
                                            onClick={() => setShowNewPassword(v => !v)}
                                            style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", padding: 4, display: "flex", color: "var(--text-muted)" }}
                                        >
                                            {showNewPassword ? <EyeOffIcon /> : <EyeIcon />}
                                        </button>
                                    </div>
                                </div>
                                <div className="form-group">
                                    <label htmlFor="fp-confirm">Confirm new password</label>
                                    <div style={{ position: "relative" }}>
                                        <input type={showConfirmPassword ? "text" : "password"} id="fp-confirm" className="form-control" placeholder="********" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} minLength={8} maxLength={128} autoComplete="new-password" style={{ paddingRight: 40 }} required />
                                        <button
                                            type="button"
                                            aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                                            onClick={() => setShowConfirmPassword(v => !v)}
                                            style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", padding: 4, display: "flex", color: "var(--text-muted)" }}
                                        >
                                            {showConfirmPassword ? <EyeOffIcon /> : <EyeIcon />}
                                        </button>
                                    </div>
                                </div>
                                <div className="login-actions">
                                    <button type="button" className="btn btn-outline" onClick={() => setView("signin")}>Back to sign in</button>
                                    <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                                        {busy ? "Please wait…" : "Set new password"}
                                    </button>
                                </div>
                            </form>
                        )}
                    </>
                )}

                {view === "verify" && (
                    <form onSubmit={handleVerify}>
                        <div className="form-group">
                            <label htmlFor="verify-code">Approval code (6 digits)</label>
                            <input type="text" id="verify-code" className="form-control" placeholder="123456"
                                value={approvalCode} onChange={e => setApprovalCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                maxLength={6} inputMode="numeric" autoComplete="one-time-code" required />
                        </div>
                        <div className="login-actions">
                            <button type="button" className="btn btn-outline" onClick={() => setView("signin")}>Back to sign in</button>
                            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                                {busy ? "Verifying…" : "Verify & Sign In"}
                            </button>
                        </div>
                        <div style={{ display: "flex", justifyContent: "center", marginTop: 8 }}>
                            <button type="button" className="favorite-to-bag" disabled={busy}
                                onClick={() => { void handleResend(); }}>
                                Resend code
                            </button>
                        </div>
                    </form>
                )}

            </div>
        </div>
    );
}
