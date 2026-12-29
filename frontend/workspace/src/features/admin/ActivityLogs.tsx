"use client";

import { useEffect, useState } from "react";
import { Button } from "@crms/ui";
import { TenantApiError } from "../workspace/tenant-api";
import {
  activityModules,
  loadWorkspaceLogs,
  type ActivityLogPage,
} from "./admin-records";
import { LogsSections } from "./LogsSections";

const emptyPage: ActivityLogPage = {
  events: [],
  total: 0,
  limit: 25,
  offset: 0,
  actors: [],
  actions: [],
};

export function ActivityLogs() {
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [actor, setActor] = useState("");
  const [moduleName, setModuleName] = useState("");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [pageSize, setPageSize] = useState(25);
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<ActivityLogPage>(emptyPage);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const filtersActive = Boolean(appliedSearch || actor || moduleName || action || from || to);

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
    setLoading(true);
    void loadWorkspaceLogs({
      ...(appliedSearch ? { q: appliedSearch } : {}),
      ...(actor ? { actor } : {}),
      ...(moduleName ? { module: moduleName } : {}),
      ...(action ? { action } : {}),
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
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setPage(emptyPage);
        setError(cause instanceof TenantApiError ? cause.message : "Workspace activity is unavailable.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [action, actor, appliedSearch, from, moduleName, offset, pageSize, to]);

  const resetFilters = () => {
    setSearch("");
    setAppliedSearch("");
    setActor("");
    setModuleName("");
    setAction("");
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
      <LogsSections current="audit" />
      <div className="activity-log-filters">
        <label className="filter-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={search}
            maxLength={80}
            placeholder="Search user, activity, or details"
            aria-label="Search activity logs"
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="status-filter">
          <span className="sr-only">User</span>
          <select
            aria-label="Filter logs by user"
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
          <span className="sr-only">Module</span>
          <select
            aria-label="Filter logs by module"
            value={moduleName}
            onChange={(event) => {
              setModuleName(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">All modules</option>
            {activityModules.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="status-filter">
          <span className="sr-only">Activity</span>
          <select
            aria-label="Filter logs by activity"
            value={action}
            onChange={(event) => {
              setAction(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">All activities</option>
            {page.actions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="activity-log-date">
          <span>From</span>
          <input
            type="date"
            value={from}
            max={to || undefined}
            aria-label="Filter logs from date"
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
            aria-label="Filter logs to date"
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
            {loading ? "Loading workspace activity" : `${page.total} matching ${page.total === 1 ? "event" : "events"}`}
          </caption>
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">User</th>
              <th scope="col">Module</th>
              <th scope="col">Activity</th>
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5}>Loading activity…</td>
              </tr>
            ) : page.events.length ? (
              page.events.map((item) => (
                <tr key={item.id}>
                  <td>{new Date(item.occurredAt).toLocaleString()}</td>
                  <td>{item.actor}</td>
                  <td>{item.module}</td>
                  <td>{item.action}</td>
                  <td>{item.detail}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5}>
                  {filtersActive
                    ? "No activity matches these filters."
                    : "No workspace activity has been recorded yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="table-footer">
        <span>
          {page.total ? `Showing ${first}–${last} of ${page.total}` : "Showing 0 events"}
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
