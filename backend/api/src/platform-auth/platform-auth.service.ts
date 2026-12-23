import { Injectable, BadRequestException, ForbiddenException, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { createClient, type User } from "@supabase/supabase-js";
import {
  canManageAdministrators,
  canWritePlatform,
  parsePlatformAdministrator,
  type PlatformAdministrator,
} from "../platform-dashboard/platform-administrators.js";

const clientOptions = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };

type Credentials = { email?: unknown; password?: unknown; token?: unknown; refreshToken?: unknown; enabled?: unknown; newEmail?: unknown; newPassword?: unknown };

export type PlatformOperator = {
  user: User;
  administrator: PlatformAdministrator | null;
  bootstrapFallback: boolean;
};

@Injectable()
export class PlatformAuthService {
  private clients() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY;
    const secret = process.env.SUPABASE_SECRET_KEY;
    const administratorId = process.env.PLATFORM_ADMIN_USER_ID;
    if (!url || !key || !secret || !administratorId) throw new ServiceUnavailableException("Authentication is not configured.");
    return { auth: createClient(url, key, clientOptions), admin: createClient(url, secret, clientOptions), administratorId };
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

  requireAdministrator(token: string) {
    return this.authorize(token);
  }

  async requireOperator(token: string): Promise<PlatformOperator> {
    const user = await this.authorize(token);
    return this.loadOperator(user);
  }

  async requirePlatformWriter(token: string) {
    const operator = await this.requireOperator(token);
    const role = operator.administrator?.role ?? (operator.bootstrapFallback ? "Super Admin" : null);
    if (!role || !canWritePlatform(role)) throw new ForbiddenException("This role cannot change platform records.");
    return operator.user;
  }

  async requireSuperAdmin(token: string) {
    const operator = await this.requireOperator(token);
    const role = operator.administrator?.role ?? (operator.bootstrapFallback ? "Super Admin" : null);
    if (!role || !canManageAdministrators(role)) {
      throw new ForbiddenException("Only a Super Admin can manage platform administrators.");
    }
    return operator;
  }

  private async authorize(token: string): Promise<User> {
    const { auth } = this.clients();
    const [{ data: userData, error }, claimsResult] = await Promise.all([
      auth.auth.getUser(token),
      auth.auth.getClaims(token),
    ]);
    const user = userData.user;
    const claims = claimsResult.data?.claims;
    if (error || claimsResult.error || !user || claims?.sub !== user.id || user.app_metadata.platform_admin !== true) {
      throw new UnauthorizedException("Not authorized.");
    }
    const methods = Array.isArray(claims.amr) ? claims.amr : [];
    const hasPassword = methods.some((entry) => typeof entry === "object" && entry.method === "password");
    const hasOtp = methods.some((entry) => typeof entry === "object" && entry.method === "otp");
    if (!hasPassword && !(hasOtp && user.app_metadata.platform_otp_enabled === true)) {
      throw new UnauthorizedException("Sign-in method is unavailable.");
    }
    await this.assertDirectoryAccess(user);
    return user;
  }

  private async assertDirectoryAccess(user: User) {
    const { administratorId } = this.clients();
    const operator = await this.lookupOperator(user.id);
    if (operator === "unavailable") {
      if (user.id !== administratorId) throw new UnauthorizedException("Not authorized.");
      return;
    }
    if (!operator) {
      if (user.id !== administratorId) throw new UnauthorizedException("Not authorized.");
      return;
    }
    if (operator.status !== "invited" && operator.status !== "active") {
      throw new UnauthorizedException("Not authorized.");
    }
  }

  private async loadOperator(user: User): Promise<PlatformOperator> {
    const { administratorId } = this.clients();
    await this.ensureBootstrap(user);
    const operator = await this.lookupOperator(user.id);
    if (operator === "unavailable" || !operator) {
      return { user, administrator: null, bootstrapFallback: user.id === administratorId };
    }
    return { user, administrator: operator, bootstrapFallback: false };
  }

  private async lookupOperator(userId: string): Promise<PlatformAdministrator | null | "unavailable"> {
    const { admin } = this.clients();
    const { data, error } = await admin.rpc("platform_get_administrator_by_user", { auth_user_id: userId });
    if (error) return "unavailable";
    if (data === null) return null;
    return parsePlatformAdministrator(typeof data === "string" ? parseJson(data) : data);
  }

  private async ensureBootstrap(user: User) {
    const { admin, administratorId } = this.clients();
    if (user.id !== administratorId) return;
    const { data } = await admin.auth.admin.getUserById(administratorId);
    const bootstrap = data.user ?? user;
    await admin.rpc("platform_ensure_bootstrap_administrator", {
      auth_user_id: administratorId,
      admin_email: bootstrap.email ?? user.email ?? "",
      admin_name: typeof bootstrap.user_metadata?.name === "string" ? bootstrap.user_metadata.name : "Super Admin",
    });
  }

  async recordLogin(userId: string) {
    const { admin } = this.clients();
    await admin.rpc("platform_record_administrator_login", { auth_user_id: userId });
  }

  private async requirePassword(user: User, password: unknown) {
    const { auth } = this.clients();
    const { error, data } = await auth.auth.signInWithPassword({ email: user.email ?? "", password: this.text(password, 1024) });
    if (error || data.user?.id !== user.id) throw new BadRequestException("Current password is incorrect.");
    if (data.session) await auth.auth.signOut({ scope: "local" });
  }

  async password(body: Credentials) {
    const { auth } = this.clients();
    const { data, error } = await auth.auth.signInWithPassword({ email: this.email(body.email), password: this.text(body.password, 1024) });
    if (error || !data.session) throw new UnauthorizedException("Invalid sign-in details.");
    const user = await this.authorize(data.session.access_token);
    await this.ensureBootstrap(user);
    await this.recordLogin(user.id);
    await this.recordSignInAudit(user.email ?? "Super Admin", "Password sign-in");
    return { accessToken: data.session.access_token, refreshToken: data.session.refresh_token, expiresIn: data.session.expires_in };
  }

  async requestOtp(body: Credentials) {
    const email = this.email(body.email);
    const { auth, admin, administratorId } = this.clients();
    const directory = await admin.rpc("platform_find_administrator_by_email", { admin_email: email });
    const administrator = directory.error
      ? null
      : parsePlatformAdministrator(typeof directory.data === "string" ? parseJson(directory.data) : directory.data);
    const userId =
      administrator && (administrator.status === "invited" || administrator.status === "active")
        ? administrator.authUserId
        : directory.error
          ? administratorId
          : null;
    if (!userId) return { message: "If OTP sign-in is enabled for this account, a code will be sent." };
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error) throw new ServiceUnavailableException("Sign-in is temporarily unavailable.");
    if (
      data.user?.email?.toLowerCase() === email &&
      data.user.app_metadata.platform_admin === true &&
      data.user.app_metadata.platform_otp_enabled === true &&
      (userId === administratorId || Boolean(administrator))
    ) {
      const result = await auth.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
      if (result.error) throw new ServiceUnavailableException("Unable to send a code. Please try again later.");
    }
    return { message: "If OTP sign-in is enabled for this account, a code will be sent." };
  }

  async verifyOtp(body: Credentials) {
    const { auth } = this.clients();
    const { data, error } = await auth.auth.verifyOtp({ email: this.email(body.email), token: this.text(body.token, 12), type: "email" });
    if (error || !data.session) throw new UnauthorizedException("Invalid or expired code.");
    const user = await this.authorize(data.session.access_token);
    await this.ensureBootstrap(user);
    await this.recordLogin(user.id);
    await this.recordSignInAudit(user.email ?? "Super Admin", "OTP sign-in");
    return { accessToken: data.session.access_token, refreshToken: data.session.refresh_token, expiresIn: data.session.expires_in };
  }

  async refresh(body: Credentials) {
    const { auth } = this.clients();
    const { data, error } = await auth.auth.refreshSession({ refresh_token: this.text(body.refreshToken, 4096) });
    if (error || !data.session) throw new UnauthorizedException("Session expired.");
    await this.authorize(data.session.access_token);
    return { accessToken: data.session.access_token, refreshToken: data.session.refresh_token, expiresIn: data.session.expires_in };
  }

  async me(token: string) {
    const operator = await this.requireOperator(token);
    const role = operator.administrator?.role ?? (operator.bootstrapFallback ? "Super Admin" : null);
    return {
      email: operator.user.email,
      pendingEmail: operator.user.new_email || null,
      otpEnabled: operator.user.app_metadata.platform_otp_enabled === true,
      role,
      mustChangePassword: operator.administrator?.mustChangePassword === true,
      canWrite: role ? canWritePlatform(role) : false,
      canManageAdministrators: role ? canManageAdministrators(role) : false,
    };
  }

  async update(token: string, body: Credentials) {
    const user = await this.authorize(token);
    await this.requirePassword(user, body.password);
    const { auth, admin } = this.clients();
    if (typeof body.enabled === "boolean") {
      const { error } = await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, platform_otp_enabled: body.enabled } });
      if (error) throw new ServiceUnavailableException("Unable to update sign-in settings.");
      return { message: body.enabled ? "OTP sign-in enabled." : "OTP sign-in disabled." };
    }
    const attributes: { email?: string; password?: string } = {};
    if (body.newEmail !== undefined) attributes.email = this.email(body.newEmail);
    if (body.newPassword !== undefined) {
      const password = this.text(body.newPassword, 1024);
      if (password.length < 12) throw new BadRequestException("Use a password of at least 12 characters.");
      attributes.password = password;
    }
    if (Object.keys(attributes).length !== 1) throw new BadRequestException("Choose one setting to update.");
    const { error: sessionError } = await auth.auth.setSession({ access_token: token, refresh_token: this.text(body.refreshToken, 4096) });
    if (sessionError) throw new UnauthorizedException("Session expired.");
    const { error } = await auth.auth.updateUser(attributes);
    if (error) throw new BadRequestException("Unable to update the account. Check the details and try again.");
    if (attributes.password) {
      await admin.rpc("platform_activate_administrator", { auth_user_id: user.id });
      await admin.auth.admin.updateUserById(user.id, {
        app_metadata: { ...user.app_metadata, platform_must_change_password: false },
      });
    }
    return { message: attributes.email ? "Confirmation has been sent. Complete the email change before using the new address." : "Password updated." };
  }

  async logout(token: string) {
    const user = await this.authorize(token);
    const { admin } = this.clients();
    const { error } = await admin.auth.admin.signOut(token, "global");
    if (error) throw new ForbiddenException("Could not revoke session.");
    await this.recordSignInAudit(user.email ?? "Super Admin", "Signed out");
    return { message: "Signed out." };
  }

  private async recordSignInAudit(actor: string, action: string) {
    try {
      const { admin } = this.clients();
      await admin.rpc("platform_record_platform_audit", {
        actor,
        action,
        target: "platform-session",
        detail: action === "Signed out" ? "A platform operator signed out." : "A platform operator signed in.",
      });
    } catch {
      // Sign-in stays available when the audit directory migration is not yet applied.
    }
  }
}

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
