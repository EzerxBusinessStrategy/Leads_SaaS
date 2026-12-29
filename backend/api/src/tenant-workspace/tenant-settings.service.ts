import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import {
  defaultWorkspaceAppearance,
  isAppearanceAssetKind,
  readAppearanceAsset,
  readLeadPipeline,
  readWorkspaceAppearance,
  readWorkspaceTemplate,
} from "./appearance-input.js";
import {
  defaultLeadPipeline,
  defaultWorkspaceTemplates,
  parseAppearanceAsset,
  parseAppearancePayload,
  parseLeadPipeline,
  parseWorkspaceTemplates,
} from "./appearance-records.js";
import { parseWorkspaceSettings } from "./customer-records.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";
import { readWorkspaceSettings } from "./workspace-settings-input.js";

const known = {
  invalid_settings: "Enter valid organization settings.",
  invalid_appearance: "Enter valid appearance settings.",
  invalid_appearance_asset: "Choose a valid PNG, JPEG, or WebP image.",
  invalid_pipeline: "Enter valid lead stages.",
  pipeline_stage_in_use: "Keep every stage that is still used by a lead.",
  invalid_template: "Enter a valid template.",
};

function missingCustomization(error: RpcError) {
  return error.code === "PGRST202" || error.code === "42883";
}

@Injectable()
export class TenantSettingsService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known });
  }

  async get(token: string) {
    const { session } = await this.auth.workspaceAccess(token);
    const { data, error } = await adminClient().rpc("tenant_workspace_settings_get", {
      p_tenant_id: session.tenantId,
    });
    if (error) this.fail(error, "Workspace settings are unavailable.");
    const settings = parseWorkspaceSettings(data);
    if (!settings) throw new ServiceUnavailableException("Workspace settings are unavailable.");
    return { settings };
  }

  async save(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.requireCompanyAdmin(token, "write");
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

  async getAppearance(token: string) {
    const { session } = await this.auth.workspaceAccess(token);
    const { data, error } = await adminClient().rpc("tenant_workspace_appearance_get", {
      p_tenant_id: session.tenantId,
    });
    if (error && missingCustomization(error)) {
      return {
        appearance: defaultWorkspaceAppearance(session.tenantName),
        assets: { logo: false, favicon: false, background: false },
        version: 0,
        updatedAt: null,
        persisted: false,
      };
    }
    if (error) this.fail(error, "Workspace appearance is unavailable.");
    const appearance = parseAppearancePayload(data, session.tenantName);
    if (!appearance) throw new ServiceUnavailableException("Workspace appearance is unavailable.");
    return { ...appearance, persisted: appearance.version > 0 };
  }

  async saveAppearance(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.requireCompanyAdmin(token, "write");
    const appearance = readWorkspaceAppearance(body.appearance ?? body);
    if (typeof appearance === "string") throw new BadRequestException(appearance);
    const { data, error } = await adminClient().rpc("tenant_workspace_appearance_save", {
      p_tenant_id: session.tenantId,
      p_appearance: appearance,
      p_updated_by: session.adminEmail,
    });
    if (error) this.fail(error, "Workspace appearance could not be saved.");
    const saved = parseAppearancePayload(data, session.tenantName);
    if (!saved) throw new ServiceUnavailableException("Workspace appearance could not be saved.");
    await this.auth.recordCompanyAudit(
      session.tenantId,
      session.adminEmail,
      "Workspace appearance updated",
      "Appearance",
      `${session.adminName} saved workspace appearance.`,
    );
    return { ...saved, persisted: true };
  }

  async getAppearanceAsset(token: string, kind: string) {
    const { session } = await this.auth.workspaceAccess(token);
    if (!isAppearanceAssetKind(kind)) throw new NotFoundException("Image not found.");
    const { data, error } = await adminClient().rpc("tenant_workspace_appearance_asset_get", {
      p_tenant_id: session.tenantId,
      p_kind: kind,
    });
    if (error && missingCustomization(error)) throw new NotFoundException("Image not found.");
    if (error) this.fail(error, "Workspace image is unavailable.");
    if (data === null) throw new NotFoundException("Image not found.");
    const asset = parseAppearanceAsset(data);
    if (!asset) throw new ServiceUnavailableException("Workspace image is unavailable.");
    return { asset };
  }

  async saveAppearanceAsset(token: string, kind: string, body: Record<string, unknown>) {
    const { session } = await this.auth.requireCompanyAdmin(token, "write");
    const input = readAppearanceAsset(kind, body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_workspace_appearance_asset_save", {
      p_tenant_id: session.tenantId,
      p_kind: input.kind,
      p_data_base64: input.dataBase64,
    });
    if (error) this.fail(error, "Workspace image could not be saved.");
    const saved = parseAppearancePayload(data, session.tenantName);
    if (!saved) throw new ServiceUnavailableException("Workspace image could not be saved.");
    return { ...saved, persisted: true };
  }

  async getLeadPipeline(token: string) {
    const { session } = await this.auth.workspaceAccess(token);
    const { data, error } = await adminClient().rpc("tenant_lead_pipeline_get", {
      p_tenant_id: session.tenantId,
    });
    if (error && missingCustomization(error)) {
      return { stages: [...defaultLeadPipeline], version: 0, updatedAt: null, persisted: false };
    }
    if (error) this.fail(error, "Lead stages are unavailable.");
    const pipeline = parseLeadPipeline(data);
    if (!pipeline) throw new ServiceUnavailableException("Lead stages are unavailable.");
    return { ...pipeline, persisted: pipeline.version > 0 };
  }

  async saveLeadPipeline(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.requireCompanyAdmin(token, "write");
    const stages = readLeadPipeline(body);
    if (typeof stages === "string") throw new BadRequestException(stages);
    const { data, error } = await adminClient().rpc("tenant_lead_pipeline_save", {
      p_tenant_id: session.tenantId,
      p_stages: stages,
      p_updated_by: session.adminEmail,
    });
    if (error) this.fail(error, "Lead stages could not be saved.");
    const pipeline = parseLeadPipeline(data);
    if (!pipeline) throw new ServiceUnavailableException("Lead stages could not be saved.");
    await this.auth.recordCompanyAudit(
      session.tenantId,
      session.adminEmail,
      "Lead stages updated",
      "Workflows",
      `${session.adminName} saved lead stages.`,
    );
    return { ...pipeline, persisted: true };
  }

  async listTemplates(token: string) {
    const { session } = await this.auth.workspaceAccess(token);
    const { data, error } = await adminClient().rpc("tenant_workspace_templates_list", {
      p_tenant_id: session.tenantId,
    });
    if (error && missingCustomization(error)) {
      return { templates: defaultWorkspaceTemplates, persisted: false };
    }
    if (error) this.fail(error, "Templates are unavailable.");
    const templates = parseWorkspaceTemplates(data);
    if (!templates) throw new ServiceUnavailableException("Templates are unavailable.");
    return { templates, persisted: templates.some((item) => item.updatedAt) };
  }

  async saveTemplate(token: string, key: string, body: Record<string, unknown>) {
    const { session } = await this.auth.requireCompanyAdmin(token, "write");
    const input = readWorkspaceTemplate(key, body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_workspace_template_save", {
      p_tenant_id: session.tenantId,
      p_key: input.key,
      p_template: { title: input.title, body: input.body },
      p_updated_by: session.adminEmail,
    });
    if (error) this.fail(error, "The template could not be saved.");
    const templates = parseWorkspaceTemplates(data);
    if (!templates) throw new ServiceUnavailableException("The template could not be saved.");
    await this.auth.recordCompanyAudit(
      session.tenantId,
      session.adminEmail,
      "Template updated",
      input.title,
      `${session.adminName} saved the ${input.title} template.`,
    );
    return { templates, persisted: true };
  }
}
