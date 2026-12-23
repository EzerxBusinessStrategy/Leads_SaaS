import { Controller, Get, Headers, UnauthorizedException } from "@nestjs/common";
import { TenantAuthService } from "./tenant-auth.service.js";

@Controller("api/v1/tenant")
export class TenantEntitlementsController {
  constructor(private readonly auth: TenantAuthService) {}

  @Get("entitlements")
  entitlements(@Headers("authorization") authorization?: string) {
    if (!authorization?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
    return this.auth.entitlements(authorization.slice(7));
  }
}
