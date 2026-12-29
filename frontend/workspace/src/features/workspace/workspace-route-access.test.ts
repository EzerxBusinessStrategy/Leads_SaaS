import { describe, expect, it } from "vitest";
import {
  canAccessSettingsRoute,
  hasModuleAccessForRoute,
  isSettingsRoute,
} from "./workspace-route-access";

describe("workspace route access", () => {
  it("does not treat settings categories as business modules", () => {
    for (const path of [
      "/settings",
      "/settings/organization",
      "/settings/appearance",
      "/settings/modules",
      "/settings/workflows",
      "/settings/templates",
      "/settings/profile",
    ]) {
      expect(isSettingsRoute(path)).toBe(true);
      expect(hasModuleAccessForRoute(path, "settings", [])).toBe(true);
    }
  });

  it("continues requiring module access for business routes", () => {
    expect(hasModuleAccessForRoute("/leads", "leads", [])).toBe(false);
    expect(hasModuleAccessForRoute("/leads", "leads", ["leads"])).toBe(true);
    expect(hasModuleAccessForRoute("/support", "dashboard", [])).toBe(true);
    expect(isSettingsRoute("/settings-backup")).toBe(false);
    expect(isSettingsRoute("/support")).toBe(false);
  });

  it("allows company admins to manage settings and employees to view only their profile", () => {
    expect(canAccessSettingsRoute("Employee", "/settings/profile")).toBe(true);
    expect(canAccessSettingsRoute("Employee", "/settings/organization")).toBe(false);
    expect(canAccessSettingsRoute("Employee", "/support")).toBe(true);
    expect(canAccessSettingsRoute("Employee", "/complaints")).toBe(true);
  });
});
