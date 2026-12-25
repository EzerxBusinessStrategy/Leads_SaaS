import { describe, expect, it } from "vitest";
import {
  readAccountCreate,
  readCatalogCreate,
  readContactCreate,
} from "./customer-input.js";
import { readSupportCreate, readSupportReply } from "./support-input.js";
import { readWorkspaceSettings } from "./workspace-settings-input.js";

describe("customer, support, and workspace settings input", () => {
  it("accepts a customer account and rejects a bad email", () => {
    expect(readAccountCreate({ name: "Nair Dental Care", email: "hello@nair.test" })).toMatchObject({
      name: "Nair Dental Care",
      email: "hello@nair.test",
    });
    expect(readAccountCreate({ name: "Nair", email: "nope" })).toMatch(/email/);
  });

  it("requires a contact first name and a catalog price", () => {
    expect(readContactCreate({ firstName: "Asha", accountCode: "ACC-000001" })).toMatchObject({
      firstName: "Asha",
      accountCode: "ACC-000001",
    });
    expect(readCatalogCreate({ name: "Scanner", kind: "Product", unitPrice: "1499.00" })).toMatchObject({
      unitPrice: "1499.00",
    });
    expect(readCatalogCreate({ name: "Scanner", unitPrice: "-1" })).toMatch(/price/);
  });

  it("validates support tickets and organization settings", () => {
    expect(
      readSupportCreate({ subject: "Cannot sign in", description: "Password reset failed", category: "Access" }),
    ).toMatchObject({ category: "Access", priority: "normal" });
    expect(readSupportReply({ note: "" })).toMatch(/reply/);
    expect(
      readWorkspaceSettings({
        organizationName: "QA Clinic",
        organizationEmail: "ops@clinic.test",
        organizationRegion: "India",
        currency: "INR",
      }),
    ).toMatchObject({ currency: "INR" });
  });
});
