import { describe, expect, it } from "vitest";
import { readReportSection } from "./reports-input.js";

describe("report section input", () => {
  it("accepts the Analysis report names", () => {
    expect(readReportSection("leads")).toBe("leads");
    expect(readReportSection("sales")).toBe("sales");
    expect(readReportSection("payments")).toBe("payments");
    expect(readReportSection("customers")).toBe("customers");
    expect(readReportSection("geography")).toBe("geography");
  });

  it("rejects unknown or untrusted section values", () => {
    expect(readReportSection("dashboard")).toBe("Choose a valid report.");
    expect(readReportSection("")).toBe("Choose a valid report.");
    expect(readReportSection({ section: "leads" })).toBe("Choose a valid report.");
  });
});
