"use client";

import { useEffect, useState } from "react";

export type InvoiceTemplateDraft = {
  businessName: string;
  logoDataUrl: string | null;
  headerText: string;
  footerText: string;
  address: string;
  taxId: string;
  paymentTerms: string;
  notes: string;
  accentColor: string;
  invoicePrefix: string;
};

const emptyTemplate: InvoiceTemplateDraft = {
  businessName: "CRMS",
  logoDataUrl: null,
  headerText: "Platform subscription invoice",
  footerText: "This invoice covers the CRMS platform subscription for the named company.",
  address: "",
  taxId: "",
  paymentTerms: "Due on the renewal date.",
  notes: "",
  accentColor: "#1d4ed8",
  invoicePrefix: "INV-",
};

export function InvoiceTemplatePanel({ setToast }: { setToast: (message: string) => void }) {
  const [draft, setDraft] = useState<InvoiceTemplateDraft>(emptyTemplate);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [logoName, setLogoName] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/platform/invoice-template", { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        const template = readTemplate(body);
        if (!response.ok || !template) {
          throw new Error(messageOf(body, "Invoice template is unavailable."));
        }
        if (!cancelled) setDraft(template);
      } catch (loadError: unknown) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Invoice template is unavailable.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const update = (key: keyof InvoiceTemplateDraft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const onLogo = async (file: File | undefined) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 180000) {
      setError("Upload a PNG, JPEG, or WebP logo smaller than 180 KB.");
      return;
    }
    const logoDataUrl = await readFile(file);
    setDraft((current) => ({ ...current, logoDataUrl }));
    setLogoName(file.name);
    setError("");
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/platform/invoice-template", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const body: unknown = await response.json();
      const template = readTemplate(body);
      if (!response.ok || !template) {
        throw new Error(messageOf(body, "Invoice template could not be saved."));
      }
      setDraft(template);
      setToast(
        body && typeof body === "object" && "persisted" in body && body.persisted === false
          ? "Invoice template saved for this API session. Apply the invoice migration to keep it in the database."
          : "Invoice template saved. New invoices use this layout.",
      );
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : "Invoice template could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel invoice-template-panel invoice-template-compact">
      <div className="panel-heading">
        <div>
          <h3>Invoice template</h3>
          <p>Customize the subscription invoice layout used for new platform invoices.</p>
        </div>
        <button className="primary-button" type="button" disabled={loading || saving} onClick={() => void save()}>
          {saving ? "Saving…" : "Save template"}
        </button>
      </div>
      {loading ? (
        <p className="tenant-module-empty">Loading the invoice template.</p>
      ) : (
        <div className="invoice-template-grid">
          <form
            className="invoice-template-form"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <div className="inv-fields">
              <div className="inv-field">
                <label htmlFor="inv-business-name">Business name</label>
                <input id="inv-business-name" value={draft.businessName} maxLength={80} onChange={(event) => update("businessName", event.target.value)} />
              </div>
              <div className="inv-field">
                <label htmlFor="inv-prefix">Invoice prefix</label>
                <input id="inv-prefix" value={draft.invoicePrefix} maxLength={9} onChange={(event) => update("invoicePrefix", event.target.value)} />
              </div>
              <div className="inv-field">
                <label htmlFor="inv-accent">Accent color</label>
                <div className="inv-color">
                  <input
                    type="color"
                    aria-label="Accent color picker"
                    value={/^#[0-9A-Fa-f]{6}$/.test(draft.accentColor) ? draft.accentColor : "#1d4ed8"}
                    onChange={(event) => update("accentColor", event.target.value)}
                  />
                  <input id="inv-accent" value={draft.accentColor} maxLength={7} onChange={(event) => update("accentColor", event.target.value)} />
                </div>
              </div>

              <div className="inv-field inv-span-2">
                <label htmlFor="inv-header">Header</label>
                <input id="inv-header" value={draft.headerText} maxLength={200} onChange={(event) => update("headerText", event.target.value)} />
              </div>
              <div className="inv-field">
                <label htmlFor="inv-terms">Payment terms</label>
                <input id="inv-terms" value={draft.paymentTerms} maxLength={240} onChange={(event) => update("paymentTerms", event.target.value)} />
              </div>

              <div className="inv-field">
                <label htmlFor="inv-tax">Tax ID</label>
                <input id="inv-tax" value={draft.taxId} maxLength={40} onChange={(event) => update("taxId", event.target.value)} />
              </div>
              <div className="inv-field inv-span-2">
                <span className="inv-label" id="inv-logo-label">Logo</span>
                <div className="inv-uploader" aria-labelledby="inv-logo-label">
                  <input
                    id="inv-logo"
                    className="inv-uploader-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => {
                      void onLogo(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                  <span className="inv-uploader-thumb" aria-hidden="true">
                    {draft.logoDataUrl ? <img src={draft.logoDataUrl} alt="" /> : "Logo"}
                  </span>
                  <span className="inv-uploader-text">
                    <strong>{draft.logoDataUrl ? logoName || "Logo uploaded" : "No logo selected"}</strong>
                    <small>PNG, JPEG, or WebP under 180 KB</small>
                  </span>
                  <label className="inv-uploader-button" htmlFor="inv-logo">
                    {draft.logoDataUrl ? "Replace" : "Upload"}
                  </label>
                  {draft.logoDataUrl && (
                    <button
                      className="inv-uploader-remove"
                      type="button"
                      onClick={() => {
                        setDraft((current) => ({ ...current, logoDataUrl: null }));
                        setLogoName("");
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="inv-field">
                <label htmlFor="inv-address">Address</label>
                <textarea id="inv-address" value={draft.address} rows={3} maxLength={240} onChange={(event) => update("address", event.target.value)} />
              </div>
              <div className="inv-field">
                <label htmlFor="inv-notes">Notes</label>
                <textarea id="inv-notes" value={draft.notes} rows={3} maxLength={400} onChange={(event) => update("notes", event.target.value)} />
              </div>
              <div className="inv-field">
                <label htmlFor="inv-footer">Footer</label>
                <textarea id="inv-footer" value={draft.footerText} rows={3} maxLength={400} onChange={(event) => update("footerText", event.target.value)} />
              </div>
            </div>
            {error && (
              <p className="setting-form-error" role="alert">
                {error}
              </p>
            )}
          </form>
          <article className="invoice-preview invoice-template-preview" aria-label="Invoice preview">
            <div className="invoice-preview-brand">
              {draft.logoDataUrl ? (
                <img src={draft.logoDataUrl} alt="" />
              ) : (
                <b style={{ color: draft.accentColor }}>{draft.businessName || "Business"}</b>
              )}
              <small>{draft.headerText || "Invoice header"}</small>
            </div>
            <strong className="invoice-preview-number">{draft.invoicePrefix || "INV-"}000001</strong>
            <p className="invoice-preview-meta">
              Bill to sample company
              <br />
              Tenant ID 0000271 · Subscription SUB-000001
            </p>
            {(draft.address || draft.taxId) && (
              <p className="invoice-preview-meta">
                {draft.address}
                {draft.address && draft.taxId ? " · " : ""}
                {draft.taxId ? `Tax ID ${draft.taxId}` : ""}
              </p>
            )}
            <div className="invoice-total">
              <span>Invoice total</span>
              <strong>₹1,499.00</strong>
            </div>
            <p className="invoice-preview-meta">{draft.paymentTerms}</p>
            {draft.notes && <p className="invoice-preview-meta">{draft.notes}</p>}
            <div className="muted-note">{draft.footerText}</div>
          </article>
        </div>
      )}
    </section>
  );
}

function readTemplate(value: unknown): InvoiceTemplateDraft | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const template = (value as { template?: unknown }).template;
  if (!template || typeof template !== "object" || Array.isArray(template)) return null;
  const row = template as Record<string, unknown>;
  if (typeof row.businessName !== "string" || typeof row.invoicePrefix !== "string") return null;
  return {
    businessName: row.businessName,
    logoDataUrl: typeof row.logoDataUrl === "string" ? row.logoDataUrl : null,
    headerText: typeof row.headerText === "string" ? row.headerText : "",
    footerText: typeof row.footerText === "string" ? row.footerText : "",
    address: typeof row.address === "string" ? row.address : "",
    taxId: typeof row.taxId === "string" ? row.taxId : "",
    paymentTerms: typeof row.paymentTerms === "string" ? row.paymentTerms : "",
    notes: typeof row.notes === "string" ? row.notes : "",
    accentColor: typeof row.accentColor === "string" ? row.accentColor : "#1d4ed8",
    invoicePrefix: row.invoicePrefix,
  };
}

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Unable to read the logo."));
    };
    reader.onerror = () => reject(new Error("Unable to read the logo."));
    reader.readAsDataURL(file);
  });
}

function messageOf(value: unknown, fallback: string) {
  return value && typeof value === "object" && "message" in value && typeof value.message === "string"
    ? value.message
    : fallback;
}
