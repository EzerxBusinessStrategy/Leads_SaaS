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
import { TenantInvoicingService } from "./tenant-invoicing.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantInvoicingController {
  constructor(private readonly invoicing: TenantInvoicingService) {}

  @Get("tax-invoices")
  taxInvoices(
    @Query() query: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.invoicing.listTaxInvoices(bearerToken(authorization), query ?? {});
  }

  @Post("tax-invoices")
  createTaxInvoice(
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.invoicing.createTaxInvoice(bearerToken(authorization), body ?? {});
  }

  @Get("e-invoices/eligible-tax-invoices")
  eligibleTaxInvoices(
    @Query() query: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.invoicing.listEligibleTaxInvoices(bearerToken(authorization), query ?? {});
  }

  @Get("e-invoices")
  eInvoices(
    @Query() query: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.invoicing.listEInvoices(bearerToken(authorization), query ?? {});
  }

  @Post("e-invoices")
  createEInvoice(
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.invoicing.createEInvoice(bearerToken(authorization), body ?? {});
  }

  @Post("e-invoices/:code/cancel")
  cancelEInvoice(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.invoicing.cancelEInvoice(bearerToken(authorization), code, body ?? {});
  }
}
