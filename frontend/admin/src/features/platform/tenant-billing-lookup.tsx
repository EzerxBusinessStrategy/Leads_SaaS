"use client";

import { useMemo, useState } from "react";
import { CompanyBillingHistory } from "./company-billing";
import {
  filterTenantLookupOptions,
  type TenantBillingLookupOption,
} from "./tenant-lookup";

export type { TenantBillingLookupOption } from "./tenant-lookup";

export function TenantBillingLookup({
  tenants,
  selectedId,
  onSelect,
  section,
}: {
  tenants: TenantBillingLookupOption[];
  selectedId: string;
  onSelect: (tenantId: string) => void;
  section: "billing" | "payments";
}) {
  const [query, setQuery] = useState("");
  const selected = tenants.find((tenant) => tenant.id === selectedId) ?? null;
  const filteredTenants = useMemo(() => filterTenantLookupOptions(tenants, query), [query, tenants]);
  const title = section === "billing" ? "Tenant billing details" : "Tenant payment details";
  const emptyPrompt =
    section === "billing"
      ? "Choose a tenant to review its invoices, dates, and subscription details."
      : "Choose a tenant to review its payments, dates, and subscription details.";

  return (
    <section
      className="panel tenant-module-access tenant-plan-panel"
      aria-labelledby="tenant-billing-lookup-title"
    >
      <div className="tenant-module-access-heading">
        <div>
          <h2 id="tenant-billing-lookup-title">{title}</h2>
          <p>Search and select a tenant to inspect only that company's stored billing and payment records.</p>
        </div>
        {(selected || query.trim()) && (
          <button
            className="secondary-button compact-button"
            type="button"
            onClick={() => {
              onSelect("");
              setQuery("");
            }}
          >
            Clear
          </button>
        )}
      </div>

      <div className="tenant-plan-toolbar tenant-billing-lookup-toolbar">
        <label className="tenant-plan-field" htmlFor="tenant-billing-lookup-search">
          Search tenants
          <input
            id="tenant-billing-lookup-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Company, tenant ID, subscription or workspace"
            autoComplete="off"
          />
        </label>
        <label className="tenant-plan-field" htmlFor="tenant-billing-lookup-select">
          Tenant
          <select
            id="tenant-billing-lookup-select"
            value={selectedId}
            onChange={(event) => onSelect(event.target.value)}
          >
            <option value="">Select a tenant</option>
            {tenants.map((tenant) => (
              <option key={tenant.id} value={tenant.id}>
                {tenant.name} · {tenant.tenantCode}
              </option>
            ))}
          </select>
        </label>
      </div>

      {selected ? (
        <div className="tenant-plan-summary" aria-live="polite">
          <div>
            <span className="tenant-plan-label">Company</span>
            <strong>{selected.name}</strong>
            {selected.slug ? <span className="tenant-plan-subtle">{selected.slug}</span> : null}
          </div>
          <div>
            <span className="tenant-plan-label">Tenant ID</span>
            <strong>{selected.tenantCode}</strong>
          </div>
          <div>
            <span className="tenant-plan-label">Subscription</span>
            <strong>{selected.subscriptionCode}</strong>
          </div>
          <div>
            <span className="tenant-plan-label">Plan</span>
            <strong>{selected.plan || "—"}</strong>
          </div>
        </div>
      ) : (
        <p className="tenant-module-empty">{emptyPrompt}</p>
      )}

      <div className="tenant-plan-company-list" aria-label="Tenants">
        <div className="tenant-plan-company-list-heading">
          <strong>
            {filteredTenants.length} tenant{filteredTenants.length === 1 ? "" : "s"}
          </strong>
          <span className="tenant-plan-subtle">Click a row to inspect that tenant only</span>
        </div>
        {filteredTenants.length ? (
          <ul>
            {filteredTenants.map((tenant) => {
              const selectedRow = tenant.id === selectedId;
              return (
                <li key={tenant.id} className={selectedRow ? "is-selected" : undefined}>
                  <button
                    type="button"
                    className="tenant-plan-row"
                    aria-pressed={selectedRow}
                    onClick={() => onSelect(tenant.id)}
                  >
                    <span className="tenant-plan-row-copy">
                      <strong>{tenant.name}</strong>
                      <small>
                        Tenant ID {tenant.tenantCode} · {tenant.subscriptionCode}
                        {tenant.slug ? ` · ${tenant.slug}` : ""}
                      </small>
                    </span>
                    <span className="tenant-plan-badge">{tenant.plan || "No plan"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="tenant-module-empty">
            {tenants.length
              ? "No tenants match the current search."
              : "Create a company to review tenant billing details."}
          </p>
        )}
      </div>

      {selected ? <CompanyBillingHistory tenantId={selected.id} /> : null}
    </section>
  );
}
