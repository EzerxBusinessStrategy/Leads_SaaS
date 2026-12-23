import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createClient } from "@supabase/supabase-js";
import { PlatformAuthService } from "../platform-auth/platform-auth.service.js";
import { hashPassword } from "../tenant-auth/password-hash.js";
import {
  buildPlatformDashboard,
  buildPlatformSignals,
  parseTenantRecords,
  readDashboardFilters,
  readCompanyKey,
  readIndustryUpdate,
  readTenantDraft,
  type PlatformDashboardReport,
  type PlatformTenantRecord,
} from "./dashboard-report.js";
import {
  liveTenantDefaultAssignment,
  parseTenantEntitlements,
  readEntitlementUpdate,
} from "./tenant-entitlements.js";
import {
  applyUsageWarnings,
  attachTenantUsageIdentity,
  fallbackUsageEvents,
  parseTenantUsage,
  parseTenantUsageEvent,
  parseTenantUsageList,
  type TenantUsageEvent,
  type TenantUsageRecord,
} from "./tenant-usage.js";
import { buildTenantBilling, withSubscriptionChanges } from "./tenant-billing.js";
import {
  parsePlanChangeResult,
  parseRenewalResult,
  parseSubscriptionChanges,
  readPlanChange,
  subscriptionRpcMessage,
} from "./subscription-lifecycle.js";
import { withSubscriptionCodes } from "./subscription-code.js";
import { withTenantCodes } from "./tenant-code.js";
import {
  defaultInvoiceTemplate,
  parseInvoiceTemplate,
  readInvoiceTemplate,
  type InvoiceTemplate,
} from "./invoice-template.js";
import {
  buildPlatformInvoices,
  renderInvoiceHtml,
  type InvoiceSeller,
  type PlatformInvoiceRecord,
} from "./platform-invoices.js";
import { emailLogoAttachment, readInvoiceEmail, sendInvoiceEmail } from "./platform-invoice-mail.js";
import {
  fallbackTenantAudit,
  fallbackTenantSupport,
  parseTenantAuditPage,
  parseTenantSupport,
  readAuditPageQuery,
} from "./tenant-history.js";
import {
  fallbackProvisioningJobs,
  parseProvisioningJobs,
  parseProvisioningRetry,
} from "./tenant-provisioning.js";
import {
  buildIdentityRecords,
  parseIdentityRecords,
  type AuthIdentitySnapshot,
  type TenantAdminIdentitySource,
} from "./tenant-identities.js";
import {
  parsePlatformPlanRecord,
  parsePlatformPlanRecords,
  planRpcError,
  readPlanDraft,
  readPlanUpdate,
} from "./platform-plans.js";
import { buildPlatformSubscriptions } from "./platform-subscriptions.js";
import { collectPlatformHealth, makeHealthCheck } from "./platform-health.js";
import {
  buildBackupReport,
  checksumSnapshot,
  collectBackupSnapshot,
  compareSnapshots,
  defaultBackupPolicy,
  missingBackupStore,
  nextMemoryJobCode,
  parseBackupJob,
  parseBackupJobs,
  parseBackupPolicy,
  persistenceScope,
  readBackupPolicyUpdate,
  readStoredSnapshot,
  snapshotSize,
  type BackupJobRecord,
  type BackupPolicy,
} from "./platform-backup.js";
import {
  buildPlatformPayments,
  parsePlatformPaymentRecords,
  type PlatformPaymentRecord,
} from "./platform-payments.js";
import {
  parsePlatformTicketDetail,
  parsePlatformTicketList,
  readTicketCreate,
  readTicketUpdate,
  ticketRpcMessage,
} from "./platform-tickets.js";
import {
  announcementRpcMessage,
  parsePlatformAnnouncement,
  parsePlatformAnnouncementList,
  readAnnouncementCreate,
  readAnnouncementUpdate,
} from "./platform-announcements.js";
import {
  administratorRoles,
  administratorRpcMessage,
  parsePlatformAdministrator,
  parsePlatformAdministratorList,
  readAdministratorInvite,
  readAdministratorUpdate,
  toPublicAdministrator,
} from "./platform-administrators.js";
import { parsePlatformAuditDirectory, sanitizeAuditDetail } from "./platform-audit.js";
import {
  defaultSettingSections,
  isSettingSectionKey,
  mergeSettingSections,
  parseStoredSettingSection,
  parseStoredSettingSections,
  readExpectedVersion,
  readSettingSection,
  resolveSettingSection,
  settingSectionLabels,
  settingSectionRpcMessage,
  type SettingSectionKey,
  type SettingSectionValues,
} from "./platform-setting-sections.js";

const clientOptions = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };

@Injectable()
export class PlatformDashboardService {
  private invoiceTemplateMemory: InvoiceTemplate = defaultInvoiceTemplate;
  private backupMemoryJobs: BackupJobRecord[] = [];
  private backupMemoryPolicy: BackupPolicy = defaultBackupPolicy;

  constructor(private readonly auth: PlatformAuthService) {}

  async summarize(token: string, query: Record<string, unknown>): Promise<PlatformDashboardReport> {
    await this.auth.requireAdministrator(token);
    const filters = readDashboardFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    return buildPlatformDashboard(await this.listTenants(), filters, new Date());
  }

  async list(token: string) {
    await this.auth.requireAdministrator(token);
    return { tenants: await this.listTenants() };
  }

  async listSubscriptions(token: string) {
    await this.auth.requireAdministrator(token);
    return { subscriptions: buildPlatformSubscriptions(await this.listTenants()) };
  }

  async listInvoices(token: string) {
    await this.auth.requireAdministrator(token);
    return { invoices: await this.readInvoices() };
  }

  async listPayments(token: string) {
    await this.auth.requireAdministrator(token);
    return { payments: await this.readPayments() };
  }

  async getPayment(token: string, paymentKey: string) {
    await this.auth.requireAdministrator(token);
    const key = decodeURIComponent(paymentKey).trim();
    const payment = (await this.readPayments()).find(
      (item) => item.id === key || item.transaction === key || item.invoice === key,
    );
    if (!payment) throw new NotFoundException("Payment was not found.");
    return { payment };
  }

  async getInvoice(token: string, invoiceKey: string) {
    await this.auth.requireAdministrator(token);
    const invoice = await this.requireInvoice(invoiceKey);
    const template = await this.readInvoiceTemplate();
    const rules = await this.readSectionValues("invoice_rules");
    const seller = await this.invoiceSeller();
    return { invoice, html: renderInvoiceHtml(invoice, template, rules, { seller }), template };
  }

  /** Platform profile details that fill empty address, tax ID and contact lines on invoices. */
  private async invoiceSeller(): Promise<InvoiceSeller> {
    const profile = await this.readSectionValues("profile");
    return {
      legalEntity: profile.legalEntity,
      registeredAddress: profile.registeredAddress,
      taxId: profile.taxId,
      website: profile.website,
      supportEmail: profile.supportEmail,
      supportPhone: profile.supportPhone,
    };
  }

  async downloadInvoice(token: string, invoiceKey: string) {
    const detail = await this.getInvoice(token, invoiceKey);
    return {
      filename: `${detail.invoice.number.replace(/[^A-Za-z0-9._-]/g, "") || "invoice"}.html`,
      html: detail.html,
    };
  }

  async sendInvoice(token: string, invoiceKey: string, body: Record<string, unknown>) {
    await this.auth.requirePlatformWriter(token);
    const email = readInvoiceEmail(body.email);
    if (!email) throw new BadRequestException("Enter a valid email address.");
    const invoice = await this.requireInvoice(invoiceKey);
    const template = await this.readInvoiceTemplate();
    const rules = await this.readSectionValues("invoice_rules");
    const branding = await this.readSectionValues("branding");
    const logo = emailLogoAttachment(branding.emailLogoDataUrl);
    const result = await sendInvoiceEmail({
      to: email,
      subject: `${invoice.number} · ${invoice.company}`,
      html: renderInvoiceHtml(invoice, template, rules, {
        seller: await this.invoiceSeller(),
        ...(logo ? { emailLogoCid: logo.content_id } : {}),
      }),
      senderName: branding.emailSenderName,
      logo,
    });
    if (!result.sent) throw new ServiceUnavailableException(result.message);
    await this.admin().rpc("platform_mark_invoice_sent", {
      invoice_key: invoice.number,
      sent_to: email,
    });
    return { sent: true, email, number: invoice.number };
  }

  async getInvoiceTemplate(token: string) {
    await this.auth.requireAdministrator(token);
    return { template: await this.readInvoiceTemplate() };
  }

  async saveInvoiceTemplate(token: string, body: Record<string, unknown>) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const template = readInvoiceTemplate(body);
    if (typeof template === "string") throw new BadRequestException(template);
    const { data, error } = await this.admin().rpc("platform_save_invoice_template", { template });
    if (!error) {
      this.invoiceTemplateMemory = parseInvoiceTemplate(typeof data === "string" ? parseJson(data) : data);
      await this.recordPlatformAudit(
        administrator.email ?? "Super Admin",
        "Invoice template saved",
        "invoice-template",
        "The platform invoice template was saved.",
      );
      return { template: this.invoiceTemplateMemory, persisted: true };
    }
    this.invoiceTemplateMemory = template;
    return { template, persisted: false };
  }

  async listPlans(token: string) {
    await this.auth.requireAdministrator(token);
    return { plans: await this.readPlans() };
  }

  async createPlan(token: string, body: Record<string, unknown>) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const draft = readPlanDraft(body);
    if (typeof draft === "string") throw new BadRequestException(draft);
    const { data, error } = await this.admin().rpc("platform_create_plan", {
      plan_name: draft.name,
      monthly_amount_minor: draft.monthlyAmountMinor,
      is_active: draft.active,
    });
    const mapped = planRpcError(error);
    if (mapped) {
      if (error?.code === "23505" || error?.message?.includes("plan_exists")) {
        throw new ConflictException(mapped);
      }
      throw new BadRequestException(mapped);
    }
    if (error) throw new ServiceUnavailableException("Platform plans are unavailable.");
    const plan = parsePlatformPlanRecord(typeof data === "string" ? parseJson(data) : data);
    if (!plan) throw new ServiceUnavailableException("Platform plans are unavailable.");
    await this.recordPlatformAudit(
      administrator.email ?? "Super Admin",
      "Plan created",
      plan.name,
      `${plan.name} was added to the plan catalog.`,
    );
    return plan;
  }

  async updatePlan(token: string, planName: string, body: Record<string, unknown>) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const name = planName.trim();
    if (!name || name.length > 80) throw new BadRequestException("Enter a valid plan name.");
    const draft = readPlanUpdate(body);
    if (typeof draft === "string") throw new BadRequestException(draft);
    const { data, error } = await this.admin().rpc("platform_update_plan", {
      plan_name: name,
      monthly_amount_minor: draft.monthlyAmountMinor,
      is_active: draft.active,
    });
    const mapped = planRpcError(error);
    if (mapped) {
      if (error?.code === "P0002" || error?.message?.includes("plan_not_found")) {
        throw new NotFoundException(mapped);
      }
      throw new BadRequestException(mapped);
    }
    if (error) throw new ServiceUnavailableException("Platform plans are unavailable.");
    const plan = parsePlatformPlanRecord(typeof data === "string" ? parseJson(data) : data);
    if (!plan) throw new ServiceUnavailableException("Platform plans are unavailable.");
    await this.recordPlatformAudit(
      administrator.email ?? "Super Admin",
      "Plan updated",
      plan.name,
      `${plan.name} catalog pricing or availability was updated.`,
    );
    return plan;
  }

  async deletePlan(token: string, planName: string) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const name = planName.trim();
    if (!name || name.length > 80) throw new BadRequestException("Enter a valid plan name.");
    const { data, error } = await this.admin().rpc("platform_delete_plan", { plan_name: name });
    const mapped = planRpcError(error);
    if (mapped) {
      if (error?.code === "P0002" || error?.message?.includes("plan_not_found")) {
        throw new NotFoundException(mapped);
      }
      if (error?.code === "23503" || error?.message?.includes("plan_in_use")) {
        throw new ConflictException(mapped);
      }
      throw new BadRequestException(mapped);
    }
    if (error) throw new ServiceUnavailableException("Platform plans are unavailable.");
    const plan = parsePlatformPlanRecord(typeof data === "string" ? parseJson(data) : data);
    if (!plan) throw new ServiceUnavailableException("Platform plans are unavailable.");
    await this.recordPlatformAudit(
      administrator.email ?? "Super Admin",
      "Plan deleted",
      plan.name,
      `${plan.name} was removed from the plan catalog.`,
    );
    return plan;
  }

  async listProvisioning(token: string) {
    await this.auth.requireAdministrator(token);
    const { data, error } = await this.admin().rpc("platform_list_provisioning_jobs");
    if (!error) {
      return { jobs: parseProvisioningJobs(typeof data === "string" ? parseJson(data) : data) };
    }
    const tenants = await this.listTenants();
    return { jobs: fallbackProvisioningJobs(tenants, await this.listPasswordFlags(tenants.map((tenant) => tenant.id))) };
  }

  async listIdentities(token: string) {
    await this.auth.requireAdministrator(token);
    const { data, error } = await this.admin().rpc("platform_list_identities");
    if (!error) {
      const payload = typeof data === "string" ? parseJson(data) : data;
      return { identities: parseIdentityRecords(payload) };
    }
    return { identities: await this.listIdentitiesFallback() };
  }

  async retryProvisioning(token: string, jobId: string) {
    await this.auth.requirePlatformWriter(token);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(jobId)) {
      throw new BadRequestException("Enter a valid provisioning job.");
    }
    const { data, error } = await this.admin().rpc("platform_retry_provisioning_job", { job_id: jobId });
    if (error) throw new ServiceUnavailableException("Provisioning jobs are unavailable.");
    const parsed = parseProvisioningRetry(typeof data === "string" ? parseJson(data) : data);
    if (!parsed) throw new NotFoundException("Provisioning job was not found.");
    return parsed;
  }

  async createTenant(token: string, body: Record<string, unknown>) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const draft = readTenantDraft(body);
    if (typeof draft === "string") throw new BadRequestException(draft);
    const admin = this.admin();
    const temporaryPassword = draft.temporaryPassword;
    const passwordHash = await hashPassword(temporaryPassword);
    const created = await admin.auth.admin.createUser({
      email: draft.email,
      password: temporaryPassword,
      email_confirm: true,
      phone: draft.mobile,
      user_metadata: { mobile: draft.mobile },
      app_metadata: { tenant_admin: true },
    });
    if (created.error || !created.data.user) {
      const message = created.error?.message?.toLowerCase() ?? "";
      if (message.includes("already") || message.includes("registered") || message.includes("exists")) {
        throw new ConflictException("A company, workspace slug, or administrator email already exists.");
      }
      throw new ServiceUnavailableException("Unable to create the tenant administrator sign-in.");
    }
    const { data, error } = await admin.rpc("platform_create_tenant", {
      company_name: draft.company,
      workspace_slug: draft.slug,
      owner_name: draft.owner,
      owner_email: draft.email,
      plan_name: draft.plan,
      created_by: administrator.id,
      auth_user_id: created.data.user.id,
      password_hash: passwordHash,
    });
    if (error || !data || typeof data !== "object") {
      await admin.auth.admin.deleteUser(created.data.user.id);
      if (error?.code === "23505" || error?.message?.includes("tenant_exists")) {
        throw new ConflictException("A company, workspace slug, or administrator email already exists.");
      }
      if (error?.code === "22023" || error?.message?.includes("invalid_tenant")) {
        throw new BadRequestException("Check the company and administrator details.");
      }
      throw new ServiceUnavailableException("Unable to save the tenant administrator.");
    }
    return { ...data, signInEmail: draft.email, temporaryPassword };
  }

  async getBilling(token: string, tenantId: string) {
    await this.auth.requireAdministrator(token);
    const record = await this.requireCompany(tenantId);
    const billing = buildTenantBilling(record);
    const invoice = (await this.readInvoices()).find((item) => item.companyId === record.id);
    const payments = (await this.readPayments())
      .filter((item) => item.companyId === record.id)
      .map((item) => ({
        transaction: item.transaction,
        invoice: item.invoice,
        amountMinor: item.amountMinor,
        status: item.status,
        occurredAt: item.occurredAt,
        provider: item.provider,
        providerRef: item.providerRef,
        tenantCode: item.tenantCode,
        subscriptionCode: item.subscriptionCode,
        currency: item.currency,
      }));
    const detail = {
      ...billing,
      invoices: invoice
        ? [
            {
              number: invoice.number,
              amountMinor: invoice.amountMinor,
              paidMinor: invoice.paidMinor,
              status: invoice.status,
              dueAt: invoice.dueAt,
              issuedAt: invoice.issuedAt,
              periodStart: invoice.periodStart,
              periodEnd: invoice.periodEnd,
              planName: invoice.planName,
              billingInterval: invoice.billingInterval,
            },
          ]
        : [],
      payments,
    };
    return withSubscriptionChanges(detail, await this.readSubscriptionChanges(record.id));
  }

  /** Records a paid renewal: the company becomes active and the renewal date moves one period on. */
  async renewTenant(token: string, tenantId: string) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const record = await this.requireCompany(tenantId);
    const actor = administrator.email ?? "Super Admin";
    const { data, error } = await this.admin().rpc("platform_renew_tenant", {
      p_tenant_id: record.id,
      p_actor: actor,
    });
    if (error) this.raiseSubscriptionError(error);
    if (data === null) throw new NotFoundException("Company record was not found.");
    const renewal = parseRenewalResult(data);
    if (!renewal) throw new ServiceUnavailableException("Subscription changes are unavailable.");
    await this.recordTenantAudit(
      record.id,
      actor,
      "Subscription renewed",
      record.id,
      `Renewal recorded; the subscription now renews on ${renewal.renewalAt.slice(0, 10)}.`,
    );
    return renewal;
  }

  /** Moves a company to another active plan, applying the platform proration rule. */
  async changeTenantPlan(token: string, tenantId: string, body: Record<string, unknown>) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const record = await this.requireCompany(tenantId);
    const change = readPlanChange(body);
    if (typeof change === "string") throw new BadRequestException(change);
    const actor = administrator.email ?? "Super Admin";
    const { data, error } = await this.admin().rpc("platform_change_tenant_plan", {
      p_tenant_id: record.id,
      p_plan_name: change.planName,
      p_actor: actor,
    });
    if (error) this.raiseSubscriptionError(error);
    if (data === null) throw new NotFoundException("Company record was not found.");
    const result = parsePlanChangeResult(data);
    if (!result) throw new ServiceUnavailableException("Subscription changes are unavailable.");
    await this.recordTenantAudit(
      record.id,
      actor,
      "Plan changed",
      record.id,
      `Plan changed from ${record.planName} to ${result.planName}${
        result.proration.applied ? ` with proration (net ${result.proration.netMinor} minor units)` : " without proration"
      }.`,
    );
    return result;
  }

  private async readSubscriptionChanges(tenantId: string) {
    const { data, error } = await this.admin().rpc("platform_list_subscription_changes", {
      p_tenant_id: tenantId,
    });
    return error ? [] : parseSubscriptionChanges(data);
  }

  private raiseSubscriptionError(error: { message?: string; code?: string }): never {
    const mapped = subscriptionRpcMessage(error);
    if (mapped.status === 400) throw new BadRequestException(mapped.message);
    throw new ServiceUnavailableException(mapped.message);
  }

  async getSupport(token: string, tenantId: string) {
    await this.auth.requireAdministrator(token);
    const record = await this.requireCompany(tenantId);
    const id = record.id;
    const { data, error } = await this.admin().rpc("platform_list_tenant_support", { tenant_id: id });
    if (error) return fallbackTenantSupport(record);
    const parsed = parseTenantSupport(typeof data === "string" ? parseJson(data) : data);
    if (!parsed) throw new NotFoundException("Company record was not found.");
    return parsed;
  }

  async listTickets(token: string) {
    await this.auth.requireAdministrator(token);
    const { data, error } = await this.admin().rpc("platform_list_support_tickets");
    if (error) throw new ServiceUnavailableException("Support tickets are unavailable.");
    const tickets = parsePlatformTicketList(typeof data === "string" ? parseJson(data) : data);
    if (!tickets) throw new ServiceUnavailableException("Support tickets are unavailable.");
    return { tickets };
  }

  async getTicket(token: string, ticketKey: string) {
    await this.auth.requireAdministrator(token);
    const key = decodeURIComponent(ticketKey).trim();
    if (!key) throw new BadRequestException("Enter a valid ticket.");
    const { data, error } = await this.admin().rpc("platform_get_support_ticket", { ticket_key: key });
    if (error) throw new ServiceUnavailableException("Support tickets are unavailable.");
    const payload = typeof data === "string" ? parseJson(data) : data;
    if (payload === null) throw new NotFoundException("Ticket was not found.");
    const ticket = parsePlatformTicketDetail(payload);
    if (!ticket) throw new ServiceUnavailableException("Support tickets are unavailable.");
    return { ticket };
  }

  async createTicket(token: string, body: Record<string, unknown>) {
    await this.auth.requirePlatformWriter(token);
    const draft = readTicketCreate(body);
    if (typeof draft === "string") throw new BadRequestException(draft);
    const company = await this.requireCompany(draft.tenantId);
    const { data, error } = await this.admin().rpc("platform_create_support_ticket", {
      payload: { ...draft, tenantId: company.id, actor: "Super Admin" },
    });
    if (error) this.raiseTicketError(error);
    const ticket = parsePlatformTicketDetail(typeof data === "string" ? parseJson(data) : data);
    if (!ticket) throw new ServiceUnavailableException("Support tickets are unavailable.");
    return { ticket };
  }

  async updateTicket(token: string, ticketKey: string, body: Record<string, unknown>) {
    await this.auth.requirePlatformWriter(token);
    const key = decodeURIComponent(ticketKey).trim();
    if (!key) throw new BadRequestException("Enter a valid ticket.");
    const draft = readTicketUpdate(body);
    if (typeof draft === "string") throw new BadRequestException(draft);
    const { data, error } = await this.admin().rpc("platform_update_support_ticket", {
      ticket_key: key,
      payload: { ...draft, actor: "Super Admin" },
    });
    if (error) this.raiseTicketError(error);
    const ticket = parsePlatformTicketDetail(typeof data === "string" ? parseJson(data) : data);
    if (!ticket) throw new NotFoundException("Ticket was not found.");
    return { ticket };
  }

  async listSettingSections(token: string) {
    await this.auth.requireAdministrator(token);
    const { data, error } = await this.admin().rpc("platform_list_setting_sections");
    if (error) throw new ServiceUnavailableException("Platform settings are unavailable.");
    return {
      sections: mergeSettingSections(parseStoredSettingSections(typeof data === "string" ? parseJson(data) : data)),
    };
  }

  /** Unauthenticated, display-only fields for the Super Admin sign-in screen. */
  async getPublicBranding() {
    const profile = await this.readSectionValues("profile");
    const branding = await this.readSectionValues("branding");
    return {
      productName: profile.productName,
      accentColor: branding.accentColor,
      loginHeadline: branding.loginHeadline,
      loginMessage: branding.loginMessage,
      logoDataUrl: branding.logoDataUrl,
      faviconDataUrl: branding.faviconDataUrl,
    };
  }

  async saveSettingSection(token: string, key: string, body: Record<string, unknown>) {
    const administrator = await this.auth.requirePlatformWriter(token);
    if (!isSettingSectionKey(key)) throw new NotFoundException("Settings section was not found.");
    const values = readSettingSection(key, body.values);
    if (typeof values === "string") throw new BadRequestException(values);
    const expectedVersion = readExpectedVersion(body.expectedVersion);
    if (typeof expectedVersion === "string") throw new BadRequestException(expectedVersion);
    const actor = administrator.email ?? "Super Admin";
    const { data, error } = await this.admin().rpc("platform_save_setting_section", {
      target_key: key,
      new_values: values,
      expected_version: expectedVersion,
      actor_label: actor,
    });
    if (error) this.raiseSettingSectionError(error);
    const section = parseStoredSettingSection(typeof data === "string" ? parseJson(data) : data);
    if (!section) throw new ServiceUnavailableException("Platform settings are unavailable.");
    await this.recordPlatformAudit(
      actor,
      "Platform settings saved",
      `setting-section:${key}`,
      `${settingSectionLabels[key]} settings were saved as version ${section.version}.`,
    );
    return { section };
  }

  async listAnnouncements(token: string) {
    await this.auth.requireAdministrator(token);
    const { data, error } = await this.admin().rpc("platform_list_announcements");
    if (error) throw new ServiceUnavailableException("Announcements are unavailable.");
    const announcements = parsePlatformAnnouncementList(typeof data === "string" ? parseJson(data) : data);
    if (!announcements) throw new ServiceUnavailableException("Announcements are unavailable.");
    return { announcements };
  }

  async getAnnouncement(token: string, announcementKey: string) {
    await this.auth.requireAdministrator(token);
    const key = decodeURIComponent(announcementKey).trim();
    if (!key) throw new BadRequestException("Enter a valid announcement.");
    const { data, error } = await this.admin().rpc("platform_get_announcement", { announcement_key: key });
    if (error) throw new ServiceUnavailableException("Announcements are unavailable.");
    const payload = typeof data === "string" ? parseJson(data) : data;
    if (payload === null) throw new NotFoundException("Announcement was not found.");
    const announcement = parsePlatformAnnouncement(payload);
    if (!announcement) throw new ServiceUnavailableException("Announcements are unavailable.");
    return { announcement };
  }

  async createAnnouncement(token: string, body: Record<string, unknown>) {
    await this.auth.requirePlatformWriter(token);
    const draft = readAnnouncementCreate(body);
    if (typeof draft === "string") throw new BadRequestException(draft);
    const payload = await this.announcementPayload(draft);
    const { data, error } = await this.admin().rpc("platform_create_announcement", {
      payload: { ...payload, author: "Super Admin" },
    });
    if (error) this.raiseAnnouncementError(error);
    const announcement = parsePlatformAnnouncement(typeof data === "string" ? parseJson(data) : data);
    if (!announcement) throw new ServiceUnavailableException("Announcements are unavailable.");
    return { announcement };
  }

  async updateAnnouncement(token: string, announcementKey: string, body: Record<string, unknown>) {
    await this.auth.requirePlatformWriter(token);
    const key = decodeURIComponent(announcementKey).trim();
    if (!key) throw new BadRequestException("Enter a valid announcement.");
    const draft = readAnnouncementUpdate(body);
    if (typeof draft === "string") throw new BadRequestException(draft);
    const payload = await this.announcementPayload(draft);
    const { data, error } = await this.admin().rpc("platform_update_announcement", {
      announcement_key: key,
      payload: { ...payload, author: "Super Admin" },
    });
    if (error) this.raiseAnnouncementError(error);
    const announcement = parsePlatformAnnouncement(typeof data === "string" ? parseJson(data) : data);
    if (!announcement) throw new NotFoundException("Announcement was not found.");
    return { announcement };
  }

  async listAdministrators(token: string) {
    const operator = await this.auth.requireOperator(token);
    await this.ensureBootstrapAdministrator();
    const { data, error } = await this.admin().rpc("platform_list_administrators");
    if (error) throw new ServiceUnavailableException("Administrators are unavailable.");
    const administrators = parsePlatformAdministratorList(typeof data === "string" ? parseJson(data) : data);
    if (!administrators) throw new ServiceUnavailableException("Administrators are unavailable.");
    const role = operator.administrator?.role ?? (operator.bootstrapFallback ? "Super Admin" : null);
    return {
      administrators: administrators.map(toPublicAdministrator),
      roles: administratorRoles,
      viewer: {
        id: operator.administrator?.id ?? null,
        role,
        canWrite: role === "Super Admin" || role === "Technical Administrator",
        canManageAdministrators: role === "Super Admin",
      },
    };
  }

  async getAdministrator(token: string, administratorKey: string) {
    await this.auth.requireAdministrator(token);
    const key = decodeURIComponent(administratorKey).trim();
    if (!key) throw new BadRequestException("Enter a valid administrator.");
    const { data, error } = await this.admin().rpc("platform_get_administrator", { administrator_key: key });
    if (error) throw new ServiceUnavailableException("Administrators are unavailable.");
    const payload = typeof data === "string" ? parseJson(data) : data;
    if (payload === null) throw new NotFoundException("Administrator was not found.");
    const administrator = parsePlatformAdministrator(payload);
    if (!administrator) throw new ServiceUnavailableException("Administrators are unavailable.");
    return { administrator: toPublicAdministrator(administrator), roles: administratorRoles };
  }

  async createAdministrator(token: string, body: Record<string, unknown>) {
    const operator = await this.auth.requireSuperAdmin(token);
    const draft = readAdministratorInvite(body);
    if (typeof draft === "string") throw new BadRequestException(draft);
    const admin = this.admin();
    const created = await admin.auth.admin.createUser({
      email: draft.email,
      password: draft.temporaryPassword,
      email_confirm: true,
      user_metadata: { name: draft.name },
      app_metadata: { platform_admin: true, platform_must_change_password: true, platform_otp_enabled: false },
    });
    if (created.error || !created.data.user) {
      const message = created.error?.message?.toLowerCase() ?? "";
      if (message.includes("already") || message.includes("registered") || message.includes("exists")) {
        throw new ConflictException("An administrator with that email already exists.");
      }
      throw new ServiceUnavailableException("Unable to create the administrator sign-in.");
    }
    const { data, error } = await admin.rpc("platform_create_administrator", {
      payload: {
        name: draft.name,
        email: draft.email,
        role: draft.role,
        authUserId: created.data.user.id,
        invitedBy: operator.user.id,
      },
    });
    if (error) {
      await admin.auth.admin.deleteUser(created.data.user.id);
      this.raiseAdministratorError(error);
    }
    const administrator = parsePlatformAdministrator(typeof data === "string" ? parseJson(data) : data);
    if (!administrator) {
      await admin.auth.admin.deleteUser(created.data.user.id);
      throw new ServiceUnavailableException("Administrators are unavailable.");
    }
    await this.recordPlatformAudit(
      operator.user.email ?? "Super Admin",
      "Administrator invited",
      administrator.id,
      `${administrator.name} was invited as ${administrator.role}.`,
    );
    return {
      administrator: toPublicAdministrator(administrator),
      signInEmail: draft.email,
      temporaryPassword: draft.temporaryPassword,
    };
  }

  async updateAdministrator(token: string, administratorKey: string, body: Record<string, unknown>) {
    const operator = await this.auth.requireSuperAdmin(token);
    const key = decodeURIComponent(administratorKey).trim();
    if (!key) throw new BadRequestException("Enter a valid administrator.");
    const draft = readAdministratorUpdate(body);
    if (typeof draft === "string") throw new BadRequestException(draft);
    const current = await this.requireAdministratorRecord(key);
    if (current.authUserId === operator.user.id && (draft.role || draft.status)) {
      throw new BadRequestException("You cannot change your own role or status.");
    }
    const { data, error } = await this.admin().rpc("platform_update_administrator", {
      administrator_key: key,
      payload: draft,
    });
    if (error) this.raiseAdministratorError(error);
    const administrator = parsePlatformAdministrator(typeof data === "string" ? parseJson(data) : data);
    if (!administrator) throw new NotFoundException("Administrator was not found.");
    if (draft.status === "suspended" || draft.status === "revoked") {
      await this.admin().auth.admin.updateUserById(administrator.authUserId, { ban_duration: "876000h" });
    }
    if (draft.status === "active") {
      await this.admin().auth.admin.updateUserById(administrator.authUserId, { ban_duration: "none" });
    }
    await this.recordPlatformAudit(
      operator.user.email ?? "Super Admin",
      "Administrator updated",
      administrator.id,
      `${administrator.name} role or status was updated.`,
    );
    return { administrator: toPublicAdministrator(administrator), roles: administratorRoles };
  }

  async listAudit(token: string) {
    await this.auth.requireAdministrator(token);
    const { data, error } = await this.admin().rpc("platform_list_audit_events", { result_limit: 2000 });
    if (!error) {
      const parsed = parsePlatformAuditDirectory(typeof data === "string" ? parseJson(data) : data);
      if (!parsed) throw new ServiceUnavailableException("Audit logs are unavailable.");
      return { events: parsed.events, total: parsed.total, limit: parsed.limit };
    }
    const events = await this.fallbackAuditDirectory();
    return { events, total: events.length, limit: 2000 };
  }

  async getAudit(token: string, tenantId: string, query: Record<string, unknown>) {
    await this.auth.requireAdministrator(token);
    const pageQuery = readAuditPageQuery(query);
    if (typeof pageQuery === "string") throw new BadRequestException(pageQuery);
    const record = await this.requireCompany(tenantId);
    const id = record.id;
    const { data, error } = await this.admin().rpc("platform_list_tenant_audit", {
      tenant_id: id,
      page: pageQuery.page,
      page_size: pageQuery.pageSize,
    });
    if (error) return fallbackTenantAudit(record, pageQuery.page, pageQuery.pageSize);
    const parsed = parseTenantAuditPage(typeof data === "string" ? parseJson(data) : data);
    if (!parsed) throw new NotFoundException("Company record was not found.");
    return parsed;
  }

  async recordTenantAudit(tenantId: string, actor: string, action: string, target: string, detail: string) {
    try {
      await this.admin().rpc("platform_record_tenant_audit", {
        tenant_id: tenantId,
        actor,
        action,
        target,
        detail: sanitizeAuditDetail(detail),
      });
    } catch {
      // Tenant and Super Admin actions stay available when audit persistence is not yet applied.
    }
  }

  async recordPlatformAudit(actor: string, action: string, target: string, detail: string) {
    try {
      await this.admin().rpc("platform_record_platform_audit", {
        actor,
        action,
        target,
        detail: sanitizeAuditDetail(detail),
      });
    } catch {
      // Platform actions stay available when the audit directory migration is not yet applied.
    }
  }

  private async fallbackAuditDirectory() {
    const tenants = await this.listTenants();
    const events: Array<{
      id: string;
      recordId: string;
      occurredAt: string;
      actor: string;
      action: string;
      target: string;
      detail: string;
      tenantId: string | null;
      tenantCode: string | null;
      company: string;
    }> = [];
    for (const tenant of tenants) {
      let page = 1;
      let totalPages = 1;
      while (page <= totalPages && events.length < 2000) {
        const { data, error } = await this.admin().rpc("platform_list_tenant_audit", {
          tenant_id: tenant.id,
          page,
          page_size: 50,
        });
        if (error) throw new ServiceUnavailableException("Audit logs are unavailable.");
        const parsed = parseTenantAuditPage(typeof data === "string" ? parseJson(data) : data);
        if (!parsed) throw new ServiceUnavailableException("Audit logs are unavailable.");
        totalPages = parsed.totalPages;
        for (const event of parsed.events) {
          events.push({
            id: event.id,
            recordId: event.id,
            occurredAt: event.occurredAt,
            actor: event.actor,
            action: event.action,
            target: event.target,
            detail: sanitizeAuditDetail(event.detail),
            tenantId: tenant.id,
            tenantCode: tenant.tenantCode,
            company: tenant.name,
          });
          if (events.length >= 2000) break;
        }
        if (totalPages === 0) break;
        page += 1;
      }
    }
    return events.sort(
      (left, right) => right.occurredAt.localeCompare(left.occurredAt) || right.recordId.localeCompare(left.recordId),
    );
  }

  async listUsage(token: string) {
    await this.auth.requireAdministrator(token);
    const { data, error } = await this.admin().rpc("platform_list_tenant_usage");
    if (error) throw new ServiceUnavailableException("Tenant usage is unavailable.");
    const tenants = await this.listTenants();
    const thresholds = await this.readSectionValues("usage_thresholds");
    return {
      usage: parseTenantUsageList(data).map((item) =>
        attachTenantUsageIdentity(
          applyUsageWarnings(item, thresholds),
          tenants.find((tenant) => tenant.id === item.tenantId),
        ),
      ),
    };
  }

  async getUsage(token: string, tenantId: string) {
    await this.auth.requireAdministrator(token);
    const record = await this.requireCompany(tenantId);
    const thresholds = await this.readSectionValues("usage_thresholds");
    const usage = attachTenantUsageIdentity(applyUsageWarnings(await this.readUsage(record.id), thresholds), record);
    return { ...usage, events: await this.readUsageEvents(record.id, usage) };
  }

  async readUsage(tenantId: string) {
    const { data, error } = await this.admin().rpc("platform_get_tenant_usage", { tenant_id: tenantId });
    if (error) throw new ServiceUnavailableException("Tenant usage is unavailable.");
    const parsed = parseTenantUsage(typeof data === "string" ? parseJson(data) : data);
    if (!parsed) throw new NotFoundException("Company record was not found.");
    return parsed;
  }

  private async readUsageEvents(tenantId: string, usage: TenantUsageRecord): Promise<TenantUsageEvent[]> {
    const { data, error } = await this.admin().rpc("platform_list_tenant_usage_events", { tenant_id: tenantId });
    if (error) return usage.events.length ? usage.events : fallbackUsageEvents(usage);
    const payload = typeof data === "string" ? parseJson(data) : data;
    if (!Array.isArray(payload)) return fallbackUsageEvents(usage);
    const events = payload.flatMap((entry) => {
      const event = parseTenantUsageEvent(entry);
      return event ? [event] : [];
    });
    return events.length ? events : fallbackUsageEvents(usage);
  }

  async getEntitlements(token: string, tenantId: string) {
    await this.auth.requireAdministrator(token);
    const record = await this.requireCompany(tenantId);
    return this.readEntitlements(record.id);
  }

  async updateEntitlements(token: string, tenantId: string, body: Record<string, unknown>) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const record = await this.requireCompany(tenantId);
    const id = record.id;
    const update = readEntitlementUpdate(body);
    if (typeof update === "string") throw new BadRequestException(update);
    const { data, error } = await this.admin().rpc("platform_update_tenant_entitlements", {
      tenant_id: id,
      module_ids: update.moduleIds,
      feature_paths: update.featurePaths,
      updated_by: administrator.id,
    });
    if (error?.code === "22023" || error?.message?.includes("invalid_tenant")) {
      throw new BadRequestException("Choose valid modules and pages for this company.");
    }
    if (error) throw new ServiceUnavailableException("Unable to save company entitlements.");
    const parsed = parseTenantEntitlements(data);
    if (!parsed) throw new NotFoundException("Company record was not found.");
    await this.recordTenantAudit(
      id,
      administrator.email ?? "Super Admin",
      "Entitlements updated",
      parsed.slug,
      `Workspace grants were replaced with ${parsed.moduleIds.length} modules and ${parsed.featurePaths.length} pages.`,
    );
    return parsed;
  }

  async readEntitlements(tenantId: string) {
    const { data, error } = await this.admin().rpc("platform_get_tenant_entitlements", {
      tenant_id: tenantId,
    });
    if (!error) {
      const parsed = parseTenantEntitlements(typeof data === "string" ? parseJson(data) : data);
      if (!parsed) throw new NotFoundException("Company record was not found.");
      return parsed;
    }
    const record = (await this.listTenants()).find((tenant) => tenant.id === tenantId);
    if (!record) throw new NotFoundException("Company record was not found.");
    return {
      tenantId: record.id,
      slug: record.slug,
      ...liveTenantDefaultAssignment(),
    };
  }

  async updateIndustry(token: string, tenantId: string, body: Record<string, unknown>) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const record = await this.requireCompany(tenantId);
    const id = record.id;
    const update = readIndustryUpdate(body);
    if (typeof update === "string") throw new BadRequestException(update);
    const { data, error } = await this.admin().rpc("platform_update_tenant_industry", {
      tenant_id: id,
      industry: update.industry,
    });
    if (error?.code === "22023" || error?.message?.includes("invalid_tenant")) {
      throw new BadRequestException("Check the industry value.");
    }
    if (error) throw new ServiceUnavailableException("Unable to save the company industry.");
    if (!data) throw new NotFoundException("Company record was not found.");
    const industryLabel = update.industry ? update.industry : "cleared";
    await this.recordTenantAudit(
      id,
      administrator.email ?? "Super Admin",
      "Industry updated",
      id,
      `Industry was set to ${industryLabel}.`,
    );
    return data;
  }

  async listBackups(token: string) {
    await this.auth.requireAdministrator(token);
    return this.readBackupReport();
  }

  async createBackup(token: string, body: Record<string, unknown>) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const collected = await this.collectBackupEvidence();
    const checksum = checksumSnapshot(collected.snapshot);
    const sizeBytes = snapshotSize(collected.snapshot);
    const policy = (await this.readBackupPolicy()).policy;
    const failed = collected.scopes.some((scope) => scope.severity === "severe" && scope.id !== "scope-pitr");
    const job: BackupJobRecord = {
      id: nextMemoryJobCode([...(await this.readBackupJobs()).jobs, ...this.backupMemoryJobs]),
      kind: "backup",
      backup: typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 80) : "On-demand platform backup",
      scope: "Platform catalog",
      status: failed ? "Failed" : "Succeeded",
      severity: failed ? "severe" : "healthy",
      retentionDays: policy.retentionDays,
      recovery: failed ? "Unavailable" : "Not verified",
      checksum: failed ? "" : checksum,
      sizeBytes: failed ? 0 : sizeBytes,
      source: "Live platform snapshot",
      issue: failed
        ? "The backup did not finish because one or more live recovery scopes could not be read."
        : "None",
      actor: administrator.email ?? "Super Admin",
      scheduledSlot: "",
      createdAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      hasArtifact: !failed,
      ...(failed ? {} : { artifact: collected.snapshot }),
    };
    const stored = await this.saveBackupJob(job);
    await this.recordPlatformAudit(
      administrator.email ?? "Super Admin",
      stored.status === "Failed" ? "Backup failed" : "Backup created",
      stored.id,
      stored.status === "Failed"
        ? "A platform backup did not finish."
        : "A platform backup snapshot was stored.",
    );
    return { record: stored, report: await this.readBackupReport() };
  }

  async getBackup(token: string, backupKey: string) {
    await this.auth.requireAdministrator(token);
    const record = await this.requireBackupJob(backupKey);
    return { record: stripArtifact(record) };
  }

  async verifyBackup(token: string, backupKey: string) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const record = await this.requireBackupJob(backupKey);
    if (record.kind !== "backup" || !record.hasArtifact) {
      throw new BadRequestException("Choose a backup that includes a stored snapshot.");
    }
    const stored = readStoredSnapshot(record.artifact);
    if (!stored || !record.checksum) {
      throw new ServiceUnavailableException("This backup snapshot is incomplete and cannot be verified.");
    }
    const recomputed = checksumSnapshot(stored);
    const collected = await this.collectBackupEvidence();
    const differences = compareSnapshots(collected.snapshot, stored);
    const matched = recomputed === record.checksum;
    const verified: BackupJobRecord = {
      ...record,
      status: matched ? "Verified" : "Mismatch",
      severity: matched ? (differences.length ? "warning" : "healthy") : "severe",
      recovery: matched ? (differences.length ? "Changed since backup" : "Ready") : "Checksum mismatch",
      issue: matched
        ? differences.length
          ? differences.join(" ")
          : "None"
        : "The stored checksum does not match the snapshot contents.",
      actor: administrator.email ?? record.actor,
    };
    const storedJob = await this.saveBackupJob(verified);
    const verification: BackupJobRecord = {
      id: nextMemoryJobCode([...(await this.readBackupJobs()).jobs, ...this.backupMemoryJobs]),
      kind: "verification",
      backup: `${record.backup} verification`,
      scope: record.scope,
      status: storedJob.status === "Verified" ? "Verified" : "Mismatch",
      severity: storedJob.severity,
      retentionDays: storedJob.retentionDays,
      recovery: storedJob.recovery,
      checksum: storedJob.checksum,
      sizeBytes: storedJob.sizeBytes,
      source: "Checksum and live count comparison",
      issue: storedJob.issue,
      actor: administrator.email ?? "Super Admin",
      scheduledSlot: "",
      createdAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      hasArtifact: false,
    };
    await this.saveBackupJob(verification);
    await this.recordPlatformAudit(
      administrator.email ?? "Super Admin",
      "Backup verified",
      storedJob.id,
      storedJob.status === "Verified"
        ? "The stored backup checksum was verified."
        : "The stored backup checksum did not match.",
    );
    return { record: stripArtifact(storedJob), differences, report: await this.readBackupReport() };
  }

  async downloadBackup(token: string, backupKey: string) {
    await this.auth.requireAdministrator(token);
    const record = await this.requireBackupJob(backupKey);
    if (!record.hasArtifact || record.artifact === undefined) {
      throw new NotFoundException("This recovery record has no downloadable snapshot.");
    }
    return {
      filename: `${record.id}.json`,
      body: JSON.stringify(
        {
          id: record.id,
          backup: record.backup,
          scope: record.scope,
          checksum: record.checksum,
          createdAt: record.createdAt,
          snapshot: record.artifact,
        },
        null,
        2,
      ),
    };
  }

  async restoreBackup(token: string, backupKey: string, body: Record<string, unknown>) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const record = await this.requireBackupJob(backupKey);
    if (record.kind !== "backup" || !record.hasArtifact) {
      throw new BadRequestException("Choose a backup that includes a stored snapshot.");
    }
    const mode = body.mode === "request" ? "request" : "drill";
    if (mode === "request" && body.confirmation !== "RESTORE") {
      throw new BadRequestException("Type RESTORE to request a production restore.");
    }
    const stored = readStoredSnapshot(record.artifact);
    if (!stored) throw new ServiceUnavailableException("This backup snapshot is incomplete and cannot be restored.");
    const collected = await this.collectBackupEvidence();
    const differences = compareSnapshots(collected.snapshot, stored);
    const drill = mode === "drill";
    const job: BackupJobRecord = {
      id: nextMemoryJobCode([...(await this.readBackupJobs()).jobs, ...this.backupMemoryJobs]),
      kind: drill ? "restore_drill" : "restore_request",
      backup: drill ? `${record.backup} restore drill` : `${record.backup} restore request`,
      scope: record.scope,
      status: drill ? (differences.length ? "Mismatch" : "Verified") : "Blocked",
      severity: drill ? (differences.length ? "warning" : "healthy") : "warning",
      retentionDays: record.retentionDays,
      recovery: drill ? (differences.length ? "Changed since backup" : "Ready") : "Production restore blocked",
      checksum: record.checksum,
      sizeBytes: record.sizeBytes,
      source: drill ? "Restore drill against live counts" : "Production restore request",
      issue: drill
        ? differences.length
          ? differences.join(" ")
          : "None"
        : "Production restore is blocked until a reviewed restore window is approved. The restore drill compared this snapshot with live platform counts and did not write production data.",
      actor: administrator.email ?? "Super Admin",
      scheduledSlot: "",
      createdAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      hasArtifact: false,
    };
    const storedJob = await this.saveBackupJob(job);
    await this.recordPlatformAudit(
      administrator.email ?? "Super Admin",
      drill ? "Restore drill completed" : "Production restore requested",
      storedJob.id,
      drill
        ? "A restore drill compared the snapshot with live platform counts. Production data was not changed."
        : "A production restore request was recorded and remains blocked.",
    );
    return {
      record: storedJob,
      differences,
      message: drill
        ? differences.length
          ? "Restore drill found differences between this backup and live platform counts. Production data was not changed."
          : "Restore drill matched the live platform counts. Production data was not changed."
        : job.issue,
      report: await this.readBackupReport(),
    };
  }

  async saveBackupPolicy(token: string, body: Record<string, unknown>) {
    const administrator = await this.auth.requirePlatformWriter(token);
    const parsed = readBackupPolicyUpdate(body);
    if (typeof parsed === "string") throw new BadRequestException(parsed);
    const current = await this.readBackupPolicy();
    const next: BackupPolicy = { ...parsed, updatedAt: new Date().toISOString() };
    if (current.persisted) {
      const { data, error } = await this.admin().rpc("platform_save_backup_policy", { payload: next });
      if (error) throw new ServiceUnavailableException("Backup policy could not be saved.");
      await this.recordPlatformAudit(
        administrator.email ?? "Super Admin",
        "Backup policy saved",
        "backup-policy",
        "The platform backup retention policy was saved.",
      );
      return { policy: parseBackupPolicy(typeof data === "string" ? parseJson(data) : data), report: await this.readBackupReport() };
    }
    this.backupMemoryPolicy = next;
    return { policy: next, report: await this.readBackupReport() };
  }

  async signals(token: string) {
    await this.auth.requireAdministrator(token);
    try {
      const health = await collectPlatformHealth({
        token,
        admin: this.admin(),
        listTenants: () => this.listTenants(),
        apiBase: process.env.CRMS_API_INTERNAL_URL ?? `http://127.0.0.1:${process.env.API_PORT ?? 4000}`,
        adminOrigin: process.env.CRMS_ADMIN_ORIGIN ?? "http://127.0.0.1:3002",
      });
      return buildPlatformSignals(health.records, health.services, new Date());
    } catch {
      return buildPlatformSignals(
        [],
        [
          makeHealthCheck({
            id: "postgresql",
            name: "PostgreSQL",
            endpoint: "RPC platform_list_tenants",
            severity: "severe",
            latencyMs: null,
            checkedAt: new Date().toISOString(),
            issue: "Platform database credentials are not configured. Super Admin health checks cannot read hosted data.",
            detail: "Platform database is not configured.",
          }),
        ],
        new Date(),
      );
    }
  }

  private async readBackupReport() {
    const collectedAt = new Date().toISOString();
    const [evidence, jobs, policy] = await Promise.all([
      this.collectBackupEvidence(),
      this.readBackupJobs(),
      this.readBackupPolicy(),
    ]);
    return buildBackupReport({
      scopes: [
        ...evidence.scopes,
        persistenceScope({
          persisted: jobs.persisted,
          collectedAt,
          issue:
            "Backup job history is unavailable because migration 0018 is not applied. On-demand backups stay in API memory until the process restarts. Live recovery scopes still come from hosted data.",
        }),
      ],
      jobs: jobs.jobs,
      policy: policy.policy,
      persisted: jobs.persisted,
    });
  }

  private async collectBackupEvidence() {
    return collectBackupSnapshot({
      admin: this.admin(),
      listTenants: () => this.listTenants(),
      listPlans: () => this.readPlans(),
      listInvoices: () => this.previewInvoices(),
      listPayments: () => this.previewPayments(),
      listUsage: () => this.previewUsage(),
    });
  }

  private async previewInvoices() {
    const template = await this.readInvoiceTemplate();
    const rules = await this.readSectionValues("invoice_rules");
    return buildPlatformInvoices(await this.listTenants(), template, new Date(), rules).map((invoice) => ({
      number: invoice.number,
      companyId: invoice.companyId,
      status: invoice.status,
      totalMinor: invoice.amountMinor,
    }));
  }

  private async previewPayments() {
    const invoices = buildPlatformInvoices(
      await this.listTenants(),
      await this.readInvoiceTemplate(),
      new Date(),
      await this.readSectionValues("invoice_rules"),
    );
    const { data, error } = await this.admin().rpc("platform_list_subscription_payments");
    const stored = error ? [] : parsePlatformPaymentRecords(typeof data === "string" ? parseJson(data) : data);
    return buildPlatformPayments(invoices, stored).map((payment) => ({
      id: payment.id,
      invoice: payment.invoice,
      status: payment.status,
      amountMinor: payment.amountMinor,
    }));
  }

  private async previewUsage() {
    const { data, error } = await this.admin().rpc("platform_list_tenant_usage");
    if (error) throw new ServiceUnavailableException("Tenant usage is unavailable.");
    return parseTenantUsageList(data).map((item) => ({
      tenantId: item.tenantId,
      storageBytes: item.storageBytes,
      emailsSent: item.emailsSent,
      apiRequests: item.apiRequests,
    }));
  }

  private async readBackupJobs(): Promise<{ persisted: boolean; jobs: BackupJobRecord[] }> {
    const { data, error } = await this.admin().rpc("platform_list_backup_jobs");
    if (error) {
      if (missingBackupStore(error)) return { persisted: false, jobs: this.backupMemoryJobs };
      throw new ServiceUnavailableException("Backup history is unavailable.");
    }
    return { persisted: true, jobs: parseBackupJobs(typeof data === "string" ? parseJson(data) : data) };
  }

  private async readBackupPolicy(): Promise<{ persisted: boolean; policy: BackupPolicy }> {
    const { data, error } = await this.admin().rpc("platform_get_backup_policy");
    if (error) {
      if (missingBackupStore(error)) return { persisted: false, policy: this.backupMemoryPolicy };
      throw new ServiceUnavailableException("Backup policy is unavailable.");
    }
    return { persisted: true, policy: parseBackupPolicy(typeof data === "string" ? parseJson(data) : data) };
  }

  private async saveBackupJob(job: BackupJobRecord) {
    const payload = {
      id: job.id,
      kind: job.kind,
      backup: job.backup,
      scope: job.scope,
      status: job.status,
      severity: job.severity,
      retentionDays: job.retentionDays,
      recovery: job.recovery,
      checksum: job.checksum,
      sizeBytes: job.sizeBytes,
      source: job.source,
      issue: job.issue,
      actor: job.actor,
      scheduledSlot: job.scheduledSlot,
      artifact: job.artifact ?? null,
    };
    const { data, error } = await this.admin().rpc("platform_upsert_backup_job", { payload });
    if (!error) {
      const stored = parseBackupJob(typeof data === "string" ? parseJson(data) : data);
      if (stored) return { ...stored, ...(job.artifact !== undefined ? { artifact: job.artifact, hasArtifact: true } : {}) };
    } else if (!missingBackupStore(error)) {
      throw new ServiceUnavailableException("Backup job could not be saved.");
    }
    this.backupMemoryJobs = [job, ...this.backupMemoryJobs.filter((item) => item.id !== job.id)];
    return job;
  }

  private async requireBackupJob(backupKey: string) {
    const key = decodeURIComponent(backupKey).trim();
    if (!key) throw new BadRequestException("Enter a valid backup record.");
    const persisted = await this.readBackupJobs();
    if (persisted.persisted) {
      const { data, error } = await this.admin().rpc("platform_get_backup_job", { job_code: key });
      if (!error) {
        const stored = parseBackupJob(typeof data === "string" ? parseJson(data) : data);
        if (stored) return stored;
      } else if (!missingBackupStore(error)) {
        throw new ServiceUnavailableException("Backup record is unavailable.");
      }
    }
    const memory = [...persisted.jobs, ...this.backupMemoryJobs].find((job) => job.id === key);
    if (!memory) throw new NotFoundException("Backup record was not found.");
    return memory;
  }

  private raiseTicketError(error: { message?: string }) {
    const mapped = ticketRpcMessage(error);
    if (mapped.status === 404) throw new NotFoundException(mapped.message);
    if (mapped.status === 400) throw new BadRequestException(mapped.message);
    throw new ServiceUnavailableException(mapped.message);
  }

  private raiseAnnouncementError(error: { message?: string }) {
    const mapped = announcementRpcMessage(error);
    if (mapped.status === 404) throw new NotFoundException(mapped.message);
    if (mapped.status === 400) throw new BadRequestException(mapped.message);
    throw new ServiceUnavailableException(mapped.message);
  }

  private raiseSettingSectionError(error: { message?: string; code?: string }) {
    const mapped = settingSectionRpcMessage(error);
    if (mapped.status === 409) throw new ConflictException(mapped.message);
    if (mapped.status === 400) throw new BadRequestException(mapped.message);
    throw new ServiceUnavailableException(mapped.message);
  }

  private raiseAdministratorError(error: { code?: string; message?: string }) {
    const mapped = administratorRpcMessage(error);
    if (mapped.status === 404) throw new NotFoundException(mapped.message);
    if (mapped.status === 409) throw new ConflictException(mapped.message);
    if (mapped.status === 400) throw new BadRequestException(mapped.message);
    throw new ServiceUnavailableException(mapped.message);
  }

  private async ensureBootstrapAdministrator() {
    const administratorId = process.env.PLATFORM_ADMIN_USER_ID;
    if (!administratorId) return;
    const { data } = await this.admin().auth.admin.getUserById(administratorId);
    const user = data.user;
    if (!user?.email) return;
    const { error } = await this.admin().rpc("platform_ensure_bootstrap_administrator", {
      auth_user_id: administratorId,
      admin_email: user.email,
      admin_name: typeof user.user_metadata?.name === "string" ? user.user_metadata.name : "Super Admin",
    });
    if (error) throw new ServiceUnavailableException("Administrators are unavailable.");
  }

  private async requireAdministratorRecord(administratorKey: string) {
    const { data, error } = await this.admin().rpc("platform_get_administrator", { administrator_key: administratorKey });
    if (error) throw new ServiceUnavailableException("Administrators are unavailable.");
    const payload = typeof data === "string" ? parseJson(data) : data;
    if (payload === null) throw new NotFoundException("Administrator was not found.");
    const administrator = parsePlatformAdministrator(payload);
    if (!administrator) throw new ServiceUnavailableException("Administrators are unavailable.");
    return administrator;
  }

  private async announcementPayload(draft: {
    audience?: string;
    tenantId?: string | null;
    planName?: string | null;
  }) {
    const payload = { ...draft };
    if (draft.audience === "company" || draft.tenantId) {
      const tenantKey = draft.tenantId;
      if (!tenantKey) throw new BadRequestException("Select a company for this announcement.");
      const company = await this.requireCompany(tenantKey);
      payload.tenantId = company.id;
      payload.planName = null;
    }
    if (draft.audience === "plan" || draft.planName) {
      const planName = draft.planName?.trim() ?? "";
      if (!planName) throw new BadRequestException("Select a plan for this announcement.");
      const plans = await this.readPlans();
      if (!plans.some((plan) => plan.name === planName)) {
        throw new BadRequestException("Select a valid plan.");
      }
      payload.planName = planName;
      payload.tenantId = null;
    }
    if (draft.audience === "all_companies") {
      payload.tenantId = null;
      payload.planName = null;
    }
    return payload;
  }

  private async requireCompany(tenantKey: string): Promise<PlatformTenantRecord> {
    const key = readCompanyKey(tenantKey);
    if (!key) throw new BadRequestException("Enter a valid company record.");
    const record = (await this.listTenants()).find(
      (tenant) =>
        tenant.id === key || tenant.tenantCode === key || tenant.subscriptionCode === key,
    );
    if (!record) throw new NotFoundException("Company record was not found.");
    return record;
  }

  private async readInvoices(): Promise<PlatformInvoiceRecord[]> {
    const template = await this.readInvoiceTemplate();
    const invoices = buildPlatformInvoices(
      await this.listTenants(),
      template,
      new Date(),
      await this.readSectionValues("invoice_rules"),
    );
    for (const invoice of invoices) {
      await this.admin().rpc("platform_upsert_subscription_invoice", {
        invoice: { ...invoice, template },
      });
    }
    return invoices;
  }

  private async readPayments(): Promise<PlatformPaymentRecord[]> {
    const invoices = await this.readInvoices();
    const { data, error } = await this.admin().rpc("platform_list_subscription_payments");
    const stored = error ? [] : parsePlatformPaymentRecords(typeof data === "string" ? parseJson(data) : data);
    const payments = buildPlatformPayments(invoices, stored);
    for (const payment of payments) {
      await this.admin().rpc("platform_upsert_subscription_payment", {
        payment: { ...payment, status: storedPaymentStatus(payment.status) },
      });
    }
    return payments;
  }

  private async requireInvoice(invoiceKey: string) {
    const key = decodeURIComponent(invoiceKey).trim();
    const invoice = (await this.readInvoices()).find(
      (item) => item.id === key || item.number === key || item.companyId === key,
    );
    if (!invoice) throw new NotFoundException("Invoice was not found.");
    return invoice;
  }

  /** Reads one settings section; falls back to defaults if settings storage is unavailable. */
  private async readSectionValues<K extends SettingSectionKey>(key: K): Promise<SettingSectionValues[K]> {
    const { data, error } = await this.admin().rpc("platform_list_setting_sections");
    if (error) return defaultSettingSections[key];
    const stored = parseStoredSettingSections(typeof data === "string" ? parseJson(data) : data).find(
      (section) => section.key === key,
    );
    return resolveSettingSection(key, stored?.values);
  }

  private async readInvoiceTemplate(): Promise<InvoiceTemplate> {
    const { data, error } = await this.admin().rpc("platform_get_invoice_template");
    if (error) return this.invoiceTemplateMemory;
    const parsed = parseInvoiceTemplate(typeof data === "string" ? parseJson(data) : data);
    this.invoiceTemplateMemory = parsed;
    return parsed;
  }

  private async listTenants() {
    const { data, error } = await this.admin().rpc("platform_list_tenants");
    if (error) throw new ServiceUnavailableException("Platform tenant data is unavailable.");
    const payload = typeof data === "string" ? parseJson(data) : data;
    return withSubscriptionCodes(withTenantCodes(parseTenantRecords(payload)));
  }

  private async readPlans() {
    const { data, error } = await this.admin().rpc("platform_list_plans");
    if (error) throw new ServiceUnavailableException("Platform plans are unavailable.");
    const payload = typeof data === "string" ? parseJson(data) : data;
    return parsePlatformPlanRecords(payload);
  }

  private async listPasswordFlags(tenantIds: string[]) {
    if (!tenantIds.length) return [];
    const { data, error } = await this.admin()
      .schema("platform")
      .from("tenant_admins")
      .select("tenant_id, must_change_password")
      .in("tenant_id", tenantIds);
    if (error || !Array.isArray(data)) return [];
    return data.flatMap((row) => {
      if (!row || typeof row !== "object") return [];
      const tenantId = (row as { tenant_id?: unknown }).tenant_id;
      const mustChangePassword = (row as { must_change_password?: unknown }).must_change_password;
      if (typeof tenantId !== "string" || typeof mustChangePassword !== "boolean") return [];
      return [{ tenantId, mustChangePassword }];
    });
  }

  private async listIdentitiesFallback() {
    const tenants = await this.listTenants();
    const passwordFlags = await this.listPasswordFlags(tenants.map((tenant) => tenant.id));
    const passwordByTenant = new Map(
      passwordFlags.map((flag) => [flag.tenantId, flag.mustChangePassword] as const),
    );
    const tableAdmins = await this.listTenantAdminIdentities();
    const admins =
      tableAdmins.length > 0
        ? tableAdmins.map((admin) => ({
            ...admin,
            mustChangePassword: passwordByTenant.get(admin.tenantId) ?? admin.mustChangePassword,
          }))
        : tenants.map((tenant) => ({
            id: tenant.adminId,
            tenantId: tenant.id,
            name: tenant.adminName,
            email: tenant.adminEmail,
            authUserId: null as string | null,
            mustChangePassword: passwordByTenant.get(tenant.id) ?? false,
            createdAt: tenant.createdAt,
          }));
    const authUsers = await this.listAuthIdentitySnapshots(admins);
    const authByEmail = new Map(
      authUsers
        .filter((user) => user.email)
        .map((user) => [user.email!.toLowerCase(), user] as const),
    );
    const linkedAdmins = admins.map((admin) => {
      if (admin.authUserId) return admin;
      const matched = authByEmail.get(admin.email.toLowerCase());
      return matched ? { ...admin, authUserId: matched.id } : admin;
    });
    return buildIdentityRecords(
      linkedAdmins,
      tenants.map((tenant) => ({ id: tenant.id, name: tenant.name, slug: tenant.slug })),
      authUsers,
    );
  }

  private async listTenantAdminIdentities(): Promise<TenantAdminIdentitySource[]> {
    const { data, error } = await this.admin()
      .schema("platform")
      .from("tenant_admins")
      .select("id, tenant_id, name, email, auth_user_id, must_change_password, created_at");
    if (error || !Array.isArray(data)) return [];
    return data.flatMap((row) => {
      if (!row || typeof row !== "object") return [];
      const entry = row as Record<string, unknown>;
      if (typeof entry.id !== "string" || typeof entry.tenant_id !== "string") return [];
      if (typeof entry.name !== "string" || typeof entry.email !== "string") return [];
      const createdAt =
        typeof entry.created_at === "string"
          ? entry.created_at
          : entry.created_at instanceof Date
            ? entry.created_at.toISOString()
            : null;
      if (typeof entry.must_change_password !== "boolean" || !createdAt) return [];
      const authUserId =
        entry.auth_user_id === undefined || entry.auth_user_id === null ? null : entry.auth_user_id;
      if (authUserId !== null && typeof authUserId !== "string") return [];
      return [
        {
          id: entry.id,
          tenantId: entry.tenant_id,
          name: entry.name,
          email: entry.email,
          authUserId,
          mustChangePassword: entry.must_change_password,
          createdAt,
        },
      ];
    });
  }

  private async listAuthIdentitySnapshots(
    admins: Array<{ authUserId: string | null; email: string }>,
  ): Promise<Array<AuthIdentitySnapshot & { email: string | null }>> {
    const snapshots: Array<AuthIdentitySnapshot & { email: string | null }> = [];
    const seen = new Set<string>();
    const authUserIds = [...new Set(admins.flatMap((admin) => (admin.authUserId ? [admin.authUserId] : [])))];
    for (const authUserId of authUserIds) {
      try {
        const { data, error } = await this.admin().auth.admin.getUserById(authUserId);
        if (error || !data.user || seen.has(data.user.id)) continue;
        seen.add(data.user.id);
        snapshots.push(readAuthIdentitySnapshot(data.user));
      } catch {
        // Keep the administrator row even when Auth metadata is temporarily unavailable.
      }
    }
    if (admins.some((admin) => !admin.authUserId)) {
      try {
        const { data, error } = await this.admin().auth.admin.listUsers({ page: 1, perPage: 1000 });
        if (!error && data?.users) {
          for (const user of data.users) {
            if (!user?.id || seen.has(user.id)) continue;
            seen.add(user.id);
            snapshots.push(readAuthIdentitySnapshot(user));
          }
        }
      } catch {
        // Directory rows remain available without Auth last-sign-in metadata.
      }
    }
    return snapshots;
  }

  private admin() {
    const url = process.env.SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;
    if (!url || !secret) throw new ServiceUnavailableException("Platform database is not configured.");
    return createClient(url, secret, clientOptions);
  }

}

function stripArtifact(record: BackupJobRecord): BackupJobRecord {
  const copy = { ...record };
  delete copy.artifact;
  return copy;
}

function storedPaymentStatus(status: PlatformPaymentRecord["status"]) {
  switch (status) {
    case "Paid":
      return "Succeeded";
    case "Succeeded":
    case "Pending":
    case "Failed":
    case "Refunded":
      return status;
    default: {
      const exhaustive: never = status;
      return exhaustive;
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

function readAuthIdentitySnapshot(user: {
  id: string;
  email?: string | null;
  phone?: string | null;
  last_sign_in_at?: string | null;
  banned_until?: string | null;
  deleted_at?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): AuthIdentitySnapshot & { email: string | null } {
  const metadataMobile =
    user.user_metadata && typeof user.user_metadata.mobile === "string"
      ? user.user_metadata.mobile.trim()
      : "";
  const phone =
    typeof user.phone === "string" && user.phone.trim()
      ? user.phone.trim()
      : metadataMobile || null;
  return {
    id: user.id,
    email: typeof user.email === "string" ? user.email : null,
    lastSignInAt: typeof user.last_sign_in_at === "string" ? user.last_sign_in_at : null,
    bannedUntil: typeof user.banned_until === "string" ? user.banned_until : null,
    deletedAt: typeof user.deleted_at === "string" ? user.deleted_at : null,
    phone,
  };
}
