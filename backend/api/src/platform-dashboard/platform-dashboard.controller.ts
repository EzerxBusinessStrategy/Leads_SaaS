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
  StreamableFile,
  UnauthorizedException,
} from "@nestjs/common";
import { PlatformDashboardService } from "./platform-dashboard.service.js";

@Controller("api/v1/platform")
export class PlatformDashboardController {
  constructor(private readonly dashboard: PlatformDashboardService) {}

  @Get("dashboard")
  dashboardReport(
    @Query() query: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.summarize(this.token(authorization), query ?? {});
  }

  @Get("status")
  status(@Headers("authorization") authorization?: string) {
    return this.dashboard.signals(this.token(authorization));
  }

  @Get("tenants")
  listTenants(@Headers("authorization") authorization?: string) {
    return this.dashboard.list(this.token(authorization));
  }

  @Get("subscriptions")
  listSubscriptions(@Headers("authorization") authorization?: string) {
    return this.dashboard.listSubscriptions(this.token(authorization));
  }

  @Get("invoices")
  listInvoices(@Headers("authorization") authorization?: string) {
    return this.dashboard.listInvoices(this.token(authorization));
  }

  @Get("payments")
  listPayments(@Headers("authorization") authorization?: string) {
    return this.dashboard.listPayments(this.token(authorization));
  }

  @Get("payments/:id")
  getPayment(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.getPayment(this.token(authorization), id);
  }

  @Get("invoice-template")
  getInvoiceTemplate(@Headers("authorization") authorization?: string) {
    return this.dashboard.getInvoiceTemplate(this.token(authorization));
  }

  @Patch("invoice-template")
  saveInvoiceTemplate(
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.saveInvoiceTemplate(this.token(authorization), body ?? {});
  }

  @Get("invoices/:id/download")
  async downloadInvoice(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    const file = await this.dashboard.downloadInvoice(this.token(authorization), id);
    return new StreamableFile(Buffer.from(file.html, "utf8"), {
      type: "text/html; charset=utf-8",
      disposition: `attachment; filename="${file.filename}"`,
    });
  }

  @Get("invoices/:id")
  getInvoice(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.getInvoice(this.token(authorization), id);
  }

  @Post("invoices/:id/send")
  sendInvoice(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.sendInvoice(this.token(authorization), id, body ?? {});
  }

  @Get("plans")
  listPlans(@Headers("authorization") authorization?: string) {
    return this.dashboard.listPlans(this.token(authorization));
  }

  @Post("plans")
  createPlan(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.dashboard.createPlan(this.token(authorization), body ?? {});
  }

  @Patch("plans/:name")
  updatePlan(
    @Param("name") name: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.updatePlan(this.token(authorization), decodeURIComponent(name), body ?? {});
  }

  @Delete("plans/:name")
  deletePlan(@Param("name") name: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.deletePlan(this.token(authorization), decodeURIComponent(name));
  }

  @Get("backups")
  listBackups(@Headers("authorization") authorization?: string) {
    return this.dashboard.listBackups(this.token(authorization));
  }

  @Post("backups")
  createBackup(
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.createBackup(this.token(authorization), body ?? {});
  }

  @Patch("backups/policy")
  saveBackupPolicy(
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.saveBackupPolicy(this.token(authorization), body ?? {});
  }

  @Get("backups/:id/download")
  async downloadBackup(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    const file = await this.dashboard.downloadBackup(this.token(authorization), id);
    return new StreamableFile(Buffer.from(file.body, "utf8"), {
      type: "application/json; charset=utf-8",
      disposition: `attachment; filename="${file.filename}"`,
    });
  }

  @Get("backups/:id")
  getBackup(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.getBackup(this.token(authorization), id);
  }

  @Post("backups/:id/verify")
  verifyBackup(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.verifyBackup(this.token(authorization), id);
  }

  @Post("backups/:id/restore")
  restoreBackup(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.restoreBackup(this.token(authorization), id, body ?? {});
  }

  @Get("tickets")
  listTickets(@Headers("authorization") authorization?: string) {
    return this.dashboard.listTickets(this.token(authorization));
  }

  @Post("tickets")
  createTicket(
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.createTicket(this.token(authorization), body ?? {});
  }

  @Get("tickets/:id")
  getTicket(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.getTicket(this.token(authorization), id);
  }

  @Patch("tickets/:id")
  updateTicket(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.updateTicket(this.token(authorization), id, body ?? {});
  }

  @Get("public-branding")
  getPublicBranding() {
    return this.dashboard.getPublicBranding();
  }

  @Get("setting-sections")
  listSettingSections(@Headers("authorization") authorization?: string) {
    return this.dashboard.listSettingSections(this.token(authorization));
  }

  @Patch("setting-sections/:key")
  saveSettingSection(
    @Param("key") key: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.saveSettingSection(this.token(authorization), key, body ?? {});
  }

  @Get("announcements")
  listAnnouncements(@Headers("authorization") authorization?: string) {
    return this.dashboard.listAnnouncements(this.token(authorization));
  }

  @Get("audit")
  listAudit(@Headers("authorization") authorization?: string) {
    return this.dashboard.listAudit(this.token(authorization));
  }

  @Post("announcements")
  createAnnouncement(
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.createAnnouncement(this.token(authorization), body ?? {});
  }

  @Get("announcements/:id")
  getAnnouncement(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.getAnnouncement(this.token(authorization), id);
  }

  @Patch("announcements/:id")
  updateAnnouncement(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.updateAnnouncement(this.token(authorization), id, body ?? {});
  }

  @Get("administrators")
  listAdministrators(@Headers("authorization") authorization?: string) {
    return this.dashboard.listAdministrators(this.token(authorization));
  }

  @Post("administrators")
  createAdministrator(
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.createAdministrator(this.token(authorization), body ?? {});
  }

  @Get("administrators/:id")
  getAdministrator(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.getAdministrator(this.token(authorization), id);
  }

  @Patch("administrators/:id")
  updateAdministrator(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.updateAdministrator(this.token(authorization), id, body ?? {});
  }

  @Get("usage")
  listUsage(@Headers("authorization") authorization?: string) {
    return this.dashboard.listUsage(this.token(authorization));
  }

  @Get("provisioning")
  listProvisioning(@Headers("authorization") authorization?: string) {
    return this.dashboard.listProvisioning(this.token(authorization));
  }

  @Get("identities")
  listIdentities(@Headers("authorization") authorization?: string) {
    return this.dashboard.listIdentities(this.token(authorization));
  }

  @Post("provisioning/:id/retry")
  retryProvisioning(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.retryProvisioning(this.token(authorization), id);
  }

  @Get("tenants/:id/usage")
  getTenantUsage(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.getUsage(this.token(authorization), id);
  }

  @Get("tenants/:id/billing")
  getTenantBilling(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.getBilling(this.token(authorization), id);
  }

  @Get("tenants/:id/support")
  getTenantSupport(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.getSupport(this.token(authorization), id);
  }

  @Get("tenants/:id/audit")
  getTenantAudit(
    @Param("id") id: string,
    @Query() query: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.getAudit(this.token(authorization), id, query ?? {});
  }

  @Post("tenants")
  createTenant(@Body() body: Record<string, unknown>, @Headers("authorization") authorization?: string) {
    return this.dashboard.createTenant(this.token(authorization), body ?? {});
  }

  @Get("tenants/:id/entitlements")
  getTenantEntitlements(
    @Param("id") id: string,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.getEntitlements(this.token(authorization), id);
  }

  @Patch("tenants/:id/entitlements")
  updateTenantEntitlements(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.updateEntitlements(this.token(authorization), id, body ?? {});
  }

  @Post("tenants/:id/renew")
  renewTenant(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.dashboard.renewTenant(this.token(authorization), id);
  }

  @Post("tenants/:id/plan")
  changeTenantPlan(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.changeTenantPlan(this.token(authorization), id, body ?? {});
  }

  @Patch("tenants/:id")
  updateTenantIndustry(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Headers("authorization") authorization?: string,
  ) {
    return this.dashboard.updateIndustry(this.token(authorization), id, body ?? {});
  }

  private token(header?: string) {
    if (!header?.startsWith("Bearer ")) throw new UnauthorizedException("Sign-in required.");
    return header.slice(7);
  }
}
