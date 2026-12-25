import { Body, Controller, Get, Headers, Param, Post, UnauthorizedException } from "@nestjs/common";
import { TenantSupportService } from "./tenant-support.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantSupportController {
  constructor(private readonly support: TenantSupportService) {}

  @Get("support")
  list(@Headers("authorization") authorization?: string) {
    return this.support.list(bearerToken(authorization));
  }

  @Post("support")
  create(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.support.create(bearerToken(authorization), body ?? {});
  }

  @Get("support/:code")
  get(@Param("code") code: string, @Headers("authorization") authorization?: string) {
    return this.support.get(bearerToken(authorization), code);
  }

  @Post("support/:code/replies")
  reply(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.support.reply(bearerToken(authorization), code, body ?? {});
  }
}
