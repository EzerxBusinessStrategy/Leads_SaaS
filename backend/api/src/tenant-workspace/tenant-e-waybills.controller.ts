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
import { TenantEWaybillsService } from "./tenant-e-waybills.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantEWaybillsController {
  constructor(private readonly eWaybills: TenantEWaybillsService) {}

  @Get("e-waybills/eligible-tax-invoices")
  eligibleTaxInvoices(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.eWaybills.listEligibleInvoices(bearerToken(authorization), query ?? {});
  }

  @Get("e-waybills")
  list(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.eWaybills.list(bearerToken(authorization), query ?? {});
  }

  @Post("e-waybills")
  create(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.eWaybills.create(bearerToken(authorization), body ?? {});
  }

  @Patch("e-waybills/:code")
  updateTransport(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.eWaybills.updateTransport(bearerToken(authorization), code, body ?? {});
  }

  @Post("e-waybills/:code/cancel")
  cancel(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.eWaybills.cancel(bearerToken(authorization), code, body ?? {});
  }
}