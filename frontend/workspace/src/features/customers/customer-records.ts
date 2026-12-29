import type { DemoRecord } from "../workspace/mock-data";
import { tenantApi } from "../workspace/tenant-api";
import { relativeUpdatedLabel, type ApiLead } from "../leads/lead-records";
import { leadDirectionValue } from "../leads/lead-views";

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
  source?: "lead";
  lead?: ApiLead;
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
  source?: "lead";
  lead?: ApiLead;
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

function leadSections(lead: ApiLead): NonNullable<DemoRecord["invoiceDetails"]> {
  return [
    {
      section: "Lead",
      fields: [
        { label: "Lead", value: lead.code },
        { label: "First name", value: lead.firstName || "—" },
        { label: "Last name", value: lead.lastName || "—" },
        { label: "Email", value: lead.email || "—" },
        { label: "Phone", value: lead.phone || "—" },
        { label: "Organization", value: lead.organization || "—" },
        { label: "Purpose", value: lead.purpose || "—" },
        { label: "Request for", value: lead.requestFor || "—" },
        { label: "Address", value: lead.address || "—" },
        { label: "Country", value: lead.countryIso || "—" },
        { label: "Origin", value: lead.origin || "—" },
        { label: "Direction", value: leadDirectionValue(lead.leadDirection) },
        { label: "WhatsApp", value: lead.whatsappStatus || "—" },
        { label: "Lead status", value: lead.status || "—" },
        { label: "Amount", value: lead.amount || "0" },
        {
          label: "Follow-up",
          value: lead.followUp ? `${lead.followUp.action} · ${lead.followUp.date}` : "—",
        },
      ],
    },
  ];
}

function leadDetailsFrom(lead: ApiLead) {
  return {
    firstName: lead.firstName,
    lastName: lead.lastName,
    email: lead.email,
    phone: lead.phone,
    purpose: lead.purpose,
    requestFor: lead.requestFor,
    organization: lead.organization,
    address: lead.address,
    createdAt: lead.createdAt,
    whatsappStatus: lead.whatsappStatus,
    countryIso: lead.countryIso,
    origin: lead.origin,
    leadDirection: leadDirectionValue(lead.leadDirection),
  };
}

export function isLeadBackedCustomer(record: Pick<DemoRecord, "kind" | "id">) {
  return (
    (record.kind === "Account" && record.id.startsWith("LD-")) ||
    (record.kind === "Contact" && record.id.startsWith("LC-"))
  );
}

export function accountToRecord(account: ApiAccount, now = Date.now()): DemoRecord {
  const lead = account.lead;
  const amount = lead ? Number(lead.amount) : 0;
  return {
    id: account.code,
    name: account.name,
    detail:
      [lead?.email ?? account.email, lead?.phone ?? account.phone, account.industry]
        .filter(Boolean)
        .join(" · ") || "Customer account",
    status: account.status,
    owner: account.ownerName,
    amount: Number.isFinite(amount) ? amount : 0,
    updated: relativeUpdatedLabel(account.updatedAt, now),
    kind: "Account",
    ...(lead
      ? {
          createdAt: lead.createdAt,
          leadId: lead.code,
          leadDetails: leadDetailsFrom(lead),
          invoiceDetails: leadSections(lead),
        }
      : {}),
  };
}

export function contactToRecord(contact: ApiContact, now = Date.now()): DemoRecord {
  const lead = contact.lead;
  const name = `${contact.firstName} ${contact.lastName}`.trim();
  const amount = lead ? Number(lead.amount) : 0;
  return {
    id: contact.code,
    name,
    detail: [contact.title, contact.accountName, contact.email, contact.phone].filter(Boolean).join(" · ") || "Contact",
    status: contact.status,
    owner: contact.ownerName,
    amount: Number.isFinite(amount) ? amount : 0,
    updated: relativeUpdatedLabel(contact.updatedAt, now),
    kind: "Contact",
    ...(lead
      ? {
          createdAt: lead.createdAt,
          leadId: lead.code,
          leadDetails: leadDetailsFrom(lead),
          invoiceDetails: leadSections(lead),
        }
      : {}),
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
