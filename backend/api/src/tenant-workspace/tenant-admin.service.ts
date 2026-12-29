import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { hashPassword } from "../tenant-auth/password-hash.js";
import {
  isUuid,
  readActivityLogFilters,
  readApiLogFilters,
  readEmployeeAccess,
  readEmployeeCreate,
  readSignatureCreate,
} from "./tenant-admin-input.js";
import {
  parseTenantActivity,
  parseTenantActivityPage,
  parseTenantApiLogPage,
  parseTenantSignature,
  parseTenantSignatures,
  parseTenantUser,
  parseTenantUsers,
} from "./tenant-admin-records.js";
import { isMissingActivityListSignature, pageActivityEvents } from "./tenant-activity-query.js";
import { isMissingApiLogStore } from "./tenant-api-log.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const known = {
  invalid_user: "Enter valid user details.",
  email_taken: "A user with that email already exists.",
  invalid_signature: "Choose a valid PNG signature.",
  invalid_activity_filter: "Choose valid activity log filters.",
  invalid_api_log_filter: "Choose valid API log filters.",
};

@Injectable()
export class TenantAdminService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known, conflict: known.email_taken });
  }

  async listUsers(token: string) {
    const { session } = await this.auth.requireCompanyAdmin(token);
    const { data, error } = await adminClient().rpc("tenant_users_list", { p_tenant_id: session.tenantId });
    if (error) this.fail(error, "Workspace users are unavailable.");
    const users = parseTenantUsers(data);
    if (!users) throw new ServiceUnavailableException("Workspace users are unavailable.");
    return { users };
  }

  async createUser(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.requireCompanyAdmin(token, "write");
    const grants = await this.auth.entitlements(token);
    const input = readEmployeeCreate(body, grants.featurePaths);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_user_create", {
      p_tenant_id: session.tenantId,
      p_name: input.name,
      p_email: input.email,
      p_password_hash: await hashPassword(input.password),
      p_feature_paths: input.featurePaths,
      p_created_by: session.adminEmail,
    });
    if (error) this.fail(error, "The user could not be created.");
    const user = parseTenantUser(data);
    if (!user) throw new ServiceUnavailableException("The user could not be created.");
    await this.auth.recordCompanyAudit(
      session.tenantId,
      session.adminEmail,
      "Workspace user created",
      user.email,
      `${session.adminName} created ${user.name} and granted ${user.featurePaths.length} pages.`,
    );
    return { user };
  }

  async setUserAccess(token: string, userId: string, body: Record<string, unknown>) {
    const { session } = await this.auth.requireCompanyAdmin(token, "write");
    if (!isUuid(userId)) throw new NotFoundException("User not found.");
    const grants = await this.auth.entitlements(token);
    const featurePaths = readEmployeeAccess(body, grants.featurePaths);
    if (typeof featurePaths === "string") throw new BadRequestException(featurePaths);
    const { data, error } = await adminClient().rpc("tenant_user_set_access", {
      p_tenant_id: session.tenantId,
      p_user_id: userId,
      p_feature_paths: featurePaths,
    });
    if (error) this.fail(error, "User access could not be saved.");
    if (data === null) throw new NotFoundException("User not found.");
    const user = parseTenantUser(data);
    if (!user) throw new ServiceUnavailableException("User access could not be saved.");
    await this.auth.recordCompanyAudit(
      session.tenantId,
      session.adminEmail,
      "Workspace user access updated",
      user.email,
      `${session.adminName} updated page access for ${user.name}.`,
    );
    return { user };
  }

  async listLogs(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.requireCompanyAdmin(token);
    const filters = readActivityLogFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const filtered = await adminClient().rpc("tenant_activity_list", {
      p_tenant_id: session.tenantId,
      p_search: filters.search ?? null,
      p_actor: filters.actor ?? null,
      p_module: filters.module ?? null,
      p_action: filters.action ?? null,
      p_from: filters.from ?? null,
      p_to: filters.to ?? null,
      p_timezone: filters.timezone ?? null,
      p_limit: filters.limit,
      p_offset: filters.offset,
    });
    if (filtered.error && isMissingActivityListSignature(filtered.error)) {
      const legacy = await adminClient().rpc("tenant_activity_list", { p_tenant_id: session.tenantId });
      if (legacy.error) this.fail(legacy.error, "Workspace activity is unavailable.");
      const events = parseTenantActivity(legacy.data);
      if (!events) throw new ServiceUnavailableException("Workspace activity is unavailable.");
      return pageActivityEvents(events, filters);
    }
    if (filtered.error) this.fail(filtered.error, "Workspace activity is unavailable.");
    const page = parseTenantActivityPage(filtered.data);
    if (!page) throw new ServiceUnavailableException("Workspace activity is unavailable.");
    return page;
  }

  async listApiLogs(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.requireCompanyAdmin(token);
    const filters = readApiLogFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const listed = await adminClient().rpc("tenant_api_request_log_list", {
      p_tenant_id: session.tenantId,
      p_search: filters.search ?? null,
      p_actor: filters.actor ?? null,
      p_method: filters.method ?? null,
      p_status: filters.status ?? null,
      p_from: filters.from ?? null,
      p_to: filters.to ?? null,
      p_timezone: filters.timezone ?? null,
      p_limit: filters.limit,
      p_offset: filters.offset,
    });
    if (listed.error && isMissingApiLogStore(listed.error)) {
      throw new ServiceUnavailableException("API logs are unavailable until the API log store is applied.");
    }
    if (listed.error) this.fail(listed.error, "API logs are unavailable.");
    const page = parseTenantApiLogPage(listed.data);
    if (!page) throw new ServiceUnavailableException("API logs are unavailable.");
    return page;
  }

  async recordApiLog(input: {
    tenantId: string;
    actor: string;
    method: string;
    path: string;
    statusCode: number;
    durationMs: number;
  }) {
    try {
      const written = await adminClient().rpc("tenant_api_request_log_write", {
        p_tenant_id: input.tenantId,
        p_actor: input.actor,
        p_method: input.method,
        p_path: input.path,
        p_status_code: input.statusCode,
        p_duration_ms: Math.min(Math.max(Math.round(input.durationMs), 0), 600000),
      });
      if (written.error && !isMissingApiLogStore(written.error)) return;
    } catch {
      // Request handling stays available when the API log store is not yet applied.
    }
  }

  async listSignatures(token: string) {
    const { session } = await this.auth.workspaceAccess(token);
    const { data, error } = await adminClient().rpc("tenant_signatures_list", { p_tenant_id: session.tenantId });
    if (error) this.fail(error, "Signature stamps are unavailable.");
    const stamps = parseTenantSignatures(data);
    if (!stamps) throw new ServiceUnavailableException("Signature stamps are unavailable.");
    return { stamps };
  }

  async createSignature(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.requireCompanyAdmin(token, "write");
    const input = readSignatureCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_signature_create", {
      p_tenant_id: session.tenantId,
      p_label: input.label,
      p_file_name: input.fileName,
      p_png_base64: input.pngBase64,
      p_is_default: input.isDefault,
      p_created_by: session.adminEmail,
    });
    if (error) this.fail(error, "The signature could not be saved.");
    const stamp = parseTenantSignature(data);
    if (!stamp) throw new ServiceUnavailableException("The signature could not be saved.");
    await this.auth.recordCompanyAudit(
      session.tenantId,
      session.adminEmail,
      "Signature stamp uploaded",
      stamp.label,
      `${session.adminName} uploaded signature ${stamp.label}.`,
    );
    return { stamp };
  }

  async setDefaultSignature(token: string, stampId: string) {
    const { session } = await this.auth.requireCompanyAdmin(token, "write");
    if (!isUuid(stampId)) throw new NotFoundException("Signature not found.");
    const { data, error } = await adminClient().rpc("tenant_signature_set_default", {
      p_tenant_id: session.tenantId,
      p_stamp_id: stampId,
    });
    if (error) this.fail(error, "The default signature could not be saved.");
    if (data === null) throw new NotFoundException("Signature not found.");
    const stamp = parseTenantSignature(data);
    if (!stamp) throw new ServiceUnavailableException("The default signature could not be saved.");
    await this.auth.recordCompanyAudit(
      session.tenantId,
      session.adminEmail,
      "Default signature changed",
      stamp.label,
      `${session.adminName} set ${stamp.label} as the default signature.`,
    );
    return { stamp };
  }

  async deleteSignature(token: string, stampId: string) {
    const { session } = await this.auth.requireCompanyAdmin(token, "write");
    if (!isUuid(stampId)) throw new NotFoundException("Signature not found.");
    const { data, error } = await adminClient().rpc("tenant_signature_delete", {
      p_tenant_id: session.tenantId,
      p_stamp_id: stampId,
    });
    if (error) this.fail(error, "The signature could not be deleted.");
    if (data !== true) throw new NotFoundException("Signature not found.");
    await this.auth.recordCompanyAudit(
      session.tenantId,
      session.adminEmail,
      "Signature stamp deleted",
      stampId,
      `${session.adminName} deleted a signature stamp.`,
    );
    return { deleted: true };
  }
}
