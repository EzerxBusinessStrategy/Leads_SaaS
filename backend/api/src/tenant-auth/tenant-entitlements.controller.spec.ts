import { UnauthorizedException } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { TenantEntitlementsController } from "./tenant-entitlements.controller.js";
import type { TenantAuthService } from "./tenant-auth.service.js";

describe("tenant entitlements controller", () => {
  it("requires a tenant bearer token", () => {
    const controller = new TenantEntitlementsController({
      entitlements: async () => ({ slug: "qa-clinic-1524" }),
    } as unknown as TenantAuthService);
    expect(() => controller.entitlements()).toThrow(UnauthorizedException);
  });

  it("returns entitlements for the signed-in tenant administrator", async () => {
    const grants = {
      tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
      slug: "qa-clinic-1524",
      moduleIds: ["dashboard", "profile"],
      featurePaths: ["/dashboard", "/settings/profile"],
    };
    const controller = new TenantEntitlementsController({
      entitlements: async (token: string) => {
        expect(token).toBe("tenant-token");
        return grants;
      },
    } as unknown as TenantAuthService);
    await expect(controller.entitlements("Bearer tenant-token")).resolves.toEqual(grants);
  });
});
