"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@crms/ui";
import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";
import {
  createOrder,
  fetchEligibleOrderQuotations,
  fetchOrderPrefill,
  type ApiOrderDetail,
  type EligibleOrderQuotation,
  type OrderPrefill,
} from "./order-tracking-api";
import {
  displayDate,
  draftFromPrefill,
  toCreateValues,
  validateCreateDraft,
  type CreateDraft,
} from "./order-tracking-model";
import { OrderModal } from "./OrderModal";

type Candidates = { phase: "loading" | "ready" | "error"; items: EligibleOrderQuotation[]; total: number; message: string };
type PrefillState =
  | { phase: "idle" }
  | { phase: "loading"; code: string }
  | { phase: "error"; code: string; message: string }
  | { phase: "ready"; prefill: OrderPrefill };

const failureMessage = (failure: unknown, fallback: string) =>
  failure instanceof Error && failure.message ? failure.message : fallback;

/**
 * Start tracking an order: choose an accepted quotation, review the details the server read from it, adjust the
 * stages for this order, then save. Everything shown comes from the database through the API.
 */
export function OrderCreateDialog({
  defaultAssignee,
  presetInvoiceCode,
  presetQuotationCode,
  onClose,
  onCreated,
}: {
  defaultAssignee: string;
  presetInvoiceCode?: string;
  presetQuotationCode?: string;
  onClose: () => void;
  onCreated: (order: ApiOrderDetail) => void;
}) {
  const presetCode = presetQuotationCode ?? presetInvoiceCode ?? "";
  const [search, setSearch] = useState(presetCode);
  const [applied, setApplied] = useState(presetCode);
  const [retry, setRetry] = useState(0);
  const [candidates, setCandidates] = useState<Candidates>({ phase: "loading", items: [], total: 0, message: "" });
  const [selected, setSelected] = useState<string | null>(presetCode || null);
  const [state, setState] = useState<PrefillState>({ phase: "idle" });
  const [reloadPrefill, setReloadPrefill] = useState(0);
  const [draft, setDraft] = useState<CreateDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setApplied(search.trim().replace(/\s+/g, " ")), 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    setCandidates((current) => ({ ...current, phase: "loading", message: "" }));
    const params = new URLSearchParams({ limit: "8" });
    if (applied) params.set("search", applied.slice(0, 100));
    fetchEligibleOrderQuotations(params.toString(), controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setCandidates({ phase: "ready", items: result.items, total: result.total, message: "" });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setCandidates({ phase: "error", items: [], total: 0, message: failureMessage(failure, "Tax invoices could not be loaded.") });
      });
    return () => controller.abort();
  }, [applied, retry]);

  useEffect(() => {
    if (!selected) {
      setState({ phase: "idle" });
      setDraft(null);
      return;
    }
    const controller = new AbortController();
    setState({ phase: "loading", code: selected });
    setError("");
    fetchOrderPrefill(selected, controller.signal)
      .then((prefill) => {
        if (controller.signal.aborted) return;
        setDraft(draftFromPrefill(prefill, defaultAssignee));
        setState({ phase: "ready", prefill });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setState({ phase: "error", code: selected, message: failureMessage(failure, "The quotation details could not be loaded.") });
      });
    return () => controller.abort();
    // The default assignee only seeds the form; changing it must not refetch the invoice.
  }, [selected, reloadPrefill]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || state.phase !== "ready" || !draft || !selected) return;
    const problem = validateCreateDraft(draft, state.prefill);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError("");
    try {
      onCreated(await createOrder(toCreateValues(selected, draft)));
    } catch (failure) {
      setError(failureMessage(failure, "The order could not be saved."));
      // The invoice may have been tracked in another session; re-read it so the form shows the truth.
      setReloadPrefill((value) => value + 1);
    } finally {
      setSaving(false);
    }
  };

  const patch = (next: Partial<CreateDraft>) => setDraft((current) => (current ? { ...current, ...next } : current));
  const prefill = state.phase === "ready" ? state.prefill : null;

  return (
    <OrderModal
      title="Create order tracking"
      description="Every order starts from an accepted quotation. Its customer, goods and references are read from the database."
      onClose={onClose}
      wide
    >
      <form className="order-tracking-form" onSubmit={submit} noValidate>
        <section className="order-tracking-create-section">
          <h3>Quotation</h3>
          <label className="field order-tracking-form-full">
            <span>Search accepted quotations</span>
            <input
              type="search"
              value={search}
              maxLength={100}
              autoFocus
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Quotation number, customer, lead ID or email"
            />
          </label>
          <p className="order-tracking-help" aria-live="polite">
            {candidates.phase === "loading"
              ? "Searching accepted quotations…"
              : `${candidates.total} accepted ${candidates.total === 1 ? "quotation" : "quotations"} without an order${
                  candidates.total > candidates.items.length ? ` (showing ${candidates.items.length})` : ""
                }`}
          </p>
          {candidates.phase === "error" && (
            <div className="leads-data-banner" role="alert">
              <span>{candidates.message}</span>
              <button type="button" onClick={() => setRetry((value) => value + 1)}>
                Try again
              </button>
            </div>
          )}
          <div className="einv-picks order-tracking-picks" role="radiogroup" aria-label="Accepted quotations">
            {candidates.items.map((quotation) => (
              <label className={`einv-pick${selected === quotation.code ? " is-selected" : ""}`} key={quotation.code}>
                <input
                  type="radio"
                  name="order-quotation"
                  checked={selected === quotation.code}
                  onChange={() => setSelected(quotation.code)}
                />
                <span className="einv-pick-main">
                  <strong>{quotation.code}</strong>
                  <span>{quotation.customerName}</span>
                  <small>
                    {quotation.leadCode} · {displayDate(quotation.quotationDate)}
                  </small>
                </span>
                <span className="einv-pick-side">
                  <strong>{formatInvoiceMoney(quotation.total, quotation.currency)}</strong>
                </span>
              </label>
            ))}
            {candidates.phase === "ready" && candidates.items.length === 0 && (
              <p className="order-tracking-empty">
                {applied
                  ? "No accepted quotation without an order matches. Mark the quotation Accepted after the customer confirms."
                  : "Create and accept a quotation first. An order can be created only after the customer confirms the quotation."}
              </p>
            )}
          </div>
          {state.phase === "loading" && (
            <p className="order-tracking-help" role="status">
              Reading {state.code} and its lead…
            </p>
          )}
          {state.phase === "error" && (
            <div className="leads-data-banner" role="alert">
              <span>{state.message}</span>
              <button type="button" onClick={() => setReloadPrefill((value) => value + 1)}>
                Try again
              </button>
            </div>
          )}
          {prefill && (
            <div className="einv-selected" role="status">
              <div>
                <span>Quotation</span>
                <strong>
                  {prefill.quotation.code} · {prefill.quotation.customerName}
                </strong>
                <small>{formatInvoiceMoney(prefill.quotation.total, prefill.quotation.currency)}</small>
              </div>
              <div>
                <span>Lead</span>
                <strong>{prefill.lead.code}</strong>
                <small>{prefill.details.productDetails || "Goods come from the quotation"}</small>
              </div>
            </div>
          )}
          {prefill?.existingOrder && (
            <p className="order-tracking-error" role="alert">
              {prefill.existingOrder} already tracks this quotation. Open it from the list instead.
            </p>
          )}
        </section>

        {prefill && draft && (
          <>
            <section className="order-tracking-create-section">
              <h3>Order details</h3>
              <div className="order-tracking-form-grid">
                <label className="field">
                  <span>Order date</span>
                  <input
                    type="date"
                    value={draft.orderDate}
                    max={prefill.today}
                    onChange={(event) => patch({ orderDate: event.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Assigned to</span>
                  <input value={draft.assignedTo} maxLength={120} onChange={(event) => patch({ assignedTo: event.target.value })} />
                </label>
                <label className="field">
                  <span>Delivery provider</span>
                  <input value={draft.courierName} maxLength={160} onChange={(event) => patch({ courierName: event.target.value })} />
                  {prefill.details.courierSource && <small>Taken from {prefill.details.courierSource}</small>}
                </label>
                <label className="field">
                  <span>Tracking reference</span>
                  <input value={draft.trackingNumber} maxLength={120} onChange={(event) => patch({ trackingNumber: event.target.value })} />
                  {prefill.details.trackingSource && <small>Taken from {prefill.details.trackingSource}</small>}
                </label>
                <label className="field order-tracking-form-full">
                  <span>Remarks</span>
                  <textarea value={draft.remarks} maxLength={2000} rows={2} onChange={(event) => patch({ remarks: event.target.value })} />
                </label>
              </div>
            </section>

            <section className="order-tracking-create-section">
              <h3>Expected hours by stage</h3>
              <p className="order-tracking-help">
                Workflow version {prefill.workflow.version}. Required stages always stay; leave the hours blank for no SLA. The order keeps these
                stages even if the workflow changes later.
              </p>
              <div className="order-tracking-form-grid">
                {draft.stages.map((stage, index) => (
                  <div className="field" key={stage.id}>
                    <span>
                      {index + 1}. {stage.name}
                      {stage.required ? " (required)" : ""}
                    </span>
                    <input
                      inputMode="decimal"
                      aria-label={`Expected hours for ${stage.name}`}
                      value={stage.expectedHours}
                      disabled={!stage.included}
                      onChange={(event) =>
                        patch({
                          stages: draft.stages.map((item) => (item.id === stage.id ? { ...item, expectedHours: event.target.value } : item)),
                        })
                      }
                    />
                    {!stage.required && (
                      <label className="order-tracking-optional-toggle">
                        <input
                          type="checkbox"
                          checked={stage.included}
                          onChange={(event) =>
                            patch({
                              stages: draft.stages.map((item) => (item.id === stage.id ? { ...item, included: event.target.checked } : item)),
                            })
                          }
                        />
                        Include this stage
                      </label>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {error && (
          <p className="order-tracking-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <Button type="button" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" className="primary-button" disabled={saving || !prefill || Boolean(prefill.existingOrder)}>
            {saving ? "Saving…" : "Create order"}
          </Button>
        </div>
      </form>
    </OrderModal>
  );
}
