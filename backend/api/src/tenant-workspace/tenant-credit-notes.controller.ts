import { Body, Controller, Get, Headers, Post, Query, UnauthorizedException } from "@nestjs/common";
import { TenantCreditNotesService } from "./tenant-credit-notes.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantCreditNotesController {
  constructor(private readonly creditNotes: TenantCreditNotesService) {}

  @Get("credit-notes/eligible-tax-invoices")
  eligibleTaxInvoices(
    @Query() query: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.creditNotes.listEligibleInvoices(bearerToken(authorization), query ?? {});
  }

  @Get("credit-notes")
  list(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.creditNotes.list(bearerToken(authorization), query ?? {});
  }

  @Post("credit-notes")
  create(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.creditNotes.create(bearerToken(authorization), body ?? {});
  }
}
