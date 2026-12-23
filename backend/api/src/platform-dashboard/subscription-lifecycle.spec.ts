import { describe, expect, it } from "vitest";
import { defaultInvoiceTemplate } from "./invoice-template.js";
import { emailLogoAttachment } from "./platform-invoice-mail.js";
import { renderInvoiceHtml, type PlatformInvoiceRecord } from "./platform-invoices.js";
import {
  parsePlanChangeResult,
  parseRenewalResult,
  parseSubscriptionChanges,
  parseWorkspaceState,
  readPlanChange,
  subscriptionRpcMessage,
  workspaceRefusal,
  type WorkspaceState,
} from "./subscription-lifecycle.js";
import { buildTenantBilling, withSubscriptionChanges } from "./tenant-billing.js";

const rawState = {
  status: "active",
  access: "full",
  expired: false,
  writeAllowed: true,
  usageRestricted: false,
  usageDetail: null,
  planName: "Starter",
  renewalAt: "2027-01-14T08:37:50.906112+00:00",
  graceEndsAt: "2027-01-21T08:37:50.906112+00:00",
  daysToRenewal: 23,
  reminder: false,
  support: { productName: "CRMS", email: "help@example.test", phone: "", website: "" },
  defaults: { locale: "en-IN", timezone: "Asia/Kolkata", currency: "INR" },
};

function state(overrides: Partial<WorkspaceState> = {}): WorkspaceState {
  const parsed = parseWorkspaceState(rawState);
  if (!parsed) throw new Error("fixture must parse");
  return { ...parsed, ...overrides };
}

describe("workspace state", () => {
  it("parses the database payload and rejects malformed ones", () => {
    expect(parseWorkspaceState(rawState)?.defaults.currency).toBe("INR");
    expect(parseWorkspaceState(JSON.stringify(rawState))?.support.email).toBe("help@example.test");
    expect(parseWorkspaceState({ ...rawState, access: "open" })).toBeNull();
    expect(parseWorkspaceState({ ...rawState, status: "paused" })).toBeNull();
    expect(parseWorkspaceState({ ...rawState, writeAllowed: "yes" })).toBeNull();
    expect(parseWorkspaceState({ ...rawState, defaults: { locale: "", timezone: "x", currency: "INR" } })).toBeNull();
    expect(parseWorkspaceState(null)).toBeNull();
  });

  it("allows reads and writes for a full workspace", () => {
    expect(workspaceRefusal(state(), "read")).toBeNull();
    expect(workspaceRefusal(state(), "write")).toBeNull();
  });

  it("refuses everything when blocked", () => {
    const blocked = state({ access: "blocked", writeAllowed: false });
    expect(workspaceRefusal(blocked, "read")).toMatch(/suspended/);
    expect(workspaceRefusal(blocked, "write")).toMatch(/suspended/);
  });

  it("keeps a read-only workspace readable but refuses writes", () => {
    const readOnly = state({ access: "read_only", status: "suspended", expired: true, writeAllowed: false });
    expect(workspaceRefusal(readOnly, "read")).toBeNull();
    expect(workspaceRefusal(readOnly, "write")).toMatch(/read-only/);
  });

  it("pauses writes, not reads, when a usage limit restricts the workspace", () => {
    const restricted = state({ usageRestricted: true, usageDetail: "Exceeded email", writeAllowed: false });
    expect(workspaceRefusal(restricted, "read")).toBeNull();
    expect(workspaceRefusal(restricted, "write")).toMatch(/usage limit/);
  });
});

describe("subscription changes", () => {
  it("validates the requested plan", () => {
    expect(readPlanChange({ planName: " Growth " })).toEqual({ planName: "Growth" });
    expect(readPlanChange({ planName: "" })).toBe("Choose a plan.");
    expect(readPlanChange({ planName: "x".repeat(81) })).toBe("Choose a plan.");
    expect(readPlanChange(null)).toBe("Choose a plan.");
  });

  it("maps database errors to specific messages", () => {
    expect(subscriptionRpcMessage({ message: "plan_unchanged", code: "22023" }).message).toMatch(/already on this plan/);
    expect(subscriptionRpcMessage({ message: "tenant_suspended", code: "22023" }).message).toMatch(/suspended/);
    expect(subscriptionRpcMessage({ message: "invalid_plan_change", code: "22023" }).status).toBe(400);
    expect(subscriptionRpcMessage({ message: "boom" }).status).toBe(503);
  });

  it("parses plan change and renewal results strictly", () => {
    const result = {
      planName: "Growth",
      monthlyAmountMinor: 499900,
      proration: {
        mode: "daily",
        applied: true,
        periodDays: 31,
        remainingDays: 10,
        creditMinor: 48355,
        chargeMinor: 161258,
        netMinor: 112903,
      },
    };
    expect(parsePlanChangeResult(result)?.proration.netMinor).toBe(112903);
    expect(parsePlanChangeResult({ ...result, proration: { ...result.proration, mode: "weekly" } })).toBeNull();
    expect(parsePlanChangeResult({ planName: "Growth" })).toBeNull();
    expect(parseRenewalResult({ planName: "Starter", renewalAt: "2027-02-14T00:00:00Z", chargeMinor: 149900 })).toEqual({
      status: "active",
      planName: "Starter",
      renewalAt: "2027-02-14T00:00:00Z",
      chargeMinor: 149900,
    });
    expect(parseRenewalResult({ planName: "Starter" })).toBeNull();
  });

  it("adds renewals and prorated plan changes to the billing history in date order", () => {
    const billing = buildTenantBilling({
      id: "t1",
      tenantCode: "100027",
      subscriptionCode: "SUB-000001",
      name: "Acme",
      slug: "acme",
      status: "active",
      planName: "Growth",
      billingInterval: "monthly",
      ownerName: "Owner",
      ownerEmail: "owner@example.test",
      monthlyAmountMinor: 499900,
      renewalAt: "2027-01-31T00:00:00.000Z",
      createdAt: "2026-12-01T00:00:00.000Z",
      industry: null,
      adminId: "a1",
      adminName: "Admin",
      adminEmail: "admin@example.test",
    });
    const changes = parseSubscriptionChanges([
      {
        id: "c1",
        kind: "plan_change",
        fromPlan: "Starter",
        toPlan: "Growth",
        prorationMode: "daily",
        prorated: true,
        periodDays: 31,
        remainingDays: 10,
        creditMinor: 48355,
        chargeMinor: 161258,
        netMinor: 112903,
        renewalAfter: null,
        actor: "admin@example.test",
        at: "2026-12-21T00:00:00.000Z",
      },
      {
        id: "c2",
        kind: "plan_change",
        fromPlan: "Growth",
        toPlan: "Starter",
        prorationMode: "none",
        prorated: false,
        periodDays: null,
        remainingDays: null,
        creditMinor: 0,
        chargeMinor: 0,
        netMinor: 0,
        renewalAfter: null,
        actor: "admin@example.test",
        at: "2026-12-22T00:00:00.000Z",
      },
      {
        id: "c3",
        kind: "renewal",
        fromPlan: "Starter",
        toPlan: "Starter",
        prorationMode: "none",
        prorated: false,
        periodDays: null,
        remainingDays: null,
        creditMinor: 0,
        chargeMinor: 149900,
        netMinor: 149900,
        renewalAfter: "2027-02-14T00:00:00Z",
        actor: "admin@example.test",
        at: "2026-12-23T00:00:00.000Z",
      },
      { id: "bad", kind: "refund" },
    ]);
    expect(changes).toHaveLength(3);
    const history = withSubscriptionChanges(billing, changes).history;
    expect(history.map((item) => item.type)).toEqual([
      "Subscription opened",
      "Plan changed",
      "Plan changed",
      "Renewal recorded",
      "Renewal scheduled",
    ]);
    expect(history[1]?.detail).toContain("Prorated by day for 10 of 31 days");
    expect(history[1]?.detail).toContain("amount due ₹1,129.03");
    expect(history[2]?.detail).toContain("No proration");
    expect(history[3]?.detail).toContain("2027-02-14");
  });
});

describe("invoice profile details", () => {
  const invoice: PlatformInvoiceRecord = {
    id: "INV-000001",
    number: "INV-000001",
    companyId: "t1",
    tenantCode: "100027",
    subscriptionCode: "SUB-000001",
    company: "Acme",
    ownerName: "Owner",
    ownerEmail: "owner@example.test",
    adminEmail: "admin@example.test",
    planName: "Growth",
    billingInterval: "monthly",
    amountMinor: 499900,
    paidMinor: 499900,
    currency: "INR",
    periodStart: "2026-12-01T00:00:00.000Z",
    periodEnd: "2027-01-01T00:00:00.000Z",
    dueAt: "2027-01-01T00:00:00.000Z",
    status: "Paid",
    issuedAt: "2026-12-01T00:00:00.000Z",
    lastSentAt: null,
    lastSentTo: null,
  };
  const seller = {
    legalEntity: "Example Technologies Pvt Ltd",
    registeredAddress: "1 Main Road, Kolkata",
    taxId: "29ABCDE1234F1Z5",
    website: "https://example.test",
    supportEmail: "help@example.test",
    supportPhone: "",
  };

  it("fills empty template address and tax ID from the platform profile", () => {
    const template = { ...defaultInvoiceTemplate, address: "", taxId: "" };
    const html = renderInvoiceHtml(invoice, template, undefined, { seller });
    expect(html).toContain("1 Main Road, Kolkata");
    expect(html).toContain("Tax ID: 29ABCDE1234F1Z5");
    expect(html).toContain("Example Technologies Pvt Ltd");
    expect(html).toContain("help@example.test · https://example.test");
  });

  it("keeps the invoice template values when they are set", () => {
    const template = { ...defaultInvoiceTemplate, address: "Template address", taxId: "TEMPLATE-ID" };
    const html = renderInvoiceHtml(invoice, template, undefined, { seller });
    expect(html).toContain("Template address");
    expect(html).not.toContain("1 Main Road, Kolkata");
    expect(html).toContain("Tax ID: TEMPLATE-ID");
  });

  it("escapes profile text and adds the email logo only for email", () => {
    const hostile = { ...seller, registeredAddress: "<script>alert(1)</script>" };
    const template = { ...defaultInvoiceTemplate, address: "" };
    expect(renderInvoiceHtml(invoice, template, undefined, { seller: hostile })).not.toContain("<script>");
    expect(renderInvoiceHtml(invoice, template)).not.toContain("cid:");
    expect(renderInvoiceHtml(invoice, template, undefined, { emailLogoCid: "brand-logo" })).toContain(
      'src="cid:brand-logo"',
    );
  });
});

describe("email logo attachment", () => {
  it("builds an inline attachment from a stored data URL", () => {
    expect(emailLogoAttachment("data:image/png;base64,iVBORw0KGgo=")).toEqual({
      filename: "logo.png",
      content: "iVBORw0KGgo=",
      content_id: "brand-logo",
      content_type: "image/png",
    });
    expect(emailLogoAttachment("data:image/jpeg;base64,/9j/4AAQ")?.filename).toBe("logo.jpg");
  });

  it("returns nothing for missing or unsupported logos", () => {
    expect(emailLogoAttachment(null)).toBeNull();
    expect(emailLogoAttachment("")).toBeNull();
    expect(emailLogoAttachment("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
    expect(emailLogoAttachment("https://example.test/logo.png")).toBeNull();
  });
});
