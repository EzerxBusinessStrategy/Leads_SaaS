import type { DemoRecord } from "../workspace/mock-data";
import { tenantApi } from "../workspace/tenant-api";
import { leadDirectionValue } from "./lead-views";

export type ApiLead = {
  code: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  organization: string;
  purpose: string;
  requestFor: string;
  address: string;
  countryIso: string;
  origin: string;
  leadDirection?: string;
  whatsappStatus: string;
  status: string;
  ownerRef: string;
  ownerName: string;
  amount: string;
  followUp: { action: string; date: string } | null;
  journeyArchivedAt: string | null;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
};

export type LeadDetailValues = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  purpose: string;
  requestFor: string;
  organization: string;
  address: string;
  countryIso: string;
  origin: string;
  leadDirection: string;
};

export type LeadPatch = Partial<LeadDetailValues> & {
  status?: string;
  amount?: string;
  followUp?: { action: string; date: string } | null;
  deleted?: boolean;
  journeyArchived?: boolean;
};

export function relativeUpdatedLabel(iso: string, now = Date.now()): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "—";
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function leadToRecord(lead: ApiLead, now = Date.now()): DemoRecord {
  const fullName = `${lead.firstName} ${lead.lastName}`.trim();
  const amount = Number(lead.amount);
  return {
    id: lead.code,
    name: lead.organization || fullName,
    detail: [lead.purpose, lead.requestFor].filter(Boolean).join(" · ") || "Lead inquiry",
    status: lead.status,
    owner: lead.ownerName,
    ownerId: lead.ownerRef,
    deleted: lead.deleted,
    amount: Number.isFinite(amount) ? amount : 0,
    updated: relativeUpdatedLabel(lead.updatedAt, now),
    kind: "Lead",
    createdAt: lead.createdAt,
    followUp: lead.followUp ?? undefined,
    ...(lead.journeyArchivedAt ? { journeyArchivedAt: lead.journeyArchivedAt } : {}),
    leadDetails: {
      firstName: lead.firstName,
      lastName: lead.lastName,
      email: lead.email,
      phone: lead.phone,
      purpose: lead.purpose,
      requestFor: lead.requestFor,
      organization: lead.organization,
      address: lead.address,
      createdAt: lead.createdAt,
      whatsappStatus: lead.whatsappStatus,
      countryIso: lead.countryIso,
      origin: lead.origin,
      leadDirection: leadDirectionValue(lead.leadDirection),
    },
  };
}

export async function fetchLeadRecords(signal?: AbortSignal): Promise<DemoRecord[]> {
  const { leads } = await tenantApi<{ leads: ApiLead[] }>("/api/tenant/leads", signal ? { signal } : {});
  const now = Date.now();
  return leads.map((lead) => leadToRecord(lead, now));
}

export async function createLeadRecord(values: LeadDetailValues & { amount?: string }): Promise<DemoRecord> {
  const lead = await tenantApi<ApiLead>("/api/tenant/leads", { method: "POST", body: values });
  return leadToRecord(lead);
}

export async function updateLeadRecord(code: string, patch: LeadPatch): Promise<DemoRecord> {
  const lead = await tenantApi<ApiLead>(`/api/tenant/leads/${encodeURIComponent(code)}`, {
    method: "PATCH",
    body: patch,
  });
  return leadToRecord(lead);
}
