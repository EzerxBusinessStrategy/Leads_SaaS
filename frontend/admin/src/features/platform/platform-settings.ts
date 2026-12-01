import type { PlatformRow } from "./data";

export const platformSettingsStorageKey = "crms-admin-platform-settings-v1";
export const settingCapabilities = ["Proposed control", "Integration-dependent"] as const;
export type SettingCapability = (typeof settingCapabilities)[number];
export type PlatformSettingDraft = {
  setting: string;
  current: string;
  capability: SettingCapability;
};

export function createPlatformSettingRow(
  draft: PlatformSettingDraft,
  id: string,
  updated: string,
): PlatformRow {
  return {
    id,
    setting: draft.setting.trim().slice(0, 80),
    current: draft.current.trim().slice(0, 200),
    capability: draft.capability,
    state: "Preview only",
    updated,
  };
}

export function parsePlatformSettings(value: string | null): PlatformRow[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    return parsed.flatMap((entry): PlatformRow[] => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const row = entry as Record<string, unknown>;
      if (
        typeof row.id !== "string" ||
        !row.id.startsWith("setting_custom_") ||
        seen.has(row.id) ||
        typeof row.setting !== "string" ||
        typeof row.current !== "string" ||
        typeof row.capability !== "string" ||
        !settingCapabilities.includes(row.capability as SettingCapability) ||
        row.state !== "Preview only" ||
        typeof row.updated !== "string"
      ) {
        return [];
      }
      const setting = row.setting.trim().slice(0, 80);
      const current = row.current.trim().slice(0, 200);
      if (!setting || !current) return [];
      seen.add(row.id);
      return [
        {
          id: row.id,
          setting,
          current,
          capability: row.capability,
          state: "Preview only",
          updated: row.updated.slice(0, 40),
        },
      ];
    });
  } catch {
    return [];
  }
}
