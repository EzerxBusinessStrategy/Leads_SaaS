"use client";

import { useEffect, useState } from "react";
import { Button } from "@crms/ui";
import { TenantApiError } from "../workspace/tenant-api";
import { loadWorkspaceApiLogs, type ApiLogPage } from "./admin-records";
import { LogsSections } from "./LogsSections";

const emptyPage: ApiLogPage = {
  events: [],
  total: 0,
  limit: 25,
  offset: 0,
  actors: [],
  methods: [],
};

function statusLabel(statusCode: number) {
  return statusCode >= 400 ? `${statusCode} Error` : `${statusCode} OK`;
}

export function ApiLogs() {
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [actor, setActor] = useState("");
  const [method, setMethod] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [pageSize, setPageSize] = useState(25);
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<ApiLogPage>(emptyPage);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");
  const filtersActive = Boolean(appliedSearch || actor || method || status || from || to);

  useEffect(() => {
    const next = search.trim();
    if (next === appliedSearch) return;
    const timer = window.setTimeout(() => {
      setAppliedSearch(next);
      setOffset(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [appliedSearch, search]);

  useEffect(() => {
    let cancelled = false;
    const load = (silent: boolean) => {
      if (!silent) setLoading(true);
      void loadWorkspaceApiLogs({
        ...(appliedSearch ? { q: appliedSearch } : {}),
        ...(actor ? { actor } : {}),
        ...(method ? { method } : {}),
        ...(status ? { status } : {}),
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        limit: pageSize,
        offset,
      })
        .then((result) => {
          if (cancelled) return;
          setPage(result);
          setError("");
          setUpdatedAt(new Date().toLocaleTimeString());
        })
        .catch((cause: unknown) => {
          if (cancelled) return;
          if (!silent) setPage(emptyPage);
          setError(cause instanceof TenantApiError ? cause.message : "API logs are unavailable.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    };
    load(false);
    const timer = window.setInterval(() => load(true), 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [actor, appliedSearch, from, method, offset, pageSize, status, to]);

  const resetFilters = () => {
    setSearch("");
    setAppliedSearch("");
    setActor("");
    setMethod("");
    setStatus("");
    setFrom("");
    setTo("");
    setOffset(0);
  };

  const first = page.total === 0 ? 0 : page.offset + 1;
  const last = Math.min(page.total, page.offset + page.events.length);
  const pageNumber = Math.floor(page.offset / pageSize) + 1;
  const pageCount = Math.max(1, Math.ceil(page.total / pageSize));

  return (
    <>
      <LogsSections current="api" />
      <div className="api-log-live">
        <strong>Live</strong>
        <span>{updatedAt ? `Updated ${updatedAt}` : "Waiting for API requests"}</span>
      </div>
      <div className="activity-log-filters">
        <label className="filter-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={search}
            maxLength={80}
            placeholder="Search user, path, method, or status"
            aria-label="Search API logs"
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="status-filter">
          <span className="sr-only">User</span>
          <select
            aria-label="Filter API logs by user"
            value={actor}
            onChange={(event) => {
              setActor(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">All users</option>
            {page.actors.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="status-filter">
          <span className="sr-only">Method</span>
          <select
            aria-label="Filter API logs by method"
            value={method}
            onChange={(event) => {
              setMethod(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">All methods</option>
            {(page.methods.length ? page.methods : ["GET", "POST", "PATCH", "PUT", "DELETE"]).map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="status-filter">
          <span className="sr-only">Status</span>
          <select
            aria-label="Filter API logs by status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">All statuses</option>
            <option value="success">Success</option>
            <option value="error">Errors</option>
            <option value="4xx">4xx errors</option>
            <option value="5xx">5xx errors</option>
          </select>
        </label>
        <label className="activity-log-date">
          <span>From</span>
          <input
            type="date"
            value={from}
            max={to || undefined}
            aria-label="Filter API logs from date"
            onChange={(event) => {
              setFrom(event.target.value);
              setOffset(0);
            }}
          />
        </label>
        <label className="activity-log-date">
          <span>To</span>
          <input
            type="date"
            value={to}
            min={from || undefined}
            aria-label="Filter API logs to date"
            onChange={(event) => {
              setTo(event.target.value);
              setOffset(0);
            }}
          />
        </label>
        <label className="status-filter">
          <span className="sr-only">Rows per page</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(event) => {
              setPageSize(Number(event.target.value));
              setOffset(0);
            }}
          >
            <option value={10}>10 per page</option>
            <option value={25}>25 per page</option>
            <option value={50}>50 per page</option>
          </select>
        </label>
        <Button type="button" className="activity-log-clear" onClick={resetFilters} disabled={!filtersActive && !search}>
          Clear filters
        </Button>
      </div>
      {error ? (
        <p className="login-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="activity-log-scroll">
        <table className="activity-log-table">
          <caption>
            {loading ? "Loading API requests" : `${page.total} matching ${page.total === 1 ? "request" : "requests"}`}
          </caption>
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">User</th>
              <th scope="col">Method</th>
              <th scope="col">Path</th>
              <th scope="col">Status</th>
              <th scope="col">Duration</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6}>Loading API requests…</td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={6}>API requests could not be loaded.</td>
              </tr>
            ) : page.events.length ? (
              page.events.map((item) => (
                <tr key={item.id} className={item.statusCode >= 400 ? "api-log-error" : undefined}>
                  <td>{new Date(item.occurredAt).toLocaleString()}</td>
                  <td>{item.actor}</td>
                  <td>{item.method}</td>
                  <td>{item.path}</td>
                  <td>{statusLabel(item.statusCode)}</td>
                  <td>{item.durationMs} ms</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6}>
                  {filtersActive
                    ? "No API requests match these filters."
                    : "No API requests have been recorded yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="table-footer">
        <span>
          {page.total ? `Showing ${first}–${last} of ${page.total}` : "Showing 0 requests"}
        </span>
        <div>
          <button type="button" disabled={offset === 0 || loading} onClick={() => setOffset(Math.max(0, offset - pageSize))}>
            Previous
          </button>
          <span>
            {pageNumber} / {pageCount}
          </span>
          <button
            type="button"
            disabled={loading || offset + pageSize >= page.total}
            onClick={() => setOffset(offset + pageSize)}
          >
            Next
          </button>
        </div>
      </div>
    </>
  );
}
