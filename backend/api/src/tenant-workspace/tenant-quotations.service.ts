import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import {
  isQuotationCode,
  readProformaDecision,
  readQuotationCreate,
  readQuotationFilters,
  readQuotationPaging,
  readQuotationStatusChange,
} from "./quotation-input.js";
import { parseQuotationPage, parseTenantQuotation } from "./quotation-records.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const knownFailures = {
  invalid_lead: "Choose an existing lead for this quotation. Create the lead first.",
  invalid_customer: "Enter the customer name for this quotation.",
  invalid_amounts: "Enter the subtotal together with the tax amount.",
  invalid_status_change: "That status change is not allowed for this quotation.",
  quotation_expired: "This quotation has expired, so it can no longer be sent or accepted.",
  quotation_not_draft: "Only a draft quotation can be edited or deleted.",
  quotation_in_use: "This draft is linked to another document, so it cannot be deleted.",
  invalid_decision: "Choose Yes or No.",
};

export type ProformaDecisionResult = {
  quotationCode: string;
  leadCode: string | null;
  decision: "Yes" | "No";
};

function parseProformaDecision(value: unknown): ProformaDecisionResult | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (typeof record.quotationCode !== "string" || !isQuotationCode(record.quotationCode)) return null;
  if (record.leadCode !== null && (typeof record.leadCode !== "string" || !/^LD-\d{1,12}$/.test(record.leadCode))) {
    return null;
  }
  if (record.decision !== "Yes" && record.decision !== "No") return null;
  return {
    quotationCode: record.quotationCode,
    leadCode: record.leadCode === null ? null : record.leadCode,
    decision: record.decision,
  };
}

/** Quotations are sales documents: the module gate is the same as for the other commercial documents. */
@Injectable()
export class TenantQuotationsService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known: knownFailures });
  }

  async list(token: string, query: Record<string, unknown>) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "sales-documents");
    const filters = readQuotationFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readQuotationPaging(query);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_quotations_query", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "Quotations are unavailable.");
    const page = parseQuotationPage(data);
    if (!page) throw new ServiceUnavailableException("Quotations are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  async create(token: string, body: Record<string, unknown>) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    const input = readQuotationCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_quotation_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_quotation: input,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "The quotation could not be saved.");
    const quotation = parseTenantQuotation(data);
    if (!quotation) throw new ServiceUnavailableException("The quotation could not be saved.");
    return quotation;
  }

  async update(token: string, code: string, body: Record<string, unknown>) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    if (!isQuotationCode(code)) throw new NotFoundException("Quotation not found.");
    const input = readQuotationCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_quotation_update", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_quotation: input,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) {
      if (isMissingRpc(error)) {
        throw new ServiceUnavailableException(
          "Draft quotations cannot be edited until the quotation draft migration is applied.",
        );
      }
      this.fail(error, "The quotation could not be saved.");
    }
    if (data === null) throw new NotFoundException("Quotation not found.");
    const quotation = parseTenantQuotation(data);
    if (!quotation) throw new ServiceUnavailableException("The quotation could not be saved.");
    return quotation;
  }

  async remove(token: string, code: string) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    if (!isQuotationCode(code)) throw new NotFoundException("Quotation not found.");
    const { data, error } = await adminClient().rpc("tenant_quotation_delete", {
      p_tenant_id: session.tenantId,
      p_code: code,
    });
    if (error) {
      if (isMissingRpc(error)) {
        throw new ServiceUnavailableException(
          "Draft quotations cannot be deleted until the quotation draft migration is applied.",
        );
      }
      this.fail(error, "The quotation could not be deleted.");
    }
    if (data === null) throw new NotFoundException("Quotation not found.");
    const record = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
    if (!record || record.code !== code || record.deleted !== true) {
      throw new ServiceUnavailableException("The quotation could not be deleted.");
    }
    return { code, deleted: true as const };
  }

  async setStatus(token: string, code: string, body: Record<string, unknown>) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    if (!isQuotationCode(code)) throw new NotFoundException("Quotation not found.");
    const change = readQuotationStatusChange(body);
    if (typeof change === "string") throw new BadRequestException(change);
    const { data, error } = await adminClient().rpc("tenant_quotation_set_status", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_status: change.status,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "The quotation status could not be saved.");
    if (data === null) throw new NotFoundException("Quotation not found.");
    const quotation = parseTenantQuotation(data);
    if (!quotation) throw new ServiceUnavailableException("The quotation status could not be saved.");
    return quotation;
  }

  async recordProformaDecision(token: string, code: string, body: Record<string, unknown>) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    if (!isQuotationCode(code)) throw new NotFoundException("Quotation not found.");
    const change = readProformaDecision(body);
    if (typeof change === "string") throw new BadRequestException(change);
    const actor = (session.adminName || session.adminEmail).slice(0, 160);
    const dedicated = await adminClient().rpc("tenant_quotation_proforma_decision", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_decision: change.decision,
      p_actor: actor,
    });
    if (!dedicated.error) {
      if (dedicated.data === null) throw new NotFoundException("Quotation not found.");
      const recorded = parseProformaDecision(dedicated.data);
      if (!recorded) throw new ServiceUnavailableException("The proforma decision could not be saved.");
      return recorded;
    }
    if (!isMissingRpc(dedicated.error)) this.fail(dedicated.error, "The proforma decision could not be saved.");

    const listed = await adminClient().rpc("tenant_quotations_query", {
      p_tenant_id: session.tenantId,
      p_filters: { search: code },
      p_limit: 500,
      p_offset: 0,
      p_timezone: workspace.defaults.timezone,
    });
    if (listed.error) this.fail(listed.error, "The proforma decision could not be saved.");
    const page = parseQuotationPage(listed.data);
    if (!page) throw new ServiceUnavailableException("The proforma decision could not be saved.");
    const quotation = page.items.find((item) => item.code === code);
    if (!quotation) throw new NotFoundException("Quotation not found.");

    const decision = change.decision === "yes" ? "Yes" : "No";
    const audit = await adminClient().rpc("platform_record_tenant_audit", {
      tenant_id: session.tenantId,
      actor,
      action: "Proforma decision",
      target: quotation.code,
      detail: decision,
    });
    if (audit.error || typeof audit.data !== "string" || audit.data.length === 0) {
      throw new ServiceUnavailableException("The proforma decision could not be saved.");
    }
    return { quotationCode: quotation.code, leadCode: quotation.leadCode, decision };
  }
}

function isMissingRpc(error: RpcError): boolean {
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    (typeof error.message === "string" && /could not find the function/i.test(error.message))
  );
}
