const subscriptionCodePattern = /^SUB-[0-9]{6,}$/;

export type SubscriptionCodeSource = {
  id: string;
  createdAt: string;
  subscriptionCode?: string | null;
};

export function formatSubscriptionCode(sequenceNumber: number) {
  if (!Number.isInteger(sequenceNumber) || sequenceNumber < 1) return "";
  return `SUB-${String(sequenceNumber).padStart(6, "0")}`;
}

export function isSubscriptionCode(value: string) {
  return Boolean(readSubscriptionCode(value));
}

export function readSubscriptionCode(value: string) {
  const code = value.trim().toUpperCase();
  return subscriptionCodePattern.test(code) ? code : "";
}

export function withSubscriptionCodes<T extends SubscriptionCodeSource>(
  records: T[],
): Array<T & { subscriptionCode: string }> {
  const assigned = new Map<string, string>();
  const used = new Set<string>();
  for (const record of records) {
    const stored =
      typeof record.subscriptionCode === "string" ? readSubscriptionCode(record.subscriptionCode) : "";
    if (!stored || used.has(stored)) continue;
    assigned.set(record.id, stored);
    used.add(stored);
  }
  const missing = records
    .filter((record) => !assigned.has(record.id))
    .sort(
      (left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
    );
  let next = 1;
  for (const record of missing) {
    let code = formatSubscriptionCode(next);
    while (used.has(code)) {
      next += 1;
      code = formatSubscriptionCode(next);
    }
    assigned.set(record.id, code);
    used.add(code);
    next += 1;
  }
  return records.map((record) => ({
    ...record,
    subscriptionCode: assigned.get(record.id) ?? formatSubscriptionCode(1),
  }));
}
