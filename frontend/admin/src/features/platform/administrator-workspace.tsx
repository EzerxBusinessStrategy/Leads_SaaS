"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createTenantTemporaryPassword } from "./tenant-preview";
import { formatIstDateTime } from "./tenant-history";
import {
  administratorRoleOptions,
  administratorSummary,
  administratorTemporaryPasswordError,
  formatAdministratorStatus,
  parseAdministratorRoles,
  parsePlatformAdministratorDetail,
  type AdministratorRole,
  type AdministratorRoleCard,
  type AdministratorStatus,
  type PlatformAdministrator,
} from "./administrator-directory";

export function AdministratorKpis({ administrators }: { administrators: PlatformAdministrator[] }) {
  const summary = administratorSummary(administrators);
  return (
    <div className="backup-kpi-grid administrator-kpi-grid" aria-label="Administrator summary">
      <AdministratorKpi label="Active" value={String(summary.active)} note="Operators who can sign in to this console." tone="ready" />
      <AdministratorKpi
        label="Invited"
        value={String(summary.invited)}
        note="Invites waiting for the first password change."
        tone={summary.invited > 0 ? "warning" : "ready"}
      />
      <AdministratorKpi
        label="Suspended"
        value={String(summary.suspended)}
        note="Suspended or revoked operators who cannot sign in."
        tone={summary.suspended > 0 ? "warning" : "ready"}
      />
      <AdministratorKpi
        label="MFA enrolled"
        value={String(summary.mfa)}
        note="Verified Auth MFA factors. Email code sign-in is not MFA."
      />
    </div>
  );
}

export function AdministratorRoleCatalog({ roles }: { roles: AdministratorRoleCard[] }) {
  if (!roles.length) return null;
  return (
    <section className="administrator-role-board" aria-label="Platform roles">
      <div className="administrator-role-board-heading">
        <div>
          <span>Platform roles</span>
          <strong>Authority stays inside this console</strong>
        </div>
        <p>These roles never open tenant leads, invoices, files, or other private business records.</p>
      </div>
      <div className="administrator-role-grid">
        {roles.map((role) => (
          <article key={role.role} className={`administrator-role-card administrator-role-${role.role === "Super Admin" ? "super" : role.role === "Auditor" ? "audit" : "technical"}`}>
            <span>{role.role}</span>
            <p>{role.summary}</p>
            <ul>
              <li>{role.canWrite ? "Can change platform records" : "Read-only platform access"}</li>
              <li>{role.canManageAdministrators ? "Can invite and change roles" : "Cannot manage administrators"}</li>
              <li>No tenant business access</li>
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}

export function AdministratorInviteDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (result: { id: string; email: string; temporaryPassword: string }) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdministratorRole>("Technical Administrator");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<{ id: string; email: string; temporaryPassword: string } | null>(null);
  const passwordError = temporaryPassword ? administratorTemporaryPasswordError(temporaryPassword) : "";
  const canSave = Boolean(name.trim() && email.trim() && !passwordError && temporaryPassword);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  const submit = async () => {
    if (!canSave || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/platform/administrators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, role, temporaryPassword }),
      });
      const payload: unknown = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const administrator = parsePlatformAdministratorDetail(payload);
      const issuedPassword =
        payload && typeof payload === "object" && "temporaryPassword" in payload && typeof payload.temporaryPassword === "string"
          ? payload.temporaryPassword
          : "";
      const signInEmail =
        payload && typeof payload === "object" && "signInEmail" in payload && typeof payload.signInEmail === "string"
          ? payload.signInEmail
          : email;
      if (!response.ok || !administrator || !issuedPassword) {
        throw new Error(messageOf(payload, "The administrator could not be invited."));
      }
      setIssued({ id: administrator.id, email: signInEmail, temporaryPassword: issuedPassword });
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : "The administrator could not be invited.");
      setBusy(false);
    }
  };

  return (
    <div className="overlay dialog-overlay" role="presentation">
      <section className="action-dialog announcement-dialog administrator-dialog" role="dialog" aria-modal="true" aria-labelledby="administrator-invite-title">
        <h2 id="administrator-invite-title">{issued ? "Share sign-in details once" : "Invite administrator"}</h2>
        <p>
          {issued
            ? "The invited operator signs in at the Super Admin login, then must set a new password before the account becomes active."
            : "Create a platform operator account. Tenant employees stay in the Identity Directory and cannot use this console."}
        </p>
        {issued ? (
          <div className="administrator-credentials">
            <div>
              <span>Email</span>
              <strong>{issued.email}</strong>
            </div>
            <div>
              <span>Temporary password</span>
              <strong>{issued.temporaryPassword}</strong>
            </div>
            <p>This password is shown once and is not stored in the directory.</p>
          </div>
        ) : (
          <div className="announcement-compose-grid">
            <div className="announcement-compose-form">
              <label>
                Name
                <input value={name} maxLength={160} onChange={(event) => setName(event.target.value)} />
              </label>
              <label>
                Email
                <input type="email" value={email} maxLength={254} onChange={(event) => setEmail(event.target.value)} />
              </label>
              <label>
                Role
                <select value={role} onChange={(event) => setRole(event.target.value as AdministratorRole)}>
                  {administratorRoleOptions.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Temporary password
                <input
                  type="text"
                  autoComplete="new-password"
                  value={temporaryPassword}
                  onChange={(event) => setTemporaryPassword(event.target.value)}
                />
              </label>
              <button
                className="quiet-button"
                type="button"
                onClick={() => setTemporaryPassword(createTenantTemporaryPassword())}
              >
                Generate password
              </button>
              {passwordError && (
                <p className="form-error" role="alert">
                  {passwordError}
                </p>
              )}
            </div>
            <aside className="announcement-preview administrator-invite-preview" aria-label="Invite preview">
              <span>Invite preview</span>
              <strong>{name.trim() || "Unnamed operator"}</strong>
              <p>{email.trim() || "Email will appear here."}</p>
              <dl>
                <div>
                  <dt>Role</dt>
                  <dd>{role}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>Invited</dd>
                </div>
                <div>
                  <dt>Access</dt>
                  <dd>Platform console only</dd>
                </div>
              </dl>
            </aside>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button className="quiet-button" type="button" onClick={issued ? () => onCreated(issued) : onClose} disabled={busy && !issued}>
            {issued ? "Close" : "Cancel"}
          </button>
          {!issued && (
            <button className="primary-button" type="button" disabled={!canSave || busy} onClick={() => void submit()}>
              {busy ? "Inviting…" : "Invite administrator"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export function AdministratorLiveDetail({ administratorId }: { administratorId: string }) {
  const [administrator, setAdministrator] = useState<PlatformAdministrator | null>(null);
  const [roles, setRoles] = useState<AdministratorRoleCard[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState<AdministratorRole>("Auditor");

  const applyAdministrator = (next: PlatformAdministrator) => {
    setAdministrator(next);
    setName(next.name);
    setRole(next.role);
  };

  const load = async () => {
    setState("loading");
    setError("");
    try {
      const [detailResponse, directoryResponse] = await Promise.all([
        fetch(`/api/platform/administrators/${encodeURIComponent(administratorId)}`, { cache: "no-store" }),
        fetch("/api/platform/administrators", { cache: "no-store" }),
      ]);
      if (detailResponse.status === 401 || directoryResponse.status === 401) {
        window.location.replace("/login");
        return;
      }
      const detailBody: unknown = await detailResponse.json();
      const next = parsePlatformAdministratorDetail(detailBody);
      if (!detailResponse.ok || !next) throw new Error(messageOf(detailBody, "Administrator was not found."));
      applyAdministrator(next);
      if (directoryResponse.ok) {
        const directoryBody: unknown = await directoryResponse.json();
        setRoles(parseAdministratorRoles(directoryBody));
        setCanManage(
          Boolean(
            directoryBody &&
              typeof directoryBody === "object" &&
              "viewer" in directoryBody &&
              directoryBody.viewer &&
              typeof directoryBody.viewer === "object" &&
              "canManageAdministrators" in directoryBody.viewer &&
              directoryBody.viewer.canManageAdministrators === true,
          ),
        );
      }
      setState("ready");
    } catch (loadError: unknown) {
      setAdministrator(null);
      setState("error");
      setError(loadError instanceof Error ? loadError.message : "Administrator was not found.");
    }
  };

  useEffect(() => {
    void load();
  }, [administratorId]);

  const update = async (payload: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/platform/administrators/${encodeURIComponent(administratorId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const bodyValue: unknown = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const next = parsePlatformAdministratorDetail(bodyValue);
      if (!response.ok || !next) throw new Error(messageOf(bodyValue, "The administrator could not be updated."));
      applyAdministrator(next);
    } catch (updateError: unknown) {
      setError(updateError instanceof Error ? updateError.message : "The administrator could not be updated.");
    } finally {
      setBusy(false);
    }
  };

  const nextActions = useMemo(() => {
    if (!administrator || !canManage) return [];
    if (administrator.status === "revoked") {
      return [{ label: "Restore access", status: "active" as const, tone: "primary" as const }];
    }
    if (administrator.status === "suspended") {
      return [
        { label: "Reactivate", status: "active" as const, tone: "primary" as const },
        { label: "Revoke", status: "revoked" as const, tone: "secondary" as const },
      ];
    }
    return [
      { label: "Suspend", status: "suspended" as const, tone: "secondary" as const },
      { label: "Revoke", status: "revoked" as const, tone: "secondary" as const },
    ];
  }, [administrator, canManage]);

  if (state === "loading") {
    return (
      <main className="page-content">
        <p className="tenant-module-empty">Loading the administrator.</p>
      </main>
    );
  }

  if (!administrator) {
    return (
      <main className="page-content">
        <div className="detail-back">
          <Link href="/super-admin/administrators">‹ Administrators & Roles</Link>
        </div>
        <strong>Administrator unavailable</strong>
        <p>{error || "Administrator was not found."}</p>
      </main>
    );
  }

  const selectedRole = roles.find((item) => item.role === role) ?? null;
  const facts = [
    ["Email", administrator.email],
    ["Role", administrator.role],
    ["Status", formatAdministratorStatus(administrator.status)],
    ["MFA", administrator.mfa],
    ["Last login", administrator.lastLoginAt ? formatIstDateTime(administrator.lastLoginAt) : "—"],
    ["Invited", administrator.invitedAt ? formatIstDateTime(administrator.invitedAt) : "—"],
    ["Activated", administrator.activatedAt ? formatIstDateTime(administrator.activatedAt) : "—"],
    ["Updated", formatIstDateTime(administrator.updatedAt)],
  ] as const;

  return (
    <main className="page-content detail-page ticket-detail-page administrator-detail-page">
      <div className="detail-back">
        <Link href="/super-admin/administrators">‹ Administrators & Roles</Link>
        <span>/</span>
        <span>{administrator.id}</span>
      </div>
      <section className="panel ticket-heading-panel">
        <div className="resource-heading">
          <span className="resource-avatar" aria-hidden="true">
            {administrator.name.slice(0, 2).toUpperCase()}
          </span>
          <div className="resource-title">
            <div className="resource-title-meta">
              <span>Platform administrator</span>
              <span className={`ticket-status administrator-status-${administrator.status}`}>
                {formatAdministratorStatus(administrator.status)}
              </span>
            </div>
            <h1>{administrator.name}</h1>
            <p>
              {administrator.id} · {administrator.email} · {administrator.role}
            </p>
          </div>
        </div>
      </section>
      {administrator.mustChangePassword && (
        <p className="administrator-boundary-note">
          This operator is invited. The account becomes active after the temporary password is changed.
        </p>
      )}
      <p className="administrator-boundary-note">
        Platform roles do not grant access to tenant business records. MFA shows verified Auth factors only.
      </p>
      <div className="administrator-detail-grid">
        <section className="panel">
          <h2>Operator record</h2>
          <dl className="administrator-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="panel">
          <h2>Role and access</h2>
          {canManage ? (
            <div className="announcement-edit-grid">
              <label>
                Name
                <input value={name} maxLength={160} onChange={(event) => setName(event.target.value)} />
              </label>
              <label>
                Role
                <select value={role} onChange={(event) => setRole(event.target.value as AdministratorRole)}>
                  {administratorRoleOptions.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              {selectedRole && <p>{selectedRole.summary}</p>}
              <button
                className="secondary-button"
                type="button"
                disabled={busy || (name.trim() === administrator.name && role === administrator.role)}
                onClick={() => void update({ name, role })}
              >
                Save role
              </button>
            </div>
          ) : (
            <p>Only a Super Admin can change names, roles, or access.</p>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            {nextActions.map((action) => (
              <button
                key={action.label}
                className={action.tone === "primary" ? "primary-button" : "secondary-button"}
                type="button"
                disabled={busy}
                onClick={() => void update({ status: action.status as AdministratorStatus })}
              >
                {action.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}

function AdministratorKpi({
  label,
  value,
  note,
  tone = "neutral",
}: {
  label: string;
  value: string;
  note: string;
  tone?: "neutral" | "ready" | "warning";
}) {
  return (
    <article className={`backup-kpi ${tone === "neutral" ? "" : `backup-kpi-${tone}`}`}>
      <span className="backup-kpi-label">{label}</span>
      <strong className="backup-kpi-value">{value}</strong>
      <p className="backup-kpi-note">{note}</p>
    </article>
  );
}

function messageOf(value: unknown, fallback: string) {
  return value && typeof value === "object" && "message" in value && typeof value.message === "string"
    ? value.message
    : fallback;
}
