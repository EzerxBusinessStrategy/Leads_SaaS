import { describe, expect, it } from "vitest";
import {
  readComplaintUpdate,
  readPublicComplaintCreate,
  readPublicComplaintLookup,
  readPublicComplaintReply,
} from "./complaint-input.js";

describe("complaint input", () => {
  it("accepts a public complaint and rejects a filled honeypot", () => {
    expect(
      readPublicComplaintCreate({
        name: "Asha Nair",
        email: "Asha@Lead.test",
        leadCode: "ld-000002",
        subject: "Delayed delivery",
        description: "The scanner has not arrived.",
        category: "Delivery",
      }),
    ).toMatchObject({ email: "asha@lead.test", category: "Delivery", leadCode: "LD-000002" });
    expect(
      readPublicComplaintCreate({
        name: "Asha Nair",
        email: "asha@lead.test",
        subject: "Delayed delivery",
        description: "The scanner has not arrived.",
        category: "Delivery",
      }),
    ).toMatch(/lead ID/);
    expect(
      readPublicComplaintCreate({
        name: "Asha",
        email: "asha@lead.test",
        subject: "Help",
        description: "Need help",
        category: "Other",
        companyWebsite: "https://spam.test",
      }),
    ).toMatch(/could not be saved/);
  });

  it("requires a complaint number, lead ID, and email to check status or reply", () => {
    expect(
      readPublicComplaintLookup({ code: "cmp-000001", email: "asha@lead.test", leadCode: "LD-000002" }),
    ).toMatchObject({
      code: "CMP-000001",
      leadCode: "LD-000002",
    });
    expect(readPublicComplaintLookup({ code: "CMP-000001", email: "asha@lead.test" })).toMatch(/lead ID/);
    expect(readPublicComplaintReply({ code: "CMP-000001", email: "asha@lead.test", leadCode: "LD-000002", note: "" })).toMatch(
      /reply/,
    );
  });

  it("accepts a tenant status update", () => {
    expect(readComplaintUpdate({ status: "resolved", resolutionNote: "Replacement shipped." })).toMatchObject({
      status: "resolved",
      resolutionNote: "Replacement shipped.",
    });
    expect(readComplaintUpdate({ status: "unknown" })).toMatch(/status/);
  });
});
