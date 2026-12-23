import { describe, expect, it } from "vitest";
import { fetchAllEligiblePages } from "./eligible-invoice-pages";

describe("eligible invoice pages", () => {
  it("loads every page so the generate dropdown can list all eligible invoices", async () => {
    const calls: string[] = [];
    const page = await fetchAllEligiblePages(async (query) => {
      calls.push(query);
      const params = new URLSearchParams(query);
      const offset = Number(params.get("offset") ?? "0");
      if (offset === 0) return { items: Array.from({ length: 50 }, (_, index) => `INV-${index + 1}`), total: 52 };
      return { items: ["INV-51", "INV-52"], total: 52 };
    }, new AbortController().signal);
    expect(calls).toEqual(["limit=50&offset=0", "limit=50&offset=50"]);
    expect(page.total).toBe(52);
    expect(page.items).toHaveLength(52);
    expect(page.items.at(-1)).toBe("INV-52");
  });
});
