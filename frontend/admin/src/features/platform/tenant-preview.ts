import { plans, type PlatformRow } from "./data";

export const tenantPreviewStorageKey = "crms-admin-tenant-previews-v1";

export type TenantPreviewDraft = {
  company: string;
  owner: string;
  email: string;
  mobile: string;
  plan: string;
  industry: string;
  temporaryPassword: string;
};

export function tenantMobileNumberError(value: string) {
  const compact = value.trim().replace(/[\s()-]/g, "");
  if (!compact) return "Enter the administrator mobile number.";
  if (
    /^\+[1-9]\d{7,14}$/.test(compact) ||
    /^[6-9]\d{9}$/.test(compact) ||
    /^0[6-9]\d{9}$/.test(compact) ||
    /^91[6-9]\d{9}$/.test(compact)
  ) {
    return "";
  }
  return "Enter a valid mobile number, such as 9876543210 or +919876543210.";
}

const temporaryPasswordAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";

export function createTenantTemporaryPassword() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => temporaryPasswordAlphabet[byte % temporaryPasswordAlphabet.length]).join("");
}

export function tenantTemporaryPasswordError(value: string) {
  if (value.length < 12) return "Enter a temporary password of at least 12 characters.";
  if (value.length > 72) return "Use a temporary password of 72 characters or fewer.";
  return "";
}

export function createTenantPreviewRow(
  draft: TenantPreviewDraft,
  id: string,
  slug: string,
  registered: string,
): PlatformRow {
  return {
    id,
    company: draft.company.trim().slice(0, 100),
    tenant: id,
    slug: slug.slice(0, 80),
    owner: draft.owner.trim().slice(0, 100),
    email: draft.email.trim().slice(0, 254).toLowerCase(),
    plan: draft.plan.trim().slice(0, 80),
    status: "Preview only",
    registered: registered.slice(0, 40),
    renewal: "—",
  };
}

export function parseTenantPreviewRows(value: string | null): PlatformRow[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const seenIds = new Set<string>();
    const seenCompanies = new Set<string>();
    const seenSlugs = new Set<string>();
    return parsed.flatMap((entry): PlatformRow[] => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const row = entry as Record<string, unknown>;
      if (
        typeof row.id !== "string" ||
        !row.id.startsWith("tenant_preview_") ||
        row.id.length > 100 ||
        seenIds.has(row.id) ||
        typeof row.company !== "string" ||
        typeof row.tenant !== "string" ||
        row.tenant !== row.id ||
        typeof row.slug !== "string" ||
        typeof row.owner !== "string" ||
        typeof row.email !== "string" ||
        typeof row.plan !== "string" ||
        row.status !== "Preview only" ||
        typeof row.registered !== "string" ||
        row.renewal !== "—"
      ) {
        return [];
      }
      const company = row.company.trim().slice(0, 100);
      const owner = row.owner.trim().slice(0, 100);
      const email = row.email.trim().slice(0, 254).toLowerCase();
      const plan = row.plan.trim().slice(0, 80);
      const slug = row.slug.trim().slice(0, 80);
      const companyKey = company.toLowerCase();
      if (
        !company ||
        !owner ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !plans.some((item) => item.name === plan && item.status === "Active") ||
        !slug ||
        tenantWorkspaceSlug(company) !== slug ||
        seenCompanies.has(companyKey) ||
        seenSlugs.has(slug)
      ) {
        return [];
      }
      seenIds.add(row.id);
      seenCompanies.add(companyKey);
      seenSlugs.add(slug);
      return [
        {
          id: row.id,
          company,
          tenant: row.id,
          slug,
          owner,
          email,
          plan,
          status: "Preview only",
          registered: row.registered.slice(0, 40),
          renewal: "—",
        },
      ];
    });
  } catch {
    return [];
  }
}

export function tenantWorkspaceSlug(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}
