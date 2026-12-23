"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  announcementKinds,
  announcementSummary,
  formatAnnouncementAudience,
  formatAnnouncementStatus,
  isoToIstLocal,
  istLocalToIso,
  parsePlatformAnnouncementDetail,
  type AnnouncementAudience,
  type AnnouncementKind,
  type AnnouncementTenantOption,
  type PlatformAnnouncement,
} from "./announcement-directory";
import { parsePlatformPlanList, type PlatformPlan } from "./plan-directory";
import { parsePlatformTenantList } from "./tenant-directory";
import { formatIstDateTime } from "./tenant-history";

export function AnnouncementKpis({ announcements }: { announcements: PlatformAnnouncement[] }) {
  const summary = announcementSummary(announcements);
  return (
    <>
      <div className="backup-kpi-grid" aria-label="Announcement summary">
        <AnnouncementKpi label="Draft" value={String(summary.draft)} note="Notices saved and not yet published." />
        <AnnouncementKpi
          label="Scheduled"
          value={String(summary.scheduled)}
          note="Notices waiting for an operator to publish."
          tone={summary.scheduled > 0 ? "warning" : "ready"}
        />
        <AnnouncementKpi
          label="Published"
          value={String(summary.published)}
          note="Notices recorded for the selected audience."
          tone="ready"
        />
        <AnnouncementKpi label="Archived" value={String(summary.archived)} note="Notices removed from the active list." />
      </div>
      <p className="announcement-delivery-note">
        Publishing stores the announcement for the selected audience. Email and tenant inbox delivery
        are not connected.
      </p>
    </>
  );
}

export function AnnouncementComposeDialog({
  tenants,
  plans,
  onClose,
  onCreated,
}: {
  tenants: AnnouncementTenantOption[];
  plans: PlatformPlan[];
  onClose: () => void;
  onCreated: (announcementId: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<AnnouncementKind>("Other");
  const [audience, setAudience] = useState<AnnouncementAudience>("all_companies");
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? "");
  const [planName, setPlanName] = useState(plans[0]?.name ?? "");
  const [scheduleLocal, setScheduleLocal] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const selectedTenant = tenants.find((tenant) => tenant.id === tenantId) ?? null;
  const canSave = Boolean(
    title.trim() &&
      body.trim() &&
      (audience !== "company" || tenantId) &&
      (audience !== "plan" || planName),
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  const submit = async (status: "draft" | "scheduled" | "published") => {
    if (!canSave || busy) return;
    const scheduledAt = scheduleLocal ? istLocalToIso(scheduleLocal) : "";
    if (status === "scheduled" && !scheduledAt) {
      setError("Choose a future schedule time in IST.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/platform/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          body,
          kind,
          audience,
          ...(audience === "company" ? { tenantId } : {}),
          ...(audience === "plan" ? { planName } : {}),
          status,
          ...(status === "scheduled" ? { scheduledAt } : {}),
        }),
      });
      const payload: unknown = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const announcement = parsePlatformAnnouncementDetail(payload);
      if (!response.ok || !announcement) {
        throw new Error(messageOf(payload, "The announcement could not be saved."));
      }
      onCreated(announcement.id);
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : "The announcement could not be saved.");
      setBusy(false);
    }
  };

  return (
    <div className="overlay dialog-overlay" role="presentation">
      <section
        className="action-dialog announcement-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="announcement-compose-title"
      >
        <h2 id="announcement-compose-title">Compose announcement</h2>
        <p>Write the notice, choose who it is for, then save a draft, schedule it, or publish it.</p>
        <div className="announcement-compose-grid">
          <div className="announcement-compose-form">
            <label>
              Title
              <input value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} />
            </label>
            <div className="ticket-dialog-grid">
              <label>
                Type
                <select value={kind} onChange={(event) => setKind(event.target.value as AnnouncementKind)}>
                  {announcementKinds.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Audience
                <select
                  value={audience}
                  onChange={(event) => setAudience(event.target.value as AnnouncementAudience)}
                >
                  <option value="all_companies">All companies</option>
                  <option value="company">One company</option>
                  <option value="plan">One plan</option>
                </select>
              </label>
            </div>
            {audience === "company" && (
              <label>
                Company
                <select value={tenantId} onChange={(event) => setTenantId(event.target.value)}>
                  {tenants.length ? (
                    tenants.map((tenant) => (
                      <option key={tenant.id} value={tenant.id}>
                        {tenant.name} · {tenant.tenantCode}
                      </option>
                    ))
                  ) : (
                    <option value="">No companies available</option>
                  )}
                </select>
              </label>
            )}
            {audience === "plan" && (
              <label>
                Plan
                <select value={planName} onChange={(event) => setPlanName(event.target.value)}>
                  {plans.length ? (
                    plans.map((plan) => (
                      <option key={plan.name} value={plan.name}>
                        {plan.name}
                      </option>
                    ))
                  ) : (
                    <option value="">No plans available</option>
                  )}
                </select>
              </label>
            )}
            <label>
              Message
              <textarea
                value={body}
                maxLength={4000}
                rows={6}
                onChange={(event) => setBody(event.target.value)}
              />
            </label>
            <label>
              Schedule (IST)
              <input
                type="datetime-local"
                value={scheduleLocal}
                onChange={(event) => setScheduleLocal(event.target.value)}
              />
            </label>
          </div>
          <aside className="announcement-preview" aria-label="Announcement preview">
            <span>Preview</span>
            <strong>{title.trim() || "Untitled announcement"}</strong>
            <p>{body.trim() || "The message will appear here."}</p>
            <dl>
              <div>
                <dt>Type</dt>
                <dd>{kind}</dd>
              </div>
              <div>
                <dt>Audience</dt>
                <dd>
                  {audience === "company"
                    ? selectedTenant?.name ?? "One company"
                    : audience === "plan"
                      ? planName
                        ? `${planName} plan`
                        : "One plan"
                      : "All companies"}
                </dd>
              </div>
              <div>
                <dt>Schedule</dt>
                <dd>{scheduleLocal ? scheduleLocal.replace("T", " ") : "Not scheduled"}</dd>
              </div>
            </dl>
          </aside>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions announcement-compose-actions">
          <button className="quiet-button" type="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="secondary-button" type="button" disabled={!canSave || busy} onClick={() => void submit("draft")}>
            Save draft
          </button>
          <button
            className="secondary-button"
            type="button"
            disabled={!canSave || busy || !scheduleLocal}
            onClick={() => void submit("scheduled")}
          >
            Schedule
          </button>
          <button className="primary-button" type="button" disabled={!canSave || busy} onClick={() => void submit("published")}>
            Publish
          </button>
        </div>
      </section>
    </div>
  );
}

export function AnnouncementLiveDetail({ announcementId }: { announcementId: string }) {
  const [announcement, setAnnouncement] = useState<PlatformAnnouncement | null>(null);
  const [tenants, setTenants] = useState<AnnouncementTenantOption[]>([]);
  const [plans, setPlans] = useState<PlatformPlan[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<AnnouncementKind>("Other");
  const [audience, setAudience] = useState<AnnouncementAudience>("all_companies");
  const [tenantId, setTenantId] = useState("");
  const [planName, setPlanName] = useState("");
  const [scheduleLocal, setScheduleLocal] = useState("");

  const applyAnnouncement = (next: PlatformAnnouncement) => {
    setAnnouncement(next);
    setTitle(next.title);
    setBody(next.body);
    setKind(next.kind);
    setAudience(next.audience);
    setTenantId(next.tenantId ?? "");
    setPlanName(next.planName ?? "");
    setScheduleLocal(next.scheduledAt ? isoToIstLocal(next.scheduledAt) : "");
  };

  const load = async () => {
    setState("loading");
    setError("");
    try {
      const [detailResponse, tenantsResponse, plansResponse] = await Promise.all([
        fetch(`/api/platform/announcements/${encodeURIComponent(announcementId)}`, { cache: "no-store" }),
        fetch("/api/platform/tenants", { cache: "no-store" }),
        fetch("/api/platform/plans", { cache: "no-store" }),
      ]);
      if (detailResponse.status === 401 || tenantsResponse.status === 401 || plansResponse.status === 401) {
        window.location.replace("/login");
        return;
      }
      const detailBody: unknown = await detailResponse.json();
      const next = parsePlatformAnnouncementDetail(detailBody);
      if (!detailResponse.ok || !next) throw new Error(messageOf(detailBody, "Announcement was not found."));
      applyAnnouncement(next);
      if (tenantsResponse.ok) {
        const tenantsBody: unknown = await tenantsResponse.json();
        setTenants(
          parsePlatformTenantList(tenantsBody).map((tenant) => ({
            id: tenant.id,
            name: tenant.name,
            slug: tenant.slug,
            tenantCode: tenant.tenantCode,
          })),
        );
      }
      if (plansResponse.ok) {
        const plansBody: unknown = await plansResponse.json();
        setPlans(parsePlatformPlanList(plansBody));
      }
      setState("ready");
    } catch (loadError: unknown) {
      setAnnouncement(null);
      setState("error");
      setError(loadError instanceof Error ? loadError.message : "Announcement was not found.");
    }
  };

  useEffect(() => {
    void load();
  }, [announcementId]);

  const editable = announcement?.status === "draft" || announcement?.status === "scheduled";

  const update = async (payload: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/platform/announcements/${encodeURIComponent(announcementId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const bodyValue: unknown = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const next = parsePlatformAnnouncementDetail(bodyValue);
      if (!response.ok || !next) throw new Error(messageOf(bodyValue, "The announcement could not be updated."));
      applyAnnouncement(next);
    } catch (updateError: unknown) {
      setError(updateError instanceof Error ? updateError.message : "The announcement could not be updated.");
    } finally {
      setBusy(false);
    }
  };

  const saveEdits = async () => {
    if (!announcement || !editable) return;
    const scheduledAt = scheduleLocal ? istLocalToIso(scheduleLocal) : null;
    await update({
      title,
      body,
      kind,
      audience,
      tenantId: audience === "company" ? tenantId : null,
      planName: audience === "plan" ? planName : null,
      ...(announcement.status === "scheduled" ? { scheduledAt } : {}),
    });
  };

  const nextActions = useMemo(() => {
    if (!announcement) return [];
    if (announcement.status === "archived") {
      return [{ label: "Restore draft", status: "draft" as const, tone: "primary" as const }];
    }
    if (announcement.status === "published") {
      return [{ label: "Archive", status: "archived" as const, tone: "secondary" as const }];
    }
    return [
      ...(announcement.status === "scheduled"
        ? [{ label: "Return to draft", status: "draft" as const, tone: "secondary" as const }]
        : []),
      {
        label: "Schedule",
        status: "scheduled" as const,
        tone: "secondary" as const,
      },
      { label: "Publish", status: "published" as const, tone: "primary" as const },
      { label: "Archive", status: "archived" as const, tone: "secondary" as const },
    ];
  }, [announcement]);

  if (state === "loading") {
    return (
      <main className="page-content">
        <p className="tenant-module-empty">Loading the announcement.</p>
      </main>
    );
  }

  if (!announcement) {
    return (
      <main className="page-content">
        <div className="detail-back">
          <Link href="/super-admin/announcements">‹ Announcements</Link>
        </div>
        <strong>Announcement unavailable</strong>
        <p>{error || "Announcement was not found."}</p>
      </main>
    );
  }

  const facts = [
    ["Audience", formatAnnouncementAudience(announcement)],
    ["Company", announcement.company ?? "—"],
    ["Tenant ID", announcement.tenantCode ?? "—"],
    ["Plan", announcement.planName ?? "—"],
    ["Scheduled", announcement.scheduledAt ? formatIstDateTime(announcement.scheduledAt) : "—"],
    ["Published", announcement.publishedAt ? formatIstDateTime(announcement.publishedAt) : "—"],
    ["Author", announcement.author],
    ["Created", formatIstDateTime(announcement.createdAt)],
    ["Updated", formatIstDateTime(announcement.updatedAt)],
  ] as const;

  return (
    <main className="page-content detail-page ticket-detail-page">
      <div className="detail-back">
        <Link href="/super-admin/announcements">‹ Announcements</Link>
        <span>/</span>
        <span>{announcement.id}</span>
      </div>
      <section className="panel ticket-heading-panel">
        <div className="resource-heading">
          <span className="resource-avatar" aria-hidden="true">
            {announcement.id.slice(-2)}
          </span>
          <div className="resource-title">
            <div className="resource-title-meta">
              <span>Announcement</span>
              <span className={`ticket-status announcement-status-${announcement.status}`}>
                {formatAnnouncementStatus(announcement.status)}
              </span>
            </div>
            <h1>{announcement.title}</h1>
            <p>
              {announcement.id} · {announcement.kind} · {formatAnnouncementAudience(announcement)}
            </p>
          </div>
          <div className="resource-actions ticket-actions">
            {nextActions.map((action) => (
              <button
                key={action.label}
                className={action.tone === "primary" ? "primary-button" : "secondary-button"}
                type="button"
                disabled={busy}
                aria-busy={busy}
                onClick={() => {
                  if (action.status === "scheduled") {
                    const scheduledAt = scheduleLocal ? istLocalToIso(scheduleLocal) : "";
                    if (!scheduledAt) {
                      setError("Choose a future schedule time in IST.");
                      return;
                    }
                    void update({ status: "scheduled", scheduledAt });
                    return;
                  }
                  void update({ status: action.status });
                }}
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      </section>
      {error && (
        <p className="form-error ticket-error" role="alert">
          {error}
        </p>
      )}
      <section className="panel ticket-request-panel">
        <div className="panel-heading">
          <div>
            <h3>Message</h3>
            <p>Platform notice for the selected audience. Tenant business records stay closed.</p>
          </div>
        </div>
        <div className="ticket-request-body">
          {editable ? (
            <div className="announcement-edit-grid">
              <label>
                Title
                <input value={title} maxLength={160} disabled={busy} onChange={(event) => setTitle(event.target.value)} />
              </label>
              <div className="ticket-dialog-grid">
                <label>
                  Type
                  <select
                    value={kind}
                    disabled={busy}
                    onChange={(event) => setKind(event.target.value as AnnouncementKind)}
                  >
                    {announcementKinds.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Audience
                  <select
                    value={audience}
                    disabled={busy}
                    onChange={(event) => setAudience(event.target.value as AnnouncementAudience)}
                  >
                    <option value="all_companies">All companies</option>
                    <option value="company">One company</option>
                    <option value="plan">One plan</option>
                  </select>
                </label>
              </div>
              {audience === "company" && (
                <label>
                  Company
                  <select value={tenantId} disabled={busy} onChange={(event) => setTenantId(event.target.value)}>
                    {tenants.map((tenant) => (
                      <option key={tenant.id} value={tenant.id}>
                        {tenant.name} · {tenant.tenantCode}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {audience === "plan" && (
                <label>
                  Plan
                  <select value={planName} disabled={busy} onChange={(event) => setPlanName(event.target.value)}>
                    {plans.map((plan) => (
                      <option key={plan.name} value={plan.name}>
                        {plan.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Message
                <textarea
                  value={body}
                  maxLength={4000}
                  rows={7}
                  disabled={busy}
                  onChange={(event) => setBody(event.target.value)}
                />
              </label>
              <label>
                Schedule (IST)
                <input
                  type="datetime-local"
                  value={scheduleLocal}
                  disabled={busy}
                  onChange={(event) => setScheduleLocal(event.target.value)}
                />
              </label>
              <div className="ticket-composer-foot">
                <span>Drafts and scheduled notices can be edited before publication.</span>
                <button className="primary-button" type="button" disabled={busy} onClick={() => void saveEdits()}>
                  Save changes
                </button>
              </div>
            </div>
          ) : (
            <p className="ticket-request-copy">{announcement.body}</p>
          )}
          <dl className="ticket-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="announcement-delivery-note">
            This record is stored in the platform database. Email and tenant inbox delivery are not
            connected.
          </p>
        </div>
      </section>
    </main>
  );
}

function AnnouncementKpi({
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
