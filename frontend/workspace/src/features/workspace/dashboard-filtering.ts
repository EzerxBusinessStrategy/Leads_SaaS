import type { DemoRecord } from "./mock-data";

export type DashboardLeadFilters = {
  fromDate?: string;
  toDate?: string;
  owner?: string;
  status?: string;
  source?: string;
  minAmount?: number | null;
  maxAmount?: number | null;
};

export function filterDashboardLeads(leads: DemoRecord[], filters: DashboardLeadFilters) {
  return leads.filter((lead) => {
    const createdDate = lead.leadDetails?.createdAt.slice(0, 10);
    return (
      (!filters.fromDate || (createdDate !== undefined && createdDate >= filters.fromDate)) &&
      (!filters.toDate || (createdDate !== undefined && createdDate <= filters.toDate)) &&
      (!filters.owner || lead.owner === filters.owner) &&
      (!filters.status || lead.status === filters.status) &&
      (!filters.source || lead.leadDetails?.origin === filters.source) &&
      (filters.minAmount == null || lead.amount >= filters.minAmount) &&
      (filters.maxAmount == null || lead.amount <= filters.maxAmount)
    );
  });
}
