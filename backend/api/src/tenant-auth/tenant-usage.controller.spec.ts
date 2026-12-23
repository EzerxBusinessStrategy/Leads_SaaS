import { UnauthorizedException } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { TenantUsageController } from "./tenant-usage.controller.js";
import type { TenantAuthService } from "./tenant-auth.service.js";

describe("tenant usage controller", () => {
  it("requires a tenant bearer token", () => {
    const controller = new TenantUsageController({
      usage: async () => ({ slug: "qa-clinic-1524" }),
    } as unknown as TenantAuthService);
    expect(() => controller.usage()).toThrow(UnauthorizedException);
  });

  it("returns usage for the signed-in tenant administrator", async () => {
    const usage = {
      tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
      slug: "qa-clinic-1524",
      apiRequests: 3,
    };
    const controller = new TenantUsageController({
      usage: async (token: string) => {
        expect(token).toBe("tenant-token");
        return usage;
      },
    } as unknown as TenantAuthService);
    await expect(controller.usage("Bearer tenant-token")).resolves.toEqual(usage);
  });
});
