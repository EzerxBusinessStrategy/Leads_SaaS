"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Button } from "@crms/ui";
import type { DeliveryChallanDetails, DeliveryChallanItem, DemoRecord } from "./mock-data";

type Stamp = { id: string; label: string; preview: string; isDefault: boolean };
type Draft = DeliveryChallanDetails;

const localDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

function newDraft(companyName: string, stamps: Stamp[]): Draft {
  return {
    invoiceNumber: "",
    date: localDate(),
    senderName: companyName,
    senderBusinessType: "",
    senderAddress: "",
    senderMobile: "",
    billingAddress: "",
    shippingAddress: "",
    items: [
      {
        orderMemoNumber: "",
        date: "",
        quantity: "",
        name: "",
        deviceNumber: "",
        manufacturingDate: "",
        warrantyPeriod: "",
        hsnCode: "",
      },
    ],
    signatoryName: "",
    signatoryTitle: "",
    signatureStamp: stamps.find((stamp) => stamp.isDefault)?.id ?? "",
  };
}

function invoiceField(record: DemoRecord, ...labels: string[]) {
  const normalizedLabels = labels.map((label) => label.toLowerCase().replace(/[^a-z0-9]/g, ""));
  return (
    record.invoiceDetails
      ?.flatMap((section) => section.fields)
      .find((field) =>
        normalizedLabels.includes(field.label.toLowerCase().replace(/[^a-z0-9]/g, "")),
      )?.value ?? ""
  );
}

function invoiceItems(record: DemoRecord): DeliveryChallanItem[] {
  const rows = new Map<number, DeliveryChallanItem>();
  for (const field of record.invoiceDetails?.flatMap((section) => section.fields) ?? []) {
    const match = /^Item (\d+): (.+)$/.exec(field.label);
    if (!match) continue;
    const index = Number(match[1]);
    const label = match[2]!.toLowerCase();
    const row = rows.get(index) ?? {
      orderMemoNumber: invoiceField(record, "Buyer’s order number", "Buyer’s order no."),
      date: invoiceField(record, "Buyer’s order date"),
      quantity: "",
      name: "",
      deviceNumber: "",
      manufacturingDate: "",
      warrantyPeriod: "",
      hsnCode: "",
    };
    if (label === "item name" || label === "item & description") row.name = field.value;
    else if (label === "description")
      row.name = [row.name, field.value].filter(Boolean).join(" — ");
    else if (label === "quantity" || label === "qty") row.quantity = field.value;
    else if (label === "hsn code") row.hsnCode = field.value;
    rows.set(index, row);
  }
  return Array.from(rows.values());
}

function blankItem(): DeliveryChallanItem {
  return {
    orderMemoNumber: "",
    date: "",
    quantity: "",
    name: "",
    deviceNumber: "",
    manufacturingDate: "",
    warrantyPeriod: "",
    hsnCode: "",
  };
}

function displayDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || "—";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function financialYearStart(date: Date) {
  return date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
}

export function DeliveryChallanPage({
  invoices,
  records,
  companyName,
  owner,
  stamps,
  onSave,
}: {
  invoices: DemoRecord[];
  records: DemoRecord[];
  companyName: string;
  owner: string;
  stamps: Stamp[];
  onSave: (record: DemoRecord) => boolean;
}) {
  const [draft, setDraft] = useState(() => newDraft(companyName, stamps));
  const [query, setQuery] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<DemoRecord | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [printRecord, setPrintRecord] = useState<DemoRecord | null>(null);
  const currentFinancialYear = financialYearStart(new Date());
  const [financialYear, setFinancialYear] = useState(() => String(currentFinancialYear));
  const [from, setFrom] = useState(() => `${currentFinancialYear}-04-01`);
  const [to, setTo] = useState(() => `${currentFinancialYear + 1}-03-31`);
  const filteredInvoices = useMemo(() => {
    const value = query.trim().toLowerCase();
    return invoices
      .filter(
        (invoice) =>
          !value || `${invoice.id} ${invoice.name} ${invoice.detail}`.toLowerCase().includes(value),
      )
      .slice(0, 6);
  }, [invoices, query]);
  const challans = records
    .filter((record) => record.kind === "Delivery challan")
    .filter((record) =>
      `${record.id} ${record.name} ${record.detail} ${record.challanDetails?.invoiceNumber ?? ""} ${record.challanDetails?.items.flatMap((item) => [item.orderMemoNumber, item.name]).join(" ") ?? ""}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    );
  const filteredChallans = challans.filter((record) => {
    const date =
      record.challanDetails?.date ||
      record.createdAt?.slice(0, 10) ||
      (record.updated === "Today" ? localDate() : "");
    return (
      (!from || (!!date && date >= from)) &&
      (!to || (!!date && date <= to)) &&
      (!from || !to || from <= to)
    );
  });
  const clearFilters = () => {
    setSearch("");
    setFinancialYear(String(currentFinancialYear));
    setFrom(`${currentFinancialYear}-04-01`);
    setTo(`${currentFinancialYear + 1}-03-31`);
  };

  useEffect(() => {
    if (!printRecord) return;
    const timer = window.setTimeout(() => window.print(), 100);
    const clearPrintRecord = () => setPrintRecord(null);
    window.addEventListener("afterprint", clearPrintRecord);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", clearPrintRecord);
    };
  }, [printRecord]);

  const setValue = (key: Exclude<keyof Draft, "items">, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const selectInvoice = (invoice: DemoRecord) => {
    setSelectedInvoice(invoice);
    setQuery(invoice.id);
    setValue("invoiceNumber", invoice.id);
    setValue("billingAddress", invoiceField(invoice, "Billing address"));
    setValue("shippingAddress", invoiceField(invoice, "Shipping address"));
    const rows = invoiceItems(invoice);
    const orderNumber = invoiceField(invoice, "Buyer’s order number", "Buyer’s order no.");
    const orderDate = invoiceField(invoice, "Buyer’s order date");
    setDraft((current) => ({
      ...current,
      invoiceNumber: invoice.id,
      billingAddress: invoiceField(invoice, "Billing address"),
      shippingAddress: invoiceField(invoice, "Shipping address"),
      items: rows.length
        ? rows
        : [{ ...blankItem(), orderMemoNumber: orderNumber, date: orderDate }],
    }));
    setError("");
    setMessage("");
  };

  const updateItem = (index: number, key: keyof DeliveryChallanItem, value: string) =>
    setDraft((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item,
      ),
    }));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!selectedInvoice || selectedInvoice.id !== draft.invoiceNumber) {
      setError("Select a tax invoice before saving the challan.");
      return;
    }
    const populatedItems = draft.items.filter((item) => item.name.trim() || item.quantity.trim());
    if (
      !populatedItems.length ||
      populatedItems.some((item) => !item.name.trim() || Number(item.quantity) <= 0)
    ) {
      setError("Add at least one dispatch item with a name and quantity greater than zero.");
      return;
    }
    const challanNumber = String(
      new FormData(event.currentTarget).get("challanNumber") ?? "",
    ).trim();
    if (!challanNumber) {
      setError("Enter a challan number before saving.");
      return;
    }
    const date = String(new FormData(event.currentTarget).get("date") ?? "");
    const details = { ...draft, date, invoiceNumber: selectedInvoice.id, items: populatedItems };
    const record: DemoRecord = {
      id: challanNumber,
      name: selectedInvoice.name,
      detail: `Delivery challan linked to ${selectedInvoice.id}`,
      status: "Created",
      owner,
      amount: 0,
      updated: "Just now",
      kind: "Delivery challan",
      createdAt: new Date().toISOString(),
      challanDetails: details,
    };
    if (onSave(record)) {
      setMessage("Challan saved. Choose “Save as PDF” in the print dialog.");
      setPrintRecord(record);
    }
  };

  return (
    <div className="challan-page">
      <div className="challan-page-heading">
        <div>
          <p className="eyebrow">OPERATIONS</p>
          <h1>Create delivery challan</h1>
          <p className="page-description">
            Link a tax invoice, review dispatch details, and save the challan.
          </p>
        </div>
      </div>

      <form id="challan-create" className="challan-form" onSubmit={submit}>
        <section className="panel challan-section">
          <div className="challan-section-heading">
            <h2>Challan details</h2>
          </div>
          <div className="challan-grid challan-grid-three">
            <div className="field challan-invoice-field">
              <label htmlFor="challan-invoice-search">
                Link tax invoice <span aria-hidden="true">*</span>
              </label>
              <input
                id="challan-invoice-search"
                autoComplete="off"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSelectedInvoice(null);
                  setValue("invoiceNumber", "");
                }}
                placeholder="Search invoice number or customer"
                aria-describedby="challan-invoice-help"
                required
              />
              {query && !selectedInvoice && (
                <div className="challan-invoice-results" role="listbox" aria-label="Tax invoices">
                  {filteredInvoices.length ? (
                    filteredInvoices.map((invoice) => (
                      <button type="button" key={invoice.id} onClick={() => selectInvoice(invoice)}>
                        <strong>{invoice.id}</strong>
                        <span>{invoice.name}</span>
                      </button>
                    ))
                  ) : (
                    <p>No matching tax invoices.</p>
                  )}
                </div>
              )}
              <small id="challan-invoice-help">
                Invoice items and customer addresses are filled from the selected invoice.
              </small>
            </div>
            <label className="field">
              <span>
                Challan number <span aria-hidden="true">*</span>
              </span>
              <input
                name="challanNumber"
                defaultValue={`DC-${String(Date.now()).slice(-6)}`}
                required
                maxLength={40}
              />
            </label>
            <label className="field">
              <span>
                Date <span aria-hidden="true">*</span>
              </span>
              <input name="date" type="date" defaultValue={draft.date} required />
            </label>
          </div>
        </section>

        <section className="panel challan-section">
          <div className="challan-section-heading">
            <h2>Invoice and customer details</h2>
          </div>
          <div className="challan-grid challan-grid-three">
            <div className="field">
              <span>Invoice number</span>
              <output>{selectedInvoice?.id ?? "—"}</output>
            </div>
            <div className="field">
              <span>Billing address</span>
              <output>{draft.billingAddress || "—"}</output>
            </div>
            <div className="field">
              <span>Shipping address</span>
              <output>{draft.shippingAddress || "—"}</output>
            </div>
          </div>
          {selectedInvoice && (
            <p className="challan-selected-customer">
              Customer: <strong>{selectedInvoice.name}</strong>
            </p>
          )}
        </section>

        <section className="panel challan-section">
          <div className="challan-section-heading">
            <h2>Dispatch from</h2>
          </div>
          <div className="challan-grid challan-grid-three">
            <label className="field">
              <span>Company name</span>
              <input
                value={draft.senderName}
                onChange={(event) => setValue("senderName", event.target.value)}
                maxLength={160}
              />
            </label>
            <label className="field">
              <span>Business type</span>
              <input
                value={draft.senderBusinessType}
                onChange={(event) => setValue("senderBusinessType", event.target.value)}
                maxLength={120}
              />
            </label>
            <label className="field">
              <span>Phone</span>
              <input
                type="tel"
                value={draft.senderMobile}
                onChange={(event) => setValue("senderMobile", event.target.value)}
                maxLength={40}
              />
            </label>
            <label className="field challan-span-three">
              <span>Company address</span>
              <input
                value={draft.senderAddress}
                onChange={(event) => setValue("senderAddress", event.target.value)}
                maxLength={300}
              />
            </label>
          </div>
        </section>

        <section className="panel challan-section">
          <div className="challan-section-heading">
            <h2>Dispatch items</h2>
            <span>All fields can be edited</span>
          </div>
          <p className="challan-intro">Review the goods and shipment references before saving.</p>
          <div className="challan-table-wrap">
            <table className="challan-table">
              <thead>
                <tr>
                  <th>Order / memo no.</th>
                  <th>Date</th>
                  <th>Quantity</th>
                  <th>Item name</th>
                  <th>Device no.</th>
                  <th>Manufacturing date</th>
                  <th>Warranty period</th>
                  <th>HSN code</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {draft.items.map((item, index) => (
                  <tr key={index}>
                    <td>
                      <input
                        aria-label={`Item ${index + 1} order or memo number`}
                        value={item.orderMemoNumber}
                        onChange={(event) =>
                          updateItem(index, "orderMemoNumber", event.target.value)
                        }
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Item ${index + 1} date`}
                        type="date"
                        value={item.date}
                        onChange={(event) => updateItem(index, "date", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Item ${index + 1} quantity`}
                        type="number"
                        min="0"
                        step="any"
                        value={item.quantity}
                        onChange={(event) => updateItem(index, "quantity", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Item ${index + 1} name`}
                        value={item.name}
                        onChange={(event) => updateItem(index, "name", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Item ${index + 1} device number`}
                        value={item.deviceNumber}
                        onChange={(event) => updateItem(index, "deviceNumber", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Item ${index + 1} manufacturing date`}
                        type="date"
                        value={item.manufacturingDate}
                        onChange={(event) =>
                          updateItem(index, "manufacturingDate", event.target.value)
                        }
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Item ${index + 1} warranty period`}
                        value={item.warrantyPeriod}
                        onChange={(event) =>
                          updateItem(index, "warrantyPeriod", event.target.value)
                        }
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Item ${index + 1} HSN code`}
                        value={item.hsnCode}
                        onChange={(event) => updateItem(index, "hsnCode", event.target.value)}
                      />
                    </td>
                    <td>
                      <button
                        className="challan-remove-item"
                        type="button"
                        aria-label={`Remove item ${index + 1}`}
                        disabled={draft.items.length === 1}
                        onClick={() =>
                          setDraft((current) => ({
                            ...current,
                            items: current.items.filter((_, itemIndex) => itemIndex !== index),
                          }))
                        }
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button
            type="button"
            className="challan-add-item"
            onClick={() =>
              setDraft((current) => ({ ...current, items: [...current.items, blankItem()] }))
            }
          >
            + Add item
          </Button>
        </section>

        <section className="panel challan-section">
          <div className="challan-section-heading">
            <h2>Authorized signatory</h2>
          </div>
          <div className="challan-grid challan-grid-three">
            <label className="field">
              <span>Name</span>
              <input
                value={draft.signatoryName}
                onChange={(event) => setValue("signatoryName", event.target.value)}
                maxLength={120}
              />
            </label>
            <label className="field">
              <span>Title</span>
              <input
                value={draft.signatoryTitle}
                onChange={(event) => setValue("signatoryTitle", event.target.value)}
                maxLength={120}
              />
            </label>
            <label className="field">
              <span>PDF signature stamp</span>
              <select
                value={draft.signatureStamp}
                onChange={(event) => setValue("signatureStamp", event.target.value)}
              >
                <option value="">No stamp</option>
                {stamps.map((stamp) => (
                  <option key={stamp.id} value={stamp.id}>
                    {stamp.label}
                    {stamp.isDefault ? " (default)" : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {draft.signatureStamp && stamps.find((stamp) => stamp.id === draft.signatureStamp) && (
            <div className="challan-signature-preview">
              <span>Signature preview</span>
              <img
                src={stamps.find((stamp) => stamp.id === draft.signatureStamp)!.preview}
                alt="Selected signature stamp"
              />
            </div>
          )}
          {!stamps.length && (
            <p className="settings-note">Upload signature stamps in Admin → Signatures.</p>
          )}
        </section>

        {error && (
          <p className="challan-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="challan-success" role="status">
            {message}
          </p>
        )}
        <div className="challan-actions">
          <Button type="submit" className="primary-button">
            Save &amp; Download PDF
          </Button>
        </div>
      </form>

      <section className="panel challan-section challan-list-section">
        <div className="challan-section-heading">
          <h2>
            All challans <span>({filteredChallans.length})</span>
          </h2>
          <div className="challan-list-actions">
            <Button type="button" onClick={clearFilters}>
              Clear filters
            </Button>
            <Button
              type="button"
              className="primary-button"
              onClick={() =>
                document.getElementById("challan-create")?.scrollIntoView({ behavior: "smooth" })
              }
            >
              + Create Challan
            </Button>
          </div>
        </div>
        <div className="challan-list-filters">
          <label className="field">
            <span>Search</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Challan no., invoice, customer, order..."
            />
          </label>
          <label className="field">
            <span>Financial year</span>
            <select
              value={financialYear}
              onChange={(event) => {
                const value = event.target.value;
                setFinancialYear(value);
                setFrom(value ? `${value}-04-01` : "");
                setTo(value ? `${Number(value) + 1}-03-31` : "");
              }}
            >
              <option value="">Custom range</option>
              {Array.from({ length: 8 }, (_, index) => currentFinancialYear - index).map(
                (year) => (
                  <option key={year} value={year}>
                    {year}-{year + 1}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="field">
            <span>Date from</span>
            <input
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setFinancialYear("");
              }}
            />
          </label>
          <label className="field">
            <span>Date to</span>
            <input
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setFinancialYear("");
              }}
            />
          </label>
        </div>
        {from && to && from > to && (
          <p role="alert" className="challan-error">
            The start date must be before the end date.
          </p>
        )}
        <div className="challan-table-wrap">
          <table className="challan-list-table">
            <thead>
              <tr>
                <th>Challan number</th>
                <th>Date</th>
                <th>Tax invoice</th>
                <th>Customer</th>
                <th>Dispatch items</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredChallans.map((record) => (
                <tr key={`${record.id}-${record.createdAt}`}>
                  <td>
                    <strong>{record.id}</strong>
                  </td>
                  <td>
                    {displayDate(
                      record.challanDetails?.date ??
                        record.createdAt?.slice(0, 10) ??
                        record.updated,
                    )}
                  </td>
                  <td>
                    {record.challanDetails?.invoiceNumber ?? record.detail.split(" · ")[1] ?? "—"}
                  </td>
                  <td>{record.name}</td>
                  <td>
                    {record.challanDetails?.items
                      .map((item) => item.name)
                      .filter(Boolean)
                      .join(", ") ||
                      record.detail.split(" · ").at(-1) ||
                      "—"}
                  </td>
                  <td>
                    <span className="challan-status">{record.status}</span>
                  </td>
                </tr>
              ))}
              {!filteredChallans.length && (
                <tr>
                  <td className="challan-empty" colSpan={6}>
                    {search || from || to
                      ? "No challans match these filters."
                      : "No challans created yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      {printRecord?.challanDetails &&
        createPortal(
          <article className="challan-printout">
            <header>
              <strong>{printRecord.challanDetails.senderName}</strong>
              <div>{printRecord.challanDetails.senderBusinessType}</div>
              <div>{printRecord.challanDetails.senderAddress}</div>
              <div>{printRecord.challanDetails.senderMobile}</div>
            </header>
            <h1>Delivery challan</h1>
            <dl>
              <div>
                <dt>Challan number</dt>
                <dd>{printRecord.id}</dd>
              </div>
              <div>
                <dt>Date</dt>
                <dd>{displayDate(printRecord.challanDetails.date)}</dd>
              </div>
              <div>
                <dt>Tax invoice</dt>
                <dd>{printRecord.challanDetails.invoiceNumber}</dd>
              </div>
              <div>
                <dt>Customer</dt>
                <dd>{printRecord.name}</dd>
              </div>
              <div>
                <dt>Billing address</dt>
                <dd>{printRecord.challanDetails.billingAddress || "—"}</dd>
              </div>
              <div>
                <dt>Shipping address</dt>
                <dd>{printRecord.challanDetails.shippingAddress || "—"}</dd>
              </div>
            </dl>
            <table>
              <thead>
                <tr>
                  <th>Order / memo no.</th>
                  <th>Date</th>
                  <th>Quantity</th>
                  <th>Item name</th>
                  <th>Device no.</th>
                  <th>Manufacturing date</th>
                  <th>Warranty period</th>
                  <th>HSN code</th>
                </tr>
              </thead>
              <tbody>
                {printRecord.challanDetails.items.map((item, index) => (
                  <tr key={`${item.name}-${index}`}>
                    <td>{item.orderMemoNumber || "—"}</td>
                    <td>{displayDate(item.date)}</td>
                    <td>{item.quantity}</td>
                    <td>{item.name}</td>
                    <td>{item.deviceNumber || "—"}</td>
                    <td>{displayDate(item.manufacturingDate)}</td>
                    <td>{item.warrantyPeriod || "—"}</td>
                    <td>{item.hsnCode || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <footer>
              <div>
                <strong>{printRecord.challanDetails.signatoryName}</strong>
                <span>{printRecord.challanDetails.signatoryTitle || "Authorized signatory"}</span>
              </div>
              {printRecord.challanDetails.signatureStamp &&
                stamps.find((stamp) => stamp.id === printRecord.challanDetails?.signatureStamp) && (
                  <img
                    src={
                      stamps.find(
                        (stamp) => stamp.id === printRecord.challanDetails?.signatureStamp,
                      )!.preview
                    }
                    alt="Signature stamp"
                  />
                )}
            </footer>
          </article>,
          document.body,
        )}
    </div>
  );
}
