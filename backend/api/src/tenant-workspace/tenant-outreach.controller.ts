import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from "@nestjs/common";
import { TenantOutreachService } from "./tenant-outreach.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantOutreachController {
  constructor(private readonly outreach: TenantOutreachService) {}

  @Get("sales-outreach-settings")
  settings(@Headers("authorization") authorization?: string) {
    return this.outreach.settings(bearerToken(authorization));
  }

  @Patch("sales-outreach-settings")
  saveSettings(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.outreach.saveSettings(bearerToken(authorization), body ?? {});
  }

  @Get("sales-outreach")
  list(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.outreach.list(bearerToken(authorization), query ?? {});
  }

  @Post("sales-outreach")
  create(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.outreach.create(bearerToken(authorization), body ?? {});
  }

  @Patch("sales-outreach/:code")
  update(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.outreach.update(bearerToken(authorization), code, body ?? {});
  }

  @Post("sales-outreach/:code/status")
  setStatus(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.outreach.setStatus(bearerToken(authorization), code, body ?? {});
  }
}