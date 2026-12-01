import { describe, expect, it } from "vitest";
import { createPlatformSettingRow, parsePlatformSettings } from "./platform-settings";

describe("platform settings", () => {
  it("creates a preview-only row from an admin draft", () => {
    expect(
      createPlatformSettingRow(
        { setting: "  Default language  ", current: "  English  ", capability: "Proposed control" },
        "setting_custom_1",
        "30 Nov 2026",
      ),
    ).toEqual({
      id: "setting_custom_1",
      setting: "Default language",
      current: "English",
      capability: "Proposed control",
      state: "Preview only",
      updated: "30 Nov 2026",
    });
  });

  it("restores valid custom rows and ignores malformed or built-in rows", () => {
    const rows = [
      {
        id: "setting_custom_1",
        setting: "Default language",
        current: "English",
        capability: "Proposed control",
        state: "Preview only",
        updated: "30 Nov 2026",
      },
      {
        id: "setting_1",
        setting: "Built-in setting",
        current: "Existing",
        capability: "Proposed control",
        state: "Preview only",
        updated: "30 Nov 2026",
      },
      { id: "setting_custom_2", setting: "Incomplete" },
    ];
    expect(parsePlatformSettings(JSON.stringify(rows))).toHaveLength(1);
    expect(parsePlatformSettings("not-json")).toEqual([]);
  });
});
