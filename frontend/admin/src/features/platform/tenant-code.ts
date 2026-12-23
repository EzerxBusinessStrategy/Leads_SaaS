const tenantCodePattern = /^[0-9]{4,}27[1-9]$/;

export type TenantCodeSource = {
  id: string;
  createdAt: string;
  tenantCode?: string | null;
};

export function formatTenantCode(sequenceNumber: number) {
  if (!Number.isInteger(sequenceNumber) || sequenceNumber < 1) return "";
  const left = Math.floor((sequenceNumber - 1) / 9);
  const ones = ((sequenceNumber - 1) % 9) + 1;
  const leftText = left < 10000 ? String(left).padStart(4, "0") : String(left);
  return `${leftText}27${ones}`;
}

export function readTenantCodeValue(value: string) {
  const code = value.trim();
  return tenantCodePattern.test(code) ? code : "";
}

export function withTenantCodes<T extends TenantCodeSource>(
  records: T[],
): Array<T & { tenantCode: string }> {
  const assigned = new Map<string, string>();
  const used = new Set<string>();
  for (const record of records) {
    const stored = typeof record.tenantCode === "string" ? readTenantCodeValue(record.tenantCode) : "";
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
    let code = formatTenantCode(next);
    while (used.has(code)) {
      next += 1;
      code = formatTenantCode(next);
    }
    assigned.set(record.id, code);
    used.add(code);
    next += 1;
  }
  return records.map((record) => ({
    ...record,
    tenantCode: assigned.get(record.id) ?? formatTenantCode(1),
  }));
}
