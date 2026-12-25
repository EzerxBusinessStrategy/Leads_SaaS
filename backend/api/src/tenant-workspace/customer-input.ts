import { readMoney, readText } from "./tenant-input.js";

export const customerStatuses = ["Active", "Inactive"] as const;
export const catalogKinds = ["Product", "Service"] as const;
export type CustomerStatus = (typeof customerStatuses)[number];
export type CatalogKind = (typeof catalogKinds)[number];

export type AccountCreateInput = {
  name: string;
  industry: string;
  email: string;
  phone: string;
  address: string;
  countryIso: string;
  notes: string;
};

export type ContactCreateInput = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  title: string;
  accountCode: string | null;
};

export type CatalogCreateInput = {
  name: string;
  kind: CatalogKind;
  sku: string;
  unitPrice: string;
  currency: string;
  description: string;
};

const accountCodePattern = /^ACC-\d{1,12}$/;
const contactCodePattern = /^CTC-\d{1,12}$/;
const catalogCodePattern = /^CAT-\d{1,12}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isAccountCode = (value: string) => accountCodePattern.test(value);
export const isContactCode = (value: string) => contactCodePattern.test(value);
export const isCatalogCode = (value: string) => catalogCodePattern.test(value);

function optionalEmail(value: unknown): string | null {
  const text = readText(value, 254);
  if (text === "") return "";
  return text && emailPattern.test(text) ? text.toLowerCase() : null;
}

export function readAccountCreate(body: Record<string, unknown>): AccountCreateInput | string {
  const name = readText(body.name, 160);
  if (!name) return "Enter an account name.";
  const email = optionalEmail(body.email ?? "");
  if (email === null) return "Enter a valid account email.";
  const countryIso = typeof body.countryIso === "string" ? body.countryIso.trim().toUpperCase() : "IN";
  if (!/^[A-Z]{2}$/.test(countryIso)) return "Choose a valid country.";
  return {
    name,
    industry: readText(body.industry ?? "", 80) ?? "",
    email,
    phone: readText(body.phone ?? "", 40) ?? "",
    address: readText(body.address ?? "", 240) ?? "",
    countryIso,
    notes: readText(body.notes ?? "", 2000) ?? "",
  };
}

export function readAccountPatch(body: Record<string, unknown>): Record<string, string> | string {
  const patch: Record<string, string> = {};
  if ("name" in body) {
    const name = readText(body.name, 160);
    if (!name) return "Enter an account name.";
    patch.name = name;
  }
  if ("status" in body) {
    if (body.status !== "Active" && body.status !== "Inactive") return "Choose Active or Inactive.";
    patch.status = body.status;
  }
  for (const [key, max] of [
    ["industry", 80],
    ["phone", 40],
    ["address", 240],
    ["notes", 2000],
  ] as const) {
    if (key in body) {
      const text = readText(body[key], max);
      if (text === null) return `Enter a valid ${key}.`;
      patch[key] = text;
    }
  }
  if ("email" in body) {
    const email = optionalEmail(body.email);
    if (email === null) return "Enter a valid account email.";
    patch.email = email;
  }
  if ("countryIso" in body) {
    if (typeof body.countryIso !== "string" || !/^[A-Z]{2}$/.test(body.countryIso.trim().toUpperCase())) {
      return "Choose a valid country.";
    }
    patch.countryIso = body.countryIso.trim().toUpperCase();
  }
  return Object.keys(patch).length ? patch : "Enter the account changes.";
}

export function readContactCreate(body: Record<string, unknown>): ContactCreateInput | string {
  const firstName = readText(body.firstName, 80);
  if (!firstName) return "Enter the contact's first name.";
  const email = optionalEmail(body.email ?? "");
  if (email === null) return "Enter a valid contact email.";
  const accountCode =
    typeof body.accountCode === "string" && body.accountCode.trim() !== "" ? body.accountCode.trim() : null;
  if (accountCode && !accountCodePattern.test(accountCode)) return "Choose an account in this company.";
  return {
    firstName,
    lastName: readText(body.lastName ?? "", 80) ?? "",
    email,
    phone: readText(body.phone ?? "", 40) ?? "",
    title: readText(body.title ?? "", 80) ?? "",
    accountCode,
  };
}

export function readContactPatch(body: Record<string, unknown>): Record<string, string | null> | string {
  const patch: Record<string, string | null> = {};
  if ("firstName" in body) {
    const firstName = readText(body.firstName, 80);
    if (!firstName) return "Enter the contact's first name.";
    patch.firstName = firstName;
  }
  if ("status" in body) {
    if (body.status !== "Active" && body.status !== "Inactive") return "Choose Active or Inactive.";
    patch.status = body.status;
  }
  if ("accountCode" in body) {
    if (body.accountCode === null || body.accountCode === "") patch.accountCode = null;
    else if (typeof body.accountCode === "string" && accountCodePattern.test(body.accountCode)) {
      patch.accountCode = body.accountCode;
    } else return "Choose an account in this company.";
  }
  for (const [key, max] of [
    ["lastName", 80],
    ["phone", 40],
    ["title", 80],
  ] as const) {
    if (key in body) {
      const text = readText(body[key], max);
      if (text === null) return `Enter a valid ${key}.`;
      patch[key] = text;
    }
  }
  if ("email" in body) {
    const email = optionalEmail(body.email);
    if (email === null) return "Enter a valid contact email.";
    patch.email = email;
  }
  return Object.keys(patch).length ? patch : "Enter the contact changes.";
}

export function readCatalogCreate(body: Record<string, unknown>): CatalogCreateInput | string {
  const name = readText(body.name, 160);
  if (!name) return "Enter a product or service name.";
  const kind = body.kind === "Service" ? "Service" : body.kind === "Product" || body.kind === undefined ? "Product" : null;
  if (!kind) return "Choose Product or Service.";
  const unitPrice = body.unitPrice === undefined || body.unitPrice === "" ? "0.00" : readMoney(body.unitPrice);
  if (!unitPrice) return "Enter a valid unit price.";
  const currency = typeof body.currency === "string" && /^[A-Z]{3}$/.test(body.currency) ? body.currency : "INR";
  return {
    name,
    kind,
    sku: readText(body.sku ?? "", 40) ?? "",
    unitPrice,
    currency,
    description: readText(body.description ?? "", 2000) ?? "",
  };
}

export function readCatalogPatch(body: Record<string, unknown>): Record<string, string> | string {
  const patch: Record<string, string> = {};
  if ("name" in body) {
    const name = readText(body.name, 160);
    if (!name) return "Enter a product or service name.";
    patch.name = name;
  }
  if ("kind" in body) {
    if (body.kind !== "Product" && body.kind !== "Service") return "Choose Product or Service.";
    patch.kind = body.kind;
  }
  if ("status" in body) {
    if (body.status !== "Active" && body.status !== "Inactive") return "Choose Active or Inactive.";
    patch.status = body.status;
  }
  if ("unitPrice" in body) {
    const unitPrice = readMoney(body.unitPrice);
    if (!unitPrice) return "Enter a valid unit price.";
    patch.unitPrice = unitPrice;
  }
  if ("sku" in body) {
    const sku = readText(body.sku, 40);
    if (sku === null) return "Enter a valid SKU.";
    patch.sku = sku;
  }
  if ("description" in body) {
    const description = readText(body.description, 2000);
    if (description === null) return "Enter a valid description.";
    patch.description = description;
  }
  if ("currency" in body) {
    if (typeof body.currency !== "string" || !/^[A-Z]{3}$/.test(body.currency)) return "Choose a valid currency.";
    patch.currency = body.currency;
  }
  return Object.keys(patch).length ? patch : "Enter the catalog changes.";
}
