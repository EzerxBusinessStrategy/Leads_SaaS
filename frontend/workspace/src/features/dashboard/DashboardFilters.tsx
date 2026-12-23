"use client";

import { useId, useState } from "react";
import {
  advancedFilterCount,
  dashboardDatePresets,
  emptyDashboardFilters,
  hasActiveDashboardFilters,
  type DashboardFilterState,
} from "./dashboard-filters";

type FilterOptions = {
  owners: Array<{ ref: string; name: string }>;
  statuses: string[];
  sources: string[];
};

type DashboardFiltersProps = {
  state: DashboardFilterState;
  onChange: (changes: Partial<DashboardFilterState>) => void;
  options: FilterOptions;
  matching: number | null;
  total: number | null;
  currencyCode: string;
  loading: boolean;
  validationMessage: string | null;
};

function SlidersIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M4 7h10m4 0h2M4 17h2m4 0h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </svg>
  );
}

export function DashboardFilters({
  state,
  onChange,
  options,
  matching,
  total,
  currencyCode,
  loading,
  validationMessage,
}: DashboardFiltersProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const idPrefix = useId();
  const advancedCount = advancedFilterCount(state);
  const active = hasActiveDashboardFilters(state);
  const ownerName = options.owners.find((owner) => owner.ref === state.owner)?.name ?? state.owner;
  const valueChip =
    state.minAmount && state.maxAmount
      ? `${state.minAmount} – ${state.maxAmount}`
      : state.minAmount
        ? `From ${state.minAmount}`
        : state.maxAmount
          ? `Up to ${state.maxAmount}`
          : "";
  const chips: Array<{ key: string; label: string; clear: Partial<DashboardFilterState> }> = [
    ...(state.owner ? [{ key: "owner", label: `Owner: ${ownerName}`, clear: { owner: "" } }] : []),
    ...(state.status ? [{ key: "status", label: `Stage: ${state.status}`, clear: { status: "" } }] : []),
    ...(state.source ? [{ key: "source", label: `Source: ${state.source}`, clear: { source: "" } }] : []),
    ...(valueChip
      ? [{ key: "value", label: `Value: ${valueChip}`, clear: { minAmount: "", maxAmount: "" } }]
      : []),
  ];
  const advancedId = `${idPrefix}-advanced`;

  return (
    <section className="panel dashboard-filters" aria-label="Dashboard filters" aria-busy={loading}>
      <div className="dashboard-filters-header">
        <div className="dashboard-filter-heading">
          <span className="dashboard-filter-icon">
            <SlidersIcon />
          </span>
          <div>
            <h2 className="dashboard-filter-title">Filters</h2>
            <p className="dashboard-filter-summary" aria-live="polite">
              {matching === null || total === null
                ? "Loading leads…"
                : `Showing ${matching} of ${total} ${total === 1 ? "lead" : "leads"}`}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="dashboard-filter-clear"
          disabled={!active}
          onClick={() => onChange({ ...emptyDashboardFilters })}
        >
          Reset filters
        </button>
      </div>

      <div className="dashboard-filter-row">
        <div className="dashboard-filter-group">
          <span className="dashboard-filter-label" id={`${idPrefix}-date`}>
            Created date
          </span>
          <div className="dashboard-segmented" role="group" aria-labelledby={`${idPrefix}-date`}>
            {dashboardDatePresets.map((preset) => (
              <button
                type="button"
                key={preset.value}
                aria-pressed={state.datePreset === preset.value}
                onClick={() => onChange({ datePreset: preset.value })}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        {state.datePreset === "custom" && (
          <div className="dashboard-filter-range">
            <label className="dashboard-filter-field" htmlFor={`${idPrefix}-from`}>
              <span>From</span>
              <input
                id={`${idPrefix}-from`}
                type="date"
                value={state.customFrom}
                max={state.customTo || undefined}
                onChange={(event) => onChange({ customFrom: event.target.value })}
              />
            </label>
            <label className="dashboard-filter-field" htmlFor={`${idPrefix}-to`}>
              <span>To</span>
              <input
                id={`${idPrefix}-to`}
                type="date"
                value={state.customTo}
                min={state.customFrom || undefined}
                onChange={(event) => onChange({ customTo: event.target.value })}
              />
            </label>
          </div>
        )}
        <button
          type="button"
          className="dashboard-filter-toggle"
          aria-expanded={advancedOpen}
          aria-controls={advancedId}
          onClick={() => setAdvancedOpen((open) => !open)}
        >
          <SlidersIcon />
          {advancedOpen ? "Hide more filters" : "More filters"}
          {advancedCount > 0 && (
            <span className="dashboard-filter-count" aria-label={`${advancedCount} active filters`}>
              {advancedCount}
            </span>
          )}
        </button>
      </div>

      <div className="dashboard-advanced-grid" id={advancedId} hidden={!advancedOpen}>
        <label className="dashboard-filter-field" htmlFor={`${idPrefix}-owner`}>
          <span>Owner</span>
          <select
            id={`${idPrefix}-owner`}
            value={state.owner}
            onChange={(event) => onChange({ owner: event.target.value })}
          >
            <option value="">All owners</option>
            {options.owners.map((owner) => (
              <option key={owner.ref} value={owner.ref}>
                {owner.name}
              </option>
            ))}
          </select>
        </label>
        <label className="dashboard-filter-field" htmlFor={`${idPrefix}-status`}>
          <span>Stage / status</span>
          <select
            id={`${idPrefix}-status`}
            value={state.status}
            onChange={(event) => onChange({ status: event.target.value })}
          >
            <option value="">All stages</option>
            {options.statuses.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
        <label className="dashboard-filter-field" htmlFor={`${idPrefix}-source`}>
          <span>Lead source</span>
          <select
            id={`${idPrefix}-source`}
            value={state.source}
            onChange={(event) => onChange({ source: event.target.value })}
          >
            <option value="">All sources</option>
            {options.sources.map((source) => (
              <option key={source} value={source}>
                {source}
              </option>
            ))}
          </select>
        </label>
        <label className="dashboard-filter-field" htmlFor={`${idPrefix}-min`}>
          <span>Minimum value</span>
          <span className="dashboard-filter-affix">
            <i aria-hidden="true">{currencyCode}</i>
            <input
              id={`${idPrefix}-min`}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              placeholder="0"
              value={state.minAmount}
              onChange={(event) => onChange({ minAmount: event.target.value })}
            />
          </span>
        </label>
        <label className="dashboard-filter-field" htmlFor={`${idPrefix}-max`}>
          <span>Maximum value</span>
          <span className="dashboard-filter-affix">
            <i aria-hidden="true">{currencyCode}</i>
            <input
              id={`${idPrefix}-max`}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              placeholder="No limit"
              value={state.maxAmount}
              onChange={(event) => onChange({ maxAmount: event.target.value })}
            />
          </span>
        </label>
      </div>

      {validationMessage && (
        <p className="dashboard-filter-error" role="alert">
          {validationMessage}
        </p>
      )}

      {chips.length > 0 && (
        <ul className="dashboard-filter-chips" aria-label="Active filters">
          {chips.map((chip) => (
            <li key={chip.key}>
              <span>{chip.label}</span>
              <button type="button" aria-label={`Remove filter ${chip.label}`} onClick={() => onChange(chip.clear)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
