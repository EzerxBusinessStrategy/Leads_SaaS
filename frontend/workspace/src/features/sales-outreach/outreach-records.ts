import { relativeUpdatedLabel } from "../leads/lead-records";
import { quotationLeadCode } from "../quotations/quotation-records";
import {
  demoCurrencyOptions,
  neutralSalesOutreachConfiguration,
  type DemoSalesOutreachConfiguration,
} from "../workspace/demo-tenant-config";
import type { DemoRecord, SalesOutreachDetails } from "../workspace/mock-data";
import {
  createOutreach,
  fetchOutreach,
  setOutreachStatus,
  updateOutreach,
  type ApiOutreach,
  type ApiOutreachSettings,
  type OutreachSaveRequest,
} from "./outreach-api";

/** Formats a stored amount for display; empty when there is no usable amount. */
export function formatPrice(amount: string, currency: string) {
  if (!amount.trim()) return "";
  const value = Number(amount);
  if (!Number.isFinite(value)) return "";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

const amountPattern = /^\d{1,12}(\.\d{1,2})?$/;

/** Maps a stored outreach into the record shape the lead journey and record details already read. */
export function outreachToRecord(outreach: ApiOutreach, now = Date.now()): DemoRecord {
  const details: SalesOutreachDetails = {
    date: outreach.date,
    subject: outreach.subject,
    salutation: outreach.salutation,
    recipientName: outreach.recipientName,
    organization: outreach.organization,
    email: outreach.email,
    mobile: outreach.mobile,
    contactPerson: outreach.contactPerson,
    message: outreach.message,
    signature: outreach.signature,
    sectionHeading: outreach.sectionHeading,
    priceLabel: outreach.priceLabel,
    priceSuffix: outreach.priceSuffix,
    currency: outreach.currency,
    amount: outreach.amount ?? "",
    includesHeading: outreach.includesHeading,
    includesItems: outreach.includesItems,
    internalNotes: outreach.internalNotes,
    documents: outreach.documents,
  };
  const amount = Number(outreach.amount ?? 0);
  return {
    id: outreach.code,
    name: `${outreach.recipientName}${outreach.organization ? ` · ${outreach.organization}` : ""}`,
    detail: outreach.email,
    status: outreach.status,
    owner: outreach.ownerName,
    ownerId: outreach.ownerRef,
    amount: Number.isFinite(amount) ? amount : 0,
    updated: relativeUpdatedLabel(outreach.updatedAt, now),
    createdAt: outreach.createdAt,
    kind: "Introduction",
    ...(outreach.leadCode ? { leadId: outreach.leadCode } : {}),
    salesOutreach: details,
    introductionAttachment: outreach.documents.map((item) => item.label).join(", "),
  };
}

/** Recipient fields copied from a selected lead. */
export function outreachFieldsFromLead(lead: DemoRecord): {
  leadId: string;
  recipientName: string;
  organization: string;
  email: string;
  mobile: string;
  contactPerson: string;
} | null {
  const details = lead.leadDetails;
  if (!details) return null;
  const recipientName = `${details.firstName} ${details.lastName}`.trim() || lead.name;
  return {
    leadId: lead.id,
    recipientName,
    organization: details.organization,
    email: details.email,
    mobile: details.phone,
    contactPerson: recipientName,
  };
}

/** Turns the form values into an API request, or explains what to fix before anything is sent. */
export function buildOutreachRequest(
  details: SalesOutreachDetails,
  leadId: string,
  status?: "Draft" | "Email draft opened",
): { request: OutreachSaveRequest } | { error: string } {
  if (!leadId || !quotationLeadCode.test(leadId)) return { error: "Choose a lead. Create the lead first." };
  if (!details.recipientName.trim()) return { error: "Enter the customer or contact name." };
  if (!details.date) return { error: "Enter the outreach date." };
  const amount = details.amount.trim();
  if (amount && !amountPattern.test(amount)) return { error: "Enter the amount as a number with up to two decimals." };
  return {
    request: {
      leadCode: leadId,
      date: details.date,
      subject: details.subject.trim(),
      salutation: details.salutation.trim(),
      recipientName: details.recipientName.trim(),
      organization: details.organization.trim(),
      email: details.email.trim(),
      mobile: details.mobile.trim(),
      contactPerson: details.contactPerson.trim(),
      message: details.message.trim(),
      signature: details.signature.trim(),
      sectionHeading: details.sectionHeading.trim(),
      priceLabel: details.priceLabel.trim(),
      priceSuffix: details.priceSuffix.trim(),
      currency: details.currency,
      amount: amount || null,
      includesHeading: details.includesHeading.trim(),
      includesItems: details.includesItems.trim(),
      internalNotes: details.internalNotes.trim(),
      documents: details.documents,
      ...(status ? { status } : {}),
    },
  };
}

/** Layers a company's saved settings over the neutral defaults; keys it never saved keep the default. */
export function mergeOutreachSettings(
  settings: ApiOutreachSettings | null,
  base: DemoSalesOutreachConfiguration = neutralSalesOutreachConfiguration(),
): DemoSalesOutreachConfiguration {
  if (!settings) return base;
  const saved = settings.defaults;
  const currency = demoCurrencyOptions.find((option) => option.code === saved.currency)?.code;
  return {
    headerImage: settings.headerImage,
    footerImage: settings.footerImage,
    defaults: {
      signature: saved.signature ?? base.defaults.signature,
      sectionHeading: saved.sectionHeading ?? base.defaults.sectionHeading,
      priceLabel: saved.priceLabel ?? base.defaults.priceLabel,
      priceSuffix: saved.priceSuffix ?? base.defaults.priceSuffix,
      currency: currency ?? base.defaults.currency,
      amount: saved.amount ?? base.defaults.amount,
      includesHeading: saved.includesHeading ?? base.defaults.includesHeading,
      includesItems: saved.includesItems ?? base.defaults.includesItems,
    },
    documents: settings.documents,
  };
}

export async function fetchOutreachRecords(signal?: AbortSignal): Promise<DemoRecord[]> {
  const page = await fetchOutreach("limit=200", signal);
  const now = Date.now();
  return page.items.map((outreach) => outreachToRecord(outreach, now));
}

export async function saveOutreach(code: string | null, request: OutreachSaveRequest): Promise<DemoRecord> {
  return outreachToRecord(code ? await updateOutreach(code, request) : await createOutreach(request));
}

export async function markOutreachSent(code: string): Promise<DemoRecord> {
  return outreachToRecord(await setOutreachStatus(code, "Sent"));
}
