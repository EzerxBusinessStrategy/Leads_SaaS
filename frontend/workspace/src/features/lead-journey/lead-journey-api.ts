import { tenantApi } from "../workspace/tenant-api";

export type JourneyEventKind =
  | "lead"
  | "archive"
  | "outreach"
  | "quotation"
  | "proforma"
  | "tax_invoice"
  | "payment"
  | "e_invoice"
  | "e_waybill"
  | "challan"
  | "order";

export type JourneyRefKind = "quotation" | "tax_invoice";

export type JourneyEvent = {
  kind: JourneyEventKind;
  code: string;
  title: string;
  status: string;
  /** When the record was created (the lead's own creation, or the archive time). */
  at: string;
  amount: string | null;
  currency: string | null;
  ownerName: string;
  facts: Array<{ label: string; value: string }>;
  refs: Array<{ kind: JourneyRefKind; code: string }>;
  payment: { status: string; paid: string; outstanding: string; overdue: boolean } | null;
};

export type JourneyLead = {
  code: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  organization: string;
  purpose: string;
  requestFor: string;
  origin: string;
  leadDirection?: string;
  status: string;
  ownerName: string;
  amount: string;
  followUp: { action: string; date: string } | null;
  journeyArchivedAt: string | null;
  createdAt: string;
};

export type JourneyCounts = {
  outreach: number;
  quotations: number;
  proformas: number;
  taxInvoices: number;
  issuedTaxInvoices: number;
  payments: number;
  eInvoices: number;
  eWaybills: number;
  challans: number;
  orders: number;
};

export type JourneyMoney = {
  currency: string | null;
  invoiced: string;
  received: string;
  outstanding: string;
  overdue: string;
  overdueCount: number;
};

export type LeadJourney = {
  lead: JourneyLead;
  today: string;
  generatedAt: string;
  defaultCurrency: string;
  access: { documents: boolean; operations: boolean; payments: boolean };
  counts: JourneyCounts;
  money: JourneyMoney | null;
  truncated: boolean;
  events: JourneyEvent[];
};

export function fetchLeadJourney(code: string, signal?: AbortSignal) {
  return tenantApi<LeadJourney>(`/api/tenant/leads/${encodeURIComponent(code)}/journey`, signal ? { signal } : {});
}