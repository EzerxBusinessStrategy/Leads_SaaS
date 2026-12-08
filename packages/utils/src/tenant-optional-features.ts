import { readTenantModuleAssignment, saveTenantModuleAssignment } from "./tenant-module-access";

export const serialsWarrantyFeatureId = "serials-warranty";
export const tenantOptionalFeaturesCookie = "crms-demo-tenant-optional-features";

export type TenantOptionalFeatures = Record<string, string[]>;

export function parseTenantOptionalFeatures(value: string | null): TenantOptionalFeatures {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).flatMap(([tenantKey, features]) => {
        if (
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tenantKey) ||
          tenantKey.length > 80 ||
          !Array.isArray(features)
        )
          return [];
        const validFeatures = [
          ...new Set(
            features.filter((feature): feature is string => feature === serialsWarrantyFeatureId),
          ),
        ];
        return validFeatures.length ? [[tenantKey, validFeatures]] : [];
      }),
    );
  } catch {
    return {};
  }
}

export function updateTenantOptionalFeature(
  current: TenantOptionalFeatures,
  tenantKey: string,
  enabled: boolean,
): TenantOptionalFeatures {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tenantKey) || tenantKey.length > 80) return current;
  const next = { ...current };
  const features = new Set(next[tenantKey] ?? []);
  if (enabled) features.add(serialsWarrantyFeatureId);
  else features.delete(serialsWarrantyFeatureId);
  if (features.size) next[tenantKey] = [...features];
  else delete next[tenantKey];
  return next;
}

export function readTenantOptionalFeatures(tenantKey: string): string[] {
  const assignment = readTenantModuleAssignment(tenantKey);
  if (assignment)
    return assignment.featurePaths.includes("/operations/warranty")
      ? [serialsWarrantyFeatureId]
      : [];
  if (typeof document === "undefined") return [];
  const cookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(tenantOptionalFeaturesCookie + "="));
  if (!cookie) return [];
  const encoded = cookie.slice(tenantOptionalFeaturesCookie.length + 1);
  try {
    return parseTenantOptionalFeatures(decodeURIComponent(encoded))[tenantKey] ?? [];
  } catch {
    return [];
  }
}

export function saveTenantSerialsWarranty(tenantKey: string, enabled: boolean) {
  if (typeof document === "undefined") return;
  const assignment = readTenantModuleAssignment(tenantKey);
  if (assignment) {
    const moduleIds = new Set(assignment.moduleIds);
    const featurePaths = new Set(assignment.featurePaths);
    if (enabled) {
      moduleIds.add(serialsWarrantyFeatureId);
      featurePaths.add("/operations/warranty");
    } else {
      moduleIds.delete(serialsWarrantyFeatureId);
      featurePaths.delete("/operations/warranty");
    }
    saveTenantModuleAssignment(tenantKey, {
      moduleIds: [...moduleIds],
      featurePaths: [...featurePaths],
    });
    return;
  }
  const cookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(tenantOptionalFeaturesCookie + "="));
  let current: TenantOptionalFeatures = {};
  if (cookie) {
    try {
      current = parseTenantOptionalFeatures(
        decodeURIComponent(cookie.slice(tenantOptionalFeaturesCookie.length + 1)),
      );
    } catch {
      current = {};
    }
  }
  const next = updateTenantOptionalFeature(current, tenantKey, enabled);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${tenantOptionalFeaturesCookie}=${encodeURIComponent(JSON.stringify(next))}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}
