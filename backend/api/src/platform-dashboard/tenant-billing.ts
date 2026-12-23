import type { BillingInterval, PlatformTenantRecord, TenantStatus } from "./dashboard-report.js";
import { formatInr } from "./platform-invoices.js";
import type { SubscriptionChange } from "./subscription-lifecycle.js";

export type TenantBillingHistoryItem = {
  id: string;
  type: "Subscription opened" | "Renewal scheduled" | "Renewal recorded" | "Plan changed";
  planName: string;
  billingInterval: BillingInterval;
  amountMinor: number;
  status: TenantStatus;
  at: string;
  detail?: string;
};

export type TenantBillingRecord = {
  tenantId: string;
  tenantCode: string;
  subscriptionCode: string;
  name: string;
  slug: string;
  planName: string;
  billingInterval: BillingInterval;
  monthlyAmountMinor: number;
  currency: "INR";
  status: TenantStatus;
  ownerName: string;
  ownerEmail: string;
  adminName: string;
  adminEmail: string;
  createdAt: string;
  renewalAt: string | null;
  cancelAt: null;
  invoices: Array<{
    number: string;
    amountMinor: number;
    paidMinor: number;
    status: string;
    dueAt: string | null;
    issuedAt: string;
    periodStart: string;
    periodEnd: string | null;
    planName: string;
    billingInterval: BillingInterval;
  }>;
  payments: Array<{
    transaction: string;
    invoice: string;
    amountMinor: number;
    status: string;
    occurredAt: string | null;
    provider: string;
    providerRef: string;
    tenantCode: string;
    subscriptionCode: string;
    currency: "INR";
  }>;
  history: TenantBillingHistoryItem[];
};

/** Adds recorded renewals and plan changes (with the proration applied) to the billing history. */
export function withSubscriptionChanges(
  billing: TenantBillingRecord,
  changes: SubscriptionChange[],
): TenantBillingRecord {
  const items = changes.map((change): TenantBillingHistoryItem => {
    if (change.kind === "renewal") {
      return {
        id: change.id,
        type: "Renewal recorded",
        planName: change.toPlan ?? billing.planName,
        billingInterval: billing.billingInterval,
        amountMinor: change.chargeMinor,
        status: "active",
        at: change.at,
        detail: change.renewalAfter
          ? `Subscription renewed to ${change.renewalAfter.slice(0, 10)} by ${change.actor || "an administrator"}.`
          : `Subscription renewed by ${change.actor || "an administrator"}.`,
      };
    }
    const planMove = `${change.fromPlan ?? "—"} to ${change.toPlan ?? "—"}`;
    const detail = change.prorated
      ? `${planMove}. Prorated by day for ${change.remainingDays ?? 0} of ${change.periodDays ?? 0} days: ` +
        `credit ${formatInr(change.creditMinor)}, new plan ${formatInr(change.chargeMinor)}, ` +
        `${change.netMinor >= 0 ? "amount due" : "credit due"} ${formatInr(Math.abs(change.netMinor))}. ` +
        `Recorded only; not yet invoiced or collected.`
      : `${planMove}. No proration was applied for the current period.`;
    return {
      id: change.id,
      type: "Plan changed",
      planName: change.toPlan ?? billing.planName,
      billingInterval: billing.billingInterval,
      amountMinor: change.chargeMinor,
      status: billing.status,
      at: change.at,
      detail,
    };
  });
  const history = [...billing.history, ...items].sort((left, right) => left.at.localeCompare(right.at));
  return { ...billing, history };
}

export function buildTenantBilling(record: PlatformTenantRecord): TenantBillingRecord {
  const history: TenantBillingHistoryItem[] = [
    {
      id: `${record.id}-opened`,
      type: "Subscription opened",
      planName: record.planName,
      billingInterval: record.billingInterval,
      amountMinor: record.monthlyAmountMinor,
      status: record.status,
      at: record.createdAt,
    },
  ];
  if (record.renewalAt) {
    history.push({
      id: `${record.id}-renewal`,
      type: "Renewal scheduled",
      planName: record.planName,
      billingInterval: record.billingInterval,
      amountMinor: record.monthlyAmountMinor,
      status: record.status,
      at: record.renewalAt,
    });
  }
  return {
    tenantId: record.id,
    tenantCode: record.tenantCode ?? record.id,
    subscriptionCode: record.subscriptionCode ?? record.id,
    name: record.name,
    slug: record.slug,
    planName: record.planName,
    billingInterval: record.billingInterval,
    monthlyAmountMinor: record.monthlyAmountMinor,
    currency: "INR",
    status: record.status,
    ownerName: record.ownerName,
    ownerEmail: record.ownerEmail,
    adminName: record.adminName,
    adminEmail: record.adminEmail,
    createdAt: record.createdAt,
    renewalAt: record.renewalAt,
    cancelAt: null,
    invoices: [],
    payments: [],
    history,
  };
}
