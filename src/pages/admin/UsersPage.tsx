/* -------------------------------------------------------------
 * KA COLLECTION - ADMIN USERS & ROLES PAGE
 * Buyer accounts, admin access levels, suspension and termination.
 * Suspended users keep their records but cannot sign in; terminated
 * accounts are deleted (only when they have no orders).
 * ------------------------------------------------------------- */

import { useEffect, useState } from "react";
import {
    deleteUserAccount,
    fetchAdminUsers,
    setUserDisabled,
    setUserRole,
    type AdminUserView
} from "../../api.js";
import { useAuth } from "../../context/AuthContext.js";
import { useToast } from "../../context/ToastContext.js";

export default function UsersPage() {
    const { showToast } = useToast();
    const { user } = useAuth();
    const [users, setUsers] = useState<AdminUserView[]>([]);
    const [busy, setBusy] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
    const [expandedUserId, setExpandedUserId] = useState<number | null>(null);

    useEffect(() => {
        setBusy(true);
        fetchAdminUsers()
            .then(setUsers)
            .catch(err => showToast(err instanceof Error ? err.message : "Could not load users.", "error"))
            .finally(() => setBusy(false));
    }, [showToast]);

    async function handleRoleChange(target: AdminUserView, role: string) {
        if (role !== "buyer" && role !== "seller") return;
        try {
            const updated = await setUserRole(target.id, role);
            setUsers(prev => prev.map(u => (u.id === target.id ? { ...u, role: updated.role } : u)));
            showToast(`${target.emailAddress} is now ${role}.`, "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not change role.", "error");
        }
    }

    async function handleSuspend(target: AdminUserView) {
        try {
            const res = await setUserDisabled(target.id, !target.disabled);
            setUsers(prev => prev.map(u => (u.id === target.id ? { ...u, disabled: res.disabled } : u)));
            showToast(
                res.disabled
                    ? `${target.emailAddress} suspended — they can no longer sign in.`
                    : `${target.emailAddress} reactivated.`,
                "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not update account.", "error");
        }
    }

    async function handleTerminate(target: AdminUserView) {
        if (confirmDeleteId !== target.id) {
            setConfirmDeleteId(target.id);
            return;
        }
        try {
            await deleteUserAccount(target.id);
            setUsers(prev => prev.filter(u => u.id !== target.id));
            setConfirmDeleteId(null);
            showToast(`${target.emailAddress} terminated.`, "success");
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Could not terminate account.", "error");
        }
    }

    const admins = users.filter(u => u.role === "seller").length;
    const suspended = users.filter(u => u.disabled).length;
    const hasExpandedUser = users.some(account => account.id === expandedUserId);

    return (
        <>
            <div className="dashboard-header">
                <div>
                    <h2 className="dashboard-title">Users &amp; Roles</h2>
                    <p className="dashboard-subtitle">Accounts, access levels and moderation</p>
                </div>
                <div className="dashboard-actions">
                    <span className="panel-badge highlight">{users.length} accounts · {admins} admins · {suspended} suspended</span>
                </div>
            </div>

            <div className="admin-page">
                <div className="products-catalog-wrap">
                    <div className="panel-header">
                        <h3 className="panel-title">Accounts</h3>
                    </div>
                    {busy ? <p className="dashboard-subtitle">Loading accounts…</p> : (
                        <>
                            <div
                                className={hasExpandedUser ? "admin-mobile-user-list is-expanded" : "admin-mobile-user-list"}
                                role="region"
                                aria-label="User accounts"
                                tabIndex={0}
                            >
                                {users.map(u => {
                                    const self = user?.email === u.emailAddress;
                                    const isExpanded = expandedUserId === u.id;
                                    const detailsId = `user-details-${u.id}`;
                                    return (
                                        <article
                                            className={isExpanded ? "admin-mobile-user-card is-expanded" : "admin-mobile-user-card"}
                                            key={`mobile-${u.id}`}
                                            style={u.disabled ? { opacity: 0.75 } : undefined}
                                        >
                                            <button
                                                type="button"
                                                className="admin-mobile-user-toggle"
                                                aria-expanded={isExpanded}
                                                aria-controls={detailsId}
                                                onClick={() => setExpandedUserId(current => current === u.id ? null : u.id)}
                                            >
                                                <span className="admin-mobile-user-heading">
                                                    <strong>{u.username}</strong>
                                                    <span>{u.role === "seller" ? "Admin" : "Buyer"}</span>
                                                </span>
                                                <span className={u.disabled
                                                    ? "admin-mobile-user-status is-suspended"
                                                    : "admin-mobile-user-status"}>
                                                    {u.disabled ? "Suspended" : "Active"}
                                                </span>
                                                <span className="admin-mobile-user-action">
                                                    {isExpanded ? "Hide details" : "View all details"}
                                                    <span className="admin-mobile-user-indicator" aria-hidden="true" />
                                                </span>
                                            </button>
                                            <div id={detailsId} className="admin-mobile-user-expanded" hidden={!isExpanded}>
                                                <dl className="admin-mobile-user-details">
                                                    <div className="admin-mobile-user-detail-wide">
                                                        <dt>Email</dt>
                                                        <dd>{u.emailAddress}</dd>
                                                    </div>
                                                    <div>
                                                        <dt>Phone</dt>
                                                        <dd>{u.contactNumber || "—"}</dd>
                                                    </div>
                                                    <div>
                                                        <dt>Email verification</dt>
                                                        <dd>{u.emailVerified ? "Verified" : "Unverified"}</dd>
                                                    </div>
                                                    <div>
                                                        <dt>Account status</dt>
                                                        <dd>{u.disabled ? "Suspended" : "Active"}</dd>
                                                    </div>
                                                </dl>
                                                <div className="admin-mobile-user-controls">
                                                    <label htmlFor={`mobile-user-role-${u.id}`}>Account role</label>
                                                    <select
                                                        id={`mobile-user-role-${u.id}`}
                                                        className="form-control"
                                                        value={u.role}
                                                        disabled={self}
                                                        aria-label={self ? "You cannot change your own role" : "Change role"}
                                                        onChange={e => { void handleRoleChange(u, e.target.value); }}
                                                    >
                                                        <option value="buyer">Buyer</option>
                                                        <option value="seller">Admin</option>
                                                    </select>
                                                    <div className="admin-mobile-user-actions">
                                                        <button
                                                            type="button"
                                                            className="btn btn-outline btn-mini"
                                                            disabled={self}
                                                            aria-label={self ? "You cannot suspend yourself" : u.disabled ? "Reactivate account" : "Suspend account"}
                                                            onClick={() => { void handleSuspend(u); }}
                                                        >
                                                            {u.disabled ? "Unsuspend" : "Suspend"}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-outline btn-mini"
                                                            disabled={self}
                                                            aria-label={self ? "You cannot delete yourself" : "Permanently terminate account"}
                                                            style={confirmDeleteId === u.id ? { color: "#b91c1c", borderColor: "#b91c1c" } : undefined}
                                                            onClick={() => { void handleTerminate(u); }}
                                                        >
                                                            {confirmDeleteId === u.id ? "Confirm?" : "Terminate"}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </article>
                                    );
                                })}
                                {users.length === 0 && <p className="admin-mobile-user-empty">No accounts yet.</p>}
                            </div>
                            <div className="table-container">
                                <table className="data-table">
                                <thead><tr><th>Account</th><th>Phone</th><th>Status</th><th>Role</th><th>Actions</th></tr></thead>
                                <tbody>
                                    {users.map(u => {
                                        const self = user?.email === u.emailAddress;
                                        return (
                                            <tr key={u.id} style={u.disabled ? { opacity: 0.65 } : undefined}>
                                                <td>
                                                    <strong>{u.username}</strong>
                                                    <div className="catalogue-item-sub">{u.emailAddress}</div>
                                                    {!u.emailVerified && <div className="catalogue-item-sub">unverified email</div>}
                                                </td>
                                                <td>{u.contactNumber}</td>
                                                <td>
                                                    {u.disabled
                                                        ? <span className="short-payment-tag">Suspended</span>
                                                        : <strong style={{ color: "var(--primary-orange)" }}>Active</strong>}
                                                </td>
                                                <td>
                                                    <select
                                                        className="form-control"
                                                        style={{ maxWidth: 130 }}
                                                        value={u.role}
                                                        disabled={self}
                                                        aria-label={self ? "You cannot change your own role" : "Change role"}
                                                        onChange={e => { void handleRoleChange(u, e.target.value); }}
                                                    >
                                                        <option value="buyer">Buyer</option>
                                                        <option value="seller">Admin</option>
                                                    </select>
                                                </td>
                                                <td>
                                                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                                                        <button
                                                            type="button"
                                                            className="btn btn-outline btn-mini"
                                                            disabled={self}
                                                            aria-label={self ? "You cannot suspend yourself" : u.disabled ? "Reactivate account" : "Suspend account"}
                                                            onClick={() => { void handleSuspend(u); }}
                                                        >
                                                            {u.disabled ? "Unsuspend" : "Suspend"}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-outline btn-mini"
                                                            disabled={self}
                                                            aria-label={self ? "You cannot delete yourself" : "Permanently terminate account"}
                                                            style={confirmDeleteId === u.id ? { color: "#b91c1c", borderColor: "#b91c1c" } : undefined}
                                                            onClick={() => { void handleTerminate(u); }}
                                                        >
                                                            {confirmDeleteId === u.id ? "Confirm?" : "Terminate"}
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {users.length === 0 && (
                                        <tr><td colSpan={5} style={{ textAlign: "center", padding: 24 }}>No accounts yet.</td></tr>
                                    )}
                                </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </>
    );
}
