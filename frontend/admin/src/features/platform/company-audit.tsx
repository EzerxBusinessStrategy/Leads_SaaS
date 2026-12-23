"use client";

import { useEffect, useState } from "react";
import { formatIstDateTime, parsePlatformAuditPage, type PlatformAuditPage } from "./tenant-history";

const pollMs = 3000;

export function CompanyAuditHistory({ tenantId }: { tenantId: string }) {
  const [page, setPage] = useState(1);
  const [audit, setAudit] = useState<PlatformAuditPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async (showSpinner: boolean) => {
      if (showSpinner) setLoading(true);
      try {
        const response = await fetch(`/api/platform/tenants/${tenantId}/audit?page=${page}&pageSize=10`, {
          cache: "no-store",
        });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        const record = parsePlatformAuditPage(body);
        if (!response.ok || !record) {
          throw new Error(messageOf(body, "Company audit history is unavailable."));
        }
        if (!cancelled) {
          setAudit(record);
          setError("");
          setUpdatedAt(new Date().toISOString());
          if (record.totalPages > 0 && page > record.totalPages) setPage(record.totalPages);
        }
      } catch (loadError: unknown) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Company audit history is unavailable.");
          if (showSpinner) setAudit(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load(true);
    const timer = window.setInterval(() => {
      void load(false);
    }, pollMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [tenantId, page]);

  if (loading && !audit) {
    return <p className="tenant-module-empty">Loading audit history for this company.</p>;
  }

  if (!audit) {
    return (
      <div className="integration-state compact-state">
        <div>
          <strong>Audit history unavailable</strong>
          <p>{error || "No audit record is linked to this company."}</p>
        </div>
      </div>
    );
  }

  const first = audit.total === 0 ? 0 : (audit.page - 1) * audit.pageSize + 1;
  const last = Math.min(audit.page * audit.pageSize, audit.total);

  return (
    <div className="detail-tab-message">
      <div className="metadata-grid">
        {[
          ["Company", audit.name],
          ["Workspace", audit.slug],
          ["Recorded events", String(audit.total)],
          ["Last refresh", updatedAt ? formatIstDateTime(updatedAt) : "—"],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {error ? <p className="muted-note">{error}</p> : null}
      {audit.events.length === 0 ? (
        <p className="tenant-module-empty">No audit events are recorded for this company.</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {audit.events.map((event) => (
                <tr key={event.id}>
                  <td>{formatIstDateTime(event.occurredAt)}</td>
                  <td>{event.actor}</td>
                  <td>{event.action}</td>
                  <td>{event.target}</td>
                  <td>{event.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="table-footer">
        <span>
          Showing {first}–{last} of {audit.total} events for this company
        </span>
        <div className="pagination-controls">
          <button
            className="secondary-button"
            type="button"
            disabled={audit.page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </button>
          <span>
            Page {audit.page} of {Math.max(audit.totalPages, 1)}
          </span>
          <button
            className="secondary-button"
            type="button"
            disabled={audit.totalPages === 0 || audit.page >= audit.totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </button>
        </div>
      </div>
      <p className="muted-note">
        Logs are tenant-scoped, newest first, and refresh every 3 seconds while this tab is open. Dates use IST.
      </p>
    </div>
  );
}

function messageOf(value: unknown, fallback: string) {
  return value && typeof value === "object" && "message" in value && typeof value.message === "string"
    ? value.message
    : fallback;
}
