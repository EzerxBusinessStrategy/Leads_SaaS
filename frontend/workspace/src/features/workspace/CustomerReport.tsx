"use client";

import { useMemo, useState } from "react";
import type { TenantReport } from "../reports/reports-api";
import { amountMinor, formatMinorMoney } from "../reports/reports-money";
import { TrendChart } from "./AnalysisChart";
import "./analysis-report.css";

const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort();
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const countryName = (code: string) => (/^[A-Z]{2}$/.test(code) ? countryNames.of(code) ?? code : code || "Unknown");

type CustomerRow = {
  key: string;
  name: string;
  email: string;
  leadCode: string;
  country: string;
  converted: boolean;
  invoiceCount: number;
  invoiced: bigint;
  collected: bigint;
  outstanding: bigint;
};

export function CustomerReport({
  report,
  onExport,
  onOpenLead,
}: {
  report: TenantReport;
  onExport: () => void;
  onOpenLead: (code: string) => void;
}) {
  const [period, setPeriod] = useState("all");
  const [country, setCountry] = useState("");
  const [query, setQuery] = useState("");
  const [chart, setChart] = useState<"line" | "bar">("line");
  const currency = report.currency;
  const money = (value: bigint) => formatMinorMoney(value, currency);
  const rows = useMemo(() => buildCustomers(report), [report]);
  const filtered = rows.filter((row) => {
    const invoices = report.taxInvoices.filter(
      (invoice) => invoice.status === "Issued" && customerKey(invoice.leadCode, invoice.customerName, invoice.leadEmail) === row.key,
    );
    let inPeriod = true;
    if (period !== "all") {
      const cutoff = new Date();
      const today = cutoff.toISOString().slice(0, 10);
      cutoff.setMonth(cutoff.getMonth() - Number(period));
      const start = cutoff.toISOString().slice(0, 10);
      inPeriod = invoices.some((invoice) => invoice.invoiceDate >= start && invoice.invoiceDate <= today) || (row.converted && invoices.length === 0);
    }
    const haystack = `${row.name} ${row.email} ${row.leadCode}`.toLocaleLowerCase();
    return inPeriod && (!country || row.country === country) && (!query.trim() || haystack.includes(query.trim().toLocaleLowerCase()));
  });
  const buying = filtered.filter((row) => row.invoiceCount > 0);
  const converted = filtered.filter((row) => row.converted);
  const repeat = filtered.filter((row) => row.invoiceCount > 1);
  const invoiced = filtered.reduce((sum, row) => sum + row.invoiced, 0n);
  const datedInvoices = report.taxInvoices.filter((invoice) => invoice.status === "Issued");
  const datedMonths = unique(datedInvoices.map((invoice) => invoice.invoiceDate.slice(0, 7)));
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
    const monthly = datedInvoices.filter((invoice) => invoice.invoiceDate.startsWith(month));
    const customers = new Set(monthly.map((invoice) => customerKey(invoice.leadCode, invoice.customerName, invoice.leadEmail)));
    return {
      label: month,
      value: customers.size,
      second: monthly.length,
      display: `${customers.size} buying customer${customers.size === 1 ? "" : "s"}`,
      secondDisplay: `${monthly.length} issued invoice${monthly.length === 1 ? "" : "s"}`,
    };
  });
  const countries = unique(rows.map((row) => row.country));
  const metrics = [
    ["Customers", String(filtered.length), "Converted leads and invoiced accounts"],
    ["Buying customers", String(buying.length), "At least one issued invoice"],
    ["Converted leads", String(converted.length), "Current lead status"],
    ["Repeat buyers", String(repeat.length), "Two or more issued invoices"],
    ["Invoiced value", money(invoiced), "Issued tax invoices"],
  ];

  return (
    <div className="analysis-report">
      <header className="analysis-heading">
        <div>
          <p className="analysis-eyebrow">Reports &amp; Analytics / Customers</p>
          <h1>Customer Report</h1>
          <p>Converted leads and invoiced accounts from live workspace records.</p>
        </div>
        <button type="button" className="analysis-export" onClick={onExport}>
          ↓ Export CSV
        </button>
      </header>
      {(!report.availability.leads || !report.availability.salesDocuments) && (
        <p className="analysis-caption" role="status">
          {!report.availability.leads ? "Lead records are unavailable. " : ""}
          {!report.availability.salesDocuments ? "Invoice records are unavailable." : ""}
        </p>
      )}
      <div className="analysis-filters" aria-label="Customer report filters">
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
          <span className="sr-only">Country</span>
          <select value={country} onChange={(event) => setCountry(event.target.value)}>
            <option value="">Country: All</option>
            {countries.map((code) => (
              <option key={code} value={code}>
                {countryName(code)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Search customers</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search customers" />
        </label>
        <button
          type="button"
          onClick={() => {
            setPeriod("all");
            setCountry("");
            setQuery("");
          }}
        >
          Clear filters
        </button>
      </div>
      <div className="analysis-metrics">
        {metrics.map(([label, value, note]) => (
          <article key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{note}</small>
          </article>
        ))}
      </div>
      <div className="analysis-chart-grid">
        <section className="analysis-card">
          <div className="analysis-card-heading">
            <div>
              <h2>Buying customers by month</h2>
              <p>Customers with an issued invoice</p>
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
            <TrendChart rows={chartRows} chart={chart} secondary ariaLabel="Buying customers and issued invoices by month" />
          ) : (
            <p className="analysis-empty">No issued invoices are available to chart.</p>
          )}
          <div className="analysis-legend">
            <span>
              <i />
              Buying customers
            </span>
            <span>
              <i className="is-green" />
              Issued invoices
            </span>
          </div>
        </section>
        <section className="analysis-card">
          <div className="analysis-card-heading">
            <div>
              <h2>Customer mix</h2>
              <p>Current live cohort</p>
            </div>
          </div>
          <div className="analysis-breakdown">
            {[
              ["Buying customers", buying.length],
              ["Converted without invoice", converted.filter((row) => row.invoiceCount === 0).length],
              ["Repeat buyers", repeat.length],
            ].map(([label, value]) => (
              <div key={String(label)}>
                <div>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
                <div className="analysis-track">
                  <span style={{ width: `${filtered.length ? (Number(value) / filtered.length) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="analysis-card analysis-table-card">
        <div className="analysis-card-heading">
          <div>
            <h2>Customer details</h2>
            <p>{filtered.length} matching customers</p>
          </div>
        </div>
        <div className="analysis-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Lead</th>
                <th>Country</th>
                <th>Invoices</th>
                <th>Invoiced</th>
                <th>Collected</th>
                <th>Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.key}>
                  <th scope="row">
                    {row.leadCode ? (
                      <button type="button" onClick={() => onOpenLead(row.leadCode)}>
                        {row.name}
                        <small>{row.email || row.leadCode}</small>
                      </button>
                    ) : (
                      row.name
                    )}
                  </th>
                  <td>{row.leadCode || "—"}</td>
                  <td>{countryName(row.country)}</td>
                  <td>{row.invoiceCount}</td>
                  <td>{money(row.invoiced)}</td>
                  <td>{money(row.collected)}</td>
                  <td>{money(row.outstanding)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && <p className="analysis-empty">No customers match these filters.</p>}
        </div>
      </section>
      <p className="analysis-caption">
        Live customer activity is derived from converted leads and issued tax invoices. There is no separate customer table.
        {report.truncated.taxInvoices ? " Invoice totals use the first 2,000 invoices." : ""} Updated{" "}
        {new Date(report.generatedAt).toLocaleString()}.
      </p>
    </div>
  );
}

function customerKey(leadCode: string, name: string, email: string) {
  return leadCode || email.trim().toLocaleLowerCase() || name.trim().toLocaleLowerCase();
}

function buildCustomers(report: TenantReport): CustomerRow[] {
  const rows = new Map<string, CustomerRow>();
  for (const lead of report.leads) {
    if (lead.status !== "Converted") continue;
    const key = customerKey(lead.code, lead.organization || `${lead.firstName} ${lead.lastName}`.trim(), lead.email);
    rows.set(key, {
      key,
      name: lead.organization || `${lead.firstName} ${lead.lastName}`.trim(),
      email: lead.email,
      leadCode: lead.code,
      country: lead.countryIso.toUpperCase(),
      converted: true,
      invoiceCount: 0,
      invoiced: 0n,
      collected: 0n,
      outstanding: 0n,
    });
  }
  for (const invoice of report.taxInvoices) {
    if (invoice.status !== "Issued") continue;
    const key = customerKey(invoice.leadCode, invoice.customerName, invoice.leadEmail);
    const lead = report.leads.find((item) => item.code === invoice.leadCode);
    const current = rows.get(key) ?? {
      key,
      name: invoice.customerName,
      email: invoice.leadEmail,
      leadCode: invoice.leadCode,
      country: lead?.countryIso.toUpperCase() ?? "",
      converted: lead?.status === "Converted",
      invoiceCount: 0,
      invoiced: 0n,
      collected: 0n,
      outstanding: 0n,
    };
    current.invoiceCount += 1;
    current.invoiced += amountMinor(invoice.total);
    current.collected += amountMinor(invoice.payment.paid);
    current.outstanding += amountMinor(invoice.payment.outstanding);
    rows.set(key, current);
  }
  return [...rows.values()].sort((left, right) => (right.invoiced === left.invoiced ? left.name.localeCompare(right.name) : right.invoiced > left.invoiced ? 1 : -1));
}
