"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@crms/ui";
import { demoCurrencyOptions } from "./demo-tenant-config";
import type { DemoRecord } from "./mock-data";

type Stamp = { id: string; label: string; isDefault: boolean };
type FieldSpec = { name: string; label: string; type?: string; required?: boolean };
const sections: { title: string; fields: FieldSpec[] }[] = [
  {
    title: "Quotation details",
    fields: [
      { name: "number", label: "Quotation number", required: true },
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
  proforma = false,
  quotations = [],
}: {
  leads: DemoRecord[];
  stamps: Stamp[];
  currency: string;
  onCancel: () => void;
  onSave: (record: DemoRecord) => void;
  proforma?: boolean;
  quotations?: DemoRecord[];
}) {
  const [items, setItems] = useState([0]);
  const [leadSearch, setLeadSearch] = useState("");
  const [quotationSearch, setQuotationSearch] = useState("");
  const [leadId, setLeadId] = useState("");
  const [quotationId, setQuotationId] = useState("");
  const [loadedQuotationId, setLoadedQuotationId] = useState("");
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
            { name: "number", label: "Invoice number", required: true },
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
    setLoadedQuotationId("");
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
    setLoadedQuotationId(quote.id);
    setBilling(loaded.billingAddress ?? "");
    setBillingCode(loaded.billingPincode ?? "");
    setSameAddress(false);
    setFormKey((key) => key + 1);
    setLoadMessage(`Loaded quotation ${quote.id}. Review the details before saving.`);
  };
  const [terms, setTerms] = useState([0]);
  const [sameAddress, setSameAddress] = useState(false);
  const [billing, setBilling] = useState("");
  const [billingCode, setBillingCode] = useState("");
  const [signature, setSignature] = useState(stamps.find((stamp) => stamp.isDefault)?.id ?? "");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? "").trim();
    if (!proforma && read("expiry") < read("date")) {
      const expiry = event.currentTarget.elements.namedItem("expiry");
      if (expiry instanceof HTMLInputElement) expiry.focus();
      alert("Expiry date must be on or after the quotation date.");
      return;
    }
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
    if (proforma && read("moreDevices"))
      details
        .find((section) => section.section === "Reference details")
        ?.fields.push({ label: "More than 5 devices", value: "Yes" });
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
      ?.fields.push({
        label: "Signature stamp",
        value: stamps.find((stamp) => stamp.id === signature)?.label ?? "None",
      });
    const id = read("number");
    onSave({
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
      ...(leadId || read("leadId") ? { leadId: leadId || read("leadId") } : {}),
      ...(proforma && loadedQuotationId ? { quotationId: loadedQuotationId } : {}),
    });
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
                required={field.required}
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
      {section.title === "Reference details" && (
        <label className="quote-checkbox">
          <input name="moreDevices" type="checkbox" defaultChecked={values.moreDevices === "on"} />{" "}
          More than 5 devices
        </label>
      )}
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
        <label className="field">
          <span>Signature stamp</span>
          <select value={signature} onChange={(e) => setSignature(e.target.value)}>
            <option value="">No signature</option>
            {stamps.map((stamp) => (
              <option key={stamp.id} value={stamp.id}>
                {stamp.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
  return (
    <>
      <div className="quote-page-heading">
        <div>
          <h1>{proforma ? "Generate proforma invoice" : "Generate quotation"}</h1>
          <p>Enter the details for a new {proforma ? "proforma invoice" : "quotation"}.</p>
        </div>
        <Button type="button" onClick={onCancel}>
          {proforma ? "Back to proforma invoices" : "Back to quotations"}
        </Button>
      </div>
      <form
        ref={formRef}
        key={formKey}
        className="tax-invoice-form quotation-form"
        onSubmit={submit}
      >
        <p className="settings-note">
          Demo draft: enter amounts manually. Tax calculations and PDF downloads are not connected.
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
                  <span>Select lead</span>
                  <select
                    value={leadId}
                    onChange={(event) => {
                      setLeadId(event.target.value);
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
                  <span>Select quotation</span>
                  <select
                    value={quotationId}
                    onChange={(event) => {
                      setQuotationId(event.target.value);
                      setLoadedQuotationId("");
                    }}
                  >
                    <option value="">Choose a quotation</option>
                    {quotations
                      .filter((quote) =>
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
            <label className="field">
              <span>Lead</span>
              <select name="leadId">
                <option value="">No linked lead</option>
                {leads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.id} - {lead.name}
                  </option>
                ))}
              </select>
            </label>
          </section>
        )}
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
        <div className="tax-invoice-actions">
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" className="primary-button">
            Save {proforma ? "proforma invoice" : "quotation"} draft
          </Button>
        </div>
      </form>
    </>
  );
}

export function QuotationsList({
  records,
  onCreate,
  onOpen,
}: {
  records: DemoRecord[];
  onCreate: () => void;
  onOpen: (record: DemoRecord) => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [currency, setCurrency] = useState("");
  const rows = records
    .filter((r) => r.kind === "Quotation")
    .filter(
      (r) =>
        [r.id, r.name, r.quotation?.email, r.owner, r.leadId]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (!status || r.status === status) &&
        (!currency || r.quotation?.currency === currency) &&
        (!from || (!!r.quotation?.date && r.quotation.date >= from)) &&
        (!to || (!!r.quotation?.date && r.quotation.date <= to)),
    );
  const statuses = [...new Set(records.filter((r) => r.kind === "Quotation").map((r) => r.status))];
  return (
    <>
      <div className="quote-page-heading">
        <div>
          <h1>Quotations</h1>
          <p>Review and manage quotation drafts.</p>
        </div>
        <Button className="primary-button" data-tour="quotation-create" onClick={onCreate}>
          + Generate quotation
        </Button>
      </div>
      <section className="panel introductions-panel">
        <div className="intro-filters">
          <label className="field">
            <span>Search</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Number, customer, owner, lead"
            />
          </label>
          <label className="field">
            <span>Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {statuses.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Currency</span>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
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
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field">
            <span>To date</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <Button
            onClick={() => {
              setSearch("");
              setStatus("");
              setCurrency("");
              setFrom("");
              setTo("");
            }}
          >
            Clear
          </Button>
        </div>
        <div className="table-scroll">
          <table>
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
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.id}</td>
                  <td>{row.quotation?.date || "Not available"}</td>
                  <td>{row.quotation?.expiry || "Not available"}</td>
                  <td>{row.name}</td>
                  <td>{row.quotation?.email || "Not available"}</td>
                  <td>{row.leadId || "Not linked"}</td>
                  <td>{row.quotation?.currency || "Not available"}</td>
                  <td>{row.quotation?.total || "Not entered"}</td>
                  <td>{row.status}</td>
                  <td>
                    <button type="button" className="text-action" onClick={() => onOpen(row)}>
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className="intro-empty">No quotations found.</p>}
      </section>
    </>
  );
}
