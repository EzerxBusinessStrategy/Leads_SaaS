"use client";

import { useState } from "react";
import type { DemoRecord } from "./mock-data";

function field(record: DemoRecord, section: string, label: string) {
  return (
    record.invoiceDetails
      ?.find((item) => item.section === section)
      ?.fields.find((item) => item.label === label)?.value || ""
  );
}

function warranty(record: DemoRecord) {
  const date = field(record, "Buyer\u2019s order & delivery", "Warranty till");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Not available";
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return date >= today ? "Active" : "Expired";
}

function creditAmount(record: DemoRecord) {
  return field(record, "Credit note details", "Deduction amount") || String(record.amount);
}

function amountInMinorUnits(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const [whole = "0", fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

export function InvoiceRecords({
  creditNotes,
  records,
  currency,
  onOpen,
  onCreate,
  onExport,
}: {
  creditNotes: boolean;
  records: DemoRecord[];
  currency: string;
  onOpen: (record: DemoRecord) => void;
  onCreate: (kind: string) => void;
  onExport: (rows: DemoRecord[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [year, setYear] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [warrantyFilter, setWarrantyFilter] = useState("All");
  const kind = creditNotes ? "Credit note" : "Tax invoice";
  const currentYear = new Date().getFullYear();
  const dateFor = (record: DemoRecord) =>
    creditNotes
      ? record.createdAt?.slice(0, 10) || ""
      : field(record, "Invoice header", "Invoice date");
  const rows = records.filter((record) => {
    if (record.kind !== kind) return false;
    const date = dateFor(record);
    return (
      [record.id, record.name, record.detail, record.status, record.owner]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase().trim()) &&
      (!from || (!!date && date >= from)) &&
      (!to || (!!date && date <= to)) &&
      (creditNotes || warrantyFilter === "All" || warranty(record) === warrantyFilter)
    );
  });
  const amounts = rows.map((record) => amountInMinorUnits(creditAmount(record)));
  const total = amounts.every((amount) => amount !== null)
    ? amounts.reduce((sum, amount) => sum + (amount ?? 0n), 0n)
    : null;
  const money = (amount: number | bigint) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  const moneyInMinorUnits = (amount: bigint) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
      .formatToParts(amount / 100n)
      .map((part) =>
        part.type === "fraction" ? String(amount % 100n).padStart(2, "0") : part.value,
      )
      .join("");
  const clear = () => {
    setSearch("");
    setYear("");
    setFrom("");
    setTo("");
    setWarrantyFilter("All");
  };

  return (
    <>
      <div className="quote-page-heading">
        <div>
          <h1>{creditNotes ? "Credit notes" : "Tax invoices"}</h1>
          <p>Demo records reset when the page is refreshed.</p>
        </div>
      </div>
      {creditNotes && (
        <div className="invoice-kpis">
          <div>
            <span>Total deduction</span>
            <strong>{total === null ? "Not available" : moneyInMinorUnits(total)}</strong>
            <small>Filtered demo records</small>
          </div>
          <div>
            <span>Count</span>
            <strong>{rows.length}</strong>
            <small>Credit notes in filter</small>
          </div>
        </div>
      )}
      <section className="panel invoice-records-panel">
        <div className="invoice-list-header">
          <h2>
            {creditNotes ? "Credit notes" : "All tax invoices"} <span>({rows.length})</span>
          </h2>
          <div className="invoice-list-actions">
            {!creditNotes && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Export ${rows.length} filtered invoice records as CSV?`))
                      onExport(rows);
                  }}
                >
                  Export CSV
                </button>
                <button type="button" disabled title="PDF downloads are not connected">
                  Download PDF
                </button>
                <button type="button" disabled title="Bulk invoicing is not connected">
                  Bulk tax invoices
                </button>
                <button type="button" disabled title="Debtor balances are not connected">
                  Debtors
                </button>
              </>
            )}
            <button type="button" className="primary-button" onClick={() => onCreate(kind)}>
              {creditNotes ? "Add credit note draft" : "New tax invoice"}
            </button>
            <button type="button" onClick={clear}>
              Clear
            </button>
          </div>
        </div>
        <div className="invoice-list-filters">
          <label className="field">
            <span>Search</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={
                creditNotes ? "Credit note, invoice or customer" : "Invoice number or customer"
              }
            />
          </label>
          {!creditNotes && (
            <label className="field">
              <span>Warranty status</span>
              <select
                value={warrantyFilter}
                onChange={(event) => setWarrantyFilter(event.target.value)}
              >
                <option>All</option>
                <option>Active</option>
                <option>Expired</option>
                <option>Not available</option>
              </select>
            </label>
          )}
          <label className="field">
            <span>Financial year</span>
            <select
              value={year}
              onChange={(event) => {
                const value = event.target.value;
                setYear(value);
                setFrom(value ? `${value}-04-01` : "");
                setTo(value ? `${Number(value) + 1}-03-31` : "");
              }}
            >
              <option value="">All years</option>
              {Array.from({ length: 8 }, (_, index) => currentYear + 1 - index).map((value) => (
                <option key={value} value={value}>
                  {value}-{value + 1}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{creditNotes ? "CN date from" : "Date from"}</span>
            <input
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setYear("");
              }}
            />
          </label>
          <label className="field">
            <span>{creditNotes ? "CN date to" : "Date to"}</span>
            <input
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setYear("");
              }}
            />
          </label>
        </div>
        {!creditNotes && (
          <p className="invoice-list-note">
            PDF downloads, bulk invoices and debtor balances are not connected. CSV export contains
            the filtered demo records.
          </p>
        )}
        {creditNotes && (
          <p className="invoice-list-note">
            Dates reflect when demo records were created. Existing records without a date are
            excluded when filtering by date.
          </p>
        )}
        {from && to && from > to && (
          <p role="alert" className="invoice-list-note">
            The start date must be before the end date.
          </p>
        )}
        <div className="invoice-table-wrap">
          <table className="invoice-table">
            <thead>
              <tr>
                <th>{creditNotes ? "Credit note no." : "Invoice no."}</th>
                <th>{creditNotes ? "Created date" : "Invoice date"}</th>
                <th>Customer / record</th>
                <th>{creditNotes ? "Details" : "Reference"}</th>
                <th>Status</th>
                {!creditNotes && <th>Warranty</th>}
                <th>{creditNotes ? "Deduction" : "Amount"}</th>
                <th>Owner</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((record) => (
                <tr key={record.id}>
                  <td>
                    {creditNotes
                      ? record.id
                      : field(record, "Invoice header", "Invoice number") || record.id}
                  </td>
                  <td>{dateFor(record) || "Not available"}</td>
                  <td>{record.name}</td>
                  <td>{record.detail || "Not available"}</td>
                  <td>{record.status}</td>
                  {!creditNotes && <td>{warranty(record)}</td>}
                  <td>
                    {creditNotes
                      ? `${field(record, "Credit note details", "Currency") || currency} ${creditAmount(record)}`
                      : record.invoiceDetails
                        ? `${field(record, "Document type & currency", "Currency") || currency} ${field(record, "Amount summary", "Grand total") || "Not entered"}`
                        : money(record.amount)}
                  </td>
                  <td>{record.owner}</td>
                  <td>
                    <button
                      type="button"
                      className="invoice-row-action"
                      onClick={() => onOpen(record)}
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && (
            <p className="intro-empty">No {creditNotes ? "credit notes" : "tax invoices"} found.</p>
          )}
        </div>
      </section>
    </>
  );
}
