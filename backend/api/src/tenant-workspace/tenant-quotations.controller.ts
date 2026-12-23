import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from "@nestjs/common";
import { TenantQuotationsService } from "./tenant-quotations.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantQuotationsController {
  constructor(private readonly quotations: TenantQuotationsService) {}

  @Get("quotations")
  list(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.quotations.list(bearerToken(authorization), query ?? {});
  }

  @Post("quotations")
  create(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.quotations.create(bearerToken(authorization), body ?? {});
  }

  @Patch("quotations/:code")
  update(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.quotations.update(bearerToken(authorization), code, body ?? {});
  }

  @Delete("quotations/:code")
  remove(@Param("code") code: string, @Headers("authorization") authorization?: string) {
    return this.quotations.remove(bearerToken(authorization), code);
  }

  @Post("quotations/:code/status")
  setStatus(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.quotations.setStatus(bearerToken(authorization), code, body ?? {});
  }

  @Post("quotations/:code/proforma-decision")
  recordProformaDecision(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.quotations.recordProformaDecision(bearerToken(authorization), code, body ?? {});
  }
}
