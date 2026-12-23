"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PlatformRow } from "./data";
import { formatPlanPrice, type PlatformPlan } from "./plan-directory";

type TenantOption = { id: string; name: string; slug: string; plan: string };

export function TenantPlanAssignments({
  tenants,
  plans,
}: {
  tenants: TenantOption[];
  plans: PlatformPlan[];
}) {
  const [tenantId, setTenantId] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [query, setQuery] = useState("");
  const selected = tenants.find((tenant) => tenant.id === tenantId) ?? null;
  const planMeta = plans.find((plan) => plan.name === selected?.plan) ?? null;
  const filteredTenants = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return tenants.filter((tenant) => {
      if (planFilter && tenant.plan !== planFilter) return false;
      if (!needle) return true;
      return (
        tenant.name.toLowerCase().includes(needle) ||
        tenant.slug.toLowerCase().includes(needle) ||
        tenant.plan.toLowerCase().includes(needle)
      );
    });
  }, [planFilter, query, tenants]);
  const hasFilters = Boolean(query.trim() || planFilter);

  return (
    <section className="panel tenant-module-access tenant-plan-panel" aria-labelledby="tenant-plan-assignments-title">
      <div className="tenant-module-access-heading">
        <div>
          <h2 id="tenant-plan-assignments-title">Tenant-wise plans</h2>
          <p>Select a company to review its assigned plan, or narrow the list by search and plan.</p>
        </div>
        {(selected || hasFilters) && (
          <button
            className="secondary-button compact-button"
            type="button"
            onClick={() => {
              setTenantId("");
              setPlanFilter("");
              setQuery("");
            }}
          >
            Clear
          </button>
        )}
      </div>

      <div className="tenant-plan-toolbar">
        <label className="tenant-plan-field" htmlFor="tenant-plan-search">
          Search companies
          <input
            id="tenant-plan-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Company name or workspace"
            autoComplete="off"
          />
        </label>
        <label className="tenant-plan-field" htmlFor="tenant-plan-tenant-select">
          Company
          <select
            id="tenant-plan-tenant-select"
            value={tenantId}
            onChange={(event) => setTenantId(event.target.value)}
          >
            <option value="">Select a company</option>
            {tenants.map((tenant) => (
              <option key={tenant.id} value={tenant.id}>
                {tenant.name} · {tenant.plan || "No plan"}
              </option>
            ))}
          </select>
        </label>
        <label className="tenant-plan-field" htmlFor="tenant-plan-plan-filter">
          Plan
          <select
            id="tenant-plan-plan-filter"
            value={planFilter}
            onChange={(event) => setPlanFilter(event.target.value)}
          >
            <option value="">All plans</option>
            {plans.map((plan) => (
              <option key={plan.name} value={plan.name}>
                {plan.name}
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
            <span className="tenant-plan-label">Assigned plan</span>
            <strong>{selected.plan || "—"}</strong>
          </div>
          <div>
            <span className="tenant-plan-label">Catalog price</span>
            <strong>
              {planMeta ? formatPlanPrice(planMeta.monthlyAmountMinor) : "Not in catalog"}
            </strong>
          </div>
          <div>
            <span className="tenant-plan-label">Catalog status</span>
            <strong>{planMeta ? (planMeta.active ? "Active" : "Retired") : "—"}</strong>
          </div>
        </div>
      ) : (
        <p className="tenant-module-empty">
          No company selected. Choose one from the list or the company dropdown.
        </p>
      )}

      <div className="tenant-plan-company-list" aria-label="Companies by plan">
        <div className="tenant-plan-company-list-heading">
          <strong>
            {filteredTenants.length} compan{filteredTenants.length === 1 ? "y" : "ies"}
            {planFilter ? ` on ${planFilter}` : ""}
          </strong>
          <span className="tenant-plan-subtle">Click a row to inspect that company</span>
        </div>
        {filteredTenants.length ? (
          <ul>
            {filteredTenants.map((tenant) => {
              const selectedRow = tenant.id === tenantId;
              return (
                <li key={tenant.id} className={selectedRow ? "is-selected" : undefined}>
                  <button
                    type="button"
                    className="tenant-plan-row"
                    aria-pressed={selectedRow}
                    onClick={() => setTenantId(tenant.id)}
                  >
                    <span className="tenant-plan-row-copy">
                      <strong>{tenant.name}</strong>
                      <small>{tenant.slug || "Workspace unavailable"}</small>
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
              ? "No companies match the current search or plan filter."
              : "Create a company to review tenant plan assignments."}
          </p>
        )}
      </div>
    </section>
  );
}

export function PlanEditorDialog({
  mode,
  initial,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  initial?: PlatformRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const dialogRef = usePlanDialogFocus<HTMLElement>();
  const [name, setName] = useState(initial?.plan ?? "");
  const [rupees, setRupees] = useState(() => amountMinorToRupees(initial?.amountMinor));
  const [status, setStatus] = useState<"active" | "retired">(
    (initial?.statusKey ?? "active") === "retired" ? "retired" : "active",
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const previewAmount = parseRupeesToMinor(rupees);
  const previewPrice =
    previewAmount === null ? "Enter a valid amount" : formatPlanPrice(previewAmount);

  const save = async () => {
    const trimmedName = name.trim();
    const amountMinor = parseRupeesToMinor(rupees);
    if (!trimmedName) {
      setError("Enter a plan name.");
      return;
    }
    if (amountMinor === null) {
      setError("Enter a valid monthly amount in INR. Use 0 for contract-based plans.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch(
        mode === "create"
          ? "/api/platform/plans"
          : `/api/platform/plans/${encodeURIComponent(initial?.plan ?? trimmedName)}`,
        {
          method: mode === "create" ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            mode === "create"
              ? {
                  name: trimmedName,
                  monthlyAmountMinor: amountMinor,
                  active: status === "active",
                }
              : {
                  monthlyAmountMinor: amountMinor,
                  active: status === "active",
                },
          ),
        },
      );
      const body: unknown = await response.json();
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok) {
        throw new Error(messageFromBody(body, "Unable to save the plan."));
      }
      onSaved();
      onClose();
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save the plan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="overlay dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="action-dialog setting-dialog plan-create-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-editor-title"
        aria-describedby="plan-editor-description"
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !saving) {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <div className="dialog-icon" aria-hidden="true">
          ◆
        </div>
        <button
          className="icon-button dialog-close"
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
          disabled={saving}
        >
          ×
        </button>
        <h2 id="plan-editor-title">{mode === "create" ? "Create plan" : "Edit plan"}</h2>
        <p id="plan-editor-description">
          {mode === "create"
            ? "Add a commercial plan to the live platform catalog. New companies can be assigned this plan when it is Active."
            : "Update the catalog price or availability. The plan name cannot change because companies reference it by name."}
        </p>
        <form
          className="setting-form-fields"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset className="tenant-create-section">
            <legend>Plan identity</legend>
            <label className="field-label" htmlFor="plan-editor-name">
              Plan name
              <input
                id="plan-editor-name"
                value={name}
                disabled={mode === "edit" || saving}
                onChange={(event) => {
                  setName(event.target.value);
                  setError("");
                }}
                maxLength={80}
                required
                autoComplete="off"
                placeholder="e.g. Growth"
                aria-describedby="plan-name-hint"
              />
            </label>
            <p className="tenant-slug-preview" id="plan-name-hint">
              {mode === "create"
                ? "Shown in Super Admin and when creating a company. Must be unique."
                : "Plan name is the catalog key and cannot be renamed."}
            </p>
          </fieldset>

          <fieldset className="tenant-create-section">
            <legend>Pricing</legend>
            <label className="field-label" htmlFor="plan-editor-amount">
              Monthly catalog amount (INR)
              <input
                id="plan-editor-amount"
                inputMode="decimal"
                value={rupees}
                disabled={saving}
                onChange={(event) => {
                  setRupees(event.target.value);
                  setError("");
                }}
                required
                placeholder="1499"
                aria-describedby="plan-amount-hint"
              />
            </label>
            <p className="tenant-slug-preview" id="plan-amount-hint">
              Enter rupees (for example 1499 or 1499.50). Use 0 for contract-based Enterprise pricing.
              Billing interval stays per company.
            </p>
          </fieldset>

          <fieldset className="tenant-create-section">
            <legend>Availability</legend>
            <label className="field-label" htmlFor="plan-editor-status">
              Status
              <select
                id="plan-editor-status"
                value={status}
                disabled={saving}
                onChange={(event) => {
                  setStatus(event.target.value === "retired" ? "retired" : "active");
                  setError("");
                }}
              >
                <option value="active">Active — available for new companies</option>
                <option value="retired">Retired — hidden from new company setup</option>
              </select>
            </label>
          </fieldset>

          <div className="plan-create-preview" aria-live="polite">
            <span className="tenant-plan-label">Catalog preview</span>
            <strong>{name.trim() || "Plan name"}</strong>
            <span>{previewPrice}</span>
            <span>{status === "active" ? "Active" : "Retired"}</span>
          </div>

          {error && (
            <p className="setting-form-error" id="plan-dialog-error" role="alert">
              {error}
            </p>
          )}

          <div className="dialog-foot">
            <button className="secondary-button" type="button" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button
              className="primary-button"
              type="submit"
              disabled={saving || !name.trim() || !rupees.trim()}
              aria-busy={saving || undefined}
            >
              {saving ? "Saving…" : mode === "create" ? "Create plan" : "Save plan"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function DeletePlanDialog({
  plan,
  onClose,
  onDeleted,
}: {
  plan: PlatformRow;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const dialogRef = usePlanDialogFocus<HTMLElement>();
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const companies = Number(plan.companies ?? "0");

  const remove = async () => {
    setDeleting(true);
    setError("");
    try {
      const response = await fetch(`/api/platform/plans/${encodeURIComponent(plan.plan ?? plan.id)}`, {
        method: "DELETE",
      });
      const body: unknown = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok) {
        throw new Error(messageFromBody(body, "Unable to delete the plan."));
      }
      onDeleted();
      onClose();
    } catch (deleteError: unknown) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete the plan.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="overlay dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !deleting) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="action-dialog setting-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-delete-title"
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !deleting) {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <button
          className="icon-button dialog-close"
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
          disabled={deleting}
        >
          ×
        </button>
        <h2 id="plan-delete-title">Delete plan</h2>
        <p>
          {companies > 0
            ? `${plan.plan} is assigned to ${companies} compan${companies === 1 ? "y" : "ies"}. Delete is blocked until those companies use another plan. You can retire the plan instead.`
            : `Permanently remove ${plan.plan} from the live plan catalog. This cannot be undone.`}
        </p>
        {error && (
          <p className="setting-form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-foot">
          <button className="secondary-button" type="button" onClick={onClose} disabled={deleting}>
            Cancel
          </button>
          <button
            className="primary-button"
            type="button"
            disabled={deleting || companies > 0}
            aria-busy={deleting || undefined}
            onClick={() => void remove()}
          >
            {deleting ? "Deleting…" : "Delete plan"}
          </button>
        </div>
      </section>
    </div>
  );
}

function usePlanDialogFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const getFocusable = () => [
      ...root.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
      ),
    ];
    const focusable = getFocusable();
    (focusable.find((node) => node.tagName === "INPUT" || node.tagName === "SELECT") ??
      focusable[0] ??
      root
    ).focus();
    const trapTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const current = getFocusable();
      if (!current.length) {
        event.preventDefault();
        root.focus();
      } else if (event.shiftKey && document.activeElement === current[0]) {
        event.preventDefault();
        current.at(-1)?.focus();
      } else if (!event.shiftKey && document.activeElement === current.at(-1)) {
        event.preventDefault();
        current[0]?.focus();
      }
    };
    root.addEventListener("keydown", trapTab);
    return () => {
      root.removeEventListener("keydown", trapTab);
      previous?.focus();
    };
  }, []);
  return ref;
}

function amountMinorToRupees(value: string | undefined) {
  if (!value) return "";
  const minor = Number(value);
  if (!Number.isFinite(minor)) return "";
  return String(minor / 100);
}

function parseRupeesToMinor(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

function messageFromBody(value: unknown, fallback: string) {
  return value && typeof value === "object" && "message" in value && typeof value.message === "string"
    ? value.message
    : fallback;
}
