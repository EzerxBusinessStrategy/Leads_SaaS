"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";
import { fetchAllEligiblePages } from "../e-invoices/eligible-invoice-pages";
import {
  fetchEligibleInvoices,
  registerEWaybill,
  type ApiEWaybill,
  type EWaybillCreateValues,
  type EligibleInvoice,
  type TransportMode,
} from "./e-waybill-api";
import { distanceError, ewbNumberError, pincodeError, transportError, transportModes } from "./e-waybill-filters";

type Candidates = { phase: "loading" | "ready" | "error"; items: EligibleInvoice[]; total: number; message: string };
type FormValues = Omit<EWaybillCreateValues, "taxInvoiceCode">;

const today = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

const emptyForm = (): FormValues => ({
  ewbNumber: "",
  ewbDate: today(),
  validUntil: "",
  transportMode: "Road",
  vehicleNumber: "",
  transporterName: "",
  transporterId: "",
  distanceKm: "",
  fromPlace: "",
  fromPincode: "",
  toPlace: "",
  toPincode: "",
  notes: "",
});

function invoiceOptionLabel(invoice: EligibleInvoice) {
  return `${invoice.code} · ${invoice.customerName} · ${invoice.leadCode} · ${formatInvoiceMoney(invoice.total, invoice.currency)}`;
}

export function EWaybillGenerate({ onDone }: { onDone: (eWaybill: ApiEWaybill) => void }) {
  const [candidates, setCandidates] = useState<Candidates>({ phase: "loading", items: [], total: 0, message: "" });
  const [selected, setSelected] = useState<EligibleInvoice | null>(null);
  const [form, setForm] = useState<FormValues>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setCandidates((current) => ({ ...current, phase: "loading", message: "" }));
    fetchAllEligiblePages(fetchEligibleInvoices, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setCandidates({ phase: "ready", items: result.items, total: result.total, message: "" });
        setSelected((current) => (current ? result.items.find((invoice) => invoice.code === current.code) ?? null : null));
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setCandidates({
          phase: "error",
          items: [],
          total: 0,
          message: failure instanceof Error && failure.message ? failure.message : "Tax invoices could not be loaded.",
        });
      });
    return () => controller.abort();
  }, [retry]);

  const set = (patch: Partial<FormValues>) => {
    setForm((current) => ({ ...current, ...patch }));
    setError("");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (!selected) {
      setError("Choose the tax invoice this e-way bill belongs to.");
      return;
    }
    const problem =
      ewbNumberError(form.ewbNumber) ??
      (form.ewbDate ? null : "Choose the e-way bill date.") ??
      transportError({ ...form, ewbDate: form.ewbDate }) ??
      distanceError(form.distanceKm) ??
      pincodeError(form.fromPincode) ??
      pincodeError(form.toPincode);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const created = await registerEWaybill({ ...form, taxInvoiceCode: selected.code });
      onDone(created);
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : "The e-way bill could not be saved.");
      // The invoice may have received a bill elsewhere; refresh the eligible list.
      setRetry((value) => value + 1);
      setSaving(false);
    }
  };

  return (
    <div className="einv-page einv-generate">
      <header className="einv-heading">
        <div>
          <p className="eyebrow">OPERATIONS</p>
          <h1>Add e-way bill</h1>
          <p>
            Select an issued tax invoice, then enter the e-way bill generated on the GST e-way bill portal. The lead,
            customer and amount come from the invoice itself.
          </p>
        </div>
        <Link className="leads-action-secondary" href="/operations/e-waybill">
          All e-way bills
        </Link>
      </header>

      <form className="einv-form" onSubmit={submit}>
        <section className="panel einv-step" data-tour="ewaybill-invoice">
          <h2>
            <span>1</span> Tax invoice
          </h2>
          <label className="field einv-invoice-select">
            <span>Issued tax invoice</span>
            <select
              aria-label="Issued tax invoice"
              value={selected?.code ?? ""}
              disabled={candidates.phase !== "ready" || candidates.items.length === 0}
              onChange={(event) => {
                const invoice = candidates.items.find((item) => item.code === event.target.value) ?? null;
                setSelected(invoice);
                setError("");
              }}
            >
              <option value="">
                {candidates.phase === "loading" ? "Loading issued tax invoices…" : "Select an issued tax invoice"}
              </option>
              {candidates.items.map((invoice) => (
                <option key={invoice.code} value={invoice.code}>
                  {invoiceOptionLabel(invoice)}
                </option>
              ))}
            </select>
          </label>
          <p className="einv-step-hint" aria-live="polite">
            {candidates.phase === "loading"
              ? "Loading issued tax invoices…"
              : `${candidates.total} issued ${candidates.total === 1 ? "invoice is" : "invoices are"} without an active e-way bill`}
          </p>
          {candidates.phase === "error" && (
            <div className="leads-data-banner" role="alert">
              <span>{candidates.message}</span>
              <button type="button" onClick={() => setRetry((value) => value + 1)}>
                Try again
              </button>
            </div>
          )}
          {candidates.phase === "ready" && candidates.items.length === 0 && (
            <div className="einv-empty">
              <strong>No tax invoice is waiting for an e-way bill</strong>
              <p>Issue a tax invoice for a lead first, or all invoices already have an e-way bill.</p>
              <Link className="leads-action-secondary" href="/sales-documents/tax-invoices/generate">
                Create tax invoice
              </Link>
            </div>
          )}
          {selected && (
            <div className="einv-selected" role="status">
              <div>
                <span>Linked lead</span>
                <strong>
                  {selected.leadCode} · {selected.leadName || selected.leadOrganization || "Lead"}
                </strong>
                <small>{selected.leadEmail || "No email on the lead"}</small>
              </div>
              <div>
                <span>Invoice total</span>
                <strong>{formatInvoiceMoney(selected.total, selected.currency)}</strong>
                <small>Dated {selected.invoiceDate}</small>
              </div>
            </div>
          )}
        </section>

        <section className="panel einv-step" data-tour="ewaybill-details">
          <h2>
            <span>2</span> E-way bill details
          </h2>
          <p className="einv-step-hint">
            No government e-way bill gateway is connected. Generate the bill on the GST portal, then record its number
            and transport details here.
          </p>
          <div className="einv-fields">
            <label className="field">
              <span>E-way bill number (12 digits)</span>
              <input
                value={form.ewbNumber}
                onChange={(event) => set({ ewbNumber: event.target.value })}
                maxLength={14}
                inputMode="numeric"
                autoComplete="off"
                className="einv-mono"
                required
              />
            </label>
            <label className="field">
              <span>E-way bill date</span>
              <input type="date" value={form.ewbDate} onChange={(event) => set({ ewbDate: event.target.value })} required />
            </label>
            <label className="field">
              <span>
                Valid until <em>Optional</em>
              </span>
              <input type="date" value={form.validUntil} min={form.ewbDate} onChange={(event) => set({ validUntil: event.target.value })} />
            </label>
            <label className="field">
              <span>Transport mode</span>
              <select value={form.transportMode} onChange={(event) => set({ transportMode: event.target.value as TransportMode })}>
                {transportModes.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>
                Vehicle number <em>Optional</em>
              </span>
              <input value={form.vehicleNumber} onChange={(event) => set({ vehicleNumber: event.target.value })} maxLength={24} autoComplete="off" placeholder="e.g. KA01AB1234" />
            </label>
            <label className="field">
              <span>
                Distance (km) <em>Optional</em>
              </span>
              <input value={form.distanceKm} onChange={(event) => set({ distanceKm: event.target.value })} maxLength={4} inputMode="numeric" autoComplete="off" />
            </label>
            <label className="field">
              <span>
                Transporter name <em>Optional</em>
              </span>
              <input value={form.transporterName} onChange={(event) => set({ transporterName: event.target.value })} maxLength={160} />
            </label>
            <label className="field">
              <span>
                Transporter ID (GSTIN) <em>Optional</em>
              </span>
              <input value={form.transporterId} onChange={(event) => set({ transporterId: event.target.value })} maxLength={15} autoComplete="off" />
            </label>
            <label className="field">
              <span>
                From place <em>Optional</em>
              </span>
              <input value={form.fromPlace} onChange={(event) => set({ fromPlace: event.target.value })} maxLength={160} />
            </label>
            <label className="field">
              <span>
                From pincode <em>Optional</em>
              </span>
              <input value={form.fromPincode} onChange={(event) => set({ fromPincode: event.target.value })} maxLength={6} inputMode="numeric" autoComplete="off" />
            </label>
            <label className="field">
              <span>
                To place <em>Optional</em>
              </span>
              <input value={form.toPlace} onChange={(event) => set({ toPlace: event.target.value })} maxLength={160} />
            </label>
            <label className="field">
              <span>
                To pincode <em>Optional</em>
              </span>
              <input value={form.toPincode} onChange={(event) => set({ toPincode: event.target.value })} maxLength={6} inputMode="numeric" autoComplete="off" />
            </label>
            <label className="field einv-wide">
              <span>Internal notes</span>
              <textarea rows={3} value={form.notes} maxLength={2000} onChange={(event) => set({ notes: event.target.value })} />
            </label>
          </div>
          <p className="einv-step-hint">PDF or image copies cannot be stored yet because tenant file storage is not available.</p>
        </section>

        {error && (
          <p role="alert" className="einv-inline-error">
            {error}
          </p>
        )}
        <div className="einv-form-footer">
          <Link className="leads-action-secondary" href="/operations/e-waybill">
            Cancel
          </Link>
          <button type="submit" className="leads-action-primary" disabled={saving || !selected} data-tour="ewaybill-save">
            {saving ? "Saving…" : "Save e-way bill"}
          </button>
        </div>
      </form>
    </div>
  );
}
