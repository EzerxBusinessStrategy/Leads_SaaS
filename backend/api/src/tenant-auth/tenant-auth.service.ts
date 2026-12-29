import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { createClient } from "@supabase/supabase-js";
import {
  featureModuleByPath,
  parseTenantEntitlements,
  type TenantEntitlementAssignment,
} from "../platform-dashboard/tenant-entitlements.js";
import { parseWorkspaceState, workspaceRefusal } from "../platform-dashboard/subscription-lifecycle.js";
import { attachTenantUsageIdentity, parseTenantUsage } from "../platform-dashboard/tenant-usage.js";
import { hashPassword, verifyPassword } from "./password-hash.js";
import { createSessionToken, hashSessionToken } from "./session-token.js";
import { readTenantAdminLoginRecord, readTenantAdminSession, type TenantAdminSession } from "./tenant-session.js";

const clientOptions = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
const ACCESS_TTL_SECONDS = 60 * 60;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type Credentials = { email?: unknown; password?: unknown; refreshToken?: unknown; newPassword?: unknown };

@Injectable()
export class TenantAuthService {
  private dummyHash: Promise<string> | undefined;

  private clients() {
    const url = process.env.SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;
    if (!url || !secret) throw new ServiceUnavailableException("Authentication is not configured.");
    return { admin: createClient(url, secret, clientOptions) };
  }

  private text(value: unknown, max = 254): string {
    if (typeof value !== "string" || !value || value.length > max) throw new BadRequestException("Invalid request.");
    return value;
  }

  private email(value: unknown): string {
    const email = this.text(value).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException("Invalid request.");
    return email;
  }

  private placeholderHash() {
    this.dummyHash ??= hashPassword("invalid-placeholder-password");
    return this.dummyHash;
  }

  async password(body: Credentials) {
    const email = this.email(body.email);
    const password = this.text(body.password, 1024);
    const record = await this.loginRecord(email);
    const storedHash = record?.passwordHash ?? (await this.placeholderHash());
    const matches = await verifyPassword(password, storedHash);
    if (!record || !record.passwordHash || record.status === "suspended" || !matches) {
      throw new UnauthorizedException("Invalid sign-in details.");
    }
    const tokens = await this.issueSession(record.role, record.adminId);
    const session = await this.membership(record.role, record.adminId);
    await this.recordAudit(
      session.tenantId,
      session.adminEmail,
      session.role === "employee" ? "Workspace user signed in" : "Tenant administrator signed in",
      session.slug,
      `${session.adminName} signed in to the tenant workspace.`,
    );
    return {
      ...tokens,
      mustChangePassword: session.mustChangePassword,
    };
  }

  async refresh(body: Credentials) {
    const refreshToken = this.text(body.refreshToken, 4096);
    const accessToken = createSessionToken();
    const nextRefreshToken = createSessionToken();
    const accessExpires = new Date(Date.now() + ACCESS_TTL_SECONDS * 1000);
    const refreshExpires = new Date(Date.now() + REFRESH_TTL_MS);
    const { admin } = this.clients();
    const { data, error } = await admin.rpc("tenant_admin_refresh_session", {
      refresh_token_hash: hashSessionToken(refreshToken),
      next_access_token_hash: hashSessionToken(accessToken),
      next_refresh_token_hash: hashSessionToken(nextRefreshToken),
      access_expires_at: accessExpires.toISOString(),
      refresh_expires_at: refreshExpires.toISOString(),
    });
    if (error) throw new ServiceUnavailableException("Tenant sign-in is unavailable.");
    const session = readTenantAdminSession(typeof data === "string" ? parseJson(data) : data);
    if (!session) throw new UnauthorizedException("Session expired.");
    return {
      accessToken,
      refreshToken: nextRefreshToken,
      expiresIn: ACCESS_TTL_SECONDS,
    };
  }

  async me(token: string) {
    const session = await this.authorize(token);
    return {
      email: session.adminEmail,
      name: session.adminName,
      tenantName: session.tenantName,
      slug: session.slug,
      planName: session.planName,
      status: session.status,
      mustChangePassword: session.mustChangePassword,
      role: session.role === "employee" ? "Employee" : "Company admin",
      featurePaths: session.role === "employee" ? session.featurePaths : [],
      workspace: await this.loadWorkspaceState(session.tenantId),
    };
  }

  async entitlements(token: string) {
    const session = await this.authorize(token, false);
    return this.grantsForSession(session, await this.loadEntitlements(session.tenantId));
  }

  /**
   * Resolves the tenant from a verified administrator session and, when `moduleId` is given,
   * confirms the platform granted that module to the tenant. Tenant business endpoints use this
   * before touching tenant-owned rows; the tenant ID never comes from the client.
   *
   * The platform billing and usage policy is applied here, in the API: a blocked workspace refuses
   * every request, and a read-only or usage-restricted workspace refuses `write` requests.
   */
  async workspaceAccess(token: string, moduleId?: string, intent: "read" | "write" = "read") {
    const session = await this.authorize(token);
    if (session.mustChangePassword) {
      throw new ForbiddenException("Change your temporary password before using the workspace.");
    }
    const state = await this.loadWorkspaceState(session.tenantId);
    const refusal = workspaceRefusal(state, intent);
    if (refusal) throw new ForbiddenException(refusal);
    const grants = this.grantsForSession(session, await this.loadEntitlements(session.tenantId));
    if (moduleId && !grants.moduleIds.includes(moduleId)) {
      throw new ForbiddenException(
        session.role === "employee"
          ? "This module is not available for your account."
          : "This module is not available for your company.",
      );
    }
    return { session, moduleIds: grants.moduleIds, workspace: state };
  }

  async requireCompanyAdmin(token: string, intent: "read" | "write" = "read") {
    const access = await this.workspaceAccess(token, "settings", intent);
    if (access.session.role !== "company_admin") {
      throw new ForbiddenException("Only the company administrator can manage this.");
    }
    return access;
  }

  async recordCompanyAudit(tenantId: string, actor: string, action: string, target: string, detail: string) {
    await this.recordAudit(tenantId, actor, action, target, detail);
  }

  async peekSession(token: string): Promise<TenantAdminSession | null> {
    try {
      return await this.authorize(token, false);
    } catch {
      return null;
    }
  }

  private async loadWorkspaceState(tenantId: string) {
    const { admin } = this.clients();
    const { data, error } = await admin.rpc("tenant_workspace_state", { p_tenant_id: tenantId });
    if (error) throw new ServiceUnavailableException("Workspace status is unavailable.");
    const state = parseWorkspaceState(data);
    if (!state) throw new ServiceUnavailableException("Workspace status is unavailable.");
    return state;
  }

  private async loadEntitlements(tenantId: string) {
    const { admin } = this.clients();
    const { data, error } = await admin.rpc("platform_get_tenant_entitlements", {
      tenant_id: tenantId,
    });
    if (error) throw new ServiceUnavailableException("Workspace entitlements are unavailable.");
    const parsed = parseTenantEntitlements(data);
    if (!parsed || parsed.tenantId !== tenantId) {
      throw new ServiceUnavailableException("Workspace entitlements are unavailable.");
    }
    return parsed;
  }

  async usage(token: string) {
    const session = await this.authorize(token);
    const { admin } = this.clients();
    const { data, error } = await admin.rpc("platform_get_tenant_usage", {
      tenant_id: session.tenantId,
    });
    if (error) throw new ServiceUnavailableException("Workspace usage is unavailable.");
    const parsed = parseTenantUsage(data);
    if (!parsed || parsed.tenantId !== session.tenantId) {
      throw new ServiceUnavailableException("Workspace usage is unavailable.");
    }
    return attachTenantUsageIdentity(parsed, {
      tenantCode: parsed.tenantCode,
      subscriptionCode: parsed.subscriptionCode,
    });
  }

  async changePassword(token: string, body: Credentials) {
    const session = await this.authorize(token);
    const currentPassword = this.text(body.password, 1024);
    const newPassword = this.text(body.newPassword, 1024);
    if (newPassword.length < 12) throw new BadRequestException("Use a password of at least 12 characters.");
    if (newPassword === currentPassword) {
      throw new BadRequestException("Choose a password that is different from the temporary password.");
    }
    const record = await this.loginRecord(session.adminEmail);
    if (!record?.passwordHash || !(await verifyPassword(currentPassword, record.passwordHash))) {
      throw new BadRequestException("Current password is incorrect.");
    }
    const { admin } = this.clients();
    const { data, error } = await admin.rpc("tenant_workspace_set_password", {
      principal_role: session.role,
      principal_id: session.adminId,
      password_hash: await hashPassword(newPassword),
    });
    if (error || data !== true) throw new ServiceUnavailableException("Unable to update the password.");
    await this.recordAudit(
      session.tenantId,
      session.adminEmail,
      "Password changed",
      session.slug,
      `${session.adminName} changed the workspace password.`,
    );
    if (session.role === "company_admin") await this.completePasswordProvisioning(session.tenantId);
    return { message: "Password updated." };
  }

  async logout(token: string) {
    const session = await this.authorize(token);
    const { admin } = this.clients();
    const { error } = await admin.rpc("tenant_admin_close_session", {
      access_token_hash: hashSessionToken(token),
    });
    if (error) throw new ForbiddenException("Could not revoke session.");
    await this.recordAudit(
      session.tenantId,
      session.adminEmail,
      session.role === "employee" ? "Workspace user signed out" : "Tenant administrator signed out",
      session.slug,
      `${session.adminName} signed out of the tenant workspace.`,
    );
    return { message: "Signed out." };
  }

  private async authorize(token: string, meter = true): Promise<TenantAdminSession> {
    const { admin } = this.clients();
    const { data, error } = await admin.rpc("tenant_admin_session_from_access", {
      access_token_hash: hashSessionToken(token),
    });
    if (error) throw new ServiceUnavailableException("Tenant sign-in is unavailable.");
    const session = readTenantAdminSession(typeof data === "string" ? parseJson(data) : data);
    if (!session) throw new UnauthorizedException("Not authorized.");
    if (meter) await this.recordApiRequest(session.tenantId);
    return session;
  }

  private grantsForSession(session: TenantAdminSession, grants: TenantEntitlementAssignment): TenantEntitlementAssignment {
    if (session.role !== "employee") return grants;
    const allowed = new Set([...session.featurePaths, "/dashboard", "/settings/profile", "/support", "/complaints"]);
    const featurePaths = grants.featurePaths.filter(
      (path) =>
        allowed.has(path) &&
        !path.startsWith("/admin/") &&
        (!path.startsWith("/settings/") || path === "/settings/profile"),
    );
    const moduleIds = [
      ...new Set(
        featurePaths.flatMap((path) => {
          const moduleId = featureModuleByPath.get(path);
          return moduleId && (grants.moduleIds.includes(moduleId) || moduleId === "dashboard" || moduleId === "profile")
            ? [moduleId]
            : [];
        }),
      ),
    ];
    if (!moduleIds.includes("dashboard")) moduleIds.unshift("dashboard");
    if (!moduleIds.includes("profile")) moduleIds.push("profile");
    return { ...grants, moduleIds, featurePaths };
  }

  private async issueSession(role: TenantAdminSession["role"], principalId: string) {
    const accessToken = createSessionToken();
    const refreshToken = createSessionToken();
    const accessExpires = new Date(Date.now() + ACCESS_TTL_SECONDS * 1000);
    const refreshExpires = new Date(Date.now() + REFRESH_TTL_MS);
    const { admin } = this.clients();
    const { data, error } = await admin.rpc("tenant_workspace_open_session", {
      principal_role: role,
      principal_id: principalId,
      access_token_hash: hashSessionToken(accessToken),
      refresh_token_hash: hashSessionToken(refreshToken),
      access_expires_at: accessExpires.toISOString(),
      refresh_expires_at: refreshExpires.toISOString(),
    });
    if (error || data !== true) throw new ServiceUnavailableException("Tenant sign-in is unavailable.");
    return {
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TTL_SECONDS,
    };
  }

  private async loginRecord(email: string) {
    const { admin } = this.clients();
    const { data, error } = await admin.rpc("tenant_workspace_login_record", { login_email: email });
    if (error) throw new ServiceUnavailableException("Tenant sign-in is unavailable.");
    if (data === null) return null;
    return readTenantAdminLoginRecord(typeof data === "string" ? parseJson(data) : data);
  }

  private async recordApiRequest(tenantId: string) {
    try {
      const { admin } = this.clients();
      await admin.rpc("platform_record_tenant_api_request", { tenant_id: tenantId });
    } catch {
      // Tenant sign-in stays available when usage metering is not yet applied.
    }
  }

  private async recordAudit(tenantId: string, actor: string, action: string, target: string, detail: string) {
    try {
      const { admin } = this.clients();
      await admin.rpc("platform_record_tenant_audit", {
        tenant_id: tenantId,
        actor,
        action,
        target,
        detail,
      });
    } catch {
      // Tenant sign-in stays available when audit persistence is not yet applied.
    }
  }

  private async completePasswordProvisioning(tenantId: string) {
    try {
      const { admin } = this.clients();
      await admin.rpc("platform_complete_tenant_password_provisioning", { tenant_id: tenantId });
    } catch {
      // Tenant password change stays available when provisioning persistence is not yet applied.
    }
  }

  private async membership(role: TenantAdminSession["role"], principalId: string) {
    const { admin } = this.clients();
    const { data, error } =
      role === "employee"
        ? await admin.rpc("tenant_user_session_by_user", { user_id: principalId })
        : await admin.rpc("tenant_admin_session_by_admin", { admin_id: principalId });
    if (error) throw new ServiceUnavailableException("Tenant sign-in is unavailable.");
    const session = readTenantAdminSession(typeof data === "string" ? parseJson(data) : data);
    if (!session) throw new UnauthorizedException("Not authorized.");
    return session;
  }
}

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
