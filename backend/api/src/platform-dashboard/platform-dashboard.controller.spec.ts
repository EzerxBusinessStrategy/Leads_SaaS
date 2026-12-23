import { UnauthorizedException } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { PlatformDashboardController } from "./platform-dashboard.controller.js";
import type { PlatformDashboardService } from "./platform-dashboard.service.js";

describe("PlatformDashboardController tenant directory", () => {
  it("requires a Super Admin bearer token before listing tenants", () => {
    const controller = new PlatformDashboardController({
      list: async () => ({ tenants: [] }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listTenants()).toThrow(UnauthorizedException);
  });

  it("lists tenants for an authenticated Super Admin", async () => {
    const tenants = [{ id: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50", name: "QA Clinic 1524" }];
    const controller = new PlatformDashboardController({
      list: async (token: string) => {
        expect(token).toBe("admin-token");
        return { tenants };
      },
    } as unknown as PlatformDashboardService);
    await expect(controller.listTenants("Bearer admin-token")).resolves.toEqual({ tenants });
  });

  it("requires a Super Admin bearer token before reading or updating company entitlements", () => {
    const controller = new PlatformDashboardController({
      getEntitlements: async () => ({ tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3" }),
      updateEntitlements: async () => ({ tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3" }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.getTenantEntitlements("ef6bb205-5864-4cce-b33b-edbfcd88ddb3")).toThrow(
      UnauthorizedException,
    );
    expect(() =>
      controller.updateTenantEntitlements("ef6bb205-5864-4cce-b33b-edbfcd88ddb3", {
        moduleIds: ["dashboard"],
        featurePaths: ["/dashboard"],
      }),
    ).toThrow(UnauthorizedException);
  });

  it("requires a Super Admin bearer token before reading company support or audit history", () => {
    const controller = new PlatformDashboardController({
      getSupport: async () => ({ tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3" }),
      getAudit: async () => ({ tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3" }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.getTenantSupport("ef6bb205-5864-4cce-b33b-edbfcd88ddb3")).toThrow(
      UnauthorizedException,
    );
    expect(() => controller.getTenantAudit("ef6bb205-5864-4cce-b33b-edbfcd88ddb3", {})).toThrow(
      UnauthorizedException,
    );
  });

  it("requires a Super Admin bearer token before reading company billing history", () => {
    const controller = new PlatformDashboardController({
      getBilling: async () => ({ tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3" }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.getTenantBilling("ef6bb205-5864-4cce-b33b-edbfcd88ddb3")).toThrow(
      UnauthorizedException,
    );
  });

  it("requires a Super Admin bearer token before reading usage", () => {
    const controller = new PlatformDashboardController({
      listUsage: async () => ({ usage: [] }),
      getUsage: async () => ({ tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3" }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listUsage()).toThrow(UnauthorizedException);
    expect(() => controller.getTenantUsage("ef6bb205-5864-4cce-b33b-edbfcd88ddb3")).toThrow(
      UnauthorizedException,
    );
  });

  it("requires a Super Admin bearer token before listing or retrying provisioning jobs", () => {
    const controller = new PlatformDashboardController({
      listProvisioning: async () => ({ jobs: [] }),
      retryProvisioning: async () => ({ id: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50", status: "waiting" }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listProvisioning()).toThrow(UnauthorizedException);
    expect(() => controller.retryProvisioning("6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50")).toThrow(
      UnauthorizedException,
    );
  });

  it("requires a Super Admin bearer token before listing identities", () => {
    const controller = new PlatformDashboardController({
      listIdentities: async () => ({ identities: [] }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listIdentities()).toThrow(UnauthorizedException);
  });

  it("requires a Super Admin bearer token before listing invoices or the invoice template", async () => {
    const controller = new PlatformDashboardController({
      listInvoices: async () => ({ invoices: [] }),
      getInvoiceTemplate: async () => ({ template: {} }),
      saveInvoiceTemplate: async () => ({ template: {} }),
      getInvoice: async () => ({ invoice: {} }),
      downloadInvoice: async () => ({ filename: "INV-000001.html", html: "<html></html>" }),
      sendInvoice: async () => ({ sent: true }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listInvoices()).toThrow(UnauthorizedException);
    expect(() => controller.getInvoiceTemplate()).toThrow(UnauthorizedException);
    expect(() => controller.saveInvoiceTemplate({})).toThrow(UnauthorizedException);
    expect(() => controller.getInvoice("INV-000001")).toThrow(UnauthorizedException);
    await expect(controller.downloadInvoice("INV-000001")).rejects.toThrow(UnauthorizedException);
    expect(() => controller.sendInvoice("INV-000001", { email: "billing@example.test" })).toThrow(
      UnauthorizedException,
    );
  });

  it("requires a Super Admin bearer token before listing or changing support tickets", () => {
    const controller = new PlatformDashboardController({
      listTickets: async () => ({ tickets: [] }),
      createTicket: async () => ({ ticket: {} }),
      getTicket: async () => ({ ticket: {} }),
      updateTicket: async () => ({ ticket: {} }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listTickets()).toThrow(UnauthorizedException);
    expect(() => controller.createTicket({})).toThrow(UnauthorizedException);
    expect(() => controller.getTicket("TKT-000001")).toThrow(UnauthorizedException);
    expect(() => controller.updateTicket("TKT-000001", { status: "waiting" })).toThrow(UnauthorizedException);
  });

  it("requires a Super Admin bearer token before reading or saving settings sections", () => {
    const controller = new PlatformDashboardController({
      listSettingSections: async () => ({ sections: [] }),
      saveSettingSection: async () => ({ section: {} }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listSettingSections()).toThrow(UnauthorizedException);
    expect(() => controller.saveSettingSection("profile", {})).toThrow(UnauthorizedException);
  });

  it("passes the section key and body to the service for an authenticated Super Admin", async () => {
    const body = { values: { productName: "CRMS" }, expectedVersion: 1 };
    const controller = new PlatformDashboardController({
      saveSettingSection: async (token: string, key: string, received: unknown) => {
        expect(token).toBe("admin-token");
        expect(key).toBe("profile");
        expect(received).toBe(body);
        return { section: { key } };
      },
    } as unknown as PlatformDashboardService);
    await expect(controller.saveSettingSection("profile", body, "Bearer admin-token")).resolves.toEqual({
      section: { key: "profile" },
    });
  });

  it("requires a Super Admin bearer token before listing or changing announcements", () => {
    const controller = new PlatformDashboardController({
      listAnnouncements: async () => ({ announcements: [] }),
      createAnnouncement: async () => ({ announcement: {} }),
      getAnnouncement: async () => ({ announcement: {} }),
      updateAnnouncement: async () => ({ announcement: {} }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listAnnouncements()).toThrow(UnauthorizedException);
    expect(() => controller.createAnnouncement({})).toThrow(UnauthorizedException);
    expect(() => controller.getAnnouncement("ANN-000001")).toThrow(UnauthorizedException);
    expect(() => controller.updateAnnouncement("ANN-000001", { status: "published" })).toThrow(
      UnauthorizedException,
    );
  });

  it("requires a Super Admin bearer token before listing audit logs", () => {
    const controller = new PlatformDashboardController({
      listAudit: async () => ({ events: [] }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listAudit()).toThrow(UnauthorizedException);
  });

  it("lists audit logs for an authenticated Super Admin", async () => {
    const events = [{ id: "EVT-000001", action: "Tenant registered" }];
    const controller = new PlatformDashboardController({
      listAudit: async (token: string) => {
        expect(token).toBe("admin-token");
        return { events };
      },
    } as unknown as PlatformDashboardService);
    await expect(controller.listAudit("Bearer admin-token")).resolves.toEqual({ events });
  });

  it("lists announcements for an authenticated Super Admin", async () => {
    const announcements = [{ id: "ANN-000001", title: "Scheduled platform maintenance" }];
    const controller = new PlatformDashboardController({
      listAnnouncements: async (token: string) => {
        expect(token).toBe("admin-token");
        return { announcements };
      },
    } as unknown as PlatformDashboardService);
    await expect(controller.listAnnouncements("Bearer admin-token")).resolves.toEqual({ announcements });
  });

  it("lists support tickets for an authenticated Super Admin", async () => {
    const tickets = [{ id: "TKT-000001", subject: "Workspace invitation pending" }];
    const controller = new PlatformDashboardController({
      listTickets: async (token: string) => {
        expect(token).toBe("admin-token");
        return { tickets };
      },
    } as unknown as PlatformDashboardService);
    await expect(controller.listTickets("Bearer admin-token")).resolves.toEqual({ tickets });
  });

  it("requires a Super Admin bearer token before listing or changing backups", async () => {
    const controller = new PlatformDashboardController({
      listBackups: async () => ({ records: [] }),
      createBackup: async () => ({ record: {} }),
      saveBackupPolicy: async () => ({ policy: {} }),
      getBackup: async () => ({ record: {} }),
      downloadBackup: async () => ({ filename: "BKP-000001.json", body: "{}" }),
      verifyBackup: async () => ({ record: {} }),
      restoreBackup: async () => ({ record: {} }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listBackups()).toThrow(UnauthorizedException);
    expect(() => controller.createBackup({})).toThrow(UnauthorizedException);
    expect(() => controller.saveBackupPolicy({})).toThrow(UnauthorizedException);
    expect(() => controller.getBackup("BKP-000001")).toThrow(UnauthorizedException);
    await expect(controller.downloadBackup("BKP-000001")).rejects.toThrow(UnauthorizedException);
    expect(() => controller.verifyBackup("BKP-000001")).toThrow(UnauthorizedException);
    expect(() => controller.restoreBackup("BKP-000001", { mode: "drill" })).toThrow(UnauthorizedException);
  });

  it("requires a Super Admin bearer token before reading platform status", () => {
    const controller = new PlatformDashboardController({
      signals: async () => ({ services: [], tone: "orange", notifications: [], tenants: [] }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.status()).toThrow(UnauthorizedException);
  });

  it("requires a Super Admin bearer token before listing payments", () => {
    const controller = new PlatformDashboardController({
      listPayments: async () => ({ payments: [] }),
      getPayment: async () => ({ payment: {} }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listPayments()).toThrow(UnauthorizedException);
    expect(() => controller.getPayment("PAY-000001")).toThrow(UnauthorizedException);
  });

  it("requires a Super Admin bearer token before listing subscriptions", () => {
    const controller = new PlatformDashboardController({
      listSubscriptions: async () => ({ subscriptions: [] }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listSubscriptions()).toThrow(UnauthorizedException);
  });

  it("requires a Super Admin bearer token before listing or inviting administrators", () => {
    const controller = new PlatformDashboardController({
      listAdministrators: async () => ({ administrators: [] }),
      createAdministrator: async () => ({ administrator: {} }),
      getAdministrator: async () => ({ administrator: {} }),
      updateAdministrator: async () => ({ administrator: {} }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listAdministrators()).toThrow(UnauthorizedException);
    expect(() => controller.createAdministrator({ name: "Priya Nair" })).toThrow(UnauthorizedException);
    expect(() => controller.getAdministrator("ADM-000001")).toThrow(UnauthorizedException);
    expect(() => controller.updateAdministrator("ADM-000001", { status: "suspended" })).toThrow(
      UnauthorizedException,
    );
  });

  it("requires a Super Admin bearer token before listing or changing plans", () => {
    const controller = new PlatformDashboardController({
      listPlans: async () => ({ plans: [] }),
      createPlan: async () => ({ name: "Starter" }),
      updatePlan: async () => ({ name: "Starter" }),
      deletePlan: async () => ({ name: "Starter" }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.listPlans()).toThrow(UnauthorizedException);
    expect(() => controller.createPlan({ name: "Starter", monthlyAmountMinor: 100 })).toThrow(
      UnauthorizedException,
    );
    expect(() =>
      controller.updatePlan("Starter", { monthlyAmountMinor: 100, active: true }),
    ).toThrow(UnauthorizedException);
    expect(() => controller.deletePlan("Starter")).toThrow(UnauthorizedException);
  });

  it("lists identities for an authenticated Super Admin", async () => {
    const identities = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Clinic Admin",
        email: "admin@clinic.test",
        status: "active",
      },
    ];
    const controller = new PlatformDashboardController({
      listIdentities: async (token: string) => {
        expect(token).toBe("admin-token");
        return { identities };
      },
    } as unknown as PlatformDashboardService);
    await expect(controller.listIdentities("Bearer admin-token")).resolves.toEqual({ identities });
  });

  it("requires a Super Admin bearer token before updating company industry", () => {
    const controller = new PlatformDashboardController({
      updateIndustry: async () => ({ id: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3" }),
    } as unknown as PlatformDashboardService);
    expect(() => controller.updateTenantIndustry("ef6bb205-5864-4cce-b33b-edbfcd88ddb3", { industry: "Healthcare services" })).toThrow(
      UnauthorizedException,
    );
  });
});
