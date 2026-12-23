import { describe, expect, it } from "vitest";
import {
  isOutreachCode,
  readOutreachFilters,
  readOutreachInput,
  readOutreachSettingsPatch,
  readOutreachStatusChange,
} from "./outreach-input.js";

const valid = { date: "2026-12-22", recipientName: "Asha Rao", leadCode: "LD-000001" };

describe("sales outreach input", () => {
  it("accepts a minimal outreach and fills neutral defaults", () => {
    expect(readOutreachInput(valid)).toMatchObject({
      leadCode: "LD-000001",
      recipientName: "Asha Rao",
      currency: "INR",
      amount: null,
      documents: [],
      message: "",
    });
  });

  it("requires a lead, a recipient and a calendar date", () => {
    expect(readOutreachInput({ date: "2026-12-22", recipientName: "Asha Rao" })).toBe(
      "Choose a lead. Create the lead first.",
    );
    expect(readOutreachInput({ date: "2026-12-22", leadCode: "LD-000001" })).toBe(
      "Enter the customer or contact name.",
    );
    expect(readOutreachInput({ ...valid, date: "2026-02-30" })).toBe("Choose a valid outreach date.");
  });

  it("keeps line breaks in the message but refuses control characters", () => {
    expect(readOutreachInput({ ...valid, message: "Hello\r\nWorld" })).toMatchObject({ message: "Hello\nWorld" });
    expect(readOutreachInput({ ...valid, message: "Hello\u0000" })).toBe(
      "The message is too long or contains unsupported characters.",
    );
    expect(readOutreachInput({ ...valid, subject: "Line\nbreak" })).toBe("Enter a valid email subject.");
  });

  it("validates lead, email, amount, currency and status", () => {
    expect(readOutreachInput({ ...valid, leadCode: "LD-12" })).toMatchObject({ leadCode: "LD-12" });
    expect(readOutreachInput({ ...valid, leadCode: "lead" })).toBe("Choose a lead. Create the lead first.");
    expect(readOutreachInput({ ...valid, email: "nope" })).toBe("Enter a valid email address.");
    expect(readOutreachInput({ ...valid, amount: "12.345" })).toBe("Enter the amount as a number with up to two decimals.");
    expect(readOutreachInput({ ...valid, amount: "1500.50", currency: "usd" })).toMatchObject({
      amount: "1500.50",
      currency: "USD",
    });
    expect(readOutreachInput({ ...valid, status: "Sent" })).toBe("Choose Draft or Email draft opened.");
    expect(readOutreachInput({ ...valid, status: "Email draft opened" })).toMatchObject({ status: "Email draft opened" });
  });

  it("only accepts http(s) documents with unique ids", () => {
    const doc = { id: "d1", label: "Brochure", description: "", url: "https://example.com/a.pdf" };
    expect(readOutreachInput({ ...valid, documents: [doc] })).toMatchObject({ documents: [doc] });
    expect(readOutreachInput({ ...valid, documents: [{ ...doc, url: "javascript:alert(1)" }] })).toBe(
      "The attached documents are not valid.",
    );
    expect(readOutreachInput({ ...valid, documents: [doc, doc] })).toBe("The attached documents are not valid.");
  });

  it("reads filters and rejects bad ones", () => {
    expect(readOutreachFilters({ search: " asha ", status: "Sent", from: "2026-12-01", to: "2026-12-31" })).toEqual({
      search: "asha",
      status: "Sent",
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(readOutreachFilters({ status: "Bogus" })).toBe("Choose a valid status.");
    expect(readOutreachFilters({ from: "2026-12-31", to: "2026-12-01" })).toBe(
      "The start date must be on or before the end date.",
    );
  });

  it("allows only the Sent status change and well-formed codes", () => {
    expect(readOutreachStatusChange({ status: "Sent" })).toEqual({ status: "Sent" });
    expect(readOutreachStatusChange({ status: "Draft" })).toBe("Choose Sent.");
    expect(isOutreachCode("OUT-000012")).toBe(true);
    expect(isOutreachCode("OUT-20261222-99E9AF")).toBe(false);
  });

  it("reads partial settings and validates images", () => {
    const png = "data:image/png;base64,AAAA";
    expect(readOutreachSettingsPatch({ headerImage: png })).toEqual({ headerImage: png });
    expect(readOutreachSettingsPatch({ footerImage: "" })).toEqual({ footerImage: "" });
    expect(readOutreachSettingsPatch({ headerImage: "data:text/html;base64,AAAA" })).toContain("header");
    expect(readOutreachSettingsPatch({})).toBe("Nothing to save.");
    expect(readOutreachSettingsPatch({ defaults: { amount: "abc" } })).toBe("The default commercial details are not valid.");
    expect(readOutreachSettingsPatch({ defaults: { signature: "Team", amount: "10" } })).toMatchObject({
      defaults: { signature: "Team", amount: "10", currency: "INR" },
    });
  });
});