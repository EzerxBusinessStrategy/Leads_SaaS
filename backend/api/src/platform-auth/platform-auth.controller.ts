import { Body, Controller, Get, Headers, Post, UnauthorizedException } from "@nestjs/common";
import { PlatformAuthService } from "./platform-auth.service.js";

@Controller("api/v1/platform/auth")
export class PlatformAuthController {
  constructor(private readonly auth: PlatformAuthService) {}
  private token(header?: string) {
    if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
    return header.slice(7);
  }
  @Post("password") password(@Body() body: Record<string, unknown>) { return this.auth.password(body ?? {}); }
  @Post("otp-request") requestOtp(@Body() body: Record<string, unknown>) { return this.auth.requestOtp(body ?? {}); }
  @Post("otp-verify") verifyOtp(@Body() body: Record<string, unknown>) { return this.auth.verifyOtp(body ?? {}); }
  @Post("refresh") refresh(@Body() body: Record<string, unknown>) { return this.auth.refresh(body ?? {}); }
  @Get("me") me(@Headers("authorization") authorization?: string) { return this.auth.me(this.token(authorization)); }
  @Post("settings") update(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) { return this.auth.update(this.token(authorization), body ?? {}); }
  @Post("logout") logout(@Headers("authorization") authorization?: string) { return this.auth.logout(this.token(authorization)); }
}
