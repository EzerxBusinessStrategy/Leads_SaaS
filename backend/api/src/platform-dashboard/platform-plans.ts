export type PlatformPlanRecord = {
  name: string;
  monthlyAmountMinor: number;
  active: boolean;
  tenantCount: number;
};

export type PlatformPlanDraft = {
  name: string;
  monthlyAmountMinor: number;
  active: boolean;
};

export function parsePlatformPlanRecords(value: unknown): PlatformPlanRecord[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry) => {
    const plan = readPlan(entry);
    if (!plan || seen.has(plan.name)) return [];
    seen.add(plan.name);
    return [plan];
  });
}

export function parsePlatformPlanRecord(value: unknown): PlatformPlanRecord | null {
  return readPlan(value);
}

export function readPlanDraft(body: Record<string, unknown>): PlatformPlanDraft | string {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 80) return "Enter a plan name up to 80 characters.";

  const amount = readAmountMinor(body);
  if (typeof amount === "string") return amount;

  const active =
    typeof body.active === "boolean"
      ? body.active
      : body.active === undefined
        ? true
        : null;
  if (active === null) return "Choose whether the plan is active.";

  return { name, monthlyAmountMinor: amount, active };
}

export function readPlanUpdate(body: Record<string, unknown>): Omit<PlatformPlanDraft, "name"> | string {
  const amount = readAmountMinor(body);
  if (typeof amount === "string") return amount;
  if (typeof body.active !== "boolean") return "Choose whether the plan is active.";
  return { monthlyAmountMinor: amount, active: body.active };
}

function readAmountMinor(body: Record<string, unknown>): number | string {
  if (typeof body.monthlyAmountMinor === "number" && Number.isInteger(body.monthlyAmountMinor)) {
    if (body.monthlyAmountMinor < 0) return "Enter a monthly amount of zero or more.";
    return body.monthlyAmountMinor;
  }
  if (typeof body.monthlyAmountRupees === "number" && Number.isFinite(body.monthlyAmountRupees)) {
    if (body.monthlyAmountRupees < 0) return "Enter a monthly amount of zero or more.";
    return Math.round(body.monthlyAmountRupees * 100);
  }
  if (typeof body.monthlyAmountRupees === "string" && body.monthlyAmountRupees.trim()) {
    const parsed = Number(body.monthlyAmountRupees.trim());
    if (!Number.isFinite(parsed) || parsed < 0) return "Enter a valid monthly amount in rupees.";
    return Math.round(parsed * 100);
  }
  return "Enter the monthly plan amount.";
}

function readPlan(value: unknown): PlatformPlanRecord | null {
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

export function planRpcError(error: { code?: string; message?: string } | null | undefined) {
  const code = error?.code ?? "";
  const message = error?.message ?? "";
  if (code === "23505" || message.includes("plan_exists")) return "A plan with this name already exists.";
  if (code === "23503" || message.includes("plan_in_use")) {
    return "This plan is assigned to one or more companies. Retire it or reassign those companies first.";
  }
  if (code === "P0002" || message.includes("plan_not_found")) return "Plan was not found.";
  if (code === "22023" || message.includes("invalid_plan")) return "Enter a valid plan name and amount.";
  return null;
}
