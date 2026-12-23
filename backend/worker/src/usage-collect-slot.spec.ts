import { describe, expect, it } from "vitest";
import {
  isUsageCollectSlot,
  parseUsageCollectJob,
  readUsageInterval,
  usageCollectSlot,
} from "./usage-collect-slot.js";

describe("usage collect slots", () => {
  it("floors the current IST time to the 45-minute slot", () => {
    expect(usageCollectSlot(new Date("2026-12-16T10:38:00.000Z"))).toBe("2026-12-16T15:45:00+05:30");
    expect(usageCollectSlot(new Date("2026-12-16T11:20:00.000Z"))).toBe("2026-12-16T16:30:00+05:30");
    expect(usageCollectSlot(new Date("2026-12-16T18:29:00.000Z"))).toBe("2026-12-16T23:15:00+05:30");
  });

  it("accepts only IST 45-minute slots and a matching job payload", () => {
    expect(isUsageCollectSlot("2026-12-16T16:30:00+05:30")).toBe(true);
    expect(isUsageCollectSlot("2026-12-16T16:45:00+05:30")).toBe(false);
    expect(isUsageCollectSlot("2026-12-16T16:10:00+05:30")).toBe(false);
    expect(
      parseUsageCollectJob({
        id: "job-1",
        name: "platform.usage.collect",
        slot: "2026-12-16T16:30:00+05:30",
        status: "running",
        attempts: 1,
        payload: {
          name: "platform.usage.collect",
          slot: "2026-12-16T16:30:00+05:30",
          period: "2026-12",
        },
      }),
    ).toMatchObject({ slot: "2026-12-16T16:30:00+05:30", attempts: 1 });
    expect(parseUsageCollectJob({ id: "job-1", name: "platform.usage.collect" })).toBeNull();
  });

  it("floors to a configured interval and rejects unsupported intervals", () => {
    expect(usageCollectSlot(new Date("2026-12-16T10:38:00.000Z"), 60)).toBe("2026-12-16T16:00:00+05:30");
    expect(usageCollectSlot(new Date("2026-12-16T10:38:00.000Z"), 15)).toBe("2026-12-16T16:00:00+05:30");
    expect(usageCollectSlot(new Date("2026-12-16T10:38:00.000Z"), 1440)).toBe("2026-12-16T00:00:00+05:30");
    expect(isUsageCollectSlot("2026-12-16T16:00:00+05:30", 60)).toBe(true);
    expect(isUsageCollectSlot("2026-12-16T16:30:00+05:30", 60)).toBe(false);
    expect(readUsageInterval(60)).toBe(60);
    expect(readUsageInterval("120")).toBe(120);
    expect(readUsageInterval(20)).toBe(45);
    expect(readUsageInterval(null)).toBe(45);
  });
});
