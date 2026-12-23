"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { parsePlatformPlanList, type PlatformPlan } from "./plan-directory";
import {
  formatBillingAmount,
  formatBillingInterval,
  formatBillingStatus,
  formatIstDateTime,
  parsePlatformBilling,
  type PlatformBillingRecord,
} from "./tenant-billing";

export function CompanyBillingHistory({ tenantId }: { tenantId: string }) {
  const [billing, setBilling] = useState<PlatformBillingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [plans, setPlans] = useState<PlatformPlan[]>([]);
  const [targetPlan, setTargetPlan] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/platform/tenants/${tenantId}/billing`, { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        const record = parsePlatformBilling(body);
        if (!response.ok || !record) {
          throw new Error(messageOf(body, "Company billing history is unavailable."));
        }
        if (!cancelled) setBilling(record);
      } catch (loadError: unknown) {
        if (!cancelled) {
          setBilling(null);
          setError(loadError instanceof Error ? loadError.message : "Company billing history is unavailable.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenantId, reloadKey]);

  useEffect(() => {
    let cancelled = false;
    const loadPlans = async () => {
      try {
        const response = await fetch("/api/platform/plans", { cache: "no-store" });
        if (!response.ok) return;
        const body: unknown = await response.json();
        if (!cancelled) setPlans(parsePlatformPlanList(body).filter((plan) => plan.active));
      } catch {
        if (!cancelled) setPlans([]);
      }
    };
    void loadPlans();
    return () => {
      cancelled = true;
    };
  }, []);

  const runAction = async (path: "renew" | "plan", body: Record<string, unknown>, success: string) => {
    setBusy(true);
    setNotice("");
    setActionError("");
    try {
      const response = await fetch(`/api/platform/tenants/${tenantId}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(messageOf(result, "The subscription change could not be saved."));
      setNotice(success);
      setTargetPlan("");
      setReloadKey((value) => value + 1);
    } catch (changeError: unknown) {
      setActionError(
        changeError instanceof Error ? changeError.message : "The subscription change could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <p className="tenant-module-empty">Loading billing history for this company.</p>;
  }

  if (!billing) {
    return (
      <div className="integration-state compact-state">
        <div>
          <strong>Billing history unavailable</strong>
          <p>{error || "No billing record is linked to this company."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="detail-tab-message">
      <div className="metadata-grid">
        {[
          ["Company", billing.name],
          ["Tenant ID", billing.tenantCode],
          ["Subscription", billing.subscriptionCode],
          ["Workspace", billing.slug],
          ["Plan", billing.planName],
          ["Interval", formatBillingInterval(billing.billingInterval)],
          ["Amount", formatBillingAmount(billing.monthlyAmountMinor)],
          ["Currency", billing.currency],
          ["Status", formatBillingStatus(billing.status)],
          ["Owner", billing.ownerName],
          ["Owner email", billing.ownerEmail],
          ["Administrator", billing.adminName],
          ["Administrator email", billing.adminEmail],
          ["Opened", formatIstDateTime(billing.createdAt)],
          ["Renewal", billing.renewalAt ? formatIstDateTime(billing.renewalAt) : "—"],
          ["Cancel", "Not recorded"],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="billing-actions" aria-label="Subscription actions">
        <button
          className="secondary-button compact-button"
          type="button"
          disabled={busy || billing.status === "suspended"}
          onClick={() => void runAction("renew", {}, "Renewal recorded.")}
        >
          Record renewal
        </button>
        <label>
          <span className="sr-only">New plan</span>
          <select value={targetPlan} onChange={(event) => setTargetPlan(event.target.value)} disabled={busy}>
            <option value="">Change plan…</option>
            {plans
              .filter((plan) => plan.name !== billing.planName)
              .map((plan) => (
                <option key={plan.name} value={plan.name}>
                  {plan.name}
                </option>
              ))}
          </select>
        </label>
        <button
          className="secondary-button compact-button"
          type="button"
          disabled={busy || !targetPlan}
          onClick={() => void runAction("plan", { planName: targetPlan }, `Plan changed to ${targetPlan}.`)}
        >
          Apply plan change
        </button>
      </div>
      {notice ? (
        <p className="muted-note" role="status">
          {notice}
        </p>
      ) : null}
      {actionError ? (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      ) : null}
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Event</th>
              <th>Plan</th>
              <th>Interval</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {billing.history.map((item) => (
              <tr key={item.id}>
                <td>
                  {item.type}
                  {item.detail ? <small className="muted-note">{item.detail}</small> : null}
                </td>
                <td>{item.planName}</td>
                <td>{formatBillingInterval(item.billingInterval)}</td>
                <td>{formatBillingAmount(item.amountMinor)}</td>
                <td>{formatBillingStatus(item.status)}</td>
                <td>{formatIstDateTime(item.at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {billing.payments.length ? (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Payment</th>
                <th>Invoice</th>
                <th>Tenant ID</th>
                <th>Subscription</th>
                <th>Amount</th>
                <th>Currency</th>
                <th>Status</th>
                <th>Date and time</th>
                <th>Provider</th>
                <th>Provider reference</th>
              </tr>
            </thead>
            <tbody>
              {billing.payments.map((payment) => (
                <tr key={payment.transaction}>
                  <td>
                    <Link href={`/super-admin/payments/${encodeURIComponent(payment.transaction)}`}>
                      {payment.transaction}
                    </Link>
                  </td>
                  <td>
                    <Link href={`/super-admin/billing/${encodeURIComponent(payment.invoice)}`}>
                      {payment.invoice}
                    </Link>
                  </td>
                  <td>{payment.tenantCode ?? billing.tenantCode}</td>
                  <td>{payment.subscriptionCode ?? billing.subscriptionCode}</td>
                  <td>{formatBillingAmount(payment.amountMinor)}</td>
                  <td>{payment.currency ?? billing.currency}</td>
                  <td>{payment.status}</td>
                  <td>{payment.occurredAt ? formatIstDateTime(payment.occurredAt) : "—"}</td>
                  <td>{payment.provider ?? "Platform billing"}</td>
                  <td>{payment.providerRef ?? payment.invoice}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {billing.invoices.length ? (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Plan</th>
                <th>Interval</th>
                <th>Period</th>
                <th>Amount</th>
                <th>Paid</th>
                <th>Status</th>
                <th>Issued</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {billing.invoices.map((invoice) => (
                <tr key={invoice.number}>
                  <td>
                    <Link href={`/super-admin/billing/${encodeURIComponent(invoice.number)}`}>
                      {invoice.number}
                    </Link>
                  </td>
                  <td>{invoice.planName ?? billing.planName}</td>
                  <td>
                    {invoice.billingInterval
                      ? formatBillingInterval(invoice.billingInterval)
                      : formatBillingInterval(billing.billingInterval)}
                  </td>
                  <td>
                    {invoice.periodStart
                      ? invoice.periodEnd
                        ? `${formatIstDateTime(invoice.periodStart)} – ${formatIstDateTime(invoice.periodEnd)}`
                        : `From ${formatIstDateTime(invoice.periodStart)}`
                      : "—"}
                  </td>
                  <td>{formatBillingAmount(invoice.amountMinor)}</td>
                  <td>{formatBillingAmount(invoice.paidMinor)}</td>
                  <td>{invoice.status}</td>
                  <td>{invoice.issuedAt ? formatIstDateTime(invoice.issuedAt) : "—"}</td>
                  <td>{invoice.dueAt ? formatIstDateTime(invoice.dueAt) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className="muted-note">
        Issued SaaS invoices: {billing.invoices.length} recorded. Platform payments: {billing.payments.length}{" "}
        recorded. A generated invoice is recorded as Paid. Amounts and IST date and time values are the stored
        tenant subscription records for this tenant only. Payment and refund execution are not available.
      </p>
    </div>
  );
}

function messageOf(value: unknown, fallback: string) {
  return value && typeof value === "object" && "message" in value && typeof value.message === "string"
    ? value.message
    : fallback;
}
