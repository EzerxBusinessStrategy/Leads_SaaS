"use client";

import { useEffect, useState } from "react";
import {
  formatIstDateTime,
  formatIstMonth,
  formatUsagePair,
  parsePlatformUsage,
  usagePercent,
  type PlatformUsageItem,
} from "./usage-directory";

export function CompanyUsagePanel({ tenantId }: { tenantId: string }) {
  const [usage, setUsage] = useState<PlatformUsageItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async (showLoading: boolean) => {
      if (showLoading) setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/platform/tenants/${tenantId}/usage`, { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        const record = parsePlatformUsage(body);
        if (!response.ok || !record) {
          throw new Error(messageOf(body, "Tenant usage is unavailable."));
        }
        if (!cancelled) setUsage(record);
      } catch (loadError: unknown) {
        if (!cancelled) {
          setUsage(null);
          setError(loadError instanceof Error ? loadError.message : "Tenant usage is unavailable.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load(true);
    const timer = window.setInterval(() => {
      void load(false);
    }, 10000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [tenantId]);

  if (loading) {
    return <p className="tenant-module-empty">Loading usage for this company.</p>;
  }

  if (!usage) {
    return (
      <div className="integration-state compact-state">
        <div>
          <strong>Usage data unavailable</strong>
          <p>{error || "No metering record is linked to this resource."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="detail-tab-message">
      <div className="metadata-grid">
        {[
          ["Company", usage.name],
          ["Tenant ID", usage.tenantCode],
          ["Subscription", usage.subscriptionCode],
          ["Workspace", usage.slug],
          ["Plan", usage.planName],
          ["Period", formatIstMonth(usage.periodStart)],
          ["Threshold", usage.alert],
          ["Storage measured", usage.storageMeasuredAt ? formatIstDateTime(usage.storageMeasuredAt) : "—"],
          ["Last updated", usage.updatedAt ? formatIstDateTime(usage.updatedAt) : "—"],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="usage-bars">
        <UsageMeter
          label="Storage"
          value={formatUsagePair(usage.storageBytes, usage.storageLimitBytes, "storage")}
          percent={usagePercent(usage.storageBytes, usage.storageLimitBytes)}
        />
        <UsageMeter
          label="Email usage"
          value={formatUsagePair(usage.emailsSent, usage.emailLimit, "count")}
          percent={usagePercent(usage.emailsSent, usage.emailLimit)}
        />
        <UsageMeter
          label="API consumption"
          value={formatUsagePair(usage.apiRequests, usage.apiLimit, "count")}
          percent={usagePercent(usage.apiRequests, usage.apiLimit)}
        />
      </div>
      {usage.events.length ? (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Meter</th>
                <th>Tracking event</th>
                <th>Quantity</th>
                <th>Date and time</th>
              </tr>
            </thead>
            <tbody>
              {usage.events.map((event) => (
                <tr key={event.id}>
                  <td>{event.meter === "storage" ? "Storage" : event.meter === "email" ? "Email" : "API"}</td>
                  <td>{event.source}</td>
                  <td>
                    {event.meter === "storage"
                      ? formatUsagePair(event.quantity, null, "storage").replace(" / Custom", "")
                      : String(event.quantity)}
                  </td>
                  <td>{formatIstDateTime(event.occurredAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className="muted-note">
        Period {formatIstMonth(usage.periodStart)}. Threshold: {usage.alert}. Storage is the measured
        size of this company&apos;s stored platform records and tenant-prefixed files
        {usage.storageMeasuredAt ? `, last measured ${formatIstDateTime(usage.storageMeasuredAt)}` : ""}.
        Storage is collected on the interval set in Platform Settings (default every 45 minutes). Email counts messages recorded for this company.
        API counts this company&apos;s authenticated workspace requests, excluding the entitlement
        refresh poll. Totals refresh from the saved platform snapshot while this tenant is selected.
      </p>
    </div>
  );
}

function UsageMeter({ label, value, percent }: { label: string; value: string; percent: number }) {
  return (
    <div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <div className="usage-track">
        <i style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function messageOf(value: unknown, fallback: string) {
  return value && typeof value === "object" && "message" in value && typeof value.message === "string"
    ? value.message
    : fallback;
}
