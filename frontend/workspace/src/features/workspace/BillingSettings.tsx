"use client";

import { useEffect, useState } from "react";
import { tenantApi } from "./tenant-api";

type SessionSummary = {
  planName: string;
  status: string;
  role: "Company admin" | "Employee";
  renewalAt: string | null;
  daysToRenewal: number | null;
};

type UsageSummary = {
  planName: string;
  tenantCode: string;
  subscriptionCode: string;
  storageBytes: number;
  storageLimitBytes: number | null;
  emailsSent: number;
  emailLimit: number | null;
  apiRequests: number;
  apiLimit: number | null;
  alert: string;
};

type AuditEvent = {
  id: string;
  action: string;
  actor: string;
  detail: string;
  occurredAt: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asText(value: unknown) {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseSession(value: unknown): SessionSummary | null {
  if (!isRecord(value)) return null;
  const planName = asText(value.planName);
  const status = asText(value.status);
  const role = value.role === "Company admin" || value.role === "Employee" ? value.role : null;
  if (!planName || !status || !role) return null;
  const workspace = isRecord(value.workspace) ? value.workspace : null;
  return {
    planName: (workspace && asText(workspace.planName)) || planName,
    status: (workspace && asText(workspace.status)) || status,
    role,
    renewalAt: workspace && typeof workspace.renewalAt === "string" ? workspace.renewalAt : null,
    daysToRenewal: workspace && typeof workspace.daysToRenewal === "number" ? workspace.daysToRenewal : null,
  };
}

function parseUsage(value: unknown): UsageSummary | null {
  if (!isRecord(value)) return null;
  const planName = asText(value.planName);
  const tenantCode = asText(value.tenantCode);
  const subscriptionCode = asText(value.subscriptionCode);
  const storageBytes = asNumber(value.storageBytes);
  const emailsSent = asNumber(value.emailsSent);
  const apiRequests = asNumber(value.apiRequests);
  if (
    !planName ||
    !tenantCode ||
    !subscriptionCode ||
    storageBytes === null ||
    emailsSent === null ||
    apiRequests === null
  ) {
    return null;
  }
  return {
    planName,
    tenantCode,
    subscriptionCode,
    storageBytes,
    storageLimitBytes: asNumber(value.storageLimitBytes),
    emailsSent,
    emailLimit: asNumber(value.emailLimit),
    apiRequests,
    apiLimit: asNumber(value.apiLimit),
    alert: asText(value.alert) || "Within limit",
  };
}

function parseEvents(value: unknown): AuditEvent[] {
  if (!isRecord(value) || !Array.isArray(value.events)) return [];
  return value.events.flatMap((item) => {
    if (!isRecord(item)) return [];
    const id = asText(item.id);
    const action = asText(item.action);
    const actor = asText(item.actor);
    const detail = asText(item.detail);
    const occurredAt = asText(item.occurredAt);
    if (!id || !action || !occurredAt) return [];
    return [{ id, action, actor, detail, occurredAt }];
  });
}

function formatIst(value: string | null) {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not scheduled";
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function meter(used: number, limit: number | null, unit: "count" | "bytes") {
  const usedLabel = unit === "bytes" ? formatBytes(used) : String(used);
  if (limit === null) return `${usedLabel} used`;
  const limitLabel = unit === "bytes" ? formatBytes(limit) : String(limit);
  return `${usedLabel} of ${limitLabel}`;
}

export function BillingSettings({ canViewAudit }: { canViewAudit: boolean }) {
  const [session, setSession] = useState<SessionSummary | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [userCount, setUserCount] = useState<number | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void Promise.all([
      tenantApi<unknown>("/api/tenant-auth/me", { signal: controller.signal }),
      tenantApi<unknown>("/api/tenant/usage", { signal: controller.signal }),
      canViewAudit
        ? tenantApi<unknown>("/api/tenant/admin/users", { signal: controller.signal })
        : Promise.resolve(null),
      canViewAudit
        ? tenantApi<unknown>("/api/tenant/admin/logs?limit=5", { signal: controller.signal })
        : Promise.resolve(null),
    ])
      .then(([me, usageBody, usersBody, logsBody]) => {
        const parsedSession = parseSession(me);
        const parsedUsage = parseUsage(usageBody);
        if (!parsedSession || !parsedUsage) {
          setError("Billing details are unavailable.");
          return;
        }
        setSession(parsedSession);
        setUsage(parsedUsage);
        if (isRecord(usersBody) && Array.isArray(usersBody.users)) setUserCount(usersBody.users.length);
        setEvents(parseEvents(logsBody));
        setError("");
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setError(failure instanceof Error ? failure.message : "Billing details are unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [canViewAudit]);

  if (loading) return <p>Loading billing details…</p>;
  if (error) {
    return (
      <p className="login-error" role="alert">
        {error}
      </p>
    );
  }
  if (!session || !usage) return null;

  const planName = session.planName;
  const renewalAt = session.renewalAt;
  const daysToRenewal = session.daysToRenewal;

  return (
    <div className="billing-settings">
      <div className="billing-card">
        <span className="plan-mark">{planName.slice(0, 1)}</span>
        <div>
          <small>LIVE SUBSCRIPTION</small>
          <strong>{planName} plan</strong>
          <span>
            {session.status}
            {daysToRenewal !== null && daysToRenewal !== undefined
              ? ` · renews in ${daysToRenewal} days`
              : ""}
          </span>
        </div>
      </div>
      <dl className="billing-facts">
        <div>
          <dt>Subscription</dt>
          <dd>{usage.subscriptionCode}</dd>
        </div>
        <div>
          <dt>Tenant ID</dt>
          <dd>{usage.tenantCode}</dd>
        </div>
        <div>
          <dt>Renewal</dt>
          <dd>{formatIst(renewalAt)} IST</dd>
        </div>
        <div>
          <dt>Workspace users</dt>
          <dd>{userCount === null ? "Company admin view" : String(userCount)}</dd>
        </div>
      </dl>
      <div className="audit-list">
        <h3>Usage this period</h3>
        <div>
          <span>1</span>
          <p>
            Storage
            <small>{meter(usage.storageBytes, usage.storageLimitBytes, "bytes")}</small>
          </p>
        </div>
        <div>
          <span>2</span>
          <p>
            Email
            <small>{meter(usage.emailsSent, usage.emailLimit, "count")}</small>
          </p>
        </div>
        <div>
          <span>3</span>
          <p>
            API requests
            <small>{meter(usage.apiRequests, usage.apiLimit, "count")}</small>
          </p>
        </div>
        <p className="settings-note">Usage status: {usage.alert.trim()}.</p>
      </div>
      <div className="audit-list">
        <h3>Recent activity</h3>
        {canViewAudit ? (
          events.length ? (
            events.map((event, index) => (
              <div key={event.id}>
                <span>{index + 1}</span>
                <p>
                  {event.action}
                  <small>
                    {event.actor} · {formatIst(event.occurredAt)} IST
                  </small>
                </p>
              </div>
            ))
          ) : (
            <p className="settings-note">No workspace activity has been recorded yet.</p>
          )
        ) : (
          <p className="settings-note">Company administrators can review the live audit log.</p>
        )}
      </div>
      <p className="settings-note">
        Plan changes stay with Super Admin. This page reads the live subscription, usage, and audit
        records for this company.
      </p>
    </div>
  );
}
