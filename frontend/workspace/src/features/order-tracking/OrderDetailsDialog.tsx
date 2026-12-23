"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@crms/ui";
import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";
import {
  fetchOrder,
  generateOrderInvoice,
  markOrderInvoiceSent,
  updateOrder,
  updateOrderStage,
  type ApiOrderDetail,
  type OrderStage,
} from "./order-tracking-api";
import {
  displayDate,
  displayDateTime,
  expectedCompletion,
  formatHours,
  isStageAvailable,
  isStageDelayed,
} from "./order-tracking-model";
import { OrderModal } from "./OrderModal";
import { StageDialog } from "./StageDialog";

type Load = { phase: "loading" | "ready" | "error"; order: ApiOrderDetail | null; message: string };

const failureMessage = (failure: unknown, fallback: string) =>
  failure instanceof Error && failure.message ? failure.message : fallback;
const slug = (value: string) => value.toLowerCase().replaceAll(" ", "-");

/** One order read live from the database: its stages, linked billing and dispatch documents, and history. */
export function OrderDetailsDialog({
  code,
  canWrite,
  reloadKey,
  onClose,
  onChanged,
  onNotify,
}: {
  code: string;
  canWrite: boolean;
  reloadKey: number;
  onClose: () => void;
  onChanged: () => void;
  onNotify: (message: string) => void;
}) {
  const [load, setLoad] = useState<Load>({ phase: "loading", order: null, message: "" });
  const [retry, setRetry] = useState(0);
  const [editingStage, setEditingStage] = useState<OrderStage | null>(null);
  const [busyStage, setBusyStage] = useState("");
  const [actionError, setActionError] = useState("");
  const [fields, setFields] = useState({ assignedTo: "", courierName: "", trackingNumber: "", remarks: "" });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoad((current) => ({ ...current, phase: "loading", message: "" }));
    fetchOrder(code, controller.signal)
      .then((order) => {
        if (controller.signal.aborted) return;
        setLoad({ phase: "ready", order, message: "" });
        setFields({
          assignedTo: order.assignedTo,
          courierName: order.courierName,
          trackingNumber: order.trackingNumber,
          remarks: order.remarks,
        });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setLoad((current) => ({ phase: "error", order: current.order, message: failureMessage(failure, "The order could not be loaded.") }));
      });
    return () => controller.abort();
  }, [code, retry, reloadKey]);

  const order = load.order;

  const adopt = (next: ApiOrderDetail) => {
    setLoad({ phase: "ready", order: next, message: "" });
    setFields({ assignedTo: next.assignedTo, courierName: next.courierName, trackingNumber: next.trackingNumber, remarks: next.remarks });
    onChanged();
  };

  const saveOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      adopt(
        await updateOrder(order.code, {
          assignedTo: fields.assignedTo.trim(),
          courierName: fields.courierName.trim(),
          trackingNumber: fields.trackingNumber.trim(),
          remarks: fields.remarks.trim(),
        }),
      );
      onNotify(`Order ${order.code} updated`);
    } catch (failure) {
      setSaveError(failureMessage(failure, "The order could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  const startOrSkip = async (stage: OrderStage, status: "In Progress" | "Skipped") => {
    if (!order || busyStage) return;
    setBusyStage(stage.key);
    setActionError("");
    try {
      adopt(
        await updateOrderStage(order.code, stage.key, status === "Skipped" ? { status } : { status, startedAt: new Date().toISOString() }),
      );
      onNotify(status === "Skipped" ? `${stage.name} skipped` : `${stage.name} started`);
    } catch (failure) {
      setActionError(failureMessage(failure, "The stage could not be updated."));
    } finally {
      setBusyStage("");
    }
  };

  const dirty =
    order !== null &&
    (fields.assignedTo !== order.assignedTo ||
      fields.courierName !== order.courierName ||
      fields.trackingNumber !== order.trackingNumber ||
      fields.remarks !== order.remarks);
  const expected = order ? expectedCompletion(order) : "";

  return (
    <>
      <OrderModal
        title={order ? `${order.code} · ${order.customerName}` : `Order ${code}`}
        description={
          order
            ? `Quotation ${order.quotationCode || "—"} · ${order.taxInvoice ? `Tax invoice ${order.taxInvoice.code}` : "Invoice not generated"} · Lead ${order.lead.code}`
            : "Loading the order from the database…"
        }
        onClose={onClose}
        escapable={!editingStage}
        wide
      >
        {load.phase === "error" && (
          <div className="leads-data-banner" role="alert">
            <span>{load.message}</span>
            <button type="button" onClick={() => setRetry((value) => value + 1)}>
              Try again
            </button>
          </div>
        )}
        {load.phase === "loading" && !order && <p className="order-tracking-help">Loading…</p>}
        {order && (
          <div className="order-tracking-detail">
            <div className="order-tracking-detail-summary">
              <div>
                <span>Status</span>
                <strong className={`order-tracking-status status-${slug(order.status)}`}>{order.status}</strong>
              </div>
              <div>
                <span>Progress</span>
                <strong>{order.progress}%</strong>
              </div>
              <div>
                <span>Current stage</span>
                <strong>{order.currentStage?.name ?? (order.status === "Completed" ? "All stages done" : "—")}</strong>
              </div>
              <div>
                <span>{order.status === "Completed" ? "Completed" : "Expected completion"}</span>
                <strong>{order.status === "Completed" ? displayDateTime(order.completedAt) : displayDateTime(expected)}</strong>
              </div>
              <div>
                <span>Invoice value</span>
                <strong>{formatInvoiceMoney(order.invoiceValue, order.currency)}</strong>
              </div>
              <div>
                <span>Workflow</span>
                <strong>Version {order.workflowVersion}</strong>
              </div>
              {order.delayed && (
                <div>
                  <span>SLA</span>
                  <strong className="order-tracking-delay">Delayed</strong>
                </div>
              )}
            </div>

            <section className="order-tracking-detail-section">
              <h3>Customer and goods</h3>
              <dl className="order-tracking-detail-list">
                <div>
                  <dt>Order date</dt>
                  <dd>{displayDate(order.orderDate)}</dd>
                </div>
                <div>
                  <dt>Invoice date</dt>
                  <dd>{displayDate(order.invoiceDate)}</dd>
                </div>
                <div>
                  <dt>Contact</dt>
                  <dd>{[order.contactPerson, order.contactMobile, order.email].filter(Boolean).join(" · ") || "—"}</dd>
                </div>
                <div>
                  <dt>Products</dt>
                  <dd>{order.productDetails || "—"}</dd>
                </div>
                <div>
                  <dt>Quantity</dt>
                  <dd>{order.quantity || "—"}</dd>
                </div>
                <div>
                  <dt>Shipping address</dt>
                  <dd>{order.shippingAddress || order.billingAddress || "—"}</dd>
                </div>
              </dl>
            </section>

            <section className="order-tracking-detail-section">
              <h3>Stages</h3>
              {actionError && (
                <p className="order-tracking-error" role="alert">
                  {actionError}
                </p>
              )}
              <div className="invoice-table-wrap">
                <table className="invoice-table order-tracking-detail-table">
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Stage</th>
                      <th scope="col">Status</th>
                      <th scope="col">Started</th>
                      <th scope="col">Completed</th>
                      <th scope="col">Expected</th>
                      <th scope="col">Actual</th>
                      <th scope="col">Assigned to</th>
                      {canWrite && <th scope="col">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {order.stages.map((stage) => {
                      const available = isStageAvailable(order, stage);
                      const delayed = isStageDelayed(stage);
                      const canSkip = stage.status === "Pending" && !stage.required;
                      return (
                        <tr key={stage.key}>
                          <td>{stage.sequence}</td>
                          <td>
                            <strong>{stage.name}</strong>
                            {stage.required ? "" : " (optional)"}
                            {stage.notes && (
                              <div className="order-tracking-stage-notes">
                                <small>{stage.notes}</small>
                              </div>
                            )}
                            {Object.entries(stage.details).map(([key, value]) => (
                              <div key={key}>
                                <small>
                                  {key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}: {value}
                                </small>
                              </div>
                            ))}
                          </td>
                          <td>
                            <span className={`order-tracking-stage-status${delayed ? " is-delayed" : ""}`}>
                              {stage.status}
                              {delayed && <small>Delayed {formatHours(stage.delayHours)}</small>}
                            </span>
                          </td>
                          <td>{displayDateTime(stage.startedAt)}</td>
                          <td>{displayDateTime(stage.completedAt)}</td>
                          <td>{formatHours(stage.expectedHours)}</td>
                          <td>{formatHours(stage.actualHours)}</td>
                          <td>{stage.assignedTo || "—"}</td>
                          {canWrite && (
                            <td>
                              <div className="order-tracking-stage-actions">
                                {stage.status === "Pending" && available && (
                                  <Button disabled={Boolean(busyStage)} onClick={() => void startOrSkip(stage, "In Progress")}>
                                    {busyStage === stage.key ? "Starting…" : "Start"}
                                  </Button>
                                )}
                                {canSkip && available && (
                                  <Button disabled={Boolean(busyStage)} onClick={() => void startOrSkip(stage, "Skipped")}>
                                    Skip
                                  </Button>
                                )}
                                <Button onClick={() => setEditingStage(stage)}>{stage.status === "Skipped" ? "Reinstate" : "Edit"}</Button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="order-tracking-detail-section">
              <h3>Delivery and notes</h3>
              <form className="order-tracking-form" onSubmit={saveOrder}>
                <div className="order-tracking-form-grid">
                  <label className="field">
                    <span>Assigned to</span>
                    <input
                      value={fields.assignedTo}
                      maxLength={120}
                      disabled={!canWrite}
                      onChange={(event) => setFields({ ...fields, assignedTo: event.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>Delivery provider</span>
                    <input
                      value={fields.courierName}
                      maxLength={160}
                      disabled={!canWrite}
                      onChange={(event) => setFields({ ...fields, courierName: event.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>Tracking reference</span>
                    <input
                      value={fields.trackingNumber}
                      maxLength={120}
                      disabled={!canWrite}
                      onChange={(event) => setFields({ ...fields, trackingNumber: event.target.value })}
                    />
                  </label>
                  <label className="field order-tracking-form-full">
                    <span>Remarks</span>
                    <textarea
                      rows={2}
                      value={fields.remarks}
                      maxLength={2000}
                      disabled={!canWrite}
                      onChange={(event) => setFields({ ...fields, remarks: event.target.value })}
                    />
                  </label>
                </div>
                {saveError && (
                  <p className="order-tracking-error" role="alert">
                    {saveError}
                  </p>
                )}
                {canWrite && (
                  <div className="modal-footer">
                    <Button type="submit" className="primary-button" disabled={!dirty || saving}>
                      {saving ? "Saving…" : "Save changes"}
                    </Button>
                  </div>
                )}
              </form>
            </section>

            <section className="order-tracking-detail-section order-tracking-documents">
              <h3>Linked records</h3>
              <ul>
                <li>
                  {order.taxInvoice ? (
                    <>
                      <Link href="/sales-documents/tax-invoices">{order.taxInvoice.code}</Link> · {order.taxInvoice.status} ·{" "}
                      {formatInvoiceMoney(order.taxInvoice.total, order.taxInvoice.currency)}
                      {order.invoiceSendStatus ? ` · ${order.invoiceSendStatus}` : ""}
                    </>
                  ) : (
                    "Tax invoice is generated after the order is dispatched or received."
                  )}
                </li>
                {!order.taxInvoice && canWrite && (order.dispatched || order.received) && (
                  <li>
                    <Button
                      type="button"
                      onClick={() => {
                        void generateOrderInvoice(order.code)
                          .then((next) => {
                            adopt(next);
                            onChanged();
                            onNotify(`Tax invoice ${next.taxInvoice?.code ?? ""} generated for ${next.code}`);
                          })
                          .catch((failure: unknown) => setActionError(failureMessage(failure, "The tax invoice could not be generated.")));
                      }}
                    >
                      Generate invoice
                    </Button>
                  </li>
                )}
                {order.taxInvoice && canWrite && order.invoiceSendStatus !== "Marked sent" && (
                  <li>
                    {order.email && (
                      <a
                        href={`mailto:${encodeURIComponent(order.email)}?subject=${encodeURIComponent(`Tax invoice ${order.taxInvoice.code}`)}`}
                      >
                        Send to {order.email}
                      </a>
                    )}{" "}
                    <Button
                      type="button"
                      onClick={() => {
                        void markOrderInvoiceSent(order.code)
                          .then((next) => {
                            adopt(next);
                            onNotify(`Invoice ${next.taxInvoice?.code ?? ""} marked sent`);
                          })
                          .catch((failure: unknown) => setActionError(failureMessage(failure, "The invoice could not be marked sent.")));
                      }}
                    >
                      Mark invoice sent
                    </Button>
                  </li>
                )}
                <li>
                  <Link href="/finance/payments">Payment</Link>: {order.links.payment.status} · paid{" "}
                  {formatInvoiceMoney(order.links.payment.paid, order.currency)} · outstanding{" "}
                  {formatInvoiceMoney(order.links.payment.outstanding, order.currency)}
                  {order.links.payment.overdue ? " · overdue" : ""}
                </li>
                {order.links.challans.map((challan) => (
                  <li key={challan.code}>
                    <Link href="/operations/delivery-challans">{challan.code}</Link> · {challan.status} · {displayDate(challan.date)}
                    {challan.goods ? ` · ${challan.goods}` : ""}
                    {challan.dispatchedThrough ? ` · via ${challan.dispatchedThrough}` : ""}
                    {challan.trackingNumber ? ` · ${challan.trackingNumber}` : ""}
                  </li>
                ))}
                {order.links.eWaybills.map((bill) => (
                  <li key={bill.code}>
                    <Link href="/operations/e-waybill">{bill.code}</Link> · {bill.status}
                    {bill.ewbNumber ? ` · EWB ${bill.ewbNumber}` : ""}
                    {bill.validUntil ? ` · valid until ${displayDateTime(bill.validUntil)}` : ""}
                    {bill.transporterName ? ` · ${bill.transporterName}` : ""}
                    {bill.vehicleNumber ? ` · ${bill.vehicleNumber}` : ""}
                  </li>
                ))}
                {order.links.eInvoices.map((invoice) => (
                  <li key={invoice.code}>
                    <Link href="/operations/e-invoice">{invoice.code}</Link> · {invoice.status}
                    {invoice.ackNumber ? ` · Ack ${invoice.ackNumber}` : ""}
                  </li>
                ))}
                {!order.links.challans.length && !order.links.eWaybills.length && !order.links.eInvoices.length && (
                  <li>No delivery challan, e-way bill or e-invoice is linked to this tax invoice yet.</li>
                )}
              </ul>
              {order.links.dispatch.length > 0 && (
                <div className="invoice-table-wrap">
                  <table className="invoice-table order-tracking-detail-table">
                    <thead>
                      <tr>
                        <th scope="col">Item</th>
                        <th scope="col">Invoiced</th>
                        <th scope="col">Dispatched</th>
                        <th scope="col">Remaining</th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.links.dispatch.map((line) => (
                        <tr key={line.line}>
                          <td>{line.name}</td>
                          <td>
                            {line.quantityText} {line.unit}
                          </td>
                          <td>{line.dispatched}</td>
                          <td>{line.remaining ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="order-tracking-detail-section order-tracking-history">
              <h3>History</h3>
              {order.activities.length === 0 ? (
                <p className="order-tracking-help">No activity yet.</p>
              ) : (
                <ol>
                  {order.activities.map((activity) => (
                    <li key={activity.id}>
                      <strong>{activity.action}</strong>
                      {activity.stageName ? ` · ${activity.stageName}` : ""}
                      {activity.previousValue || activity.newValue ? ` · ${activity.previousValue || "—"} → ${activity.newValue || "—"}` : ""}
                      <br />
                      <small>
                        {activity.actor || "System"} · {displayDateTime(activity.at)}
                      </small>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        )}
      </OrderModal>
      {order && editingStage && (
        <StageDialog
          order={order}
          stage={editingStage}
          onClose={() => setEditingStage(null)}
          onSaved={(next) => {
            setEditingStage(null);
            adopt(next);
            onNotify(`${editingStage.name} saved`);
          }}
        />
      )}
    </>
  );
}
