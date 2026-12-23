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
import { TenantDeliveryChallansService } from "./tenant-delivery-challans.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantDeliveryChallansController {
  constructor(private readonly challans: TenantDeliveryChallansService) {}

  @Get("delivery-challans/eligible-tax-invoices")
  eligibleTaxInvoices(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.challans.listEligibleInvoices(bearerToken(authorization), query ?? {});
  }

  @Get("delivery-challans/prefill/:invoiceCode")
  prefill(@Param("invoiceCode") invoiceCode: string, @Headers("authorization") authorization?: string) {
    return this.challans.prefill(bearerToken(authorization), invoiceCode);
  }

  @Get("delivery-challans")
  list(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.challans.list(bearerToken(authorization), query ?? {});
  }

  @Post("delivery-challans")
  create(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.challans.create(bearerToken(authorization), body ?? {});
  }

  @Post("delivery-challans/:code/cancel")
  cancel(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.challans.cancel(bearerToken(authorization), code, body ?? {});
  }
}