import { describe, expect, it } from "vitest";
import { classifySearchQuery, rankSearchHits, scoreSearchHit } from "./workspace-search-rank.js";
import { workspaceSearchQueryError } from "./workspace-search-input.js";

describe("workspace search ranking", () => {
  it("classifies codes, emails and phone numbers", () => {
    expect(classifySearchQuery("QT-000012")).toEqual({ type: "code", kind: "quotation" });
    expect(classifySearchQuery("INV-1")).toEqual({ type: "code", kind: "tax-invoice" });
    expect(classifySearchQuery("asha@clinic.test")).toEqual({ type: "email", kind: null });
    expect(classifySearchQuery("+91 98450 11221")).toEqual({ type: "phone", kind: null });
    expect(classifySearchQuery("dental chair")).toEqual({ type: "text", kind: null });
  });

  it("requires every token and prefers exact document codes", () => {
    const quotation = {
      kind: "quotation" as const,
      code: "QT-000012",
      title: "Rao Clinic",
      subtitle: "MRI service · Draft",
    };
    const other = {
      kind: "lead" as const,
      code: "LD-000001",
      title: "Asha Rao",
      subtitle: "Rao Clinic",
    };
    expect(scoreSearchHit("QT-000012", quotation)).toBeGreaterThan(scoreSearchHit("QT-000012", other));
    expect(scoreSearchHit("mri draft", quotation)).toBeGreaterThan(0);
    expect(scoreSearchHit("mri missing", quotation)).toBe(0);
    expect(
      rankSearchHits(
        "QT-000012",
        [
          { ...other, href: "/leads" },
          { ...quotation, href: "/sales-documents/quotations" },
        ],
        1,
      )[0]?.code,
    ).toBe("QT-000012");
  });

  it("rejects empty and oversized queries", () => {
    expect(workspaceSearchQueryError({})).toBe("Enter something to search.");
    expect(workspaceSearchQueryError({ q: "  " })).toBe("Enter something to search.");
    expect(workspaceSearchQueryError({ q: "a".repeat(81) })).toBe("Enter a shorter search.");
    expect(workspaceSearchQueryError({ q: "Rao Clinic" })).toBeNull();
  });
});
