import { Body, Controller, Get, Headers, Param, Patch, Post, UnauthorizedException } from "@nestjs/common";
import { TenantCustomersService } from "./tenant-customers.service.js";

function bearerToken(header?: string) {
  if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
  return header.slice(7);
}

@Controller("api/v1/tenant")
export class TenantCustomersController {
  constructor(private readonly customers: TenantCustomersService) {}

  @Get("customers")
  list(@Headers("authorization") authorization?: string) {
    return this.customers.list(bearerToken(authorization));
  }

  @Post("customers/accounts")
  createAccount(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.customers.createAccount(bearerToken(authorization), body ?? {});
  }

  @Patch("customers/accounts/:code")
  updateAccount(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.customers.updateAccount(bearerToken(authorization), code, body ?? {});
  }

  @Post("customers/contacts")
  createContact(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.customers.createContact(bearerToken(authorization), body ?? {});
  }

  @Patch("customers/contacts/:code")
  updateContact(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.customers.updateContact(bearerToken(authorization), code, body ?? {});
  }

  @Post("customers/catalog")
  createCatalogItem(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.customers.createCatalogItem(bearerToken(authorization), body ?? {});
  }

  @Patch("customers/catalog/:code")
  updateCatalogItem(
    @Param("code") code: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.customers.updateCatalogItem(bearerToken(authorization), code, body ?? {});
  }
}
