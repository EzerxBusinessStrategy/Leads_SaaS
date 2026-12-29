export type TenantCustomerLead = {
  code: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  organization: string;
  purpose: string;
  requestFor: string;
  address: string;
  countryIso: string;
  origin: string;
  whatsappStatus: string;
  status: string;
  ownerRef: string;
  ownerName: string;
  amount: string;
  followUp: { action: string; date: string } | null;
  createdAt: string;
  updatedAt: string;
};

export type TenantAccount = {
  code: string;
  name: string;
  industry: string;
  email: string;
  phone: string;
  address: string;
  countryIso: string;
  status: string;
  notes: string;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  source?: "lead";
  lead?: TenantCustomerLead;
};

export type TenantContact = {
  code: string;
  accountCode: string | null;
  accountName: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  title: string;
  status: string;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  source?: "lead";
  lead?: TenantCustomerLead;
};

export type TenantCatalogItem = {
  code: string;
  name: string;
  kind: "Product" | "Service";
  sku: string;
  unitPrice: string;
  currency: string;
  status: string;
  description: string;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  const payload = typeof value === "string" ? parseJson(value) : value;
  return payload && typeof payload === "object" && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)
    : null;
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function text(row: Record<string, unknown>, key: string) {
  return typeof row[key] === "string" ? row[key] : null;
}

function parseFollowUp(value: unknown): { action: string; date: string } | null {
  const row = asRecord(value);
  if (!row) return null;
  const action = text(row, "action");
  const date = text(row, "date");
  return action !== null && date !== null ? { action, date } : null;
}

export function parseTenantCustomerLead(value: unknown): TenantCustomerLead | null {
  const row = asRecord(value);
  if (!row) return null;
  const code = text(row, "code");
  if (!code) return null;
  return {
    code,
    firstName: text(row, "firstName") ?? "",
    lastName: text(row, "lastName") ?? "",
    email: text(row, "email") ?? "",
    phone: text(row, "phone") ?? "",
    organization: text(row, "organization") ?? "",
    purpose: text(row, "purpose") ?? "",
    requestFor: text(row, "requestFor") ?? "",
    address: text(row, "address") ?? "",
    countryIso: text(row, "countryIso") ?? "IN",
    origin: text(row, "origin") ?? "",
    whatsappStatus: text(row, "whatsappStatus") ?? "",
    status: text(row, "status") ?? "",
    ownerRef: text(row, "ownerRef") ?? "",
    ownerName: text(row, "ownerName") ?? "",
    amount: typeof row.amount === "string" ? row.amount : String(row.amount ?? "0"),
    followUp: row.followUp == null ? null : parseFollowUp(row.followUp),
    createdAt: text(row, "createdAt") ?? "",
    updatedAt: text(row, "updatedAt") ?? "",
  };
}

function leadFields(row: Record<string, unknown>) {
  const lead = parseTenantCustomerLead(row.lead);
  return lead ? { source: "lead" as const, lead } : {};
}

export function parseTenantAccount(value: unknown): TenantAccount | null {
  const row = asRecord(value);
  if (!row) return null;
  const code = text(row, "code");
  const name = text(row, "name");
  if (!code || !name) return null;
  return {
    code,
    name,
    industry: text(row, "industry") ?? "",
    email: text(row, "email") ?? "",
    phone: text(row, "phone") ?? "",
    address: text(row, "address") ?? "",
    countryIso: text(row, "countryIso") ?? "IN",
    status: text(row, "status") ?? "Active",
    notes: text(row, "notes") ?? "",
    ownerRef: text(row, "ownerRef") ?? "",
    ownerName: text(row, "ownerName") ?? "",
    createdAt: text(row, "createdAt") ?? "",
    updatedAt: text(row, "updatedAt") ?? "",
    ...leadFields(row),
  };
}

export function parseTenantContact(value: unknown): TenantContact | null {
  const row = asRecord(value);
  if (!row) return null;
  const code = text(row, "code");
  const firstName = text(row, "firstName");
  if (!code || !firstName) return null;
  return {
    code,
    accountCode: text(row, "accountCode"),
    accountName: text(row, "accountName"),
    firstName,
    lastName: text(row, "lastName") ?? "",
    email: text(row, "email") ?? "",
    phone: text(row, "phone") ?? "",
    title: text(row, "title") ?? "",
    status: text(row, "status") ?? "Active",
    ownerRef: text(row, "ownerRef") ?? "",
    ownerName: text(row, "ownerName") ?? "",
    createdAt: text(row, "createdAt") ?? "",
    updatedAt: text(row, "updatedAt") ?? "",
    ...leadFields(row),
  };
}

export function parseTenantCatalogItem(value: unknown): TenantCatalogItem | null {
  const row = asRecord(value);
  if (!row) return null;
  const code = text(row, "code");
  const name = text(row, "name");
  const kind = row.kind === "Product" || row.kind === "Service" ? row.kind : null;
  if (!code || !name || !kind) return null;
  return {
    code,
    name,
    kind,
    sku: text(row, "sku") ?? "",
    unitPrice: typeof row.unitPrice === "string" ? row.unitPrice : String(row.unitPrice ?? "0"),
    currency: text(row, "currency") ?? "INR",
    status: text(row, "status") ?? "Active",
    description: text(row, "description") ?? "",
    ownerRef: text(row, "ownerRef") ?? "",
    ownerName: text(row, "ownerName") ?? "",
    createdAt: text(row, "createdAt") ?? "",
    updatedAt: text(row, "updatedAt") ?? "",
  };
}

export function parseCustomerDirectory(value: unknown) {
  const row = asRecord(value);
  if (!row || !Array.isArray(row.accounts) || !Array.isArray(row.contacts) || !Array.isArray(row.catalog)) {
    return null;
  }
  const accounts = row.accounts.flatMap((entry) => {
    const parsed = parseTenantAccount(entry);
    return parsed ? [parsed] : [];
  });
  const contacts = row.contacts.flatMap((entry) => {
    const parsed = parseTenantContact(entry);
    return parsed ? [parsed] : [];
  });
  const catalog = row.catalog.flatMap((entry) => {
    const parsed = parseTenantCatalogItem(entry);
    return parsed ? [parsed] : [];
  });
  return { accounts, contacts, catalog };
}

export function parseWorkspaceSettings(value: unknown) {
  const row = asRecord(value);
  if (!row) return null;
  const organizationName = text(row, "organizationName");
  const currency = text(row, "currency");
  if (!organizationName || !currency) return null;
  return {
    displayName: text(row, "displayName") ?? organizationName,
    organizationName,
    organizationEmail: text(row, "organizationEmail") ?? "",
    organizationRegion: text(row, "organizationRegion") ?? "India",
    currency,
    subdomain: text(row, "subdomain") ?? "",
    updatedAt: text(row, "updatedAt"),
  };
}
