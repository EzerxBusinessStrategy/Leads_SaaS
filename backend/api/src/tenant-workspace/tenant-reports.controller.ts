import { Controller, Get, Headers, Param, UnauthorizedException } from "@nestjs/common";
import { TenantReportsService } from "./tenant-reports.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantReportsController {
  constructor(private readonly reports: TenantReportsService) {}

  @Get("reports/:section")
  report(@Param("section") section: string, @Headers("authorization") authorization?: string) {
    return this.reports.report(bearerToken(authorization), section);
  }
}
