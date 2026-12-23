"use client";

import { useId } from "react";
import { leadDatePresets, leadPageSizes, type LeadDatePreset } from "./lead-views";

export type LeadsToolbarProps = {
  search: string;
  onSearch: (value: string) => void;
  status: string;
  statusOptions: string[];
  onStatus: (value: string) => void;
  origin: string;
  originOptions: string[];
  onOrigin: (value: string) => void;
  datePreset: LeadDatePreset;
  onDatePreset: (value: LeadDatePreset) => void;
  owner: string;
  ownerOptions: string[];
  onOwner: (value: string) => void;
  pageSize: string;
  onPageSize: (value: string) => void;
  resultCount: number;
  onExport: () => void;
  onAdd: () => void;
  onReset: () => void;
  exportDisabled: boolean;
};

const allStatuses = "All statuses";
const allOrigins = "All origins";
const allUsers = "All users";

function SearchIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function LeadsToolbar(props: LeadsToolbarProps) {
  const id = useId();
  const chips: Array<{ key: string; label: string; clear: () => void }> = [
    ...(props.status !== allStatuses
      ? [{ key: "status", label: `Status: ${props.status}`, clear: () => props.onStatus(allStatuses) }]
      : []),
    ...(props.origin !== allOrigins
      ? [{ key: "origin", label: `Origin: ${props.origin}`, clear: () => props.onOrigin(allOrigins) }]
      : []),
    ...(props.owner !== allUsers
      ? [{ key: "owner", label: `Assigned to: ${props.owner}`, clear: () => props.onOwner(allUsers) }]
      : []),
    ...(props.datePreset !== "All time"
      ? [
          {
            key: "date",
            label: `Created: ${leadDatePresets.find((preset) => preset.value === props.datePreset)?.label ?? props.datePreset}`,
            clear: () => props.onDatePreset("All time"),
          },
        ]
      : []),
    ...(props.search.trim()
      ? [{ key: "search", label: `Search: “${props.search.trim()}”`, clear: () => props.onSearch("") }]
      : []),
  ];

  return (
    <div className="leads-toolbar">
      <div className="leads-toolbar-top">
        <label className="leads-search" data-tour="leads-search">
          <SearchIcon />
          <input
            type="search"
            placeholder="Search by name, email, phone or organization"
            aria-label="Search leads"
            value={props.search}
            onChange={(event) => props.onSearch(event.target.value)}
          />
        </label>
        <div className="leads-toolbar-actions">
          <button
            type="button"
            className="leads-action-secondary"
            data-tour="leads-export"
            disabled={props.exportDisabled}
            onClick={props.onExport}
          >
            <DownloadIcon />
            Export CSV
          </button>
          <button type="button" className="leads-action-primary" data-tour="leads-add" onClick={props.onAdd}>
            <PlusIcon />
            Add lead
          </button>
        </div>
      </div>

      <div className="leads-filter-row">
        <div className="leads-filter-field leads-filter-date" data-tour="leads-date">
          <span id={`${id}-date`}>Created</span>
          <div className="dashboard-segmented" role="group" aria-labelledby={`${id}-date`}>
            {leadDatePresets.map((preset) => (
              <button
                type="button"
                key={preset.value}
                aria-pressed={props.datePreset === preset.value}
                onClick={() => props.onDatePreset(preset.value)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        <label className="leads-filter-field" data-tour="leads-status">
          <span>Status</span>
          <select value={props.status} onChange={(event) => props.onStatus(event.target.value)}>
            <option value={allStatuses}>All statuses</option>
            {props.statusOptions.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
        <label className="leads-filter-field" data-tour="leads-origin">
          <span>Origin</span>
          <select value={props.origin} onChange={(event) => props.onOrigin(event.target.value)}>
            <option value={allOrigins}>All origins</option>
            {props.originOptions.map((origin) => (
              <option key={origin} value={origin}>
                {origin}
              </option>
            ))}
          </select>
        </label>
        <label className="leads-filter-field" data-tour="leads-owner">
          <span>Assigned to</span>
          <select value={props.owner} onChange={(event) => props.onOwner(event.target.value)}>
            <option value={allUsers}>All users</option>
            {props.ownerOptions.map((owner) => (
              <option key={owner} value={owner}>
                {owner}
              </option>
            ))}
          </select>
        </label>
        <label className="leads-filter-field leads-filter-size" data-tour="leads-page-size">
          <span>Rows</span>
          <select value={props.pageSize} onChange={(event) => props.onPageSize(event.target.value)}>
            {leadPageSizes.map((size) => (
              <option key={size} value={size}>
                {size === "All" ? "Show all" : `${size} per page`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="leads-toolbar-foot">
        <p aria-live="polite">
          {props.resultCount} {props.resultCount === 1 ? "lead matches" : "leads match"}
          {chips.length > 0 ? " your filters" : ""}
        </p>
        {chips.length > 0 && (
          <ul className="dashboard-filter-chips leads-chips" aria-label="Active filters">
            {chips.map((chip) => (
              <li key={chip.key}>
                <span>{chip.label}</span>
                <button type="button" aria-label={`Remove filter ${chip.label}`} onClick={chip.clear}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          className="dashboard-filter-clear"
          data-tour="leads-clear"
          disabled={chips.length === 0}
          onClick={props.onReset}
        >
          Clear all
        </button>
      </div>
    </div>
  );
}
