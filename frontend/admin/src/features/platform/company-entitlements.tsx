"use client";

import { useEffect, useState } from "react";
import {
  liveTenantDefaultAssignment,
  parseTenantModuleAccess,
  saveTenantModuleAssignment,
  tenantWorkspaceModules,
  type TenantModuleAccessAssignment,
  type TenantWorkspaceModule,
} from "@crms/utils";

type EntitlementPayload = TenantModuleAccessAssignment & {
  tenantId: string;
  slug: string;
};

export function CompanyEntitlementsEditor({
  tenantId,
  tenantSlug,
}: {
  tenantId: string;
  tenantSlug: string;
}) {
  const [draft, setDraft] = useState<TenantModuleAccessAssignment | null>(null);
  const [savedDraft, setSavedDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dirty = Boolean(draft && JSON.stringify(draft) !== savedDraft);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      setNotice("");
      try {
        const response = await fetch(`/api/platform/tenants/${tenantId}/entitlements`, {
          cache: "no-store",
        });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        const assignment = readAssignment(body);
        if (!response.ok || !assignment) {
          throw new Error(messageOf(body, "Company entitlements are unavailable."));
        }
        if (cancelled) return;
        setDraft(assignment);
        setSavedDraft(JSON.stringify(assignment));
      } catch (loadError: unknown) {
        if (cancelled) return;
        const fallback = liveTenantDefaultAssignment();
        setDraft(fallback);
        setSavedDraft(JSON.stringify(fallback));
        setError(loadError instanceof Error ? loadError.message : "Company entitlements are unavailable.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  const updateModule = (module: TenantWorkspaceModule, enabled: boolean) => {
    setDraft((current) => {
      if (!current) return current;
      const moduleIds = new Set(current.moduleIds);
      const featurePaths = new Set(current.featurePaths);
      if (enabled) {
        moduleIds.add(module.id);
        module.features.forEach((feature) => featurePaths.add(feature.path));
      } else {
        moduleIds.delete(module.id);
        module.features.forEach((feature) => featurePaths.delete(feature.path));
      }
      moduleIds.add("dashboard");
      moduleIds.add("profile");
      featurePaths.add("/dashboard");
      featurePaths.add("/settings/profile");
      featurePaths.add("/support");
      featurePaths.add("/complaints");
      return { moduleIds: [...moduleIds], featurePaths: [...featurePaths] };
    });
    setNotice("");
  };

  const updateFeature = (module: TenantWorkspaceModule, path: string, enabled: boolean) => {
    setDraft((current) => {
      if (!current || !current.moduleIds.includes(module.id)) return current;
      const featurePaths = new Set(current.featurePaths);
      if (enabled) featurePaths.add(path);
      else featurePaths.delete(path);
      featurePaths.add("/dashboard");
      featurePaths.add("/settings/profile");
      featurePaths.add("/support");
      featurePaths.add("/complaints");
      return { ...current, featurePaths: [...featurePaths] };
    });
    setNotice("");
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/platform/tenants/${tenantId}/entitlements`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleIds: draft.moduleIds, featurePaths: draft.featurePaths }),
      });
      const body: unknown = await response.json();
      const assignment = readAssignment(body);
      if (!response.ok || !assignment) {
        throw new Error(messageOf(body, "Unable to save company entitlements."));
      }
      saveTenantModuleAssignment(tenantSlug, assignment);
      setDraft(assignment);
      setSavedDraft(JSON.stringify(assignment));
      setNotice("Saved for this company. The open tenant admin workspace updates within a second.");
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save company entitlements.");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !draft) {
    return <p className="tenant-module-empty">Loading features for this company.</p>;
  }

  return (
    <section className="tenant-module-access" aria-labelledby="company-entitlements-title">
      <div className="tenant-module-access-heading">
        <div>
          <h2 id="company-entitlements-title">Company features</h2>
          <p>These grants apply only to this tenant. Add or remove modules and pages, then save.</p>
        </div>
        <div className="tenant-module-access-actions">
          {dirty && (
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                setDraft(JSON.parse(savedDraft) as TenantModuleAccessAssignment);
                setError("");
                setNotice("");
              }}
            >
              Discard changes
            </button>
          )}
          <button className="primary-button" type="button" onClick={() => void save()} disabled={!dirty || saving}>
            {saving ? "Saving" : "Save features"}
          </button>
        </div>
      </div>
      <div className="tenant-module-grid">
        {tenantWorkspaceModules.map((module) => {
          const moduleEnabled = draft.moduleIds.includes(module.id);
          const selectedCount = module.features.filter((feature) =>
            draft.featurePaths.includes(feature.path),
          ).length;
          const locked = module.id === "dashboard" || module.id === "profile";
          return (
            <fieldset className="tenant-module-card" key={module.id}>
              <legend>
                <label>
                  <input
                    type="checkbox"
                    checked={moduleEnabled}
                    disabled={locked}
                    onChange={(event) => updateModule(module, event.target.checked)}
                  />
                  <span>{module.label}</span>
                </label>
                <small>
                  {selectedCount}/{module.features.length} pages
                </small>
              </legend>
              <div className="tenant-module-features">
                {module.features.map((feature) => (
                  <label key={feature.path}>
                    <input
                      type="checkbox"
                      checked={draft.featurePaths.includes(feature.path)}
                      disabled={
                        !moduleEnabled || feature.path === "/dashboard" || feature.path === "/settings/profile" ||
                          feature.path === "/support" ||
                          feature.path === "/complaints"
                      }
                      onChange={(event) => updateFeature(module, feature.path, event.target.checked)}
                    />
                    <span>{feature.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>
      <p className="tenant-module-access-footnote">
        Dashboard and My profile stay available. Saved changes apply to this company only.
      </p>
      {notice && (
        <p className="tenant-module-access-footnote" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="setting-form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function readAssignment(value: unknown): TenantModuleAccessAssignment | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as EntitlementPayload;
  return parseTenantModuleAccess(
    JSON.stringify({ moduleIds: record.moduleIds, featurePaths: record.featurePaths }),
  );
}

function messageOf(value: unknown, fallback: string) {
  return value && typeof value === "object" && "message" in value && typeof value.message === "string"
    ? value.message
    : fallback;
}
