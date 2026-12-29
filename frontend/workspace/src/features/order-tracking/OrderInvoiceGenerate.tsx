"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { compactPngPreview, stampFromDetails, type SignatureStampRef } from "../admin/signature-stamp";
import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";
import { DocumentPrintout } from "../workspace/DocumentPrintout";
import type { DemoRecord } from "../workspace/mock-data";
import {
  fetchEligibleInvoiceOrders,
  generateOrderInvoice,
  markOrderInvoiceSent,
  type ApiOrderDetail,
  type EligibleInvoiceOrder,
} from "./order-tracking-api";
import { displayDate } from "./order-tracking-model";

const failureMessage = (failure: unknown, fallback: string) =>
  failure instanceof Error && failure.message ? failure.message : fallback;

const listHref = "/sales-documents/tax-invoices";

function orderStatusLabel(order: EligibleInvoiceOrder) {
  if (order.received) return "Received";
  if (order.dispatched) return "Dispatched";
  return "Ready";
}

/** Issue a tax invoice from a dispatched or received order. Amounts and customer details come from the order. */
export function OrderInvoiceGenerate({
  stamps,
  quotations,
  onCancel,
  onGenerated,
}: {
  stamps: SignatureStampRef[];
  quotations: DemoRecord[];
  onCancel: () => void;
  onGenerated: (order: ApiOrderDetail) => void;
}) {
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<EligibleInvoiceOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [generated, setGenerated] = useState<ApiOrderDetail | null>(null);
  const [retry, setRetry] = useState(0);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setPhase("loading");
      const params = new URLSearchParams({ limit: "20" });
      if (search.trim()) params.set("search", search.trim().slice(0, 100));
      fetchEligibleInvoiceOrders(params.toString(), controller.signal)
        .then((page) => {
          if (controller.signal.aborted) return;
          setItems(page.items);
          setTotal(page.total);
          setSelected((current) =>
            current && page.items.some((item) => item.code === current) ? current : null,
          );
          setPhase("ready");
          setMessage("");
        })
        .catch((failure: unknown) => {
          if (controller.signal.aborted) return;
          setPhase("error");
          setMessage(failureMessage(failure, "Orders ready for invoicing could not be loaded."));
        });
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [search, retry]);

  const chosen = items.find((item) => item.code === selected) ?? null;
  const chosenQuotation = chosen ? quotations.find((item) => item.id === chosen.quotationCode) : undefined;
  const chosenStamp = stampFromDetails(chosenQuotation?.invoiceDetails, stamps);

  useEffect(() => {
    if (!printing) return;
    const timer = window.setTimeout(() => window.print(), 100);
    const clear = () => setPrinting(false);
    window.addEventListener("afterprint", clear);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", clear);
    };
  }, [printing]);

  const generate = async () => {
    if (!selected || saving) return;
    setSaving(true);
    setMessage("");
    try {
      const order = await generateOrderInvoice(selected);
      setGenerated(order);
      onGenerated(order);
    } catch (failure) {
      setMessage(failureMessage(failure, "The tax invoice could not be generated."));
    } finally {
      setSaving(false);
    }
  };

  const markSent = async () => {
    if (!generated || saving) return;
    setSaving(true);
    try {
      const order = await markOrderInvoiceSent(generated.code);
      setGenerated(order);
    } catch (failure) {
      setMessage(failureMessage(failure, "The invoice could not be marked sent."));
    } finally {
      setSaving(false);
    }
  };

  if (generated?.taxInvoice) {
    const mailto = generated.email
      ? `mailto:${encodeURIComponent(generated.email)}?subject=${encodeURIComponent(`Tax invoice ${generated.taxInvoice.code}`)}&body=${encodeURIComponent(`Please find tax invoice ${generated.taxInvoice.code} for order ${generated.code}.`)}`
      : "";
    return (
      <div className="einv-page">
        <header className="einv-heading">
          <div>
            <p className="eyebrow">SALES DOCUMENTS</p>
            <h1>Tax invoice {generated.taxInvoice.code}</h1>
            <p>
              Generated from order {generated.code} for {generated.customerName}. The platform does not send email. Open
              the customer mail app, then mark the invoice sent.
            </p>
          </div>
          <Link className="leads-action-secondary" href={listHref}>
            All invoices
          </Link>
        </header>
        <section className="panel einv-step">
          <div className="einv-selected" role="status">
            <div>
              <span>Invoice</span>
              <strong>{generated.taxInvoice.code}</strong>
              <small>Order {generated.code}</small>
            </div>
            <div>
              <span>Customer</span>
              <strong>{generated.customerName}</strong>
              <small>{generated.email || "No customer email on the order"}</small>
            </div>
            <div>
              <span>Send status</span>
              <strong>{generated.invoiceSendStatus === "Marked sent" ? "Marked sent" : "Not marked sent"}</strong>
              <small>Email is opened in the customer mail app when an address is available.</small>
            </div>
          </div>
          {message && (
            <p className="einv-inline-error" role="alert">
              {message}
            </p>
          )}
          <div className="einv-form-footer">
            {mailto && (
              <a className="leads-action-secondary" href={mailto}>
                Send to {generated.email}
              </a>
            )}
            <button
              type="button"
              className="leads-action-secondary"
              onClick={() => void markSent()}
              disabled={saving || generated.invoiceSendStatus === "Marked sent"}
            >
              {generated.invoiceSendStatus === "Marked sent" ? "Marked sent" : "Mark as sent"}
            </button>
            <button type="button" className="leads-action-secondary" onClick={() => setPrinting(true)}>
              Print with signature
            </button>
            <button type="button" className="leads-action-primary" onClick={onCancel}>
              Done
            </button>
          </div>
        </section>
        {printing && generated.taxInvoice && (
          <DocumentPrintout
            record={
              quotations.find((item) => item.id === generated.quotationCode) ?? {
                id: generated.taxInvoice.code,
                name: generated.customerName,
                detail: generated.code,
                kind: "Tax invoice",
                status: "Issued",
                owner: generated.customerName,
                amount: 0,
                updated: "Just now",
              }
            }
            stamps={stamps}
          />
        )}
      </div>
    );
  }

  return (
    <div className="einv-page">
      <header className="einv-heading">
        <div>
          <p className="eyebrow">SALES DOCUMENTS</p>
          <h1>Generate tax invoice</h1>
          <p>Choose a dispatched or received order. Customer, goods and amounts are read from that order and its quotation.</p>
        </div>
        <Link className="leads-action-secondary" href={listHref}>
          All invoices
        </Link>
      </header>

      <form
        className="einv-form"
        onSubmit={(event) => {
          event.preventDefault();
          void generate();
        }}
      >
        <section className="panel einv-step">
          <h2>
            <span>1</span> Choose an order
          </h2>
          <label className="field einv-step-search">
            <span>Search orders</span>
            <input
              type="search"
              value={search}
              maxLength={100}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Order ID, quotation, customer or lead"
            />
          </label>
          <p className="einv-step-hint" aria-live="polite">
            {phase === "loading"
              ? "Loading orders ready for an invoice…"
              : `${total} ${total === 1 ? "order is" : "orders are"} ready for an invoice${
                  total > items.length ? ` (showing ${items.length})` : ""
                }`}
          </p>
          {phase === "error" && (
            <div className="leads-data-banner" role="alert">
              <span>{message}</span>
              <button type="button" onClick={() => setRetry((value) => value + 1)}>
                Try again
              </button>
            </div>
          )}
          <div className="einv-picks" role="radiogroup" aria-label="Orders ready for invoicing">
            {items.map((order) => (
              <label className={`einv-pick${selected === order.code ? " is-selected" : ""}`} key={order.code}>
                <input
                  type="radio"
                  name="invoice-order"
                  checked={selected === order.code}
                  onChange={() => setSelected(order.code)}
                />
                <span className="einv-pick-main">
                  <strong>{order.code}</strong>
                  <span>{order.customerName}</span>
                  <small>
                    {order.quotationCode} · {order.leadCode} · {displayDate(order.orderDate)}
                  </small>
                </span>
                <span className="einv-pick-side">
                  <strong>{formatInvoiceMoney(order.total, order.currency)}</strong>
                  <span className={`einv-badge ${order.received ? "einv-badge--registered" : "einv-badge--partial"}`}>
                    {orderStatusLabel(order)}
                  </span>
                </span>
              </label>
            ))}
            {phase === "ready" && items.length === 0 && (
              <div className="einv-empty">
                <strong>{search.trim() ? "No matching order is ready for an invoice" : "No order is waiting for an invoice"}</strong>
                <p>
                  {search.trim()
                    ? "Check the order, quotation, customer or lead. Only dispatched or received orders without a tax invoice appear here."
                    : "Dispatch or receive an order first. Its customer, goods and amounts then fill the tax invoice."}
                </p>
                <Link className="leads-action-secondary" href="/operations/order-tracking">
                  Open order tracking
                </Link>
              </div>
            )}
          </div>
        </section>

        {chosen && (
          <section className="panel einv-step">
            <h2>
              <span>2</span> Review the invoice
            </h2>
            <p className="einv-step-hint">These values come from the selected order. They are not typed on this page.</p>
            <div className="einv-selected" role="status">
              <div>
                <span>Order</span>
                <strong>
                  {chosen.code} · {chosen.customerName}
                </strong>
                <small>
                  {orderStatusLabel(chosen)} · {displayDate(chosen.orderDate)}
                </small>
              </div>
              <div>
                <span>Quotation and lead</span>
                <strong>
                  {chosen.quotationCode} · {chosen.leadCode}
                </strong>
                <small>The tax invoice is issued against this lead.</small>
              </div>
              <div>
                <span>Invoice total</span>
                <strong>{formatInvoiceMoney(chosen.total, chosen.currency)}</strong>
                <small>Taken from the order total.</small>
              </div>
              <div>
                <span>Customer email</span>
                <strong>{chosen.email || "Not on the order"}</strong>
                <small>The platform does not send the invoice.</small>
              </div>
              <div>
                <span>Signature stamp</span>
                <strong>{chosenStamp?.label || "No signature stamp"}</strong>
                <small>
                  {chosenStamp
                    ? "This uploaded stamp will print on the tax invoice."
                    : "Upload a stamp in Admin → Signatures, or leave this invoice unsigned."}
                </small>
                {chosenStamp && (
                  <img
                    className="invoice-stamp-preview"
                    src={compactPngPreview(chosenStamp.preview)}
                    alt={`${chosenStamp.label} signature stamp`}
                  />
                )}
              </div>
            </div>
          </section>
        )}

        {message && phase !== "error" && (
          <p className="einv-inline-error" role="alert">
            {message}
          </p>
        )}

        <div className="einv-form-footer">
          <button type="button" className="leads-action-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="leads-action-primary" disabled={!selected || saving || phase === "loading"}>
            {saving ? "Generating…" : "Generate invoice"}
          </button>
        </div>
      </form>
    </div>
  );
}
