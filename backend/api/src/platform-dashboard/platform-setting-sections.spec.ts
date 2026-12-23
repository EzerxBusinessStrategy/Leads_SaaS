import { describe, expect, it } from "vitest";

import {
  defaultSettingSections,
  mergeSettingSections,
  parseStoredSettingSection,
  readExpectedVersion,
  readSettingSection,
  resolveSettingSection,
  settingSectionKeys,
  settingSectionRpcMessage,
} from "./platform-setting-sections.js";

const pngPixel =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

describe("platform setting sections", () => {
  it("accepts the defaults for every section", () => {
    for (const key of settingSectionKeys) {
      expect(readSettingSection(key, defaultSettingSections[key])).toEqual(defaultSettingSections[key]);
    }
  });

  it("validates the platform profile", () => {
    const base = { ...defaultSettingSections.profile };
    expect(readSettingSection("profile", { ...base, productName: " " })).toMatch(/product name/);
    expect(readSettingSection("profile", { ...base, supportEmail: "nope" })).toMatch(/email/);
    expect(readSettingSection("profile", { ...base, supportPhone: "abc" })).toMatch(/phone/);
    expect(readSettingSection("profile", { ...base, website: "http://example.com" })).toMatch(/https/);
    expect(readSettingSection("profile", { ...base, defaultCurrency: "XXX" })).toMatch(/currency/);
    expect(readSettingSection("profile", { ...base, defaultTimezone: "Mars/Base" })).toMatch(/timezone/);
    expect(
      readSettingSection("profile", {
        ...base,
        supportEmail: "help@example.com",
        supportPhone: "+91 98765 43210",
        website: "https://example.com",
      }),
    ).toMatchObject({ supportEmail: "help@example.com", defaultLocale: "en-IN" });
  });

  it("validates branding colors, images, and sender names", () => {
    const base = { ...defaultSettingSections.branding };
    expect(readSettingSection("branding", { ...base, accentColor: "blue" })).toMatch(/accent color/);
    expect(readSettingSection("branding", { ...base, logoDataUrl: "https://x.test/logo.png" })).toMatch(/logo/);
    expect(readSettingSection("branding", { ...base, logoDataUrl: "data:image/svg+xml;base64,AAAA" })).toMatch(
      /logo/,
    );
    expect(readSettingSection("branding", { ...base, emailSenderName: 'Evil" <x@y.z>' })).toMatch(/sender/);
    expect(readSettingSection("branding", { ...base, logoDataUrl: pngPixel })).toMatchObject({
      logoDataUrl: pngPixel,
    });
    const oversized = `data:image/png;base64,${"A".repeat(250000)}`;
    expect(readSettingSection("branding", { ...base, faviconDataUrl: oversized })).toMatch(/favicon/);
  });

  it("validates invoice numbering and tax display", () => {
    const base = { ...defaultSettingSections.invoice_rules };
    expect(readSettingSection("invoice_rules", { ...base, startNumber: 0 })).toMatch(/Starting number/);
    expect(readSettingSection("invoice_rules", { ...base, startNumber: 12345, numberPadding: 4 })).toMatch(
      /Number length/,
    );
    expect(readSettingSection("invoice_rules", { ...base, resetPeriod: "weekly" })).toMatch(/restarts/);
    expect(readSettingSection("invoice_rules", { ...base, taxMode: "inclusive", taxRateBasisPoints: 0 })).toMatch(
      /tax rate/,
    );
    expect(readSettingSection("invoice_rules", { ...base, taxRateBasisPoints: 10001 })).toMatch(/Tax rate/);
    expect(
      readSettingSection("invoice_rules", { ...base, taxMode: "inclusive", taxRateBasisPoints: 1800 }),
    ).toMatchObject({ taxMode: "inclusive", taxRateBasisPoints: 1800 });
  });

  it("validates billing policy and normalizes reminder days", () => {
    const base = { ...defaultSettingSections.billing_policy };
    expect(readSettingSection("billing_policy", { ...base, trialDays: 91 })).toMatch(/Trial/);
    expect(readSettingSection("billing_policy", { ...base, graceDays: -1 })).toMatch(/Grace/);
    expect(readSettingSection("billing_policy", { ...base, suspensionBehavior: "deleted" })).toMatch(/suspended/);
    expect(readSettingSection("billing_policy", { ...base, renewalReminderDays: [7, 7] })).toMatch(/reminder/);
    expect(readSettingSection("billing_policy", { ...base, renewalReminderDays: [1, 2, 3, 4, 5, 6] })).toMatch(
      /reminder/,
    );
    expect(readSettingSection("billing_policy", { ...base, renewalReminderDays: "1, 14, 7" })).toMatchObject({
      renewalReminderDays: [14, 7, 1],
    });
  });

  it("validates usage thresholds and the metering schedule", () => {
    const base = { ...defaultSettingSections.usage_thresholds };
    expect(readSettingSection("usage_thresholds", { ...base, storageWarningPercent: 100 })).toMatch(/Storage/);
    expect(readSettingSection("usage_thresholds", { ...base, emailWarningPercent: 10 })).toMatch(/Email/);
    expect(readSettingSection("usage_thresholds", { ...base, storageCollectionMinutes: 20 })).toMatch(
      /interval/,
    );
    expect(readSettingSection("usage_thresholds", { ...base, limitAction: "delete" })).toMatch(/limit/);
    expect(readSettingSection("usage_thresholds", { ...base, storageCollectionMinutes: "60" })).toMatchObject({
      storageCollectionMinutes: 60,
    });
  });

  it("rejects non-object bodies", () => {
    expect(readSettingSection("profile", null)).toMatch(/Enter/);
    expect(readSettingSection("profile", [])).toMatch(/Enter/);
  });

  it("falls back to defaults for malformed stored values", () => {
    expect(resolveSettingSection("billing_policy", { trialDays: 999 })).toEqual(
      defaultSettingSections.billing_policy,
    );
    expect(resolveSettingSection("billing_policy", { trialDays: 30 }).trialDays).toBe(30);
    expect(resolveSettingSection("billing_policy", null)).toEqual(defaultSettingSections.billing_policy);
  });

  it("parses stored rows and fills unsaved sections with version 0 defaults", () => {
    const stored = parseStoredSettingSection({
      key: "profile",
      values: { productName: "Acme" },
      version: 3,
      updatedAt: "2026-12-21T00:00:00.000Z",
      updatedBy: "admin@example.com",
    });
    expect(stored?.version).toBe(3);
    expect(parseStoredSettingSection({ key: "unknown", values: {}, version: 1 })).toBeNull();
    expect(parseStoredSettingSection({ key: "profile", values: {}, version: 0 })).toBeNull();
    const merged = mergeSettingSections(stored ? [stored] : []);
    expect(merged.map((section) => section.key)).toEqual([...settingSectionKeys]);
    expect(merged.find((section) => section.key === "branding")?.version).toBe(0);
  });

  it("reads expected versions and maps database errors", () => {
    expect(readExpectedVersion(2)).toBe(2);
    expect(readExpectedVersion("0")).toBe(0);
    expect(readExpectedVersion(-1)).toMatch(/Reload/);
    expect(readExpectedVersion(undefined)).toMatch(/Reload/);
    expect(settingSectionRpcMessage({ message: "setting_conflict" }).status).toBe(409);
    expect(settingSectionRpcMessage({ message: "invalid_setting_section" }).status).toBe(400);
    expect(settingSectionRpcMessage({ message: "boom" }).status).toBe(503);
  });
});
