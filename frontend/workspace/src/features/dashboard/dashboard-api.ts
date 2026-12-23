import type { ApiLead } from "../leads/lead-records";
import { tenantApi } from "../workspace/tenant-api";

export type DashboardSummary = {
  timezone: string;
  today: string;
  generatedAt: string;
  totalLeads: number;
  matchingLeads: number;
  openOpportunities: number;
  convertedLeads: number;
  conversionRate: number;
  pipelineValue: string;
  filterOptions: {
    owners: Array<{ ref: string; name: string }>;
    statuses: string[];
    sources: string[];
  };
  stages: Array<{ status: string; count: number; value: string }>;
  followUps: {
    total: number;
    overdue: number;
    today: number;
    upcoming: number;
    mine: ApiLead[];
    team: ApiLead[];
  };
  recent: ApiLead[];
  paymentsReceived: string | null;
};

export function fetchDashboardSummary(query: string, signal: AbortSignal): Promise<DashboardSummary> {
  return tenantApi<DashboardSummary>(`/api/tenant/dashboard${query ? `?${query}` : ""}`, { signal });
}
