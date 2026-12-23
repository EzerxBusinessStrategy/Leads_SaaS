import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  UnauthorizedException,
} from "@nestjs/common";
import { TenantProformasService } from "./tenant-proformas.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantProformasController {
  constructor(private readonly proformas: TenantProformasService) {}

  @Get("proforma-invoices")
  list(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.proformas.list(bearerToken(authorization), query ?? {});
  }

  @Post("proforma-invoices")
  create(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.proformas.create(bearerToken(authorization), body ?? {});
  }

  @Post("proforma-invoices/:code/status")
  setStatus(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.proformas.setStatus(bearerToken(authorization), code, body ?? {});
  }
}