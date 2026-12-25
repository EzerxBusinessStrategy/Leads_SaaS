import { BadRequestException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { parseWorkspaceSettings } from "./customer-records.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";
import { readWorkspaceSettings } from "./workspace-settings-input.js";

@Injectable()
export class TenantSettingsService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known: { invalid_settings: "Enter valid organization settings." } });
  }

  async get(token: string) {
    const { session } = await this.auth.workspaceAccess(token, "settings");
    const { data, error } = await adminClient().rpc("tenant_workspace_settings_get", {
      p_tenant_id: session.tenantId,
    });
    if (error) this.fail(error, "Workspace settings are unavailable.");
    const settings = parseWorkspaceSettings(data);
    if (!settings) throw new ServiceUnavailableException("Workspace settings are unavailable.");
    return { settings };
  }

  async save(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "settings", "write");
    const input = readWorkspaceSettings(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_workspace_settings_save", {
      p_tenant_id: session.tenantId,
      p_settings: input,
    });
    if (error) this.fail(error, "Workspace settings could not be saved.");
    const settings = parseWorkspaceSettings(data);
    if (!settings) throw new ServiceUnavailableException("Workspace settings could not be saved.");
    return { settings };
  }
}
