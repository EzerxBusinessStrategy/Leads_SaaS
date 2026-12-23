import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import {
  isChallanCode,
  isChallanInvoiceCode,
  readChallanCancel,
  readChallanCreate,
  readChallanFilters,
  readChallanPaging,
} from "./delivery-challan-input.js";
import {
  parseChallanPage,
  parseChallanPrefill,
  parseEligibleChallanInvoices,
  parseTenantChallan,
} from "./delivery-challan-records.js";
import { readEligibleFilters } from "./e-waybill-input.js";
import { readPaging } from "./invoicing-input.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const knownFailures = {
  invoice_not_issued: "Only issued tax invoices can have a delivery challan.",
  invalid_invoice_line: "A dispatch item refers to an invoice line that does not exist. Reload the invoice and try again.",
  exceeds_invoice_quantity:
    "A dispatch quantity is more than what is left to dispatch on the invoice. Reload the invoice to see the remaining quantities.",
  challan_not_active: "This challan is already cancelled.",
  invalid_challan_items: "Check the dispatch items: each needs a name and a quantity greater than zero.",
};

/** Delivery challans belong to the operations module, like e-invoices and e-way bills. */
@Injectable()
export class TenantDeliveryChallansService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known: knownFailures });
  }

  async list(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations");
    const filters = readChallanFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readChallanPaging(query);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_delivery_challans_query", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "Delivery challans are unavailable.");
    const page = parseChallanPage(data);
    if (!page) throw new ServiceUnavailableException("Delivery challans are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  /** Issued tax invoices a challan can be raised for; needs only the operations module. */
  async listEligibleInvoices(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations");
    const filters = readEligibleFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readPaging(query, 20, 50);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_delivery_challan_eligible_invoices", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "Tax invoices are unavailable.");
    const page = parseEligibleChallanInvoices(data);
    if (!page) throw new ServiceUnavailableException("Tax invoices are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  /** Form data read from the invoice: addresses, contact, references, goods and what is already dispatched. */
  async prefill(token: string, invoiceCode: string) {
    const { session } = await this.auth.workspaceAccess(token, "operations");
    if (!isChallanInvoiceCode(invoiceCode)) throw new NotFoundException("Tax invoice not found.");
    const { data, error } = await adminClient().rpc("tenant_delivery_challan_prefill", {
      p_tenant_id: session.tenantId,
      p_invoice_code: invoiceCode,
    });
    if (error) this.fail(error, "The tax invoice details are unavailable.");
    if (data === null) throw new NotFoundException("Tax invoice not found.");
    const prefill = parseChallanPrefill(data);
    if (!prefill) throw new ServiceUnavailableException("The tax invoice details are unavailable.");
    return prefill;
  }

  async create(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations", "write");
    const input = readChallanCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_delivery_challan_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_payload: input,
    });
    if (error) this.fail(error, "The challan could not be saved.");
    if (data === null) throw new NotFoundException("Tax invoice not found.");
    const challan = parseTenantChallan(data);
    if (!challan) throw new ServiceUnavailableException("The challan could not be saved.");
    return challan;
  }

  async cancel(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations", "write");
    if (!isChallanCode(code)) throw new NotFoundException("Challan not found.");
    const input = readChallanCancel(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_delivery_challan_cancel", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_reason: input.reason,
    });
    if (error) this.fail(error, "The challan could not be cancelled.");
    if (data === null) throw new NotFoundException("Challan not found.");
    const challan = parseTenantChallan(data);
    if (!challan) throw new ServiceUnavailableException("The challan could not be cancelled.");
    return challan;
  }
}