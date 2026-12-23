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
import { TenantOrderTrackingService } from "./tenant-order-tracking.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantOrderTrackingController {
  constructor(private readonly orders: TenantOrderTrackingService) {}

  @Get("order-tracking/eligible-quotations")
  eligibleQuotations(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.orders.listEligibleQuotations(bearerToken(authorization), query ?? {});
  }

  @Get("order-tracking/prefill/:quotationCode")
  prefill(@Param("quotationCode") quotationCode: string, @Headers("authorization") authorization?: string) {
    return this.orders.prefill(bearerToken(authorization), quotationCode);
  }

  @Get("order-tracking/workflow")
  workflow(@Headers("authorization") authorization?: string) {
    return this.orders.getWorkflow(bearerToken(authorization));
  }

  @Post("order-tracking/workflow")
  saveWorkflow(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.orders.saveWorkflow(bearerToken(authorization), body ?? {});
  }

  @Get("order-tracking/invoice-settings")
  invoiceSettings(@Headers("authorization") authorization?: string) {
    return this.orders.getInvoiceSettings(bearerToken(authorization));
  }

  @Post("order-tracking/invoice-settings")
  saveInvoiceSettings(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.orders.saveInvoiceSettings(bearerToken(authorization), body ?? {});
  }

  @Get("order-tracking/invoice-eligible")
  invoiceEligible(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.orders.listEligibleInvoiceOrders(bearerToken(authorization), query ?? {});
  }

  @Get("order-tracking/:code/invoice-prefill")
  invoicePrefill(@Param("code") code: string, @Headers("authorization") authorization?: string) {
    return this.orders.prefillInvoice(bearerToken(authorization), code);
  }

  @Post("order-tracking/:code/invoice")
  generateInvoice(@Param("code") code: string, @Headers("authorization") authorization?: string) {
    return this.orders.generateInvoice(bearerToken(authorization), code);
  }

  @Post("order-tracking/:code/invoice-sent")
  markInvoiceSent(@Param("code") code: string, @Headers("authorization") authorization?: string) {
    return this.orders.markInvoiceSent(bearerToken(authorization), code);
  }

  @Get("order-tracking")
  list(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.orders.list(bearerToken(authorization), query ?? {});
  }

  @Post("order-tracking")
  create(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.orders.create(bearerToken(authorization), body ?? {});
  }

  @Get("order-tracking/:code")
  get(@Param("code") code: string, @Headers("authorization") authorization?: string) {
    return this.orders.get(bearerToken(authorization), code);
  }

  @Patch("order-tracking/:code")
  update(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.orders.updateOrder(bearerToken(authorization), code, body ?? {});
  }

  @Patch("order-tracking/:code/stages/:stageKey")
  updateStage(
    @Param("code") code: string,
    @Param("stageKey") stageKey: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.orders.updateStage(bearerToken(authorization), code, stageKey, body ?? {});
  }
}
