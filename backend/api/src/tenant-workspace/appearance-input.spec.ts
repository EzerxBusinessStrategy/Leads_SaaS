import { describe, expect, it } from "vitest";
import {
  defaultWorkspaceAppearance,
  readAppearanceAsset,
  readLeadPipeline,
  readWorkspaceAppearance,
  readWorkspaceTemplate,
} from "./appearance-input.js";

const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

describe("appearance input", () => {
  it("accepts a complete appearance payload", () => {
    expect(readWorkspaceAppearance(defaultWorkspaceAppearance("EzeRx"))).toMatchObject({
      workspaceDisplayName: "EzeRx",
      fontFamily: "Arial",
    });
  });

  it("rejects an invalid color", () => {
    expect(readWorkspaceAppearance({ ...defaultWorkspaceAppearance("EzeRx"), primaryColor: "blue" })).toBe(
      "Enter valid appearance colors.",
    );
  });

  it("accepts a PNG logo and a clear request", () => {
    expect(readAppearanceAsset("logo", { dataBase64: png })).toMatchObject({ kind: "logo" });
    expect(readAppearanceAsset("logo", { dataBase64: null })).toEqual({ kind: "logo", dataBase64: null });
    expect(readAppearanceAsset("stamp", { dataBase64: png })).toMatch(/logo/);
  });

  it("requires unique lead stages and a known template", () => {
    expect(readLeadPipeline({ stages: ["Pending", "Contacted"] })).toEqual(["Pending", "Contacted"]);
    expect(readLeadPipeline({ stages: ["Pending", "pending"] })).toMatch(/unique/);
    expect(readWorkspaceTemplate("quotation", { title: "Quote", body: "Hello" })).toMatchObject({
      key: "quotation",
    });
    expect(readWorkspaceTemplate("invoice", { title: "Quote", body: "Hello" })).toMatch(/template/);
  });
});
