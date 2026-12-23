import type { ApiLead } from "../leads/lead-records";
import type { ApiPayment } from "../payments-collections/payment-records";
import type { ApiProforma } from "../proforma-invoices/proforma-api";
import type { ApiQuotation } from "../quotations/quotation-api";
import type { ApiTaxInvoice } from "../e-invoices/e-invoice-api";
import { tenantApi } from "../workspace/tenant-api";

export const reportSections = ["leads", "sales", "payments", "customers", "geography"] as const;
export type ReportSection = (typeof reportSections)[number];

export type TenantReport = {
  section: ReportSection;
  generatedAt: string;
  timezone: string;
  currency: string;
  availability: {
    leads: boolean;
    payments: boolean;
    salesDocuments: boolean;
  };
  truncated: {
    quotations: boolean;
    proformas: boolean;
    taxInvoices: boolean;
  };
  leads: ApiLead[];
  payments: ApiPayment[];
  quotations: ApiQuotation[];
  proformas: ApiProforma[];
  taxInvoices: ApiTaxInvoice[];
};

export function isReportSection(value: string): value is ReportSection {
  return (reportSections as readonly string[]).includes(value);
}

export function fetchTenantReport(section: ReportSection, signal?: AbortSignal) {
  return tenantApi<TenantReport>(`/api/tenant/reports/${section}`, signal ? { signal } : {});
}
