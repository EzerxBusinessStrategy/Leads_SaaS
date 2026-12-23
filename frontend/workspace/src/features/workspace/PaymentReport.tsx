"use client";

import { useMemo, useState } from "react";
import type { TenantReport } from "../reports/reports-api";
import { amountMinor, formatMinorMoney } from "../reports/reports-money";
import { TrendChart } from "./AnalysisChart";
import "./analysis-report.css";

const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort();
const statuses = ["Draft", "Pending", "Received", "Overdue", "Cancelled"];

export function PaymentReport({
  report,
  onExport,
  onOpenPayment,
  onOpenInvoice,
}: {
  report: TenantReport;
  onExport: () => void;
  onOpenPayment: (code: string) => void;
  onOpenInvoice: (code: string) => void;
}) {
  const [period, setPeriod] = useState("all");
  const [status, setStatus] = useState("");
  const [owner, setOwner] = useState("");
  const [chart, setChart] = useState<"line" | "bar">("line");
  const currency = report.currency;
  const money = (value: bigint) => formatMinorMoney(value, currency);
  const payments = useMemo(() => {
    return report.payments.filter((payment) => {
      const date = payment.createdAt.slice(0, 10);
      let inPeriod = true;
      if (period !== "all") {
        const cutoff = new Date();
        const today = cutoff.toISOString().slice(0, 10);
        cutoff.setMonth(cutoff.getMonth() - Number(period));
        inPeriod = date >= cutoff.toISOString().slice(0, 10) && date <= today;
      }
      return inPeriod && (!status || payment.status === status) && (!owner || payment.ownerName === owner);
    });
  }, [owner, period, report.payments, status]);
  const received = payments.filter((payment) => payment.status === "Received");
  const pending = payments.filter((payment) => payment.status === "Pending" || payment.status === "Draft");
  const overduePayments = payments.filter((payment) => payment.status === "Overdue");
  const issuedInvoices = report.taxInvoices.filter((invoice) => invoice.status === "Issued");
  const outstanding = issuedInvoices.reduce((total, invoice) => total + amountMinor(invoice.payment.outstanding), 0n);
  const collectedOnInvoices = issuedInvoices.reduce((total, invoice) => total + amountMinor(invoice.payment.paid), 0n);
  const overdueInvoices = issuedInvoices.filter((invoice) => invoice.payment.overdue && invoice.payment.status !== "Paid");
  const datedMonths = unique(received.map((payment) => payment.createdAt.slice(0, 7)).filter((month) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month)));
  const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
  const lastMonth = datedMonths.length ? monthIndex(datedMonths[datedMonths.length - 1]!) : 0;
  const firstMonth = datedMonths.length ? Math.min(monthIndex(datedMonths[0]!), period === "all" ? lastMonth - 5 : lastMonth) : 0;
  const months = datedMonths.length
    ? Array.from({ length: lastMonth - firstMonth + 1 }, (_, index) => {
        const month = firstMonth + index;
        return `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, "0")}`;
      })
    : [];
  const chartRows = months.map((month) => {
    const monthly = received.filter((payment) => payment.createdAt.startsWith(month));
    const total = monthly.reduce((sum, payment) => sum + amountMinor(payment.amount), 0n);
    return { label: month, value: Number(total) / 100, second: 0, display: money(total) };
  });
  const breakdown = statuses.map((label) => {
    const items = payments.filter((payment) => payment.status === label);
    return { label, count: items.length, amount: items.reduce((sum, payment) => sum + amountMinor(payment.amount), 0n) };
  });
  const maxBar = breakdown.reduce((max, item) => (item.amount > max ? item.amount : max), 1n);
  const metrics = [
    ["Received", money(received.reduce((sum, payment) => sum + amountMinor(payment.amount), 0n)), `${received.length} payments`],
    ["Pending", money(pending.reduce((sum, payment) => sum + amountMinor(payment.amount), 0n)), `${pending.length} draft or pending`],
    ["Overdue payments", money(overduePayments.reduce((sum, payment) => sum + amountMinor(payment.amount), 0n)), `${overduePayments.length} marked overdue`],
    ["Invoice outstanding", report.availability.salesDocuments ? money(outstanding) : "—", report.availability.salesDocuments ? `${overdueInvoices.length} overdue invoices` : "Sales documents unavailable"],
    ["Collected on invoices", report.availability.salesDocuments ? money(collectedOnInvoices) : "—", "Received amounts linked to issued invoices"],
  ];

  return (
    <div className="analysis-report">
      <header className="analysis-heading">
        <div>
          <p className="analysis-eyebrow">Reports &amp; Analytics / Payments</p>
          <h1>Payment Report</h1>
          <p>Collections, outstanding invoices and payment status from live finance records.</p>
        </div>
        <button type="button" className="analysis-export" onClick={onExport}>
          ↓ Export CSV
        </button>
      </header>
      {!report.availability.payments && (
        <p className="analysis-caption" role="status">
          The finance module is not available, so payment records cannot be shown.
        </p>
      )}
      <div className="analysis-filters" aria-label="Payment report filters">
        <label>
          <span className="sr-only">Date range</span>
          <select value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option value="all">All time</option>
            <option value="3">Last 3 months</option>
            <option value="6">Last 6 months</option>
            <option value="12">Last 12 months</option>
          </select>
        </label>
        <label>
          <span className="sr-only">Status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Status: All</option>
            {unique(report.payments.map((payment) => payment.status)).map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Owner</span>
          <select value={owner} onChange={(event) => setOwner(event.target.value)}>
            <option value="">Owner: All</option>
            {unique(report.payments.map((payment) => payment.ownerName)).map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            setPeriod("all");
            setStatus("");
            setOwner("");
          }}
        >
          Clear filters
        </button>
      </div>
      <div className="analysis-metrics">
        {metrics.map(([label, value, note]) => (
          <article key={label}>
            <span>{label}</span>
            <strong className={label === "Overdue payments" || label === "Invoice outstanding" ? "payment-overdue" : ""}>{value}</strong>
            <small>{note}</small>
          </article>
        ))}
      </div>
      <div className="analysis-chart-grid">
        <section className="analysis-card">
          <div className="analysis-card-heading">
            <div>
              <h2>Monthly collections</h2>
              <p>Received payment amounts ({currency})</p>
            </div>
            <div className="analysis-chart-toggle" aria-label="Chart display">
              <button type="button" aria-pressed={chart === "line"} onClick={() => setChart("line")}>
                Line
              </button>
              <button type="button" aria-pressed={chart === "bar"} onClick={() => setChart("bar")}>
                Bar
              </button>
            </div>
          </div>
          {chartRows.length ? (
            <TrendChart rows={chartRows} chart={chart} secondary={false} ariaLabel="Received payments by month" />
          ) : (
            <p className="analysis-empty">No received payments match these filters.</p>
          )}
          <div className="analysis-legend">
            <span>
              <i />
              Received payments
            </span>
          </div>
        </section>
        <section className="analysis-card">
          <div className="analysis-card-heading">
            <div>
              <h2>Payment status</h2>
              <p>Recorded amounts by current status</p>
            </div>
          </div>
          <div className="analysis-breakdown">
            {breakdown.map((item) => (
              <div key={item.label}>
                <div>
                  <span>
                    {item.label} · {item.count}
                  </span>
                  <strong>{money(item.amount)}</strong>
                </div>
                <div className="analysis-track">
                  <span
                    className={item.label === "Received" ? "is-green" : item.label === "Overdue" ? "payment-aging-overdue" : ""}
                    style={{ width: `${Number((item.amount * 100n) / maxBar)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="analysis-card analysis-table-card">
        <div className="analysis-card-heading">
          <div>
            <h2>Payment details</h2>
            <p>{payments.length} matching records</p>
          </div>
        </div>
        <div className="analysis-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Payment</th>
                <th>Status</th>
                <th>Lead</th>
                <th>Invoice</th>
                <th>Owner</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.code}>
                  <th scope="row">
                    <button type="button" onClick={() => onOpenPayment(payment.code)}>
                      {payment.name}
                      <small>{payment.code}</small>
                    </button>
                  </th>
                  <td>{payment.status}</td>
                  <td>{payment.leadCode || "—"}</td>
                  <td>
                    {payment.taxInvoiceCode ? (
                      <button type="button" onClick={() => onOpenInvoice(payment.taxInvoiceCode!)}>
                        {payment.taxInvoiceCode}
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{payment.ownerName}</td>
                  <td>{money(amountMinor(payment.amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!payments.length && <p className="analysis-empty">No payments match these filters.</p>}
        </div>
      </section>
      {report.availability.salesDocuments && (
        <section className="analysis-card analysis-table-card">
          <div className="analysis-card-heading">
            <div>
              <h2>Invoice collection status</h2>
              <p>Issued tax invoices and remaining balances</p>
            </div>
          </div>
          <div className="analysis-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Customer</th>
                  <th>Payment</th>
                  <th>Paid</th>
                  <th>Outstanding</th>
                </tr>
              </thead>
              <tbody>
                {issuedInvoices.map((invoice) => (
                  <tr key={invoice.code}>
                    <th scope="row">
                      <button type="button" onClick={() => onOpenInvoice(invoice.code)}>
                        {invoice.customerName}
                        <small>{invoice.code}</small>
                      </button>
                    </th>
                    <td>{invoice.customerName}</td>
                    <td>
                      {invoice.payment.status}
                      {invoice.payment.overdue && invoice.payment.status !== "Paid" ? " · overdue" : ""}
                    </td>
                    <td>{money(amountMinor(invoice.payment.paid))}</td>
                    <td>{money(amountMinor(invoice.payment.outstanding))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!issuedInvoices.length && <p className="analysis-empty">No issued tax invoices are available.</p>}
          </div>
        </section>
      )}
      <p className="analysis-caption">
        Live payment and invoice records. Invoice outstanding uses amounts already applied to each issued tax invoice.
        {report.truncated.taxInvoices ? " Invoice totals use the first 2,000 invoices." : ""} Updated{" "}
        {new Date(report.generatedAt).toLocaleString()}.
      </p>
    </div>
  );
}
