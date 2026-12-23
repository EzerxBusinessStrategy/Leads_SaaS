import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import {
  isProformaCode,
  readProformaCreate,
  readProformaFilters,
  readProformaPaging,
  readProformaStatusChange,
} from "./proforma-input.js";
import { parseProformaPage, parseTenantProforma } from "./proforma-records.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const knownFailures = {
  invalid_lead: "Choose an existing lead for this proforma invoice.",
  invalid_quotation: "Choose an existing quotation for this proforma invoice.",
  quotation_rejected: "A rejected quotation cannot be used for a proforma invoice.",
  lead_mismatch: "The selected lead does not match the lead on the quotation.",
  quotation_lead_required: "The quotation needs a lead before a proforma invoice can be created.",
  invalid_customer: "Enter the customer name for this proforma invoice.",
  invalid_amounts: "Enter the subtotal together with the tax amount.",
  invalid_status_change: "That status change is not allowed for this proforma invoice.",
};

/** Proforma invoices are sales documents: the module gate is the same as for quotations and tax invoices. */
@Injectable()
export class TenantProformasService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known: knownFailures });
  }

  async list(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents");
    const filters = readProformaFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readProformaPaging(query);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_proformas_query", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "Proforma invoices are unavailable.");
    const page = parseProformaPage(data);
    if (!page) throw new ServiceUnavailableException("Proforma invoices are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  async create(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    const input = readProformaCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_proforma_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_proforma: input,
    });
    if (error) this.fail(error, "The proforma invoice could not be saved.");
    const proforma = parseTenantProforma(data);
    if (!proforma) throw new ServiceUnavailableException("The proforma invoice could not be saved.");
    return proforma;
  }

  async setStatus(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    if (!isProformaCode(code)) throw new NotFoundException("Proforma invoice not found.");
    const change = readProformaStatusChange(body);
    if (typeof change === "string") throw new BadRequestException(change);
    const { data, error } = await adminClient().rpc("tenant_proforma_set_status", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_status: change.status,
    });
    if (error) this.fail(error, "The proforma invoice status could not be saved.");
    if (data === null) throw new NotFoundException("Proforma invoice not found.");
    const proforma = parseTenantProforma(data);
    if (!proforma) throw new ServiceUnavailableException("The proforma invoice status could not be saved.");
    return proforma;
  }
}