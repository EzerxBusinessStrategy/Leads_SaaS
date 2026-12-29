import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from "@nestjs/common";
import { TenantAdminService } from "./tenant-admin.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantAdminController {
  constructor(private readonly admin: TenantAdminService) {}

  @Get("admin/users")
  listUsers(@Headers("authorization") authorization?: string) {
    return this.admin.listUsers(bearerToken(authorization));
  }

  @Post("admin/users")
  createUser(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.admin.createUser(bearerToken(authorization), body ?? {});
  }

  @Patch("admin/users/:id")
  setUserAccess(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.admin.setUserAccess(bearerToken(authorization), id, body ?? {});
  }

  @Get("admin/logs")
  listLogs(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.admin.listLogs(bearerToken(authorization), query ?? {});
  }

  @Get("admin/api-logs")
  listApiLogs(@Query() query: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.admin.listApiLogs(bearerToken(authorization), query ?? {});
  }

  @Get("signatures")
  listSignatures(@Headers("authorization") authorization?: string) {
    return this.admin.listSignatures(bearerToken(authorization));
  }

  @Post("signatures")
  createSignature(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.admin.createSignature(bearerToken(authorization), body ?? {});
  }

  @Patch("signatures/:id/default")
  setDefaultSignature(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.admin.setDefaultSignature(bearerToken(authorization), id);
  }

  @Delete("signatures/:id")
  deleteSignature(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.admin.deleteSignature(bearerToken(authorization), id);
  }
}
