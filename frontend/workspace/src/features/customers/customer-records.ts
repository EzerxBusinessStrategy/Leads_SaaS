import type { DemoRecord } from "../workspace/mock-data";
import { tenantApi } from "../workspace/tenant-api";
import { relativeUpdatedLabel } from "../leads/lead-records";

export type ApiAccount = {
  code: string;
  name: string;
  industry: string;
  email: string;
  phone: string;
  address: string;
  countryIso: string;
  status: string;
  notes: string;
  ownerName: string;
  updatedAt: string;
};

export type ApiContact = {
  code: string;
  accountCode: string | null;
  accountName: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  title: string;
  status: string;
  ownerName: string;
  updatedAt: string;
};

export type ApiCatalogItem = {
  code: string;
  name: string;
  kind: "Product" | "Service";
  sku: string;
  unitPrice: string;
  currency: string;
  status: string;
  description: string;
  ownerName: string;
  updatedAt: string;
};

export type CustomerDirectory = {
  accounts: ApiAccount[];
  contacts: ApiContact[];
  catalog: ApiCatalogItem[];
};

export function accountToRecord(account: ApiAccount, now = Date.now()): DemoRecord {
  return {
    id: account.code,
    name: account.name,
    detail: [account.industry, account.email, account.phone].filter(Boolean).join(" · ") || "Customer account",
    status: account.status,
    owner: account.ownerName,
    amount: 0,
    updated: relativeUpdatedLabel(account.updatedAt, now),
    kind: "Account",
  };
}

export function contactToRecord(contact: ApiContact, now = Date.now()): DemoRecord {
  const name = `${contact.firstName} ${contact.lastName}`.trim();
  return {
    id: contact.code,
    name,
    detail: [contact.title, contact.accountName, contact.email].filter(Boolean).join(" · ") || "Contact",
    status: contact.status,
    owner: contact.ownerName,
    amount: 0,
    updated: relativeUpdatedLabel(contact.updatedAt, now),
    kind: "Contact",
  };
}

export function catalogToRecord(item: ApiCatalogItem, now = Date.now()): DemoRecord {
  const amount = Number(item.unitPrice);
  return {
    id: item.code,
    name: item.name,
    detail: [item.sku, item.description].filter(Boolean).join(" · ") || item.kind,
    status: item.status,
    owner: item.ownerName,
    amount: Number.isFinite(amount) ? amount : 0,
    updated: relativeUpdatedLabel(item.updatedAt, now),
    kind: item.kind,
  };
}

export async function fetchCustomerRecords(signal?: AbortSignal): Promise<DemoRecord[]> {
  const directory = await tenantApi<CustomerDirectory>(
    "/api/tenant/customers",
    signal ? { signal } : {},
  );
  const now = Date.now();
  return [
    ...directory.accounts.map((account) => accountToRecord(account, now)),
    ...directory.contacts.map((contact) => contactToRecord(contact, now)),
    ...directory.catalog.map((item) => catalogToRecord(item, now)),
  ];
}

export async function createCustomerRecord(
  kind: string,
  values: Record<string, string>,
): Promise<DemoRecord> {
  if (kind === "Account") {
    const account = await tenantApi<ApiAccount>("/api/tenant/customers/accounts", {
      method: "POST",
      body: {
        name: values.name,
        industry: values.detail ?? "",
        email: values.email ?? "",
        phone: values.phone ?? "",
        notes: values.notes ?? "",
      },
    });
    return accountToRecord(account);
  }
  if (kind === "Contact") {
    const contact = await tenantApi<ApiContact>("/api/tenant/customers/contacts", {
      method: "POST",
      body: {
        firstName: values.firstName || values.name,
        lastName: values.lastName ?? "",
        email: values.email ?? "",
        phone: values.phone ?? "",
        title: values.title ?? values.detail ?? "",
        accountCode: values.accountCode || undefined,
      },
    });
    return contactToRecord(contact);
  }
  const item = await tenantApi<ApiCatalogItem>("/api/tenant/customers/catalog", {
    method: "POST",
    body: {
      name: values.name,
      kind: kind === "Service" ? "Service" : "Product",
      sku: values.sku ?? "",
      unitPrice: values.amount || "0",
      description: values.detail ?? "",
    },
  });
  return catalogToRecord(item);
}

export async function updateCustomerStatus(
  kind: string,
  code: string,
  status: "Active" | "Inactive",
): Promise<DemoRecord> {
  if (kind === "Account") {
    const account = await tenantApi<ApiAccount>(`/api/tenant/customers/accounts/${encodeURIComponent(code)}`, {
      method: "PATCH",
      body: { status },
    });
    return accountToRecord(account);
  }
  if (kind === "Contact") {
    const contact = await tenantApi<ApiContact>(`/api/tenant/customers/contacts/${encodeURIComponent(code)}`, {
      method: "PATCH",
      body: { status },
    });
    return contactToRecord(contact);
  }
  if (kind === "Product" || kind === "Service") {
    const item = await tenantApi<ApiCatalogItem>(`/api/tenant/customers/catalog/${encodeURIComponent(code)}`, {
      method: "PATCH",
      body: { status },
    });
    return catalogToRecord(item);
  }
  throw new Error("Choose a customer record.");
}
