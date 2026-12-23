import { Controller, Get, Headers, Query, UnauthorizedException } from "@nestjs/common";
import { TenantSearchService } from "./tenant-search.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantSearchController {
  constructor(private readonly search: TenantSearchService) {}

  @Get("search")
  list(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.search.search(bearerToken(authorization), query ?? {});
  }
}
