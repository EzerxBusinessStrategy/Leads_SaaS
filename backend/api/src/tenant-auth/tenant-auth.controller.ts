import { Body, Controller, Get, Headers, Post, UnauthorizedException } from "@nestjs/common";
import { TenantAuthService } from "./tenant-auth.service.js";

@Controller("api/v1/tenant/auth")
export class TenantAuthController {
  constructor(private readonly auth: TenantAuthService) {}

  private token(header?: string) {
    if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
    return header.slice(7);
  }

  @Post("password") password(@Body() body: Record<string, unknown>) {
    return this.auth.password(body ?? {});
  }

  @Post("refresh") refresh(@Body() body: Record<string, unknown>) {
    return this.auth.refresh(body ?? {});
  }

  @Get("me") me(@Headers("authorization") authorization?: string) {
    return this.auth.me(this.token(authorization));
  }

  @Post("password-change") changePassword(
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.auth.changePassword(this.token(authorization), body ?? {});
  }

  @Post("logout") logout(@Headers("authorization") authorization?: string) {
    return this.auth.logout(this.token(authorization));
  }
}
