import { BadRequestException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { parseTaxInvoicePage, type TenantTaxInvoice } from "./invoicing-records.js";
import { parseProformaPage, type TenantProforma } from "./proforma-records.js";
import { parseQuotationPage, type TenantQuotation } from "./quotation-records.js";
import { readReportSection, type ReportSection } from "./reports-input.js";
import { parseTenantLeadList, parseTenantPaymentList, type TenantLead, type TenantPayment } from "./tenant-records.js";
import { adminClient } from "./tenant-rpc.js";

const pageSize = 200;
const maxRecords = 2000;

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
  leads: TenantLead[];
  payments: TenantPayment[];
  quotations: TenantQuotation[];
  proformas: TenantProforma[];
  taxInvoices: TenantTaxInvoice[];
};

type PageResult<T> = { items: T[]; truncated: boolean };

@Injectable()
export class TenantReportsService {
  constructor(private readonly auth: TenantAuthService) {}

  async report(token: string, sectionValue: string) {
    const section = readReportSection(sectionValue);
    if (!isSection(section)) throw new BadRequestException(section);
    const { session, moduleIds, workspace } = await this.auth.workspaceAccess(token, "reports");
    const timezone = workspace.defaults.timezone;
    const currency = workspace.defaults.currency;
    const tenantId = session.tenantId;
    const client = adminClient();
    const availability = {
      leads: moduleIds.includes("leads"),
      payments: moduleIds.includes("finance"),
      salesDocuments: moduleIds.includes("sales-documents"),
    };

    const needsLeads = section === "leads" || section === "customers" || section === "geography";
    const needsPayments = section === "payments" || section === "customers";
    const needsQuotations = section === "sales";
    const needsProformas = section === "sales";
    const needsInvoices =
      section === "sales" || section === "payments" || section === "customers" || section === "geography";

    const [leads, payments, quotations, proformas, taxInvoices] = await Promise.all([
      needsLeads && availability.leads ? this.loadLeads(client, tenantId) : Promise.resolve([]),
      needsPayments && availability.payments ? this.loadPayments(client, tenantId) : Promise.resolve([]),
      needsQuotations && availability.salesDocuments
        ? this.loadQuotations(client, tenantId, timezone)
        : Promise.resolve({ items: [], truncated: false }),
      needsProformas && availability.salesDocuments
        ? this.loadProformas(client, tenantId)
        : Promise.resolve({ items: [], truncated: false }),
      needsInvoices && availability.salesDocuments
        ? this.loadTaxInvoices(client, tenantId)
        : Promise.resolve({ items: [], truncated: false }),
    ]);

    return {
      section,
      generatedAt: new Date().toISOString(),
      timezone,
      currency,
      availability,
      truncated: {
        quotations: quotations.truncated,
        proformas: proformas.truncated,
        taxInvoices: taxInvoices.truncated,
      },
      leads,
      payments,
      quotations: quotations.items,
      proformas: proformas.items,
      taxInvoices: taxInvoices.items,
    } satisfies TenantReport;
  }

  private async loadLeads(client: ReturnType<typeof adminClient>, tenantId: string) {
    const { data, error } = await client.rpc("tenant_leads_list", { p_tenant_id: tenantId });
    if (error) throw new ServiceUnavailableException("Lead report data is unavailable.");
    const leads = parseTenantLeadList(data);
    if (!leads) throw new ServiceUnavailableException("Lead report data is unavailable.");
    return leads.filter((lead) => !lead.deleted);
  }

  private async loadPayments(client: ReturnType<typeof adminClient>, tenantId: string) {
    const { data, error } = await client.rpc("tenant_payments_list", { p_tenant_id: tenantId });
    if (error) throw new ServiceUnavailableException("Payment report data is unavailable.");
    const payments = parseTenantPaymentList(data);
    if (!payments) throw new ServiceUnavailableException("Payment report data is unavailable.");
    return payments;
  }

  private loadQuotations(client: ReturnType<typeof adminClient>, tenantId: string, timezone: string) {
    return this.loadPages(async (offset) => {
      const { data, error } = await client.rpc("tenant_quotations_query", {
        p_tenant_id: tenantId,
        p_filters: { includeDetails: true },
        p_limit: pageSize,
        p_offset: offset,
        p_timezone: timezone,
      });
      if (error) throw new ServiceUnavailableException("Sales report data is unavailable.");
      const page = parseQuotationPage(data);
      if (!page) throw new ServiceUnavailableException("Sales report data is unavailable.");
      return page;
    });
  }

  private loadProformas(client: ReturnType<typeof adminClient>, tenantId: string) {
    return this.loadPages(async (offset) => {
      const { data, error } = await client.rpc("tenant_proformas_query", {
        p_tenant_id: tenantId,
        p_filters: { includeDetails: true },
        p_limit: pageSize,
        p_offset: offset,
      });
      if (error) throw new ServiceUnavailableException("Sales report data is unavailable.");
      const page = parseProformaPage(data);
      if (!page) throw new ServiceUnavailableException("Sales report data is unavailable.");
      return page;
    });
  }

  private loadTaxInvoices(client: ReturnType<typeof adminClient>, tenantId: string) {
    return this.loadPages(async (offset) => {
      const { data, error } = await client.rpc("tenant_tax_invoices_query", {
        p_tenant_id: tenantId,
        p_filters: { includeDetails: true },
        p_limit: pageSize,
        p_offset: offset,
      });
      if (error) throw new ServiceUnavailableException("Invoice report data is unavailable.");
      const page = parseTaxInvoicePage(data);
      if (!page) throw new ServiceUnavailableException("Invoice report data is unavailable.");
      return page;
    });
  }

  private async loadPages<T>(load: (offset: number) => Promise<{ total: number; items: T[] }>): Promise<PageResult<T>> {
    const items: T[] = [];
    let offset = 0;
    let total: number | undefined;
    do {
      const page = await load(offset);
      total = page.total;
      items.push(...page.items);
      offset += pageSize;
      if (page.items.length === 0) break;
    } while (total !== undefined && items.length < total && items.length < maxRecords);
    return { items: items.slice(0, maxRecords), truncated: total !== undefined && items.length < total };
  }
}

function isSection(value: string): value is ReportSection {
  return value === "leads" || value === "sales" || value === "payments" || value === "customers" || value === "geography";
}
