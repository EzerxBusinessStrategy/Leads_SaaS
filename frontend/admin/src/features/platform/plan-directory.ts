import type { PlatformRow } from "./data";
import { formatInr } from "./tenant-directory";

export type PlatformPlan = {
  name: string;
  monthlyAmountMinor: number;
  active: boolean;
  tenantCount: number;
};

export function parsePlatformPlanList(value: unknown): PlatformPlan[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const plans = (value as { plans?: unknown }).plans;
  if (!Array.isArray(plans)) return [];
  const seen = new Set<string>();
  return plans.flatMap((entry) => {
    const plan = readPlan(entry);
    if (!plan || seen.has(plan.name)) return [];
    seen.add(plan.name);
    return [plan];
  });
}

export function planDirectoryRow(plan: PlatformPlan): PlatformRow {
  return {
    id: plan.name,
    plan: plan.name,
    price: formatPlanPrice(plan.monthlyAmountMinor),
    amountMinor: String(plan.monthlyAmountMinor),
    status: plan.active ? "Active" : "Retired",
    statusKey: plan.active ? "active" : "retired",
    companies: String(plan.tenantCount),
    tenants: String(plan.tenantCount),
    billing: "Set per company",
    storage: "—",
    email: "—",
    version: "—",
  };
}

export function formatPlanPrice(amountMinor: number) {
  if (amountMinor === 0) return "Contract-based";
  return `${formatInr(amountMinor)} / month`;
}

function readPlan(value: unknown): PlatformPlan | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as {
    name?: unknown;
    monthlyAmountMinor?: unknown;
    active?: unknown;
    tenantCount?: unknown;
  };
  if (typeof record.name !== "string" || !record.name.trim()) return null;
  if (typeof record.monthlyAmountMinor !== "number" || !Number.isInteger(record.monthlyAmountMinor)) {
    return null;
  }
  if (typeof record.active !== "boolean") return null;
  const tenantCount =
    typeof record.tenantCount === "number" && Number.isInteger(record.tenantCount) && record.tenantCount >= 0
      ? record.tenantCount
      : 0;
  return {
    name: record.name.trim(),
    monthlyAmountMinor: record.monthlyAmountMinor,
    active: record.active,
    tenantCount,
  };
}
