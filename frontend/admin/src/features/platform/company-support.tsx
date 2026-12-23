"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  formatIstDateTime,
  formatSupportPriority,
  formatSupportStatus,
  parsePlatformSupport,
  type PlatformSupportRecord,
} from "./tenant-history";

export function CompanySupportHistory({ tenantId }: { tenantId: string }) {
  const [support, setSupport] = useState<PlatformSupportRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/platform/tenants/${tenantId}/support`, { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        const record = parsePlatformSupport(body);
        if (!response.ok || !record) {
          throw new Error(messageOf(body, "Company support history is unavailable."));
        }
        if (!cancelled) setSupport(record);
      } catch (loadError: unknown) {
        if (!cancelled) {
          setSupport(null);
          setError(loadError instanceof Error ? loadError.message : "Company support history is unavailable.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  if (loading) {
    return <p className="tenant-module-empty">Loading support history for this company.</p>;
  }

  if (!support) {
    return (
      <div className="integration-state compact-state">
        <div>
          <strong>Support history unavailable</strong>
          <p>{error || "No support record is linked to this company."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="detail-tab-message">
      <div className="metadata-grid">
        {[
          ["Company", support.name],
          ["Workspace", support.slug],
          ["Recorded tickets", String(support.tickets.length)],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {support.tickets.length === 0 ? (
        <p className="tenant-module-empty">No support tickets are recorded for this company.</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Subject</th>
                <th>Requester</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Opened</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {support.tickets.map((ticket) => (
                <tr key={ticket.id}>
                  <td>
                    <Link href={`/super-admin/tickets/${encodeURIComponent(ticket.id)}`}>{ticket.id}</Link>
                  </td>
                  <td>{ticket.subject}</td>
                  <td>
                    {ticket.requesterName}
                    <br />
                    {ticket.requesterEmail}
                  </td>
                  <td>{formatSupportPriority(ticket.priority)}</td>
                  <td>{formatSupportStatus(ticket.status)}</td>
                  <td>{formatIstDateTime(ticket.createdAt)}</td>
                  <td>{formatIstDateTime(ticket.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted-note">
        Only tickets recorded for this company are listed. Open a ticket to assign it, add a note, or change status.
      </p>
    </div>
  );
}

function messageOf(value: unknown, fallback: string) {
  return value && typeof value === "object" && "message" in value && typeof value.message === "string"
    ? value.message
    : fallback;
}
