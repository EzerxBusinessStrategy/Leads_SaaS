"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@crms/ui";
import {
  demoCurrencyOptions,
  type DemoCurrencyCode,
  type DemoSalesOutreachConfiguration,
} from "./demo-tenant-config";
import type { DemoRecord, SalesOutreachDetails } from "./mock-data";

type SalesOutreachPageProps = {
  onFormChange: (open: boolean) => void;
  records: DemoRecord[];
  leads: DemoRecord[];
  currency: string;
  isAdmin: boolean;
  settings: DemoSalesOutreachConfiguration;
  onUpdateSettings: (updates: Partial<DemoSalesOutreachConfiguration>) => void;
  onSave: (record: DemoRecord) => boolean;
  onOpen: (record: DemoRecord) => void;
  notify: (message: string) => void;
};

type Draft = SalesOutreachDetails & { reference: string; leadId: string };

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

function newDraft(settings: DemoSalesOutreachConfiguration): Draft {
  const date = today();
  return {
    reference: `OUT-${date.replaceAll("-", "")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    date,
    subject: "",
    salutation: "Dear",
    recipientName: "",
    organization: "",
    email: "",
    mobile: "",
    contactPerson: "",
    message: "",
    ...settings.defaults,
    internalNotes: "",
    documents: [],
    leadId: "",
  };
}

async function resizeLetterhead(file: File, maxHeight: number) {
  if (!file.type.match(/^image\/(png|jpeg|webp)$/i))
    throw new Error("Choose a PNG, JPEG or WebP image.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Letterhead images must be 8 MB or smaller.");

  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / image.width, maxHeight / image.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not process the image.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/webp", 0.86);
    if (dataUrl.length > 650_000)
      throw new Error("This image is still too large after resizing. Choose a simpler image.");
    return dataUrl;
  } finally {
    image.close();
  }
}

function formatPrice(amount: string, currency: string) {
  if (!amount.trim()) return "";
  const value = Number(amount);
  if (!Number.isFinite(value)) return "";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function SalesOutreachPage({
  onFormChange,
  records,
  leads,
  currency,
  isAdmin,
  settings,
  onUpdateSettings,
  onSave,
  onOpen,
  notify,
}: SalesOutreachPageProps) {
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(() => newDraft(settings));
  const [leadSearch, setLeadSearch] = useState("");
  const [library, setLibrary] = useState(settings.documents);
  const [documentDraft, setDocumentDraft] = useState({
    id: "",
    label: "",
    description: "",
    url: "",
  });
  const [letterheadBusy, setLetterheadBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const signatureRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => setLibrary(settings.documents), [settings.documents]);

  const outreachRecords = records.filter((record) => record.kind === "Introduction");
  const visibleRecords = outreachRecords.filter((record) => {
    const details = record.salesOutreach;
    const text = [record.id, record.name, details?.organization, details?.email]
      .join(" ")
      .toLowerCase();
    return (
      text.includes(search.trim().toLowerCase()) &&
      (!from || (!!details?.date && details.date >= from)) &&
      (!to || (!!details?.date && details.date <= to))
    );
  });
  const matchingLeads = useMemo(() => {
    const query = leadSearch.trim().toLowerCase();
    return query
      ? leads
          .filter((lead) =>
            `${lead.leadDetails?.firstName} ${lead.leadDetails?.lastName} ${lead.leadDetails?.email} ${lead.leadDetails?.phone} ${lead.leadDetails?.organization}`
              .toLowerCase()
              .includes(query),
          )
          .slice(0, 5)
      : [];
  }, [leadSearch, leads]);

  const change = (key: keyof Draft, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const selectLead = (lead: DemoRecord) => {
    const details = lead.leadDetails;
    if (!details) return;
    setDraft((current) => ({
      ...current,
      leadId: lead.id,
      recipientName: `${details.firstName} ${details.lastName}`.trim(),
      organization: details.organization,
      email: details.email,
      mobile: details.phone,
      contactPerson: `${details.firstName} ${details.lastName}`.trim(),
    }));
    setLeadSearch(`${details.firstName} ${details.lastName}`.trim());
  };

  const saveDraft = (status = "Draft") => {
    if (!draft.reference.trim()) {
      notify("Enter an outreach number before saving.");
      return false;
    }
    const details: SalesOutreachDetails = {
      date: draft.date,
      subject: draft.subject.trim(),
      salutation: draft.salutation.trim(),
      recipientName: draft.recipientName.trim(),
      organization: draft.organization.trim(),
      email: draft.email.trim(),
      mobile: draft.mobile.trim(),
      contactPerson: draft.contactPerson.trim(),
      message: draft.message.trim(),
      signature: draft.signature.trim(),
      sectionHeading: draft.sectionHeading.trim(),
      priceLabel: draft.priceLabel.trim(),
      priceSuffix: draft.priceSuffix.trim(),
      currency: draft.currency,
      amount: draft.amount.trim(),
      includesHeading: draft.includesHeading.trim(),
      includesItems: draft.includesItems.trim(),
      internalNotes: draft.internalNotes.trim(),
      documents: library.filter((item) =>
        draft.documents.some((selected) => selected.id === item.id),
      ),
    };
    const record: DemoRecord = {
      id: draft.reference.trim(),
      name: `${details.recipientName}${details.organization ? ` · ${details.organization}` : ""}`,
      detail: details.email,
      status,
      owner: "Workspace user",
      amount: Number(details.amount) || 0,
      updated: new Date().toISOString(),
      createdAt: new Date(`${details.date}T12:00:00`).toISOString(),
      kind: "Introduction",
      ...(draft.leadId ? { leadId: draft.leadId } : {}),
      salesOutreach: details,
      introductionAttachment: details.documents.map((item) => item.label).join(", "),
    };
    return onSave(record);
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    saveDraft();
  };

  const send = () => {
    const form = formRef.current;
    if (!form?.reportValidity()) return;
    const includes = draft.includesItems
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => `• ${item}`)
      .join("\n");
    const documentLinks = library
      .filter((item) => draft.documents.some((selected) => selected.id === item.id))
      .map((item) => `${item.label}: ${item.url}`)
      .join("\n");
    const body = [
      `${draft.salutation.trim()} ${draft.recipientName.trim()},`,
      draft.message.trim(),
      draft.sectionHeading,
      `${draft.priceLabel}: ${formatPrice(draft.amount, draft.currency)} ${draft.priceSuffix}`,
      draft.includesHeading,
      includes,
      documentLinks ? `Documents\n${documentLinks}` : "",
      draft.signature,
      `Reference: ${draft.reference} · ${draft.date}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    if (!saveDraft("Email draft opened")) return;
    window.location.href = `mailto:${encodeURIComponent(draft.email.trim())}?subject=${encodeURIComponent(draft.subject.trim())}&body=${encodeURIComponent(body)}`;
    notify("Email draft opened in your mail app. Review it and send it there.");
  };

  const updateImage = async (
    key: "headerImage" | "footerImage",
    maxHeight: number,
    file: File | undefined,
  ) => {
    if (!file) return;
    setLetterheadBusy(true);
    try {
      const image = await resizeLetterhead(file, maxHeight);
      onUpdateSettings({ [key]: image });
      notify(
        `${key === "headerImage" ? "Header" : "Footer"} added and sized to fit the letterhead.`,
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : "The image could not be processed.");
    } finally {
      setLetterheadBusy(false);
    }
  };

  const addDocument = () => {
    const label = documentDraft.label.trim();
    let url: URL;
    try {
      url = new URL(documentDraft.url);
    } catch {
      notify("Enter a valid document URL.");
      return;
    }
    if (!label || !["http:", "https:"].includes(url.protocol)) {
      notify("Enter a label and an HTTP or HTTPS document URL.");
      return;
    }
    const id = documentDraft.id.trim() || `doc-${crypto.randomUUID()}`;
    setLibrary((current) => [...current, { ...documentDraft, id, label, url: url.toString() }]);
    setDocumentDraft({ id: "", label: "", description: "", url: "" });
  };

  const saveDefaults = () => {
    if (!isAdmin) return;
    const {
      signature,
      sectionHeading,
      priceLabel,
      priceSuffix,
      currency,
      amount,
      includesHeading,
      includesItems,
    } = draft;
    onUpdateSettings({
      defaults: {
        signature,
        sectionHeading,
        priceLabel,
        priceSuffix,
        currency: currency as DemoCurrencyCode,
        amount,
        includesHeading,
        includesItems,
      },
    });
    notify("Sales outreach defaults saved for this workspace.");
  };

  const saveLibrary = () => {
    if (!isAdmin) return;
    onUpdateSettings({ documents: library });
    notify("Sales outreach attachment library saved for this workspace.");
  };

  if (!creating) {
    return (
      <>
        <header className="sales-outreach-heading">
          <div>
            <p className="eyebrow">SALES</p>
            <h1>Sales Outreach</h1>
            <p>Create personalized product introductions and prepare an email draft.</p>
          </div>
          <Button
            className="primary-button"
            data-tour="outreach-create"
            onClick={() => {
              setDraft(newDraft(settings));
              setLeadSearch("");
              setCreating(true);
              onFormChange(true);
            }}
          >
            + New outreach
          </Button>
        </header>
        <section className="panel introductions-panel sales-outreach-list">
          <div className="panel-heading">
            <h2>
              Sales outreach records <span>({visibleRecords.length})</span>
            </h2>
          </div>
          <div className="intro-filters">
            <label className="field">
              <span>Search</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Outreach no., customer, organization, email"
              />
            </label>
            <label className="field">
              <span>Date from</span>
              <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label className="field">
              <span>Date to</span>
              <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </label>
            <Button
              onClick={() => {
                setSearch("");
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
                  <th>Outreach no.</th>
                  <th>Date</th>
                  <th>Customer / contact</th>
                  <th>Organization</th>
                  <th>Email</th>
                  <th>Subject</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.map((record) => {
                  const lead = leads.find((item) => item.id === record.leadId);
                  const details = record.salesOutreach;
                  return (
                    <tr key={record.id}>
                      <td>{record.id}</td>
                      <td>
                        {details?.date
                          ? new Date(`${details.date}T12:00:00`).toLocaleDateString()
                          : "—"}
                      </td>
                      <td>{details?.recipientName || lead?.name || record.name}</td>
                      <td>{details?.organization || lead?.leadDetails?.organization || "—"}</td>
                      <td>{details?.email || lead?.leadDetails?.email || record.detail || "—"}</td>
                      <td>{details?.subject || "—"}</td>
                      <td>
                        {details?.amount ? formatPrice(details.amount, details.currency) : "—"}
                      </td>
                      <td>{record.status}</td>
                      <td>
                        <button
                          type="button"
                          className="text-action"
                          onClick={() => onOpen(record)}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!visibleRecords.length && (
            <p className="intro-empty">No sales outreach records match these filters.</p>
          )}
        </section>
      </>
    );
  }

  const price = formatPrice(draft.amount, draft.currency);
  const pickedDocuments = library.filter((item) =>
    draft.documents.some((selected) => selected.id === item.id),
  );
  const linkedLead = leads.find((lead) => lead.id === draft.leadId);

  return (
    <>
      <header className="sales-outreach-toolbar">
        <div>
          <p className="eyebrow">SALES OUTREACH</p>
          <h1>Generate sales outreach</h1>
        </div>
        <div className="sales-outreach-actions">
          <Button onClick={() => { setCreating(false); onFormChange(false); }}>Back to outreach</Button>
          <Button className="primary-button" data-tour="outreach-save" onClick={() => saveDraft()}>
            Save
          </Button>
          <Button
            data-tour="outreach-preview-action"
            onClick={() =>
              previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          >
            Preview
          </Button>
          <button className="sales-outreach-send" data-tour="outreach-send" type="button" onClick={send}>
            ➤ Send mail
          </button>
        </div>
      </header>
      <div className="sales-outreach-layout">
        <form className="sales-outreach-form" ref={formRef} onSubmit={save}>
          <section className="sales-outreach-card">
            <h2>Lead (optional)</h2>
            <label className="field">
              <span>Search lead by name, email, mobile</span>
              <input
                type="search"
                value={leadSearch}
                onChange={(event) => setLeadSearch(event.target.value)}
                placeholder="Search lead by name, email, mobile..."
              />
            </label>
            {!!matchingLeads.length && (
              <div
                className="sales-outreach-lead-results"
                role="listbox"
                aria-label="Matching leads"
              >
                {matchingLeads.map((lead) => (
                  <button
                    key={lead.id}
                    type="button"
                    role="option"
                    aria-selected={draft.leadId === lead.id}
                    onClick={() => selectLead(lead)}
                  >
                    <strong>
                      {lead.leadDetails?.firstName} {lead.leadDetails?.lastName}
                    </strong>
                    <span>
                      {lead.leadDetails?.email} · {lead.leadDetails?.organization}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {draft.leadId && (
              <p className="sales-outreach-hint">
                Linked to lead {draft.leadId}. Recipient fields can still be edited.
              </p>
            )}
          </section>

          {isAdmin && (
            <section className="sales-outreach-card">
              <h2>Company letterhead</h2>
              <p className="sales-outreach-hint">
                Upload PNG, JPEG or WebP. Images are scaled proportionally to fit the email header
                or footer.
              </p>
              <div className="sales-outreach-letterhead-fields">
                {(["headerImage", "footerImage"] as const).map((key) => (
                  <div className="sales-outreach-upload" key={key}>
                    <label className="field">
                      <span>{key === "headerImage" ? "Header image" : "Footer image"}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={letterheadBusy}
                        onChange={(event: ChangeEvent<HTMLInputElement>) =>
                          updateImage(
                            key,
                            key === "headerImage" ? 240 : 160,
                            event.target.files?.[0],
                          )
                        }
                      />
                    </label>
                    {settings[key] && (
                      <div className={`sales-outreach-image-preview ${key}`}>
                        <img
                          src={settings[key]}
                          alt={`Company ${key === "headerImage" ? "header" : "footer"} preview`}
                        />
                        <button
                          type="button"
                          className="text-action"
                          onClick={() => onUpdateSettings({ [key]: "" })}
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="sales-outreach-card">
            <h2>Reference</h2>
            <div className="sales-outreach-grid two">
              <label className="field">
                <span>Outreach no. *</span>
                <input
                  required
                  maxLength={80}
                  value={draft.reference}
                  onChange={(event) => change("reference", event.target.value)}
                />
              </label>
              <label className="field">
                <span>Date *</span>
                <input
                  required
                  type="date"
                  value={draft.date}
                  onChange={(event) => change("date", event.target.value)}
                />
              </label>
            </div>
            <label className="field">
              <span>Salutation *</span>
              <input
                required
                maxLength={80}
                value={draft.salutation}
                onChange={(event) => change("salutation", event.target.value)}
              />
            </label>
            <label className="field">
              <span>Email subject *</span>
              <input
                required
                maxLength={200}
                value={draft.subject}
                onChange={(event) => change("subject", event.target.value)}
                placeholder="Subject for this outreach email"
              />
            </label>
          </section>

          <section className="sales-outreach-card">
            <h2>Recipient</h2>
            <label className="field">
              <span>Customer / contact name *</span>
              <input
                required
                maxLength={160}
                value={draft.recipientName}
                onChange={(event) => change("recipientName", event.target.value)}
              />
            </label>
            <label className="field">
              <span>Organization</span>
              <input
                maxLength={180}
                value={draft.organization}
                onChange={(event) => change("organization", event.target.value)}
              />
            </label>
            <div className="sales-outreach-grid two">
              <label className="field">
                <span>Email *</span>
                <input
                  required
                  type="email"
                  maxLength={254}
                  value={draft.email}
                  onChange={(event) => change("email", event.target.value)}
                />
              </label>
              <label className="field">
                <span>Mobile</span>
                <input
                  type="tel"
                  maxLength={40}
                  value={draft.mobile}
                  onChange={(event) => change("mobile", event.target.value)}
                />
              </label>
            </div>
            <label className="field">
              <span>Contact person</span>
              <input
                maxLength={160}
                value={draft.contactPerson}
                onChange={(event) => change("contactPerson", event.target.value)}
              />
            </label>
          </section>

          <section className="sales-outreach-card">
            <h2>Email message</h2>
            <label className="field">
              <span>Message</span>
              <textarea
                rows={5}
                maxLength={5000}
                value={draft.message}
                onChange={(event) => change("message", event.target.value)}
                placeholder="Write the message for this customer..."
              />
            </label>
          </section>

          <section className="sales-outreach-card">
            <h2>Email signature</h2>
            <label className="field">
              <span>Signature for this email</span>
              <textarea
                ref={signatureRef}
                rows={3}
                maxLength={1000}
                value={draft.signature}
                onChange={(event) => change("signature", event.target.value)}
              />
            </label>
            <button
              type="button"
              className="text-action"
              onClick={() => signatureRef.current?.focus()}
            >
              Manage signatures
            </button>
          </section>

          <section className="sales-outreach-card">
            <h2>
              Commercial details <span>(included in email)</span>
            </h2>
            <label className="field">
              <span>Section heading</span>
              <input
                maxLength={160}
                value={draft.sectionHeading}
                onChange={(event) => change("sectionHeading", event.target.value)}
              />
            </label>
            <div className="sales-outreach-grid price-fields">
              <label className="field">
                <span>Price label</span>
                <input
                  maxLength={120}
                  value={draft.priceLabel}
                  onChange={(event) => change("priceLabel", event.target.value)}
                />
              </label>
              <label className="field">
                <span>Price suffix</span>
                <input
                  maxLength={80}
                  value={draft.priceSuffix}
                  onChange={(event) => change("priceSuffix", event.target.value)}
                />
              </label>
              <label className="field">
                <span>Currency</span>
                <select
                  value={draft.currency || currency}
                  onChange={(event) => change("currency", event.target.value)}
                >
                  {demoCurrencyOptions.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.code} — {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Amount</span>
                <input
                  inputMode="decimal"
                  pattern="\\d*(\\.\\d{0,2})?"
                  value={draft.amount}
                  onChange={(event) => change("amount", event.target.value)}
                />
              </label>
            </div>
            <label className="field">
              <span>Includes heading</span>
              <input
                maxLength={160}
                value={draft.includesHeading}
                onChange={(event) => change("includesHeading", event.target.value)}
              />
            </label>
            <label className="field">
              <span>Includes items (one per line)</span>
              <textarea
                rows={4}
                maxLength={2000}
                value={draft.includesItems}
                onChange={(event) => change("includesItems", event.target.value)}
              />
            </label>
            {isAdmin && (
              <Button onClick={saveDefaults}>Save as default for all sales outreach</Button>
            )}
          </section>

          <section className="sales-outreach-card">
            <h2>Document library & attachments</h2>
            <p className="sales-outreach-hint">
              Add links to documents and select which ones to include in this email.
            </p>
            {library.map((document) => (
              <div className="sales-outreach-document" key={document.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={draft.documents.some((item) => item.id === document.id)}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        documents: event.target.checked
                          ? [...current.documents, document]
                          : current.documents.filter((item) => item.id !== document.id),
                      }))
                    }
                  />
                  <span>
                    <strong>{document.label}</strong>
                    <small>{document.description || document.url}</small>
                  </span>
                </label>
                {isAdmin && (
                  <button
                    type="button"
                    className="text-action"
                    onClick={() =>
                      setLibrary((current) => current.filter((item) => item.id !== document.id))
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
            {isAdmin && (
              <div className="sales-outreach-add-document">
                <h3>Add document</h3>
                <div className="sales-outreach-grid two">
                  <label className="field">
                    <span>ID</span>
                    <input
                      maxLength={80}
                      value={documentDraft.id}
                      onChange={(event) =>
                        setDocumentDraft((current) => ({ ...current, id: event.target.value }))
                      }
                      placeholder="Auto-generated if blank"
                    />
                  </label>
                  <label className="field">
                    <span>Label *</span>
                    <input
                      maxLength={120}
                      value={documentDraft.label}
                      onChange={(event) =>
                        setDocumentDraft((current) => ({ ...current, label: event.target.value }))
                      }
                    />
                  </label>
                </div>
                <label className="field">
                  <span>Description</span>
                  <input
                    maxLength={400}
                    value={documentDraft.description}
                    onChange={(event) =>
                      setDocumentDraft((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="field">
                  <span>URL *</span>
                  <input
                    maxLength={2048}
                    value={documentDraft.url}
                    onChange={(event) =>
                      setDocumentDraft((current) => ({ ...current, url: event.target.value }))
                    }
                  />
                </label>
                <Button onClick={addDocument}>+ Add to list</Button>
                <Button onClick={saveLibrary}>Save attachment library</Button>
              </div>
            )}
          </section>

          <section className="sales-outreach-card">
            <h2>Internal notes</h2>
            <label className="field">
              <span>Not included in the email</span>
              <textarea
                rows={3}
                maxLength={2000}
                value={draft.internalNotes}
                onChange={(event) => change("internalNotes", event.target.value)}
              />
            </label>
          </section>
        </form>

        <section
          className="sales-outreach-preview"
          ref={previewRef}
          aria-label="Live email preview"
        >
          <div className="sales-outreach-preview-heading">
            <h2>✉ Email preview</h2>
            <span>Updates as you edit</span>
          </div>
          <article className="sales-outreach-email" aria-live="polite">
            {settings.headerImage && (
              <img
                className="sales-outreach-email-header"
                src={settings.headerImage}
                alt="Company letterhead header"
              />
            )}
            <div className="sales-outreach-email-meta">
              <span>To</span>
              <strong>
                {draft.recipientName || "Recipient name"}
                {draft.email ? ` <${draft.email}>` : ""}
              </strong>
              {draft.organization && (
                <>
                  <span>Organization</span>
                  <strong>{draft.organization}</strong>
                </>
              )}
              {draft.contactPerson && (
                <>
                  <span>Contact</span>
                  <strong>{draft.contactPerson}</strong>
                </>
              )}
              {draft.mobile && (
                <>
                  <span>Mobile</span>
                  <strong>{draft.mobile}</strong>
                </>
              )}
              {draft.leadId && (
                <>
                  <span>Lead</span>
                  <strong>
                    {linkedLead?.name ?? draft.leadId} · {draft.leadId}
                  </strong>
                </>
              )}
              <span>Subject</span>
              <strong>{draft.subject || "Email subject"}</strong>
            </div>
            <p className="sales-outreach-reference">
              {draft.reference || "Outreach reference"} · {draft.date || "Date"}
            </p>
            <p>
              {draft.salutation || "Dear"} {draft.recipientName || "Customer"},
            </p>
            {draft.message
              .split("\n")
              .map((line, index) =>
                line ? <p key={`${index}-${line}`}>{line}</p> : <br key={`blank-${index}`} />,
              )}
            {(draft.sectionHeading || draft.priceLabel || draft.amount || draft.includesItems) && (
              <section className="sales-outreach-email-commercial">
                {draft.sectionHeading && <h3>{draft.sectionHeading}</h3>}
                {(draft.priceLabel || draft.amount) && (
                  <p>
                    <strong>{draft.priceLabel}</strong>
                    {draft.priceLabel && ": "}
                    {price || "—"}
                    {draft.priceSuffix ? ` ${draft.priceSuffix}` : ""}
                  </p>
                )}
                {!!draft.includesHeading && <h4>{draft.includesHeading}</h4>}
                {draft.includesItems && (
                  <ul>
                    {draft.includesItems
                      .split("\n")
                      .filter((item) => item.trim())
                      .map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                  </ul>
                )}
              </section>
            )}
            {!!pickedDocuments.length && (
              <div className="sales-outreach-email-documents">
                <strong>Documents</strong>
                <ul>
                  {pickedDocuments.map((item) => (
                    <li key={item.id}>
                      <a href={item.url} target="_blank" rel="noreferrer">
                        {item.id} · {item.label}
                      </a>
                      {item.description ? ` — ${item.description}` : ""} ({item.url})
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {draft.signature
              .split("\n")
              .map((line, index) => (line ? <p key={`signature-${index}`}>{line}</p> : null))}
            {settings.footerImage && (
              <img
                className="sales-outreach-email-footer"
                src={settings.footerImage}
                alt="Company letterhead footer"
              />
            )}
          </article>
          <aside className="sales-outreach-internal-preview">
            <strong>Internal note (not included in email)</strong>
            <p>{draft.internalNotes || "No internal notes"}</p>
          </aside>
          <p className="sales-outreach-mail-notice">
            Send mail opens a text and links draft in your mail app. Letterhead is shown in this
            preview only; workspace email delivery is not connected.
          </p>
        </section>
      </div>
    </>
  );
}
