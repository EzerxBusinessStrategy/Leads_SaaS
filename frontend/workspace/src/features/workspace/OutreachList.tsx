"use client";

import { useEffect, useState } from "react";
import { Button } from "@crms/ui";
import { fetchOutreach, outreachStatuses } from "../sales-outreach/outreach-api";
import { formatPrice, outreachToRecord } from "../sales-outreach/outreach-records";
import type { DemoRecord } from "./mock-data";

const pageSize = 25;

type OutreachListState = {
  state: "loading" | "ready" | "error";
  rows: DemoRecord[];
  total: number;
  message: string;
};

function outreachTone(status: string) {
  if (status === "Sent") return "positive";
  if (status === "Email draft opened") return "attention";
  return "muted";
}

/** The saved outreach records, read from the database with search, status and date filters. */
export function OutreachList({
  currency,
  reloadKey,
  onOpen,
  onEdit,
}: {
  currency: string;
  reloadKey: number;
  onOpen: (record: DemoRecord) => void;
  onEdit: (record: DemoRecord) => void;
}) {
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<OutreachListState>({ state: "loading", rows: [], total: 0, message: "" });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTerm(search.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: String(pageSize), offset: String(page * pageSize) });
    if (term) params.set("search", term);
    if (status) params.set("status", status);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    setResult((current) => ({ ...current, state: "loading" }));
    fetchOutreach(params.toString(), controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        const now = Date.now();
        setResult({
          state: "ready",
          rows: data.items.map((outreach) => outreachToRecord(outreach, now)),
          total: data.total,
          message: "",
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setResult((current) => ({
          ...current,
          state: "error",
          message: error instanceof Error ? error.message : "Sales outreach is unavailable.",
        }));
      });
    return () => controller.abort();
  }, [term, status, from, to, page, reloadKey, retry]);

  const filtersActive = Boolean(term || status || from || to);
  const first = result.total === 0 ? 0 : page * pageSize + 1;
  const last = Math.min(result.total, page * pageSize + result.rows.length);
  const changeFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(0);
  };

  return (
    <section className="panel introductions-panel sales-outreach-list">
      <div className="panel-heading">
        <h2>
          Sales outreach records <span>({result.total})</span>
        </h2>
      </div>
      <div className="intro-filters">
        <label className="field">
          <span>Search</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Outreach no., customer, organization, email, subject"
          />
        </label>
        <label className="field">
          <span>Status</span>
          <select value={status} onChange={(event) => changeFilter(setStatus)(event.target.value)}>
            <option value="">All statuses</option>
            {outreachStatuses.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Date from</span>
          <input type="date" value={from} onChange={(event) => changeFilter(setFrom)(event.target.value)} />
        </label>
        <label className="field">
          <span>Date to</span>
          <input type="date" value={to} onChange={(event) => changeFilter(setTo)(event.target.value)} />
        </label>
        <Button
          onClick={() => {
            setSearch("");
            setTerm("");
            setStatus("");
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
              {["Outreach no.", "Date", "Customer / contact", "Organization", "Email", "Subject", "Amount", "Status", "Action"].map(
                (label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {result.rows.map((record) => {
              const details = record.salesOutreach;
              return (
                <tr key={record.id}>
                  <td>{record.id}</td>
                  <td>{details?.date ? new Date(`${details.date}T12:00:00`).toLocaleDateString() : "—"}</td>
                  <td>{details?.recipientName || record.name}</td>
                  <td>{details?.organization || "—"}</td>
                  <td>{details?.email || "—"}</td>
                  <td>{details?.subject || "—"}</td>
                  <td>{details?.amount ? formatPrice(details.amount, details.currency || currency) : "—"}</td>
                  <td>
                    <span className={`status-chip ${outreachTone(record.status)}`}>{record.status}</span>
                  </td>
                  <td>
                    <button type="button" className="text-action" onClick={() => onOpen(record)}>
                      View
                    </button>
                    {record.status !== "Sent" && (
                      <>
                        {" · "}
                        <button type="button" className="text-action" onClick={() => onEdit(record)}>
                          Edit
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {result.state === "loading" && !result.rows.length && (
        <p className="intro-empty" role="status">
          Loading sales outreach…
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
            ? "No sales outreach records match these filters."
            : "No sales outreach yet. Use New outreach to create one."}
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
  );
}