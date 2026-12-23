import { Controller, Get, Headers, Param, UnauthorizedException } from "@nestjs/common";
import { TenantLeadJourneyService } from "./tenant-lead-journey.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantLeadJourneyController {
  constructor(private readonly journeys: TenantLeadJourneyService) {}

  @Get("leads/:code/journey")
  journey(@Param("code") code: string, @Headers("authorization") authorization?: string) {
    return this.journeys.get(bearerToken(authorization), code);
  }
}