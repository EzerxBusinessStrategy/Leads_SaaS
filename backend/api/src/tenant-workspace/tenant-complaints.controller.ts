import { Body, Controller, Get, Headers, Param, Patch, Post, UnauthorizedException } from "@nestjs/common";
import { TenantComplaintsService } from "./tenant-complaints.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantComplaintsController {
  constructor(private readonly complaints: TenantComplaintsService) {}

  @Get("complaints")
  list(@Headers("authorization") authorization?: string) {
    return this.complaints.list(bearerToken(authorization));
  }

  @Get("complaints/:code")
  get(@Param("code") code: string, @Headers("authorization") authorization?: string) {
    return this.complaints.get(bearerToken(authorization), code);
  }

  @Post("complaints/:code/replies")
  reply(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.complaints.reply(bearerToken(authorization), code, body ?? {});
  }

  @Patch("complaints/:code")
  update(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.complaints.update(bearerToken(authorization), code, body ?? {});
  }
}

@Controller("api/v1/public")
export class PublicComplaintsController {
  constructor(private readonly complaints: TenantComplaintsService) {}

  @Get("complaints/:slug")
  company(@Param("slug") slug: string) {
    return this.complaints.publicCompany(slug);
  }

  @Post("complaints/:slug")
  create(@Param("slug") slug: string, @Body() body: Record<string, unknown>) {
    return this.complaints.publicCreate(slug, body ?? {});
  }

  @Post("complaints/:slug/status")
  status(@Param("slug") slug: string, @Body() body: Record<string, unknown>) {
    return this.complaints.publicStatus(slug, body ?? {});
  }

  @Post("complaints/:slug/replies")
  reply(@Param("slug") slug: string, @Body() body: Record<string, unknown>) {
    return this.complaints.publicReply(slug, body ?? {});
  }
}
