import { Injectable } from "@nestjs/common";
import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import { type Observable, tap } from "rxjs";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { TenantAdminService } from "./tenant-admin.service.js";
import {
  httpStatusFromUnknown,
  shouldRecordTenantApiLog,
  tenantApiRequestPath,
} from "./tenant-api-log.js";

type LoggedRequest = {
  method?: string;
  originalUrl?: string;
  url?: string;
  headers: { authorization?: string };
};

type LoggedResponse = { statusCode?: number };

@Injectable()
export class TenantApiLogInterceptor implements NestInterceptor {
  constructor(
    private readonly auth: TenantAuthService,
    private readonly admin: TenantAdminService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<LoggedRequest>();
    const response = http.getResponse<LoggedResponse>();
    const path = tenantApiRequestPath(request.originalUrl ?? request.url);
    if (!shouldRecordTenantApiLog(request.method, path) || !path) return next.handle();
    const started = Date.now();
    return next.handle().pipe(
      tap({
        next: () => {
          void this.record(request, path, response.statusCode ?? 200, Date.now() - started);
        },
        error: (error: unknown) => {
          void this.record(request, path, httpStatusFromUnknown(error), Date.now() - started);
        },
      }),
    );
  }

  private async record(request: LoggedRequest, path: string, statusCode: number, durationMs: number) {
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) return;
    const session = await this.auth.peekSession(header.slice(7));
    if (!session) return;
    await this.admin.recordApiLog({
      tenantId: session.tenantId,
      actor: session.adminName || session.adminEmail,
      method: (request.method ?? "GET").toUpperCase(),
      path,
      statusCode,
      durationMs,
    });
  }
}
