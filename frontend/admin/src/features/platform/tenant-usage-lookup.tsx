"use client";

import { useMemo, useState } from "react";
import { CompanyUsagePanel } from "./company-usage";
import {
  filterTenantLookupOptions,
  type TenantBillingLookupOption,
} from "./tenant-lookup";

export function TenantUsageLookup({
  tenants,
  selectedId,
  onSelect,
}: {
  tenants: TenantBillingLookupOption[];
  selectedId: string;
  onSelect: (tenantId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const selected = tenants.find((tenant) => tenant.id === selectedId) ?? null;
  const filteredTenants = useMemo(() => filterTenantLookupOptions(tenants, query), [query, tenants]);
  const selectOptions =
    selected && !filteredTenants.some((tenant) => tenant.id === selected.id)
      ? [selected, ...filteredTenants]
      : filteredTenants;

  return (
    <section
      className="panel tenant-module-access tenant-plan-panel"
      aria-labelledby="tenant-usage-lookup-title"
    >
      <div className="tenant-module-access-heading">
        <div>
          <h2 id="tenant-usage-lookup-title">Tenant usage details</h2>
          <p>
            Select a tenant to show only that company. Leave the tenant unselected to review every
            company in the paginated usage table.
          </p>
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
        <label className="tenant-plan-field" htmlFor="tenant-usage-lookup-search">
          Search tenants
          <input
            id="tenant-usage-lookup-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Company, tenant ID, subscription or workspace"
            autoComplete="off"
          />
        </label>
        <label className="tenant-plan-field" htmlFor="tenant-usage-lookup-select">
          Tenant
          <select
            id="tenant-usage-lookup-select"
            value={selectedId}
            onChange={(event) => onSelect(event.target.value)}
          >
            <option value="">All tenants</option>
            {selectOptions.map((tenant) => (
              <option key={tenant.id} value={tenant.id}>
                {tenant.name} · {tenant.tenantCode}
              </option>
            ))}
          </select>
        </label>
      </div>

      {selected ? (
        <>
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
          <CompanyUsagePanel tenantId={selected.id} />
        </>
      ) : (
        <p className="tenant-module-empty">
          {tenants.length
            ? "All tenant usage records are shown in the table below, with pagination."
            : "Create a company to review tenant usage details."}
        </p>
      )}
    </section>
  );
}
