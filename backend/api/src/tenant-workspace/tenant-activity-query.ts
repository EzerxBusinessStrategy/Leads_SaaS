import type { ActivityLogFilters } from "./tenant-admin-input.js";
import type { TenantActivityEvent, TenantActivityPage } from "./tenant-admin-records.js";

export function pageActivityEvents(
  events: TenantActivityEvent[],
  filters: ActivityLogFilters,
): TenantActivityPage {
  const actors = uniqueSorted(events.map((event) => event.actor));
  const actions = uniqueSorted(events.map((event) => event.action));
  const matched = events.filter((event) => matchesActivityFilters(event, filters));
  return {
    events: matched.slice(filters.offset, filters.offset + filters.limit),
    total: matched.length,
    limit: filters.limit,
    offset: filters.offset,
    actors,
    actions,
  };
}

export function isMissingActivityListSignature(error: { code?: string; message?: string }): boolean {
  const message = error.message ?? "";
  return (
    error.code === "PGRST202" ||
    message.includes("Could not find the function public.tenant_activity_list") ||
    message.includes("tenant_activity_list(p_tenant_id, p_search")
  );
}

function matchesActivityFilters(event: TenantActivityEvent, filters: ActivityLogFilters): boolean {
  if (filters.actor && event.actor !== filters.actor) return false;
  if (filters.action && event.action !== filters.action) return false;
  if (filters.module && event.module !== filters.module) return false;
  if (filters.search) {
    const haystack = `${event.actor} ${event.action} ${event.target} ${event.detail} ${event.module}`.toLowerCase();
    if (!haystack.includes(filters.search.toLowerCase())) return false;
  }
  if (filters.from || filters.to) {
    const day = calendarDateInZone(event.occurredAt, filters.timezone ?? "UTC");
    if (!day) return false;
    if (filters.from && day < filters.from) return false;
    if (filters.to && day > filters.to) return false;
  }
  return true;
}

function calendarDateInZone(value: string, timeZone: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return null;
  }
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}
