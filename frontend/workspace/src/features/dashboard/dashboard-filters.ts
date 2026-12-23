export type DashboardDatePreset = "all" | "7" | "30" | "90" | "custom";

export type DashboardFilterState = {
  datePreset: DashboardDatePreset;
  customFrom: string;
  customTo: string;
  owner: string;
  status: string;
  source: string;
  minAmount: string;
  maxAmount: string;
};

export const emptyDashboardFilters: DashboardFilterState = {
  datePreset: "all",
  customFrom: "",
  customTo: "",
  owner: "",
  status: "",
  source: "",
  minAmount: "",
  maxAmount: "",
};

export const dashboardDatePresets: ReadonlyArray<{ value: DashboardDatePreset; label: string }> = [
  { value: "all", label: "All time" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "custom", label: "Custom" },
];

const moneyPattern = /^\d{1,12}(\.\d{1,2})?$/;

export function localDateString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function localDateDaysBefore(days: number, now: Date = new Date()): string {
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  return localDateString(date);
}

/** Inclusive created-date range in the viewer's local calendar; empty strings mean unbounded. */
export function dashboardDateRange(
  state: DashboardFilterState,
  now: Date = new Date(),
): { from: string; to: string } {
  if (state.datePreset === "custom") return { from: state.customFrom, to: state.customTo };
  if (state.datePreset === "all") return { from: "", to: "" };
  return { from: localDateDaysBefore(Number(state.datePreset) - 1, now), to: "" };
}

export function advancedFilterCount(state: DashboardFilterState): number {
  return [state.owner, state.status, state.source, state.minAmount, state.maxAmount].filter(Boolean).length;
}

export function hasActiveDashboardFilters(state: DashboardFilterState): boolean {
  return state.datePreset !== "all" || advancedFilterCount(state) > 0;
}

/** Returns a user-facing message when the filters cannot form a valid request. */
export function dashboardFilterError(state: DashboardFilterState): string | null {
  if (state.datePreset === "custom" && state.customFrom && state.customTo && state.customFrom > state.customTo) {
    return "The start date must be on or before the end date.";
  }
  for (const amount of [state.minAmount, state.maxAmount]) {
    if (amount && !moneyPattern.test(amount)) return "Enter lead values as positive amounts with up to two decimals.";
  }
  if (state.minAmount && state.maxAmount && Number(state.minAmount) > Number(state.maxAmount)) {
    return "The minimum value must not exceed the maximum value.";
  }
  return null;
}

export function buildDashboardQuery(
  state: DashboardFilterState,
  timezone: string,
  now: Date = new Date(),
): string {
  const range = dashboardDateRange(state, now);
  const params = new URLSearchParams();
  const entries: Array<[string, string]> = [
    ["from", range.from],
    ["to", range.to],
    ["owner", state.owner],
    ["status", state.status],
    ["source", state.source],
    ["minAmount", state.minAmount],
    ["maxAmount", state.maxAmount],
    ["timezone", timezone],
  ];
  for (const [key, value] of entries) if (value) params.set(key, value);
  return params.toString();
}
