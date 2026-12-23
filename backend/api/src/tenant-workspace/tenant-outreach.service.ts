import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import {
  isOutreachCode,
  readOutreachFilters,
  readOutreachInput,
  readOutreachPaging,
  readOutreachSettingsPatch,
  readOutreachStatusChange,
} from "./outreach-input.js";
import { parseOutreachPage, parseOutreachSettings, parseTenantOutreach } from "./outreach-records.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const knownFailures = {
  invalid_lead: "Choose an existing lead for this outreach.",
  outreach_locked: "This outreach has been marked as sent and can no longer be edited.",
  invalid_status_change: "That status change is not allowed for this outreach.",
};

/** Sales outreach is a sales document: the module gate is the same as for quotations and invoices. */
@Injectable()
export class TenantOutreachService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known: knownFailures });
  }

  async list(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents");
    const filters = readOutreachFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readOutreachPaging(query);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_outreach_query", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "Sales outreach is unavailable.");
    const page = parseOutreachPage(data);
    if (!page) throw new ServiceUnavailableException("Sales outreach is unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  async create(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    const input = readOutreachInput(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_outreach_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_outreach: input,
    });
    if (error) this.fail(error, "The outreach could not be saved.");
    const outreach = parseTenantOutreach(data);
    if (!outreach) throw new ServiceUnavailableException("The outreach could not be saved.");
    return outreach;
  }

  async update(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    if (!isOutreachCode(code)) throw new NotFoundException("Outreach not found.");
    const input = readOutreachInput(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_outreach_update", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_outreach: input,
    });
    if (error) this.fail(error, "The outreach could not be saved.");
    if (data === null) throw new NotFoundException("Outreach not found.");
    const outreach = parseTenantOutreach(data);
    if (!outreach) throw new ServiceUnavailableException("The outreach could not be saved.");
    return outreach;
  }

  async setStatus(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    if (!isOutreachCode(code)) throw new NotFoundException("Outreach not found.");
    const change = readOutreachStatusChange(body);
    if (typeof change === "string") throw new BadRequestException(change);
    const { data, error } = await adminClient().rpc("tenant_outreach_set_status", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_status: change.status,
    });
    if (error) this.fail(error, "The outreach status could not be saved.");
    if (data === null) throw new NotFoundException("Outreach not found.");
    const outreach = parseTenantOutreach(data);
    if (!outreach) throw new ServiceUnavailableException("The outreach status could not be saved.");
    return outreach;
  }

  async settings(token: string) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents");
    const { data, error } = await adminClient().rpc("tenant_outreach_settings_get", {
      p_tenant_id: session.tenantId,
    });
    if (error) this.fail(error, "Sales outreach settings are unavailable.");
    const settings = parseOutreachSettings(data);
    if (!settings) throw new ServiceUnavailableException("Sales outreach settings are unavailable.");
    return settings;
  }

  async saveSettings(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    const patch = readOutreachSettingsPatch(body);
    if (typeof patch === "string") throw new BadRequestException(patch);
    const { data, error } = await adminClient().rpc("tenant_outreach_settings_save", {
      p_tenant_id: session.tenantId,
      p_actor: session.adminEmail,
      p_settings: patch,
    });
    if (error) this.fail(error, "The sales outreach settings could not be saved.");
    const settings = parseOutreachSettings(data);
    if (!settings) throw new ServiceUnavailableException("The sales outreach settings could not be saved.");
    return settings;
  }
}