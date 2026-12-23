const slotPattern = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:00\+05:30$/;

export const usageIntervalMinutes = [15, 30, 45, 60, 120, 360, 720, 1440] as const;
export const defaultUsageIntervalMinutes = 45;

export function readUsageInterval(value: unknown) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return usageIntervalMinutes.find((minutes) => minutes === parsed) ?? defaultUsageIntervalMinutes;
}

export function usageCollectSlot(now = new Date(), intervalMinutes: number = defaultUsageIntervalMinutes) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const year = value("year");
  const month = value("month");
  const day = value("day");
  const minutes = Number(value("hour")) * 60 + Number(value("minute"));
  const slotMinutes = Math.floor(minutes / intervalMinutes) * intervalMinutes;
  const hour = String(Math.floor(slotMinutes / 60)).padStart(2, "0");
  const minute = String(slotMinutes % 60).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}:00+05:30`;
}

export function isUsageCollectSlot(value: string, intervalMinutes: number = defaultUsageIntervalMinutes) {
  if (!slotPattern.test(value)) return false;
  const hour = Number(value.slice(11, 13));
  const minute = Number(value.slice(14, 16));
  return (hour * 60 + minute) % intervalMinutes === 0;
}

export type UsageCollectJob = {
  id: string;
  name: "platform.usage.collect";
  slot: string;
  status: string;
  attempts: number;
  payload: {
    name: "platform.usage.collect";
    slot: string;
    period: string;
  };
};

export function parseUsageCollectJob(value: unknown): UsageCollectJob | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || row.name !== "platform.usage.collect" || typeof row.slot !== "string") {
    return null;
  }
  if (!isUsageCollectSlot(row.slot, 15) || typeof row.status !== "string") return null;
  const attempts = typeof row.attempts === "number" ? row.attempts : Number(row.attempts);
  if (!Number.isInteger(attempts) || attempts < 1) return null;
  const payload = row.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const body = payload as Record<string, unknown>;
  if (body.name !== "platform.usage.collect" || body.slot !== row.slot || typeof body.period !== "string") {
    return null;
  }
  return {
    id: row.id,
    name: "platform.usage.collect",
    slot: row.slot,
    status: row.status,
    attempts,
    payload: {
      name: "platform.usage.collect",
      slot: row.slot,
      period: body.period,
    },
  };
}
