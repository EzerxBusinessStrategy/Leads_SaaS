import { Controller, Get, Headers, UnauthorizedException } from "@nestjs/common";
import { TenantAuthService } from "./tenant-auth.service.js";

@Controller("api/v1/tenant")
export class TenantUsageController {
  constructor(private readonly auth: TenantAuthService) {}

  @Get("usage")
  usage(@Headers("authorization") authorization?: string) {
    if (!authorization?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
    return this.auth.usage(authorization.slice(7));
  }
}
