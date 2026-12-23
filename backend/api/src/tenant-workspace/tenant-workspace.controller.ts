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
import { TenantWorkspaceService } from "./tenant-workspace.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantWorkspaceController {
  constructor(private readonly workspace: TenantWorkspaceService) {}

  @Get("dashboard")
  dashboard(
    @Query() query: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.workspace.dashboard(bearerToken(authorization), query ?? {});
  }

  @Get("leads")
  leads(@Headers("authorization") authorization?: string) {
    return this.workspace.listLeads(bearerToken(authorization));
  }

  @Post("leads")
  createLead(
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.workspace.createLead(bearerToken(authorization), body ?? {});
  }

  @Patch("leads/:code")
  updateLead(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.workspace.updateLead(bearerToken(authorization), code, body ?? {});
  }

  @Get("payments")
  payments(@Headers("authorization") authorization?: string) {
    return this.workspace.listPayments(bearerToken(authorization));
  }

  @Post("payments")
  createPayment(
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.workspace.createPayment(bearerToken(authorization), body ?? {});
  }

  @Patch("payments/:code")
  updatePayment(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.workspace.updatePayment(bearerToken(authorization), code, body ?? {});
  }
}
