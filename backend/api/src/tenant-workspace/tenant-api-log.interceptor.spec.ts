import { of, throwError } from "rxjs";
import { describe, expect, it, vi } from "vitest";
import type { CallHandler, ExecutionContext } from "@nestjs/common";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import type { TenantAdminService } from "./tenant-admin.service.js";
import { TenantApiLogInterceptor } from "./tenant-api-log.interceptor.js";

function contextFor(path: string, method = "GET"): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        method,
        originalUrl: path,
        headers: { authorization: "Bearer session-token" },
      }),
      getResponse: () => ({ statusCode: 201 }),
    }),
  } as unknown as ExecutionContext;
}

describe("tenant API log interceptor", () => {
  it("records a completed tenant request for the verified session", async () => {
    const peekSession = vi.fn(async () => ({
      tenantId: "11111111-1111-4111-8111-111111111111",
      adminName: "Owner",
      adminEmail: "owner@clinic.test",
    }));
    const recordApiLog = vi.fn(async () => undefined);
    const interceptor = new TenantApiLogInterceptor(
      { peekSession } as unknown as TenantAuthService,
      { recordApiLog } as unknown as TenantAdminService,
    );
    const next = { handle: () => of({ ok: true }) } as CallHandler;
    await new Promise<void>((resolve, reject) => {
      interceptor.intercept(contextFor("/api/v1/tenant/leads"), next).subscribe({
        next: () => resolve(),
        error: reject,
      });
    });
    await vi.waitFor(() => {
      expect(recordApiLog).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: "11111111-1111-4111-8111-111111111111",
          actor: "Owner",
          method: "GET",
          path: "/api/v1/tenant/leads",
          statusCode: 201,
        }),
      );
    });
  });

  it("records the error status when the handler fails", async () => {
    const peekSession = vi.fn(async () => ({
      tenantId: "11111111-1111-4111-8111-111111111111",
      adminName: "Owner",
      adminEmail: "owner@clinic.test",
    }));
    const recordApiLog = vi.fn(async () => undefined);
    const interceptor = new TenantApiLogInterceptor(
      { peekSession } as unknown as TenantAuthService,
      { recordApiLog } as unknown as TenantAdminService,
    );
    const next = {
      handle: () => throwError(() => ({ getStatus: () => 404 })),
    } as CallHandler;
    await new Promise<void>((resolve) => {
      interceptor.intercept(contextFor("/api/v1/tenant/leads/missing"), next).subscribe({
        error: () => resolve(),
      });
    });
    await vi.waitFor(() => {
      expect(recordApiLog).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 404 }));
    });
  });

  it("does not record API log list polling", async () => {
    const recordApiLog = vi.fn(async () => undefined);
    const interceptor = new TenantApiLogInterceptor(
      { peekSession: vi.fn() } as unknown as TenantAuthService,
      { recordApiLog } as unknown as TenantAdminService,
    );
    const next = { handle: () => of({ events: [] }) } as CallHandler;
    await new Promise<void>((resolve, reject) => {
      interceptor.intercept(contextFor("/api/v1/tenant/admin/api-logs"), next).subscribe({
        next: () => resolve(),
        error: reject,
      });
    });
    expect(recordApiLog).not.toHaveBeenCalled();
  });
});
