import { Body, Controller, Get, Headers, Param, Patch, Post, UnauthorizedException } from "@nestjs/common";
import { TenantSettingsService } from "./tenant-settings.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantSettingsController {
  constructor(private readonly settings: TenantSettingsService) {}

  @Get("workspace-settings")
  get(@Headers("authorization") authorization?: string) {
    return this.settings.get(bearerToken(authorization));
  }

  @Patch("workspace-settings")
  save(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.settings.save(bearerToken(authorization), body ?? {});
  }

  @Get("workspace-appearance")
  getAppearance(@Headers("authorization") authorization?: string) {
    return this.settings.getAppearance(bearerToken(authorization));
  }

  @Patch("workspace-appearance")
  saveAppearance(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.settings.saveAppearance(bearerToken(authorization), body ?? {});
  }

  @Get("workspace-appearance/assets/:kind")
  getAppearanceAsset(@Param("kind") kind: string, @Headers("authorization") authorization?: string) {
    return this.settings.getAppearanceAsset(bearerToken(authorization), kind);
  }

  @Post("workspace-appearance/assets/:kind")
  saveAppearanceAsset(
    @Param("kind") kind: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.settings.saveAppearanceAsset(bearerToken(authorization), kind, body ?? {});
  }

  @Get("lead-pipeline")
  getLeadPipeline(@Headers("authorization") authorization?: string) {
    return this.settings.getLeadPipeline(bearerToken(authorization));
  }

  @Patch("lead-pipeline")
  saveLeadPipeline(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.settings.saveLeadPipeline(bearerToken(authorization), body ?? {});
  }

  @Get("workspace-templates")
  listTemplates(@Headers("authorization") authorization?: string) {
    return this.settings.listTemplates(bearerToken(authorization));
  }

  @Patch("workspace-templates/:key")
  saveTemplate(
    @Param("key") key: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.settings.saveTemplate(bearerToken(authorization), key, body ?? {});
  }
}
