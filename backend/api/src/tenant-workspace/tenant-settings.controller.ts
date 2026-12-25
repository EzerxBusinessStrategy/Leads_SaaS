import { Body, Controller, Get, Headers, Patch, UnauthorizedException } from "@nestjs/common";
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
}
