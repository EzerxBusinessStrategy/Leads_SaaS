import { BadRequestException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import {
  readCreditNoteCreate,
  readCreditNoteFilters,
  readCreditNotePaging,
  readEligibleInvoicePaging,
} from "./credit-note-input.js";
import {
  parseCreditNotePage,
  parseEligibleCreditInvoicePage,
  parseTenantCreditNote,
} from "./credit-note-records.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const knownFailures = {
  invalid_invoice: "Choose an existing issued tax invoice for this credit note.",
  invoice_cancelled: "A cancelled tax invoice cannot receive a credit note.",
  invalid_amount: "Enter a credit amount greater than zero.",
  invalid_reason: "Enter the reason for this credit note.",
  invalid_date: "Choose a valid credit note date.",
  credit_exceeds_remaining: "The credit amount cannot be more than the remaining invoice total.",
};

/** Credit notes are sales documents: the module gate is the same as for tax invoices. */
@Injectable()
export class TenantCreditNotesService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known: knownFailures });
  }

  async list(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents");
    const filters = readCreditNoteFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readCreditNotePaging(query);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_credit_notes_query", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "Credit notes are unavailable.");
    const page = parseCreditNotePage(data);
    if (!page) throw new ServiceUnavailableException("Credit notes are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  async listEligibleInvoices(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents");
    const paging = readEligibleInvoicePaging(query);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_credit_notes_eligible_invoices", {
      p_tenant_id: session.tenantId,
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "Issued tax invoices are unavailable.");
    const page = parseEligibleCreditInvoicePage(data);
    if (!page) throw new ServiceUnavailableException("Issued tax invoices are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  async create(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    const input = readCreditNoteCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_credit_note_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_credit_note: input,
    });
    if (error) this.fail(error, "The credit note could not be saved.");
    const creditNote = parseTenantCreditNote(data);
    if (!creditNote) throw new ServiceUnavailableException("The credit note could not be saved.");
    return creditNote;
  }
}
