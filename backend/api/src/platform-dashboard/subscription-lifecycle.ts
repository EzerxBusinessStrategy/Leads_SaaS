import { tenantStatuses, type TenantStatus } from "./dashboard-report.js";

export const workspaceAccessModes = ["full", "read_only", "blocked"] as const;
export type WorkspaceAccessMode = (typeof workspaceAccessModes)[number];

export type WorkspaceSupport = {
  productName: string;
  email: string;
  phone: string;
  website: string;
};

export type WorkspaceDefaults = {
  locale: string;
  timezone: string;
  currency: string;
};

/** What the platform policy currently allows a company to do, resolved in the database. */
export type WorkspaceState = {
  status: TenantStatus;
  access: WorkspaceAccessMode;
  expired: boolean;
  writeAllowed: boolean;
  usageRestricted: boolean;
  usageDetail: string | null;
  planName: string;
  renewalAt: string | null;
  graceEndsAt: string | null;
  daysToRenewal: number | null;
  reminder: boolean;
  support: WorkspaceSupport;
  defaults: WorkspaceDefaults;
};

export type SubscriptionChangeKind = "renewal" | "plan_change";

export type SubscriptionChange = {
  id: string;
  kind: SubscriptionChangeKind;
  fromPlan: string | null;
  toPlan: string | null;
  prorationMode: "none" | "daily";
  prorated: boolean;
  periodDays: number | null;
  remainingDays: number | null;
  creditMinor: number;
  chargeMinor: number;
  netMinor: number;
  renewalAfter: string | null;
  actor: string;
  at: string;
};

export type PlanChangeResult = {
  planName: string;
  monthlyAmountMinor: number;
  proration: {
    mode: "none" | "daily";
    applied: boolean;
    periodDays: number | null;
    remainingDays: number | null;
    creditMinor: number;
    chargeMinor: number;
    netMinor: number;
  };
};

const statusSet = new Set<string>(tenantStatuses);
const accessSet = new Set<string>(workspaceAccessModes);

/** Why a request for this access intent is refused, or null when it is allowed. */
export function workspaceRefusal(state: WorkspaceState, intent: "read" | "write"): string | null {
  if (state.access === "blocked") {
    return "This workspace is suspended. Contact support to restore access.";
  }
  if (intent === "read") return null;
  if (state.access === "read_only") {
    return "This workspace is read-only because the subscription has lapsed. Contact support to renew.";
  }
  if (state.usageRestricted) {
    return "A plan usage limit has been reached, so changes are paused. Contact support to raise the limit.";
  }
  return null;
}

export function parseWorkspaceState(value: unknown): WorkspaceState | null {
  const row = asRecord(typeof value === "string" ? parseJson(value) : value);
  if (!row) return null;
  const support = asRecord(row.support);
  const defaults = asRecord(row.defaults);
  if (!support || !defaults) return null;
  if (typeof row.status !== "string" || !statusSet.has(row.status)) return null;
  if (typeof row.access !== "string" || !accessSet.has(row.access)) return null;
  if (typeof row.planName !== "string") return null;
  if (
    typeof row.expired !== "boolean" ||
    typeof row.writeAllowed !== "boolean" ||
    typeof row.usageRestricted !== "boolean" ||
    typeof row.reminder !== "boolean"
  ) {
    return null;
  }
  const renewalAt = optionalText(row.renewalAt);
  const graceEndsAt = optionalText(row.graceEndsAt);
  const usageDetail = optionalText(row.usageDetail);
  const daysToRenewal = optionalInteger(row.daysToRenewal);
  if (renewalAt === undefined || graceEndsAt === undefined || usageDetail === undefined || daysToRenewal === undefined) {
    return null;
  }
  const supportEmail = text(support.email);
  const supportPhone = text(support.phone);
  const supportWebsite = text(support.website);
  const productName = text(support.productName);
  const locale = text(defaults.locale);
  const timezone = text(defaults.timezone);
  const currency = text(defaults.currency);
  if (
    supportEmail === null ||
    supportPhone === null ||
    supportWebsite === null ||
    productName === null ||
    !locale ||
    !timezone ||
    !currency
  ) {
    return null;
  }
  return {
    status: row.status as TenantStatus,
    access: row.access as WorkspaceAccessMode,
    expired: row.expired,
    writeAllowed: row.writeAllowed,
    usageRestricted: row.usageRestricted,
    usageDetail,
    planName: row.planName,
    renewalAt,
    graceEndsAt,
    daysToRenewal,
    reminder: row.reminder,
    support: { productName, email: supportEmail, phone: supportPhone, website: supportWebsite },
    defaults: { locale, timezone, currency },
  };
}

export function parseSubscriptionChanges(value: unknown): SubscriptionChange[] {
  const payload = typeof value === "string" ? parseJson(value) : value;
  if (!Array.isArray(payload)) return [];
  return payload.flatMap((entry): SubscriptionChange[] => {
    const row = asRecord(entry);
    if (!row) return [];
    if (typeof row.id !== "string" || typeof row.at !== "string" || typeof row.actor !== "string") return [];
    if (row.kind !== "renewal" && row.kind !== "plan_change") return [];
    if (row.prorationMode !== "none" && row.prorationMode !== "daily") return [];
    if (typeof row.prorated !== "boolean") return [];
    const fromPlan = optionalText(row.fromPlan);
    const toPlan = optionalText(row.toPlan);
    const renewalAfter = optionalText(row.renewalAfter);
    const periodDays = optionalInteger(row.periodDays);
    const remainingDays = optionalInteger(row.remainingDays);
    const creditMinor = integer(row.creditMinor);
    const chargeMinor = integer(row.chargeMinor);
    const netMinor = integer(row.netMinor);
    if (
      fromPlan === undefined ||
      toPlan === undefined ||
      renewalAfter === undefined ||
      periodDays === undefined ||
      remainingDays === undefined ||
      creditMinor === null ||
      chargeMinor === null ||
      netMinor === null
    ) {
      return [];
    }
    return [
      {
        id: row.id,
        kind: row.kind,
        fromPlan,
        toPlan,
        prorationMode: row.prorationMode,
        prorated: row.prorated,
        periodDays,
        remainingDays,
        creditMinor,
        chargeMinor,
        netMinor,
        renewalAfter,
        actor: row.actor,
        at: row.at,
      },
    ];
  });
}

export function parsePlanChangeResult(value: unknown): PlanChangeResult | null {
  const row = asRecord(typeof value === "string" ? parseJson(value) : value);
  const proration = row ? asRecord(row.proration) : null;
  if (!row || !proration) return null;
  if (typeof row.planName !== "string") return null;
  const monthlyAmountMinor = integer(row.monthlyAmountMinor);
  const creditMinor = integer(proration.creditMinor);
  const chargeMinor = integer(proration.chargeMinor);
  const netMinor = integer(proration.netMinor);
  const periodDays = optionalInteger(proration.periodDays);
  const remainingDays = optionalInteger(proration.remainingDays);
  if (
    monthlyAmountMinor === null ||
    creditMinor === null ||
    chargeMinor === null ||
    netMinor === null ||
    periodDays === undefined ||
    remainingDays === undefined
  ) {
    return null;
  }
  if ((proration.mode !== "none" && proration.mode !== "daily") || typeof proration.applied !== "boolean") {
    return null;
  }
  return {
    planName: row.planName,
    monthlyAmountMinor,
    proration: {
      mode: proration.mode,
      applied: proration.applied,
      periodDays,
      remainingDays,
      creditMinor,
      chargeMinor,
      netMinor,
    },
  };
}

export function parseRenewalResult(value: unknown) {
  const row = asRecord(typeof value === "string" ? parseJson(value) : value);
  if (!row || typeof row.planName !== "string" || typeof row.renewalAt !== "string") return null;
  const chargeMinor = integer(row.chargeMinor);
  if (chargeMinor === null) return null;
  return { status: "active" as const, planName: row.planName, renewalAt: row.renewalAt, chargeMinor };
}

export function readPlanChange(body: unknown): { planName: string } | string {
  const input = asRecord(body);
  const planName = typeof input?.planName === "string" ? input.planName.trim() : "";
  if (!planName || planName.length > 80) return "Choose a plan.";
  return { planName };
}

export function subscriptionRpcMessage(error: { message?: string; code?: string } | null) {
  const message = error?.message ?? "";
  if (/plan_unchanged/i.test(message)) {
    return { status: 400 as const, message: "The company is already on this plan." };
  }
  if (/tenant_suspended/i.test(message)) {
    return { status: 400 as const, message: "This company is suspended. Reactivate it before recording a renewal." };
  }
  if (/invalid_plan_change/i.test(message)) {
    return { status: 400 as const, message: "Choose an active plan." };
  }
  if (/invalid_renewal|invalid_tenant/i.test(message) || error?.code === "22023") {
    return { status: 400 as const, message: "Enter a valid company record." };
  }
  return { status: 503 as const, message: "Subscription changes are unavailable." };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string | null {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : null;
}

function optionalText(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  return typeof value === "string" ? value : undefined;
}

function integer(value: unknown): number | null {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isSafeInteger(parsed) ? parsed : null;
}

function optionalInteger(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return null;
  return integer(value) ?? undefined;
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
