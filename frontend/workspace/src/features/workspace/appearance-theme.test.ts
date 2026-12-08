import { describe, expect, it } from "vitest";
import {
  appearanceValidationErrors,
  contrastRatio,
  defaultTenantAppearance,
  hexToRgb,
  hslToRgb,
  parseColorInput,
  parseTenantAppearance,
  rgbToHex,
  rgbToHsl,
  tenantFontScale,
  tenantFontSizePixels,
  validateAppearanceAssetFile,
} from "./appearance-theme";

describe("appearance theme color helpers", () => {
  it("normalizes short hex, RGB, and HSL inputs to uppercase hex", () => {
    expect(parseColorInput("#abc")).toBe("#AABBCC");
    expect(parseColorInput("rgb(34, 87, 166)")).toBe("#2257A6");
    expect(parseColorInput("hsl(216, 66%, 39%)")).toBe("#2256A5");
    expect(parseColorInput("rgb(300, 0, 0)")).toBeNull();
    expect(parseColorInput("not a color")).toBeNull();
  });

  it("round-trips RGB through HSL without changing rounded channel values", () => {
    const original = hexToRgb("#2358A7");
    expect(original).not.toBeNull();
    expect(rgbToHex(hslToRgb(rgbToHsl(original!)))).toBe("#2358A7");
  });

  it("clamps RGB channels and measures contrast", () => {
    expect(rgbToHex({ r: 300, g: -10, b: 127.5 })).toBe("#FF0080");
    expect(contrastRatio("#000000", "#FFFFFF")).toBe(21);
    expect(contrastRatio("invalid", "#FFFFFF")).toBe(0);
  });
});

describe("tenant appearance parsing", () => {
  it("provides consistent font sizes and scales across the workspace and preview", () => {
    expect(tenantFontSizePixels).toEqual({ small: 12, medium: 14, large: 16, "extra-large": 18 });
    expect(tenantFontScale("small")).toBeCloseTo(12 / 14);
    expect(tenantFontScale("medium")).toBe(1);
    expect(tenantFontScale("large")).toBeCloseTo(16 / 14);
    expect(tenantFontScale("extra-large")).toBeCloseTo(18 / 14);
  });

  it("fills invalid fields from tenant defaults and clamps bounded values", () => {
    const fallback = defaultTenantAppearance("Aster Health", "#2358A7");
    const parsed = parseTenantAppearance(
      {
        workspaceDisplayName: "  Aster Clinic  ",
        primaryColor: "rgb(10, 20, 30)",
        fontFamily: "not-a-font",
        fontSize: "extra-large",
        customBorderRadius: 99,
        backgroundOpacity: -1,
        backgroundScope: "outside-tenant",
        logoAssetId: "javascript:alert(1)",
      },
      fallback,
    );

    expect(parsed.workspaceDisplayName).toBe("Aster Clinic");
    expect(parsed.primaryColor).toBe("#0A141E");
    expect(parsed.fontFamily).toBe("Arial");
    expect(parsed.fontSize).toBe("extra-large");
    expect(parsed.customBorderRadius).toBe(32);
    expect(parsed.backgroundOpacity).toBe(0);
    expect(parsed.backgroundScope).toBe("workspace");
    expect(parsed.logoAssetId).toBeNull();
  });

  it("rejects a theme with low text contrast before applying", () => {
    const fallback = defaultTenantAppearance("Aster Health", "#2358A7");
    const unsafe = { ...fallback, textColor: "#FFFFFF", backgroundColor: "#FFFFFF" };
    expect(appearanceValidationErrors(unsafe)).toContain(
      "Text and workspace background need a contrast ratio of at least 4.5:1.",
    );
  });

  it("checks active navigation and button label contrast", () => {
    const fallback = defaultTenantAppearance("Aster Health", "#2358A7");
    const unsafe = {
      ...fallback,
      activeNavigationBackground: "#182536",
      primaryButtonColor: "#F0F0F0",
    };
    expect(appearanceValidationErrors(unsafe)).toContain(
      "Text and active navigation background need a contrast ratio of at least 4.5:1.",
    );
    expect(appearanceValidationErrors(unsafe)).toContain(
      "Button color needs enough contrast with its white label (at least 4.5:1).",
    );
  });

  it("accepts only supported raster files within each asset size limit", () => {
    const logo = new File([new Uint8Array([1])], "brand.webp", { type: "image/webp" });
    const svg = new File(["<svg />"], "brand.svg", { type: "image/svg+xml" });
    const oversizedBackground = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "background.jpg", {
      type: "image/jpeg",
    });

    expect(validateAppearanceAssetFile(logo, "logo")).toBeNull();
    expect(validateAppearanceAssetFile(svg, "logo")).toContain("PNG, JPEG, or WebP");
    expect(validateAppearanceAssetFile(oversizedBackground, "background")).toContain("5 MB");
  });
});
