"use client";

import { useEffect, useState } from "react";
import { Button } from "@crms/ui";
import { demoCurrencyOptions } from "./demo-tenant-config";
import { fetchProformas } from "../proforma-invoices/proforma-api";
import { proformaToRecord } from "../proforma-invoices/proforma-records";
import type { DemoRecord } from "./mock-data";

const pageSize = 25;
const proformaStatusOptions = ["Draft", "Issued", "Cancelled"];

type ProformaListState = {
  state: "loading" | "ready" | "error";
  rows: DemoRecord[];
  total: number;
  message: string;
};

function proformaTone(status: string) {
  if (status === "Issued") return "positive";
  if (status === "Draft" || status === "Cancelled") return "muted";
  return "neutral";
}

export function ProformaList({
  onCreate,
  onOpen,
  reloadKey,
}: {
  onCreate: () => void;
  onOpen: (record: DemoRecord) => void;
  /** Changes whenever a proforma invoice is created or updated elsewhere, so the list reads again. */
  reloadKey: number;
}) {
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [currency, setCurrency] = useState("");
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<ProformaListState>({ state: "loading", rows: [], total: 0, message: "" });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTerm(search.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      limit: String(pageSize),
      offset: String(page * pageSize),
      includeDetails: "true",
    });
    if (term) params.set("search", term);
    if (status) params.set("status", status);
    if (currency) params.set("currency", currency);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    setResult((current) => ({ ...current, state: "loading" }));
    fetchProformas(params.toString(), controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        const now = Date.now();
        setResult({
          state: "ready",
          rows: data.items.map((proforma) => proformaToRecord(proforma, now)),
          total: data.total,
          message: "",
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setResult((current) => ({
          ...current,
          state: "error",
          message: error instanceof Error ? error.message : "Proforma invoices are unavailable.",
        }));
      });
    return () => controller.abort();
  }, [term, status, currency, from, to, page, reloadKey, retry]);

  const filtersActive = Boolean(term || status || currency || from || to);
  const first = result.total === 0 ? 0 : page * pageSize + 1;
  const last = Math.min(result.total, page * pageSize + result.rows.length);
  const changeFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(0);
  };
  return (
    <>
      <div className="quote-page-heading">
        <div>
          <h1>Proforma invoices</h1>
          <p>Create a proforma invoice from a lead and its quotation.</p>
        </div>
        <Button className="primary-button" data-tour="proforma-create" onClick={onCreate}>
          + New proforma invoice
        </Button>
      </div>
      <section className="panel introductions-panel">
        <div className="intro-filters">
          <label className="field">
            <span>Search</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Number, customer, email, owner, lead, quotation"
            />
          </label>
          <label className="field">
            <span>Status</span>
            <select value={status} onChange={(e) => changeFilter(setStatus)(e.target.value)}>
              <option value="">All statuses</option>
              {proformaStatusOptions.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Currency</span>
            <select value={currency} onChange={(e) => changeFilter(setCurrency)(e.target.value)}>
              <option value="">All currencies</option>
              {demoCurrencyOptions.map((v) => (
                <option key={v.code} value={v.code}>
                  {v.code}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>From date</span>
            <input type="date" value={from} onChange={(e) => changeFilter(setFrom)(e.target.value)} />
          </label>
          <label className="field">
            <span>To date</span>
            <input type="date" value={to} onChange={(e) => changeFilter(setTo)(e.target.value)} />
          </label>
          <Button
            onClick={() => {
              setSearch("");
              setTerm("");
              setStatus("");
              setCurrency("");
              setFrom("");
              setTo("");
              setPage(0);
            }}
          >
            Clear
          </Button>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Proforma no.",
                  "Date",
                  "Customer",
                  "Email",
                  "Quotation",
                  "Lead ID",
                  "Currency",
                  "Total",
                  "Status",
                  "Actions",
                ].map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.id}</td>
                  <td>{row.quotation?.date || "Not available"}</td>
                  <td>{row.name}</td>
                  <td>{row.quotation?.email || "Not available"}</td>
                  <td>{row.quotationId || "Not linked"}</td>
                  <td>{row.leadId || "Not linked"}</td>
                  <td>{row.quotation?.currency || "Not available"}</td>
                  <td>{row.quotation?.total || "Not entered"}</td>
                  <td>
                    <span className={`status-chip ${proformaTone(row.status)}`}>{row.status}</span>
                  </td>
                  <td>
                    <button type="button" className="text-action" onClick={() => onOpen(row)}>
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {result.state === "loading" && !result.rows.length && (
          <p className="intro-empty" role="status">
            Loading proforma invoices…
          </p>
        )}
        {result.state === "error" && (
          <p className="intro-empty" role="alert">
            {result.message}{" "}
            <button type="button" className="text-action" onClick={() => setRetry((value) => value + 1)}>
              Try again
            </button>
          </p>
        )}
        {result.state === "ready" && !result.rows.length && (
          <p className="intro-empty">
            {filtersActive
              ? "No proforma invoices match these filters."
              : "No proforma invoices yet. Use New proforma invoice to create one."}
          </p>
        )}
        {result.total > 0 && (
          <div className="intro-pagination">
            <span>
              Showing {first}–{last} of {result.total}
            </span>
            <div>
              <Button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((value) => Math.max(0, value - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                disabled={last >= result.total}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}