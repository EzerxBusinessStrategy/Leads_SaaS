import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import {
  isEInvoiceCode,
  readEInvoiceCancel,
  readEInvoiceCreate,
  readEInvoiceFilters,
  readPaging,
  readTaxInvoiceCreate,
  readTaxInvoiceFilters,
} from "./invoicing-input.js";
import {
  parseEInvoicePage,
  parseTaxInvoicePage,
  parseTenantEInvoice,
  parseTenantTaxInvoice,
} from "./invoicing-records.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const knownFailures = {
  invalid_lead: "Choose an existing lead for this invoice.",
  invoice_not_issued: "Only issued tax invoices can be registered as e-invoices.",
  e_invoice_not_active: "This e-invoice is already cancelled.",
};
const duplicateRegistration = "This tax invoice already has an active e-invoice.";

@Injectable()
export class TenantInvoicingService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { conflict: duplicateRegistration, known: knownFailures });
  }

  async listTaxInvoices(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents");
    const filters = readTaxInvoiceFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readPaging(query, 25, 200);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_tax_invoices_query", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "Tax invoices are unavailable.");
    const page = parseTaxInvoicePage(data);
    if (!page) throw new ServiceUnavailableException("Tax invoices are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  /**
   * Issued tax invoices that do not yet have an active e-invoice. The e-invoice module reads this
   * list; it needs no access to the full sales-documents module.
   */
  async listEligibleTaxInvoices(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations");
    const filters = readTaxInvoiceFilters({ search: query.search, leadCode: query.leadCode });
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readPaging(query, 20, 50);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_tax_invoices_query", {
      p_tenant_id: session.tenantId,
      p_filters: { ...filters, eligible: true },
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "Tax invoices are unavailable.");
    const page = parseTaxInvoicePage(data);
    if (!page) throw new ServiceUnavailableException("Tax invoices are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  async createTaxInvoice(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    const input = readTaxInvoiceCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_tax_invoice_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_invoice: input,
    });
    if (error) this.fail(error, "The tax invoice could not be saved.");
    const invoice = parseTenantTaxInvoice(data);
    if (!invoice) throw new ServiceUnavailableException("The tax invoice could not be saved.");
    return invoice;
  }

  async listEInvoices(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations");
    const filters = readEInvoiceFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readPaging(query, 25, 100);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_e_invoices_query", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "E-invoices are unavailable.");
    const page = parseEInvoicePage(data);
    if (!page) throw new ServiceUnavailableException("E-invoices are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  async createEInvoice(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations", "write");
    const input = readEInvoiceCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_e_invoice_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_payload: input,
    });
    if (error) this.fail(error, "The e-invoice could not be saved.");
    if (data === null) throw new NotFoundException("Tax invoice not found.");
    const eInvoice = parseTenantEInvoice(data);
    if (!eInvoice) throw new ServiceUnavailableException("The e-invoice could not be saved.");
    return eInvoice;
  }

  async cancelEInvoice(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations", "write");
    if (!isEInvoiceCode(code)) throw new NotFoundException("E-invoice not found.");
    const input = readEInvoiceCancel(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_e_invoice_cancel", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_reason: input.reason,
    });
    if (error) this.fail(error, "The e-invoice could not be cancelled.");
    if (data === null) throw new NotFoundException("E-invoice not found.");
    const eInvoice = parseTenantEInvoice(data);
    if (!eInvoice) throw new ServiceUnavailableException("The e-invoice could not be cancelled.");
    return eInvoice;
  }
}
