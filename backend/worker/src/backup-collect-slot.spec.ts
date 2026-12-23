import { describe, expect, it } from "vitest";
import { backupCollectSlot, isBackupCollectSlot, parseBackupCollectJob } from "./backup-collect-slot.js";

describe("backup collect slot", () => {
  it("uses today's 02:00 IST slot after 02:00 IST", () => {
    expect(backupCollectSlot(new Date("2026-12-16T12:10:00.000Z"))).toBe("2026-12-16T02:00:00+05:30");
  });

  it("keeps yesterday's slot before 02:00 IST", () => {
    expect(backupCollectSlot(new Date("2026-12-15T20:10:00.000Z"))).toBe("2026-12-15T02:00:00+05:30");
  });

  it("accepts only daily 02:00 IST slots", () => {
    expect(isBackupCollectSlot("2026-12-16T02:00:00+05:30")).toBe(true);
    expect(isBackupCollectSlot("2026-12-16T14:00:00+05:30")).toBe(false);
  });

  it("parses a scheduled backup job payload", () => {
    expect(parseBackupCollectJob({ id: "BKP-000003", status: "Running", scheduledSlot: "2026-12-16T02:00:00+05:30" })).toEqual({
      id: "BKP-000003",
      status: "Running",
      scheduledSlot: "2026-12-16T02:00:00+05:30",
    });
    expect(parseBackupCollectJob({ status: "Running" })).toBeNull();
  });
});
