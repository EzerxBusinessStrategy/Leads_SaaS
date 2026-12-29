"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@crms/ui";
import { demoCurrencyOptions } from "./demo-tenant-config";
import { fetchQuotations } from "../quotations/quotation-api";
import { quotationToRecord } from "../quotations/quotation-records";
import { SignatureStampPicker } from "../admin/SignatureStampPicker";
import { noSignatureStampId, stampIdFromDetails } from "../admin/signature-stamp";
import type { DemoRecord } from "./mock-data";

type Stamp = { id: string; label: string; preview: string; isDefault: boolean };
type FieldSpec = { name: string; label: string; type?: string; required?: boolean };
const sections: { title: string; fields: FieldSpec[] }[] = [
  {
    title: "Quotation details",
    fields: [
      { name: "number", label: "Quotation number" },
      { name: "date", label: "Quotation date", type: "date", required: true },
      { name: "expiry", label: "Expiry date", type: "date", required: true },
    ],
  },
  { title: "Document type and currency", fields: [{ name: "country", label: "Customer country" }] },
  {
    title: "Customer details",
    fields: [
      { name: "customer", label: "Customer / organization name", required: true },
      { name: "email", label: "Customer email", type: "email" },
      { name: "billingAddress", label: "Billing address", required: true },
      { name: "billingPincode", label: "Billing pincode" },
      { name: "shippingAddress", label: "Shipping address", required: true },
      { name: "shippingPincode", label: "Shipping pincode" },
      { name: "customerGstin", label: "Customer GSTIN" },
      { name: "contactPerson", label: "Contact person" },
      { name: "contactMobile", label: "Contact mobile", type: "tel" },
      { name: "placeOfSupply", label: "Place of supply (state)", required: true },
      { name: "subject", label: "Subject" },
    ],
  },
  { title: "Notes", fields: [{ name: "notes", label: "Notes" }] },
  {
    title: "Amount summary",
    fields: [
      { name: "subtotal", label: "Subtotal" },
      { name: "cgst", label: "CGST" },
      { name: "sgst", label: "SGST" },
      { name: "igst", label: "IGST" },
      { name: "discount", label: "Discount" },
      { name: "adjustment", label: "Adjustment" },
      { name: "total", label: "Grand total" },
      { name: "amountWords", label: "Amount in words" },
    ],
  },
  {
    title: "Company information",
    fields: [
      { name: "companyName", label: "Company name" },
      { name: "companyAddress", label: "Company address" },
      { name: "companyPhone", label: "Phone" },
      { name: "companyEmail", label: "Email", type: "email" },
      { name: "companyWebsite", label: "Website", type: "url" },
      { name: "companyGstin", label: "Company GSTIN" },
    ],
  },
  {
    title: "Bank details",
    fields: [
      { name: "accountName", label: "Bank account name" },
      { name: "banker", label: "Banker" },
      { name: "accountNumber", label: "Bank account number" },
      { name: "ifsc", label: "IFSC" },
      { name: "pan", label: "PAN" },
    ],
  },
  {
    title: "Authorized signatory",
    fields: [
      { name: "signatoryName", label: "Signatory name" },
      { name: "signatoryTitle", label: "Signatory title" },
    ],
  },
];
const itemFields = [
  "Item name",
  "Description",
  "HSN code",
  "Quantity",
  "Unit",
  "Rate",
  "GST %",
  "Discount",
  "Amount",
];

export function QuotationForm({
  leads,
  stamps,
  currency,
  onCancel,
  onSave,
  onSend,
  editing,
  proforma = false,
  quotations = [],
  initialLeadId = "",
  initialQuotationId = "",
}: {
  leads: DemoRecord[];
  stamps: Stamp[];
  currency: string;
  onCancel: () => void;
  onSave: (record: DemoRecord) => void | Promise<void>;
  onSend?: (record: DemoRecord) => void | Promise<void>;
  editing?: DemoRecord;
  proforma?: boolean;
  quotations?: DemoRecord[];
  initialLeadId?: string;
  initialQuotationId?: string;
}) {
  const [items, setItems] = useState([0]);
  const [leadSearch, setLeadSearch] = useState("");
  const [quotationSearch, setQuotationSearch] = useState("");
  const [leadId, setLeadId] = useState(initialLeadId);
  const [quotationId, setQuotationId] = useState(initialQuotationId);
  const [loadedQuotationId, setLoadedQuotationId] = useState("");
  const prefilled = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const currentValues = () =>
    Object.fromEntries(
      Array.from(new FormData(formRef.current!).entries()).map(([key, value]) => [
        key,
        String(value),
      ]),
    );
  const [values, setValues] = useState<Record<string, string>>({});
  const [formKey, setFormKey] = useState(0);
  const [loadMessage, setLoadMessage] = useState("");
  const formSections = proforma
    ? [
        {
          title: "Invoice header",
          fields: [
            { name: "number", label: "Invoice number" },
            { name: "date", label: "Dated", type: "date", required: true },
            { name: "paymentTerms", label: "Mode / terms of payment" },
            { name: "deliveryTerms", label: "Terms of delivery" },
          ],
        },
        {
          title: "Reference details",
          fields: [
            { name: "referenceNo", label: "Reference number" },
            { name: "referenceDate", label: "Reference date", type: "date" },
            { name: "quotationReference", label: "Quotation reference number" },
            { name: "quotationDate", label: "Quotation reference date", type: "date" },
            { name: "serialNumbers", label: "Device serial numbers" },
          ],
        },
        {
          title: "Buyer's order and delivery details",
          fields: [
            { name: "orderNo", label: "Buyer's order number" },
            { name: "orderDate", label: "Buyer's order date", type: "date" },
            { name: "tracking", label: "Tracking" },
            { name: "trackingNumber", label: "Tracking number" },
            { name: "dispatchedThrough", label: "Dispatched through" },
            { name: "destination", label: "Destination" },
          ],
        },
        ...sections.slice(1),
      ]
    : sections;
  const loadLead = () => {
    const lead = leads.find((item) => item.id === leadId);
    if (!lead) {
      setLoadMessage("Select a lead first.");
      return;
    }
    const detail = lead.leadDetails;
    setValues({
      ...currentValues(),
      customer: lead.name,
      email: detail?.email ?? "",
      contactMobile: detail?.phone ?? "",
      billingAddress: detail?.address ?? "",
      quotationReference: "",
      quotationDate: "",
    });
    setBilling(detail?.address ?? "");
    setBillingCode("");
    setFormKey((key) => key + 1);
    setLoadMessage(`Loaded lead ${lead.id}. Review the details before saving.`);
  };
  const loadQuotation = () => {
    const quote = quotations.find((item) => item.id === quotationId);
    if (!quote) {
      setLoadMessage("Select a quotation first.");
      return;
    }
    const loaded: Record<string, string> = {
      ...currentValues(),
      customer: quote.name,
      quotationReference: quote.id,
      quotationDate: quote.quotation?.date ?? "",
      documentType: quote.quotation?.documentType ?? "Domestic",
      currency: quote.quotation?.currency ?? currency,
    };
    for (const key of Object.keys(loaded)) {
      if (key.startsWith("item:") || key.startsWith("term:")) delete loaded[key];
    }
    for (const section of quote.invoiceDetails ?? []) {
      for (const field of section.fields) {
        const spec = sections
          .find((item) => item.title === section.section)
          ?.fields.find((item) => item.label === field.label);
        if (spec && !["number", "date", "expiry"].includes(spec.name))
          loaded[spec.name] = field.value;
        const itemMatch = /^Item (\d+): (.+)$/.exec(field.label);
        if (section.section === "Items" && itemMatch)
          loaded[`item:${Number(itemMatch[1]) - 1}:${itemMatch[2]}`] = field.value;
        const termMatch = /^Term (\d+)$/.exec(field.label);
        if (section.section === "Terms and conditions" && termMatch)
          loaded[`term:${Number(termMatch[1]) - 1}`] = field.value;
      }
    }
    const itemIds = [
      ...new Set(
        Object.keys(loaded)
          .filter((key) => key.startsWith("item:"))
          .map((key) => Number(key.split(":")[1])),
      ),
    ];
    const termIds = Object.keys(loaded)
      .filter((key) => key.startsWith("term:"))
      .map((key) => Number(key.split(":")[1]));
    setItems(itemIds.length ? itemIds : [0]);
    setTerms(termIds.length ? termIds : [0]);
    setValues(loaded);
    setLeadId(quote.leadId ?? "");
    setBilling(loaded.billingAddress ?? "");
    setBillingCode(loaded.billingPincode ?? "");
    setSameAddress(false);
    setFormKey((key) => key + 1);
    setLoadedQuotationId(quote.id);
    setSignature(stampIdFromDetails(quote.invoiceDetails, stamps));
    setLoadMessage(`Loaded quotation ${quote.id}. Review the details before saving.`);
  };
  useEffect(() => {
    if (!proforma || prefilled.current || !initialQuotationId) return;
    if (!quotations.some((item) => item.id === initialQuotationId)) return;
    prefilled.current = true;
    setQuotationId(initialQuotationId);
    if (initialLeadId) setLeadId(initialLeadId);
    const quote = quotations.find((item) => item.id === initialQuotationId);
    if (!quote) return;
    const loaded: Record<string, string> = {
      customer: quote.name,
      quotationReference: quote.id,
      quotationDate: quote.quotation?.date ?? "",
      documentType: quote.quotation?.documentType ?? "Domestic",
      currency: quote.quotation?.currency ?? currency,
    };
    for (const section of quote.invoiceDetails ?? []) {
      for (const field of section.fields) {
        const spec = sections
          .find((item) => item.title === section.section)
          ?.fields.find((item) => item.label === field.label);
        if (spec && !["number", "date", "expiry"].includes(spec.name)) loaded[spec.name] = field.value;
        const itemMatch = /^Item (\d+): (.+)$/.exec(field.label);
        if (section.section === "Items" && itemMatch) loaded[`item:${Number(itemMatch[1]) - 1}:${itemMatch[2]}`] = field.value;
        const termMatch = /^Term (\d+)$/.exec(field.label);
        if (section.section === "Terms and conditions" && termMatch) loaded[`term:${Number(termMatch[1]) - 1}`] = field.value;
      }
    }
    const itemIds = [
      ...new Set(
        Object.keys(loaded)
          .filter((key) => key.startsWith("item:"))
          .map((key) => Number(key.split(":")[1])),
      ),
    ];
    const termIds = Object.keys(loaded)
      .filter((key) => key.startsWith("term:"))
      .map((key) => Number(key.split(":")[1]));
    setItems(itemIds.length ? itemIds : [0]);
    setTerms(termIds.length ? termIds : [0]);
    setValues(loaded);
    setLeadId(quote.leadId ?? initialLeadId);
    setBilling(loaded.billingAddress ?? "");
    setBillingCode(loaded.billingPincode ?? "");
    setFormKey((key) => key + 1);
    setLoadMessage(`Loaded quotation ${quote.id}. Review the details before saving.`);
  }, [currency, initialLeadId, initialQuotationId, proforma, quotations]);
  useEffect(() => {
    if (proforma || !editing) return;
    const loaded: Record<string, string> = {
      number: editing.id,
      customer: editing.name,
      documentType: editing.quotation?.documentType ?? "Domestic",
      currency: editing.quotation?.currency ?? currency,
      date: editing.quotation?.date ?? "",
      expiry: editing.quotation?.expiry ?? "",
    };
    for (const section of editing.invoiceDetails ?? []) {
      for (const field of section.fields) {
        const spec = sections
          .find((item) => item.title === section.section)
          ?.fields.find((item) => item.label === field.label);
        if (spec && spec.name !== "number") loaded[spec.name] = field.value;
        const itemMatch = /^Item (\d+): (.+)$/.exec(field.label);
        if (section.section === "Items" && itemMatch) loaded[`item:${Number(itemMatch[1]) - 1}:${itemMatch[2]}`] = field.value;
        const termMatch = /^Term (\d+)$/.exec(field.label);
        if (section.section === "Terms and conditions" && termMatch) loaded[`term:${Number(termMatch[1]) - 1}`] = field.value;
      }
    }
    const itemIds = [
      ...new Set(
        Object.keys(loaded)
          .filter((key) => key.startsWith("item:"))
          .map((key) => Number(key.split(":")[1])),
      ),
    ];
    const termIds = Object.keys(loaded)
      .filter((key) => key.startsWith("term:"))
      .map((key) => Number(key.split(":")[1]));
    setItems(itemIds.length ? itemIds : [0]);
    setTerms(termIds.length ? termIds : [0]);
    setValues(loaded);
    setLeadId(editing.leadId ?? "");
    setBilling(loaded.billingAddress ?? "");
    setBillingCode(loaded.billingPincode ?? "");
    setFormKey((key) => key + 1);
    setSignature(stampIdFromDetails(editing.invoiceDetails, stamps));
    setLoadMessage(`Editing draft ${editing.id}. Save to keep it as a draft, or send it to the customer.`);
  }, [currency, editing, proforma, stamps]);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [terms, setTerms] = useState([0]);
  const [sameAddress, setSameAddress] = useState(false);
  const [billing, setBilling] = useState("");
  const [billingCode, setBillingCode] = useState("");
  const [signature, setSignature] = useState(stamps.find((stamp) => stamp.isDefault)?.id ?? "");
  useEffect(() => {
    if (editing || signature) return;
    const fallback = stamps.find((stamp) => stamp.isDefault)?.id ?? "";
    if (fallback) setSignature(fallback);
  }, [editing, signature, stamps]);
  const detailsLocked = !proforma && !leadId;
  async function persist(form: HTMLFormElement, intent: "save" | "send") {
    if (saving || sending) return;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const read = (name: string) => String(data.get(name) ?? "").trim();
    if (!proforma && read("expiry") < read("date")) {
      const expiry = form.elements.namedItem("expiry");
      if (expiry instanceof HTMLInputElement) expiry.focus();
      alert("Expiry date must be on or after the quotation date.");
      return;
    }
    if (!leadId) {
      setLoadMessage(proforma ? "Select a lead first." : "Choose a lead. Create the lead first.");
      return;
    }
    if (proforma && !quotationId) {
      setLoadMessage("Select a quotation that belongs to the chosen lead.");
      return;
    }
    if (proforma) {
      const quote = quotations.find((item) => item.id === quotationId);
      if (!quote?.leadId || quote.leadId !== leadId) {
        setLoadMessage("The selected quotation must belong to the selected lead.");
        return;
      }
    }
    if (intent === "send" && !read("email")) {
      setLoadMessage("Enter the customer email before sending this quotation.");
      return;
    }
    const record = buildFormRecord(read);
    if (intent === "send") {
      if (!onSend) return;
      setSending(true);
      try {
        await onSend(record);
      } finally {
        setSending(false);
      }
      return;
    }
    setSaving(true);
    try {
      await onSave(record);
    } finally {
      setSaving(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await persist(event.currentTarget, "save");
  }
  function buildFormRecord(read: (name: string) => string): DemoRecord {
    const details = formSections.map((section) => ({
      section: section.title,
      fields: section.fields
        .map((field) => ({ label: field.label, value: read(field.name) }))
        .filter((field) => field.value),
    }));
    details
      .find((section) => section.section === "Document type and currency")
      ?.fields.push(
        { label: "Document type", value: read("documentType") },
        { label: "Currency", value: read("currency") },
      );
   details.push({
      section: "Items",
      fields: items.flatMap((id, index) =>
        itemFields
          .map((label) => ({
            label: `Item ${index + 1}: ${label}`,
            value: read(`item:${id}:${label}`),
          }))
          .filter((field) => field.value),
      ),
    });
    details.push({
      section: "Terms and conditions",
      fields: terms
        .map((id, index) => ({ label: `Term ${index + 1}`, value: read(`term:${id}`) }))
        .filter((field) => field.value),
    });
    details
      .find((section) => section.section === "Authorized signatory")
      ?.fields.push(
        {
          label: "Signature stamp",
          value: stamps.find((stamp) => stamp.id === signature)?.label ?? "None",
        },
        {
          label: "Signature stamp id",
          value: signature || noSignatureStampId,
        },
      );
    const id = editing?.id || read("number");
    return {
      id,
      name: read("customer"),
      detail: read("subject") || (proforma ? "Proforma invoice draft" : "Quotation draft"),
      kind: proforma ? "Proforma invoice" : "Quotation",
      status: "Draft",
      owner: "Workspace user",
      amount: 0,
      updated: "Just now",
      createdAt: new Date().toISOString(),
      invoiceDetails: details,
      quotation: {
        date: read("date"),
        expiry: read("expiry"),
        currency: read("currency"),
        documentType: read("documentType"),
        total: read("total"),
        email: read("email"),
      },
      leadId,
      ...(proforma ? { quotationId: loadedQuotationId || quotationId } : {}),
    };
  }
  const renderSection = (section: (typeof formSections)[number]) => (
    <section className="panel tax-invoice-section" data-section={section.title} key={section.title}>
      <div className="tax-invoice-section-heading">
        <h2>{section.title}</h2>
      </div>
      {section.title === "Amount summary" && (
        <p className="settings-note">
          Amounts are entered manually and are not calculated or validated for tax.
        </p>
      )}
      {!proforma && section.title === "Customer details" && (
        <p className="settings-note">Customer email is required to send the quotation PDF.</p>
      )}
      {section.title === "Document type and currency" && (
        <div className="tax-invoice-fields">
          <label className="field">
            <span>Document type *</span>
            <select name="documentType" required defaultValue={values.documentType || "Domestic"}>
              <option>Domestic</option>
              <option>Export</option>
            </select>
          </label>
          <label className="field">
            <span>Currency *</span>
            <select name="currency" defaultValue={values.currency || currency} required>
              {demoCurrencyOptions.map((option) => (
                <option value={option.code} key={option.code}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="tax-invoice-fields">
        {section.fields.map((field) => (
          <label className="field" key={field.name}>
            <span>
              {field.label}
              {field.required ? " *" : ""}
            </span>
            {field.name === "notes" ? (
              <textarea name={field.name} rows={3} defaultValue={values[field.name]} />
            ) : (
              <input
                name={field.name}
                type={field.type ?? "text"}
                required={field.required && field.name !== "number"}
                disabled={field.name === "number"}
                placeholder={field.name === "number" ? "Assigned when saved" : undefined}
                defaultValue={
                  ["billingAddress", "billingPincode"].includes(field.name) ||
                  (sameAddress && ["shippingAddress", "shippingPincode"].includes(field.name))
                    ? undefined
                    : values[field.name]
                }
                value={
                  field.name === "billingAddress"
                    ? billing
                    : field.name === "billingPincode"
                      ? billingCode
                      : field.name === "shippingAddress" && sameAddress
                        ? billing
                        : field.name === "shippingPincode" && sameAddress
                          ? billingCode
                          : field.name === "shippingAddress"
                            ? sameAddress
                              ? billing
                              : undefined
                            : undefined
                }
                onChange={
                  field.name === "billingAddress"
                    ? (e) => setBilling(e.target.value)
                    : field.name === "billingPincode"
                      ? (e) => setBillingCode(e.target.value)
                      : undefined
                }
                readOnly={
                  sameAddress && ["shippingAddress", "shippingPincode"].includes(field.name)
                }
              />
            )}
          </label>
        ))}
      </div>
     {section.title === "Customer details" && (
        <label className="quote-checkbox">
          <input
            type="checkbox"
            checked={sameAddress}
            onChange={(e) => setSameAddress(e.target.checked)}
          />{" "}
          Same as billing address
        </label>
      )}
      {section.title === "Authorized signatory" && (
        <div className="field stamp-picker-field">
          <span>Signature stamp</span>
          <SignatureStampPicker stamps={stamps} value={signature} onChange={setSignature} />
        </div>
      )}
    </section>
  );
  return (
    <>
      <div className="quote-page-heading">
        <div>
          <h1>
            {proforma ? "Generate proforma invoice" : editing ? `Edit quotation ${editing.id}` : "Generate quotation"}
          </h1>
          <p>
            {proforma
              ? "Enter the details for a new proforma invoice."
              : editing
                ? "Update this draft, then save it again or send it to the customer."
                : "Save a draft, or send the quotation to the customer as a PDF."}
          </p>
        </div>
        <Button type="button" onClick={onCancel}>
          {proforma ? "Back to proforma invoices" : "Back to quotations"}
        </Button>
      </div>
      <form
        ref={formRef}
        key={formKey}
        className="tax-invoice-form quotation-form"
        onSubmit={(event) => void submit(event)}
      >
        <p className="settings-note">
          {proforma
            ? "The proforma invoice number is assigned when you save. Enter amounts manually; tax is not calculated and PDF downloads are not connected."
            : "The quotation number is assigned when you save. Save keeps a draft. Send builds a customer PDF and opens the customer email. Enter amounts manually; tax is not calculated."}
        </p>
        {proforma ? (
          <>
            <section className="panel tax-invoice-section">
              <div className="tax-invoice-section-heading">
                <h2>Fetch from lead</h2>
              </div>
              <div className="proforma-fetch">
                <label className="field">
                  <span>Search lead</span>
                  <input
                    value={leadSearch}
                    onChange={(event) => setLeadSearch(event.target.value)}
                    placeholder="Name, email, phone or organization"
                  />
                </label>
                <label className="field">
                  <span>Select lead *</span>
                  <select
                    required
                    value={leadId}
                    onChange={(event) => {
                      setLeadId(event.target.value);
                      setQuotationId("");
                      setLoadedQuotationId("");
                    }}
                  >
                    <option value="">Choose a lead</option>
                    {leads
                      .filter((lead) =>
                        [lead.id, lead.name, lead.leadDetails?.email, lead.leadDetails?.phone]
                          .join(" ")
                          .toLowerCase()
                          .includes(leadSearch.toLowerCase()),
                      )
                      .map((lead) => (
                        <option key={lead.id} value={lead.id}>
                          {lead.id} - {lead.name}
                        </option>
                      ))}
                  </select>
                </label>
                <Button type="button" onClick={loadLead}>
                  Load lead data
                </Button>
              </div>
            </section>
            <section className="panel tax-invoice-section">
              <div className="tax-invoice-section-heading">
                <h2>Fetch from quotation</h2>
              </div>
              <div className="proforma-fetch">
                <label className="field">
                  <span>Search quotation</span>
                  <input
                    value={quotationSearch}
                    onChange={(event) => setQuotationSearch(event.target.value)}
                    placeholder="Quotation number or customer"
                  />
                </label>
                <label className="field">
                  <span>Select quotation *</span>
                  <select
                    required
                    value={quotationId}
                    onChange={(event) => {
                      const next = event.target.value;
                      setQuotationId(next);
                      setLoadedQuotationId("");
                      const quote = quotations.find((item) => item.id === next);
                      if (quote?.leadId) setLeadId(quote.leadId);
                    }}
                  >
                    <option value="">Choose a quotation</option>
                    {quotations
                      .filter((quote) => (!leadId || quote.leadId === leadId) &&
                        [quote.id, quote.name]
                          .join(" ")
                          .toLowerCase()
                          .includes(quotationSearch.toLowerCase()),
                      )
                      .map((quote) => (
                        <option key={quote.id} value={quote.id}>
                          {quote.id} - {quote.name}
                        </option>
                      ))}
                  </select>
                </label>
                <Button type="button" onClick={loadQuotation}>
                  Load quotation data
                </Button>
              </div>
              {loadMessage && (
                <p role="status" className="settings-note">
                  {loadMessage}
                </p>
              )}
            </section>
          </>
        ) : (
          <section className="panel tax-invoice-section">
            <h2>Related lead</h2>
            {leads.length === 0 ? (
              <p className="settings-note">
                Create a lead first. A quotation cannot be saved without a lead.{" "}
                <Link href="/leads">Go to leads</Link>
              </p>
            ) : (
              <div className="proforma-fetch">
                <label className="field">
                  <span>Lead *</span>
                  <select
                    required
                    value={leadId}
                    onChange={(event) => setLeadId(event.target.value)}
                  >
                    <option value="">Choose a lead</option>
                    {leads.map((lead) => (
                      <option key={lead.id} value={lead.id}>
                        {lead.id} - {lead.name}
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="button" onClick={loadLead} disabled={!leadId}>
                  Load lead data
                </Button>
              </div>
            )}
            {detailsLocked && leads.length > 0 && (
              <p id="quotation-details-lock" className="settings-note">
                Select a lead to edit the quotation details.
              </p>
            )}
            {loadMessage && (
              <p role="status" className="settings-note">
                {loadMessage}
              </p>
            )}
          </section>
        )}
        <fieldset
          className="quotation-details"
          disabled={detailsLocked}
          aria-describedby={detailsLocked && leads.length > 0 ? "quotation-details-lock" : undefined}
        >
          {formSections.slice(0, proforma ? 5 : 3).map(renderSection)}
          <section className="panel tax-invoice-section quote-items">
            <div className="tax-invoice-section-heading">
              <h2>Items</h2>
              <button
                type="button"
                onClick={() => setItems((current) => [...current, Math.max(...current) + 1])}
              >
                + Add item
              </button>
            </div>
            {items.map((id, index) => (
              <div className="quote-item" key={id}>
                <div className="tax-invoice-section-heading">
                  <h3>Item {index + 1}</h3>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems((current) => current.filter((item) => item !== id))}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="tax-invoice-fields">
                  {itemFields.map((label) => (
                    <label className="field" key={label}>
                      <span>{label}</span>
                      <input
                        name={`item:${id}:${label}`}
                        defaultValue={values[`item:${id}:${label}`]}
                        required={label === "Item name"}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </section>
          {formSections.slice(proforma ? 5 : 3, -1).map(renderSection)}
          <section className="panel tax-invoice-section quote-terms">
            <div className="tax-invoice-section-heading">
              <h2>Terms and conditions</h2>
              <button
                type="button"
                onClick={() => setTerms((current) => [...current, Math.max(...current) + 1])}
              >
                + Add term
              </button>
            </div>
            {terms.map((id, index) => (
              <div className="quote-term" key={id}>
                <label className="field">
                  <span>Term {index + 1}</span>
                  <input name={`term:${id}`} defaultValue={values[`term:${id}`]} />
                </label>
                {terms.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setTerms((current) => current.filter((term) => term !== id))}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </section>
          {formSections.slice(-1).map(renderSection)}
        </fieldset>
        <div className="tax-invoice-actions">
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="submit"
            className={proforma ? "primary-button" : "quotation-save-draft"}
            disabled={saving || sending || detailsLocked}
          >
            {saving ? "Saving…" : proforma ? "Save proforma invoice" : "Save draft"}
          </Button>
          {!proforma && (
            <Button
              type="button"
              className="primary-button"
              disabled={saving || sending || detailsLocked}
              onClick={() => {
                if (formRef.current) void persist(formRef.current, "send");
              }}
            >
              {sending ? "Sending…" : "Send quotation"}
            </Button>
          )}
        </div>
      </form>
    </>
  );
}

const pageSize = 25;

type QuotationListState = {
  state: "loading" | "ready" | "error";
  rows: DemoRecord[];
  total: number;
  message: string;
};

function quotationTone(status: string) {
  if (status === "Accepted") return "positive";
  if (status === "Sent") return "attention";
  if (status === "Draft" || status === "Denied" || status === "Rejected" || status === "Expired") return "muted";
  return "neutral";
}

export function QuotationsList({
  onCreate,
  onOpen,
  onAskProforma,
  onEdit,
  onDelete,
  onSend,
  onAccept,
  onDeny,
  onCreateOrder,
  reloadKey,
  section = "drafts",
  onSectionChange,
}: {
  onCreate: () => void;
  onOpen: (record: DemoRecord) => void;
  onAskProforma: () => void;
  onEdit: (record: DemoRecord) => void;
  onDelete: (record: DemoRecord) => void;
  onSend: (record: DemoRecord) => void;
  onAccept: (record: DemoRecord) => void;
  onDeny: (record: DemoRecord) => void;
  onCreateOrder: (record: DemoRecord) => void;
  /** Changes whenever a quotation is created or updated elsewhere, so the list reads again. */
  reloadKey: number;
  section?: "drafts" | "issued";
  onSectionChange?: (section: "drafts" | "issued") => void;
}) {
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [currency, setCurrency] = useState("");
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [busyId, setBusyId] = useState("");
  const [result, setResult] = useState<QuotationListState>({ state: "loading", rows: [], total: 0, message: "" });
  const issuedStatuses = ["Sent", "Accepted", "Denied", "Expired"];

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTerm(search.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      limit: String(pageSize),
      offset: String(page * pageSize),
      includeDetails: "true",
      bucket: section,
    });
    if (term) params.set("search", term);
    if (section === "issued" && status) params.set("status", status === "Denied" ? "Rejected" : status);
    if (currency) params.set("currency", currency);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    setResult((current) => ({ ...current, state: "loading" }));
    fetchQuotations(params.toString(), controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        const now = Date.now();
        const items =
          section === "drafts"
            ? data.items.filter((quotation) => quotation.status === "Draft")
            : data.items.filter((quotation) => quotation.status !== "Draft");
        setResult({
          state: "ready",
          rows: items.map((quotation) => quotationToRecord(quotation, now)),
          total: items.length === data.items.length ? data.total : items.length,
          message: "",
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setResult((current) => ({
          ...current,
          state: "error",
          message: error instanceof Error ? error.message : "Quotations are unavailable.",
        }));
      });
    return () => controller.abort();
  }, [term, status, currency, from, to, page, reloadKey, retry, section]);

  const filtersActive = Boolean(term || status || currency || from || to);
  const first = result.total === 0 ? 0 : page * pageSize + 1;
  const last = Math.min(result.total, page * pageSize + result.rows.length);
  const changeFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(0);
  };
  return (
    <>
      <div className="quote-page-heading">
        <div>
          <h1>Quotations</h1>
          <p>Save drafts, send quotations to customers, then accept, deny, or create an order.</p>
        </div>
        <div className="quote-page-heading-actions">
          <Button type="button" onClick={onAskProforma}>
            Do you want to create proforma?
          </Button>
          <Button className="primary-button" data-tour="quotation-create" onClick={onCreate}>
            + Generate quotation
          </Button>
        </div>
      </div>
      <div className="quotation-section-tabs" role="tablist" aria-label="Quotation sections">
        <button
          type="button"
          role="tab"
          aria-selected={section === "drafts"}
          className={section === "drafts" ? "is-active" : undefined}
          onClick={() => {
            onSectionChange?.("drafts");
            setStatus("");
            setPage(0);
          }}
        >
          Drafts
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === "issued"}
          className={section === "issued" ? "is-active" : undefined}
          onClick={() => {
            onSectionChange?.("issued");
            setStatus("");
            setPage(0);
          }}
        >
          Quotations
        </button>
      </div>
      <section className="panel introductions-panel">
        <div className="intro-filters quotation-filters">
          <label className="field">
            <span>Search</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Number, customer, email, owner, lead"
            />
          </label>
          {section === "issued" && (
            <label className="field">
              <span>Status</span>
              <select value={status} onChange={(e) => changeFilter(setStatus)(e.target.value)}>
                <option value="">All statuses</option>
                {issuedStatuses.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            <span>Currency</span>
            <select value={currency} onChange={(e) => changeFilter(setCurrency)(e.target.value)}>
              <option value="">All currencies</option>
              {demoCurrencyOptions.map((v) => (
                <option key={v.code} value={v.code}>
                  {v.code}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>From date</span>
            <input type="date" value={from} onChange={(e) => changeFilter(setFrom)(e.target.value)} />
          </label>
          <label className="field">
            <span>To date</span>
            <input type="date" value={to} onChange={(e) => changeFilter(setTo)(e.target.value)} />
          </label>
          <Button
            onClick={() => {
              setSearch("");
              setTerm("");
              setStatus("");
              setCurrency("");
              setFrom("");
              setTo("");
              setPage(0);
            }}
          >
            Clear
          </Button>
        </div>
        <div className="table-scroll">
          <table className="quotation-table">
            <thead>
              <tr>
                {[
                  "Quotation no.",
                  "Date",
                  "Expiry",
                  "Customer",
                  "Email",
                  "Lead ID",
                  "Currency",
                  "Total",
                  "Status",
                  "Actions",
                ].map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.id}</td>
                  <td>{row.quotation?.date || "Not available"}</td>
                  <td>{row.quotation?.expiry || "Not available"}</td>
                  <td>{row.name}</td>
                  <td>{row.quotation?.email || "Not available"}</td>
                  <td>{row.leadId || "Not linked"}</td>
                  <td>{row.quotation?.currency || "Not available"}</td>
                  <td>{row.quotation?.total || "Not entered"}</td>
                  <td>
                    <span className={`status-chip ${quotationTone(row.status)}`}>{row.status}</span>
                  </td>
                  <td>
                    <div className="quotation-row-actions">
                      <button type="button" className="quotation-action" onClick={() => onOpen(row)}>
                        View
                      </button>
                      {section === "drafts" && (
                        <>
                          <button type="button" className="quotation-action" onClick={() => onEdit(row)}>
                            Edit
                          </button>
                          {row.status !== "Expired" && (
                            <button
                              type="button"
                              className="quotation-action quotation-action-primary"
                              disabled={busyId === row.id}
                              onClick={() => {
                                setBusyId(row.id);
                                Promise.resolve(onSend(row)).finally(() => setBusyId(""));
                              }}
                            >
                              Send
                            </button>
                          )}
                          <button type="button" className="quotation-action quotation-action-danger" onClick={() => onDelete(row)}>
                            Delete
                          </button>
                        </>
                      )}
                      {section === "issued" && row.status === "Sent" && (
                        <>
                          <button type="button" className="quotation-action quotation-action-primary" onClick={() => onAccept(row)}>
                            Accept
                          </button>
                          <button type="button" className="quotation-action quotation-action-danger" onClick={() => onDeny(row)}>
                            Deny
                          </button>
                        </>
                      )}
                      {section === "issued" && row.status === "Accepted" && (
                        <button type="button" className="quotation-action quotation-action-primary" onClick={() => onCreateOrder(row)}>
                          Create order
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {result.state === "loading" && !result.rows.length && (
          <p className="intro-empty" role="status">
            Loading quotations…
          </p>
        )}
        {result.state === "error" && (
          <p className="intro-empty" role="alert">
            {result.message}{" "}
            <button type="button" className="text-action" onClick={() => setRetry((value) => value + 1)}>
              Try again
            </button>
          </p>
        )}
        {result.state === "ready" && !result.rows.length && (
          <p className="intro-empty">
            {filtersActive
              ? "No quotations match these filters."
              : section === "drafts"
                ? "No draft quotations yet. Save a quotation to keep it here."
                : "No sent quotations yet. Send a draft to the customer first."}
          </p>
        )}
        {result.total > 0 && (
          <div className="intro-pagination">
            <span>
              Showing {first}–{last} of {result.total}
            </span>
            <div>
              <Button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((value) => Math.max(0, value - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                disabled={last >= result.total}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}