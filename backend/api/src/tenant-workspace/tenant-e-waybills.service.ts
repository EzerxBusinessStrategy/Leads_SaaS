import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import {
  isEWaybillCode,
  readEWaybillCancel,
  readEWaybillCreate,
  readEWaybillFilters,
  readEWaybillPaging,
  readEWaybillTransport,
  readEligibleFilters,
} from "./e-waybill-input.js";
import { parseEWaybillPage, parseEligibleInvoicePage, parseTenantEWaybill } from "./e-waybill-records.js";
import { readPaging } from "./invoicing-input.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const knownFailures = {
  invoice_not_issued: "Only issued tax invoices can have an e-way bill.",
  e_waybill_exists: "This tax invoice already has an active e-way bill.",
  ewb_number_exists: "This e-way bill number is already registered.",
  e_waybill_not_active: "This e-way bill is already cancelled.",
  invalid_valid_until: "The valid-until date must be on or after the e-way bill date.",
};
const duplicate = "This e-way bill number or tax invoice is already registered.";

/** E-way bills belong to the operations module, like e-invoices. */
@Injectable()
export class TenantEWaybillsService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { conflict: duplicate, known: knownFailures });
  }

  async list(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations");
    const filters = readEWaybillFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readEWaybillPaging(query);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_e_waybills_query", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "E-way bills are unavailable.");
    const page = parseEWaybillPage(data);
    if (!page) throw new ServiceUnavailableException("E-way bills are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  /** Issued tax invoices without an active e-way bill; needs only the operations module. */
  async listEligibleInvoices(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations");
    const filters = readEligibleFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readPaging(query, 20, 50);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_e_waybill_eligible_invoices", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "Tax invoices are unavailable.");
    const page = parseEligibleInvoicePage(data);
    if (!page) throw new ServiceUnavailableException("Tax invoices are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  async create(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations", "write");
    const input = readEWaybillCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_e_waybill_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_payload: input,
    });
    if (error) this.fail(error, "The e-way bill could not be saved.");
    if (data === null) throw new NotFoundException("Tax invoice not found.");
    const eWaybill = parseTenantEWaybill(data);
    if (!eWaybill) throw new ServiceUnavailableException("The e-way bill could not be saved.");
    return eWaybill;
  }

  async updateTransport(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations", "write");
    if (!isEWaybillCode(code)) throw new NotFoundException("E-way bill not found.");
    const input = readEWaybillTransport(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_e_waybill_update", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_payload: input,
    });
    if (error) this.fail(error, "The e-way bill could not be saved.");
    if (data === null) throw new NotFoundException("E-way bill not found.");
    const eWaybill = parseTenantEWaybill(data);
    if (!eWaybill) throw new ServiceUnavailableException("The e-way bill could not be saved.");
    return eWaybill;
  }

  async cancel(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations", "write");
    if (!isEWaybillCode(code)) throw new NotFoundException("E-way bill not found.");
    const input = readEWaybillCancel(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_e_waybill_cancel", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_reason: input.reason,
    });
    if (error) this.fail(error, "The e-way bill could not be cancelled.");
    if (data === null) throw new NotFoundException("E-way bill not found.");
    const eWaybill = parseTenantEWaybill(data);
    if (!eWaybill) throw new ServiceUnavailableException("The e-way bill could not be cancelled.");
    return eWaybill;
  }
}