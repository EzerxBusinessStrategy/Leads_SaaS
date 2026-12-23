const slotPattern = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:00\+05:30$/;

export function backupCollectSlot(now = new Date()) {
  const parts = istParts(now);
  const hour = Number(parts.hour);
  const dueToday = hour >= 2;
  const date = dueToday ? parts : previousIstDate(parts);
  return `${date.year}-${date.month}-${date.day}T02:00:00+05:30`;
}

export function isBackupCollectSlot(value: string) {
  return slotPattern.test(value) && value.endsWith("T02:00:00+05:30");
}

export function parseBackupCollectJob(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !row.id.trim()) return null;
  if (row.status !== "Running" && row.status !== "Succeeded") return null;
  return {
    id: row.id,
    status: row.status,
    scheduledSlot: typeof row.scheduledSlot === "string" ? row.scheduledSlot : "",
  };
}

function istParts(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
  };
}

function previousIstDate(parts: { year: string; month: string; day: string }) {
  const utc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) - 1);
  const next = new Date(utc);
  return {
    year: String(next.getUTCFullYear()),
    month: String(next.getUTCMonth() + 1).padStart(2, "0"),
    day: String(next.getUTCDate()).padStart(2, "0"),
  };
}
