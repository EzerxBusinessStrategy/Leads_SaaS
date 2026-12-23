"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@crms/ui";
import {
  demoCurrencyOptions,
  type DemoSalesOutreachConfiguration,
} from "./demo-tenant-config";
import type { DemoRecord, SalesOutreachDetails } from "./mock-data";
import { OutreachList } from "./OutreachList";
import type { OutreachSettingsPatch } from "../sales-outreach/outreach-api";
import {
  buildOutreachRequest,
  formatPrice,
  outreachFieldsFromLead,
  saveOutreach,
} from "../sales-outreach/outreach-records";

type SalesOutreachPageProps = {
  onFormChange: (open: boolean) => void;
  leads: DemoRecord[];
  currency: string;
  isAdmin: boolean;
  settings: DemoSalesOutreachConfiguration;
  /** Saves letterhead, defaults or the attachment library; resolves true once stored. */
  onUpdateSettings: (patch: OutreachSettingsPatch) => Promise<boolean>;
  /** Called with the stored record after every successful save so the rest of the workspace sees it. */
  onSaved: (record: DemoRecord) => void;
  onOpen: (record: DemoRecord) => void;
  notify: (message: string) => void;
  /** Changes whenever an outreach changes elsewhere (for example marked as sent), so the list reads again. */
  reloadKey: number;
};

type Draft = SalesOutreachDetails & { leadId: string };

/** The outreach number is assigned by the database when the outreach is first saved. */
const unassignedNumber = "Assigned when saved";
const maxLetterheadLength = 280_000;

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

function newDraft(settings: DemoSalesOutreachConfiguration): Draft {
  const date = today();
  return {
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

function draftFromRecord(record: DemoRecord, settings: DemoSalesOutreachConfiguration): Draft {
  return { ...newDraft(settings), ...record.salesOutreach, leadId: record.leadId ?? "" };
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
    if (dataUrl.length > maxLetterheadLength)
      throw new Error("This image is still too large after resizing. Choose a simpler image.");
    return dataUrl;
  } finally {
    image.close();
  }
}

export function SalesOutreachPage({
  onFormChange,
  leads,
  currency,
  isAdmin,
  settings,
  onUpdateSettings,
  onSaved,
  onOpen,
  notify,
  reloadKey,
}: SalesOutreachPageProps) {
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(() => newDraft(settings));
  /** The stored outreach being edited; null until the first save assigns its number. */
  const [savedCode, setSavedCode] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [listVersion, setListVersion] = useState(0);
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

  useEffect(() => setLibrary(settings.documents), [settings.documents]);
  const filteredLeads = useMemo(() => {
    const query = leadSearch.trim().toLowerCase();
    const options = leads.filter((lead) => lead.leadDetails);
    const matched = query
      ? options.filter((lead) =>
          `${lead.id} ${lead.leadDetails?.firstName} ${lead.leadDetails?.lastName} ${lead.leadDetails?.email} ${lead.leadDetails?.phone} ${lead.leadDetails?.organization}`
            .toLowerCase()
            .includes(query),
        )
      : options;
    if (draft.leadId && !matched.some((lead) => lead.id === draft.leadId)) {
      const current = leads.find((lead) => lead.id === draft.leadId);
      return current ? [current, ...matched] : matched;
    }
    return matched;
  }, [draft.leadId, leadSearch, leads]);

  const change = (key: keyof Draft, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const selectLead = (leadId: string) => {
    if (!leadId) {
      setDraft((current) => ({
        ...current,
        leadId: "",
        recipientName: "",
        organization: "",
        email: "",
        mobile: "",
        contactPerson: "",
      }));
      return;
    }
    const lead = leads.find((item) => item.id === leadId);
    const filled = lead ? outreachFieldsFromLead(lead) : null;
    if (!filled) return;
    setDraft((current) => ({ ...current, ...filled }));
  };

  const selectedDocuments = () =>
    library.filter((item) => draft.documents.some((selected) => selected.id === item.id));

  const openForm = (next: Draft, code: string | null) => {
    setDraft(next);
    setSavedCode(code);
    setLeadSearch("");
    setCreating(true);
    onFormChange(true);
  };

  const closeForm = () => {
    setCreating(false);
    onFormChange(false);
    setListVersion((value) => value + 1);
  };

  /** Stores the outreach and returns the stored record, or null when it could not be saved. */
  const saveDraft = async (status?: "Draft" | "Email draft opened"): Promise<DemoRecord | null> => {
    if (saving) return null;
    if (!draft.leadId) {
      notify("Choose a lead. Create the lead first.");
      return null;
    }
    const details: SalesOutreachDetails = { ...draft, documents: selectedDocuments() };
    const built = buildOutreachRequest(details, draft.leadId, status);
    if ("error" in built) {
      notify(built.error);
      return null;
    }
    setSaving(true);
    try {
      const record = await saveOutreach(savedCode, built.request);
      setSavedCode(record.id);
      onSaved(record);
      notify(savedCode ? `Sales outreach ${record.id} updated.` : `Sales outreach ${record.id} saved.`);
      return record;
    } catch (error) {
      notify(error instanceof Error ? error.message : "The outreach could not be saved.");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void saveDraft();
  };

  const send = async () => {
    const form = formRef.current;
    if (!form?.reportValidity()) return;
    // The draft is stored first so the mail always carries the number the database assigned.
    const record = await saveDraft("Email draft opened");
    if (!record) return;
    const includes = draft.includesItems
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => `• ${item}`)
      .join("\n");
    const documentLinks = selectedDocuments()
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
      `Reference: ${record.id} · ${draft.date}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    window.location.href = `mailto:${encodeURIComponent(draft.email.trim())}?subject=${encodeURIComponent(draft.subject.trim())}&body=${encodeURIComponent(body)}`;
    notify("Outreach saved. Review the email draft in your mail app and send it there, then mark it as sent.");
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
      if (await onUpdateSettings({ [key]: image })) {
        notify(`${key === "headerImage" ? "Header" : "Footer"} saved and sized to fit the letterhead.`);
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "The image could not be processed.");
    } finally {
      setLetterheadBusy(false);
    }
  };

  const removeImage = async (key: "headerImage" | "footerImage") => {
    if (await onUpdateSettings({ [key]: "" })) {
      notify(`${key === "headerImage" ? "Header" : "Footer"} removed.`);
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
    if (library.some((item) => item.id === id)) {
      notify("A document with this ID already exists. Use a different ID.");
      return;
    }
    setLibrary((current) => [...current, { ...documentDraft, id, label, url: url.toString() }]);
    setDocumentDraft({ id: "", label: "", description: "", url: "" });
  };

  const saveDefaults = async () => {
    if (!isAdmin) return;
    const { signature, sectionHeading, priceLabel, priceSuffix, currency, amount, includesHeading, includesItems } =
      draft;
    const saved = await onUpdateSettings({
      defaults: {
        signature,
        sectionHeading,
        priceLabel,
        priceSuffix,
        currency,
        amount,
        includesHeading,
        includesItems,
      },
    });
    if (saved) notify("Sales outreach defaults saved for this workspace.");
  };

  const saveLibrary = async () => {
    if (!isAdmin) return;
    if (await onUpdateSettings({ documents: library })) {
      notify("Sales outreach attachment library saved for this workspace.");
    }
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
            onClick={() => openForm(newDraft(settings), null)}
          >
            + New outreach
          </Button>
        </header>
        <OutreachList
          currency={currency}
          reloadKey={reloadKey + listVersion}
          onOpen={onOpen}
          onEdit={(record) => openForm(draftFromRecord(record, settings), record.id)}
        />
      </>
    );
  }
  const price = formatPrice(draft.amount, draft.currency);
  const pickedDocuments = selectedDocuments();
  const linkedLead = leads.find((lead) => lead.id === draft.leadId);

  return (
    <>
      <header className="sales-outreach-toolbar">
        <div>
          <p className="eyebrow">SALES OUTREACH</p>
          <h1>{savedCode ? `Edit sales outreach ${savedCode}` : "Generate sales outreach"}</h1>
        </div>
        <div className="sales-outreach-actions">
          <Button onClick={closeForm}>Back to outreach</Button>
          <Button
            className="primary-button"
            data-tour="outreach-save"
            disabled={saving || !draft.leadId}
            onClick={() => void saveDraft()}
          >
            {saving ? "Saving…" : "Save"}
          </Button>
          <Button
            data-tour="outreach-preview-action"
            onClick={() =>
              previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          >
            Preview
          </Button>
          <button
            className="sales-outreach-send"
            data-tour="outreach-send"
            type="button"
            disabled={saving || !draft.leadId}
            onClick={() => void send()}
          >
            ➤ Send mail
          </button>
        </div>
      </header>
      <div className="sales-outreach-layout">
        <form className="sales-outreach-form" ref={formRef} onSubmit={save}>
          <section className="sales-outreach-card">
            <h2>Lead</h2>
            <label className="field">
              <span>Search lead</span>
              <input
                type="search"
                value={leadSearch}
                onChange={(event) => setLeadSearch(event.target.value)}
                placeholder="Name, email, mobile, organization or lead ID"
              />
            </label>
            <label className="field">
              <span>Select lead *</span>
              <select
                required
                data-tour="outreach-lead"
                value={draft.leadId}
                onChange={(event) => selectLead(event.target.value)}
              >
                <option value="">
                  {leads.length ? "Choose an existing lead" : "No leads available. Create a lead first."}
                </option>
                {filteredLeads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.id} · {lead.leadDetails?.firstName} {lead.leadDetails?.lastName}
                    {lead.leadDetails?.organization ? ` · ${lead.leadDetails.organization}` : ""}
                  </option>
                ))}
              </select>
            </label>
            {draft.leadId ? (
              <p className="sales-outreach-hint">
                Loaded lead {draft.leadId}. Recipient fields were filled from the lead and can still be edited.
              </p>
            ) : (
              <p className="sales-outreach-hint">
                Choose an existing lead first. Outreach cannot be created without a lead.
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
                          void updateImage(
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
                          onClick={() => void removeImage(key)}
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
                <span>Outreach no.</span>
                <input readOnly value={savedCode ?? unassignedNumber} />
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
                disabled={!draft.leadId}
                value={draft.recipientName}
                onChange={(event) => change("recipientName", event.target.value)}
              />
            </label>
            <label className="field">
              <span>Organization</span>
              <input
                maxLength={180}
                disabled={!draft.leadId}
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
                  disabled={!draft.leadId}
                  value={draft.email}
                  onChange={(event) => change("email", event.target.value)}
                />
              </label>
              <label className="field">
                <span>Mobile</span>
                <input
                  type="tel"
                  maxLength={40}
                  disabled={!draft.leadId}
                  value={draft.mobile}
                  onChange={(event) => change("mobile", event.target.value)}
                />
              </label>
            </div>
            <label className="field">
              <span>Contact person</span>
              <input
                maxLength={160}
                disabled={!draft.leadId}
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
                  {!!draft.currency && !demoCurrencyOptions.some((item) => item.code === draft.currency) && (
                    <option value={draft.currency}>{draft.currency}</option>
                  )}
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
              <Button onClick={() => void saveDefaults()}>Save as default for all sales outreach</Button>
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
                <Button onClick={() => void saveLibrary()}>Save attachment library</Button>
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
              {savedCode ?? unassignedNumber} · {draft.date || "Date"}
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
            Send mail saves this outreach, then opens a text and links draft in your mail app. Letterhead is
            shown in this preview only; the workspace does not send email, so mark the outreach as sent from
            its details once you have sent it.
          </p>
        </section>
      </div>
    </>
  );
}
