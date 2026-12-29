"use client";

import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { Button } from "@crms/ui";
import { TenantApiError } from "../workspace/tenant-api";
import {
  deleteSignatureStamp,
  loadSignatureStamps,
  setDefaultSignatureStamp,
  uploadSignatureStamp,
  type ApiSignatureStamp,
} from "./admin-records";
import { compactPngPreview } from "./signature-stamp";

const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

async function readPngFile(file: File): Promise<{ preview: string } | { error: string }> {
  if (file.size > 2 * 1024 * 1024) return { error: "The PNG must be 2 MB or smaller." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length < 8 || pngMagic.some((value, index) => bytes[index] !== value)) {
    return { error: "Choose a PNG file." };
  }
  const preview = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("unreadable"));
    };
    reader.onerror = () => reject(new Error("unreadable"));
    reader.readAsDataURL(file);
  }).catch(() => "");
  if (!preview.startsWith("data:image/png;base64,")) return { error: "This PNG could not be read. Please choose it again." };
  return { preview };
}

export function SignatureManagement({
  stamps,
  onStampsChange,
}: {
  stamps: ApiSignatureStamp[];
  onStampsChange: (stamps: ApiSignatureStamp[]) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [label, setLabel] = useState("");
  const [makeDefault, setMakeDefault] = useState(false);
  const [fileName, setFileName] = useState("");
  const [localPreview, setLocalPreview] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [dragging, setDragging] = useState(false);

  const resetChooser = () => {
    setPendingFile(null);
    setFileName("");
    setLocalPreview("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const chooseFile = async (file: File | undefined) => {
    setNotice("");
    if (!file) {
      resetChooser();
      return;
    }
    const read = await readPngFile(file);
    if ("error" in read) {
      resetChooser();
      setError(read.error);
      return;
    }
    setError("");
    setPendingFile(file);
    setFileName(file.name);
    setLocalPreview(read.preview);
    if (!label.trim()) setLabel(file.name.replace(/\.png$/i, "").replace(/[_-]+/g, " ").slice(0, 80));
  };

  const uploadStamp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!label.trim()) {
      setError("Enter a name for this signature.");
      return;
    }
    if (!pendingFile || !localPreview) {
      setError("Choose a PNG file.");
      return;
    }
    setError("");
    setNotice("");
    setIsUploading(true);
    void uploadSignatureStamp({
      label: label.trim(),
      fileName: pendingFile.name,
      pngBase64: localPreview,
      isDefault: makeDefault || stamps.length === 0,
    })
      .then(() => loadSignatureStamps())
      .then((next) => {
        onStampsChange(next);
        setLabel("");
        setMakeDefault(false);
        resetChooser();
        setNotice("Signature saved. It is now available on quotations, proforma invoices, tax invoices, and challans.");
      })
      .catch((uploadError: unknown) => {
        setError(uploadError instanceof TenantApiError ? uploadError.message : "The signature could not be saved.");
      })
      .finally(() => setIsUploading(false));
  };

  const selectDefault = (id: string) => {
    setBusyId(id);
    setError("");
    void setDefaultSignatureStamp(id)
      .then(() => loadSignatureStamps())
      .then((next) => {
        onStampsChange(next);
        setNotice("Default signature updated.");
      })
      .catch((stampErrorValue: unknown) => {
        setError(
          stampErrorValue instanceof TenantApiError
            ? stampErrorValue.message
            : "The default signature could not be saved.",
        );
      })
      .finally(() => setBusyId(""));
  };

  const removeStamp = (stamp: ApiSignatureStamp) => {
    if (!window.confirm(`Delete “${stamp.label}”? Documents that already used it will keep the saved name, but the image will no longer print.`)) {
      return;
    }
    setBusyId(stamp.id);
    setError("");
    void deleteSignatureStamp(stamp.id)
      .then(() => loadSignatureStamps())
      .then((next) => {
        onStampsChange(next);
        setNotice(`Deleted ${stamp.label}.`);
      })
      .catch((stampErrorValue: unknown) => {
        setError(stampErrorValue instanceof TenantApiError ? stampErrorValue.message : "The signature could not be deleted.");
      })
      .finally(() => setBusyId(""));
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    void chooseFile(event.dataTransfer.files[0]);
  };

  return (
    <div className="signature-management">
      <header className="signature-heading">
        <span aria-hidden="true">✎</span>
        <div>
          <h2>PNG signature stamps</h2>
          <p>Upload a transparent PNG once, then pick it on quotations, proforma invoices, tax invoices, and delivery challans.</p>
        </div>
        <span className="signature-count">{stamps.length}</span>
      </header>

      <form className="signature-upload-form" onSubmit={uploadStamp}>
        <label
          className={`signature-dropzone${dragging ? " is-dragging" : ""}${localPreview ? " has-preview" : ""}`}
          onDragEnter={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input
            ref={fileRef}
            type="file"
            accept="image/png,.png"
            onChange={(event) => void chooseFile(event.target.files?.[0])}
          />
          {localPreview ? (
            <>
              <img src={localPreview} alt="Selected signature preview" />
              <strong>{fileName}</strong>
              <span>Click or drop another PNG to replace this file</span>
            </>
          ) : (
            <>
              <strong>Drop a PNG here, or click to choose a file</strong>
              <span>Transparent PNG · up to 2 MB · about 327 × 310 px works well</span>
            </>
          )}
        </label>
        <div className="signature-upload-fields">
          <label className="signature-field">
            <span>Signature name</span>
            <input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="e.g. Director"
              maxLength={80}
              required
            />
          </label>
          <label className="signature-default-choice">
            <input
              type="checkbox"
              checked={makeDefault || stamps.length === 0}
              disabled={stamps.length === 0}
              onChange={(event) => setMakeDefault(event.target.checked)}
            />
            Use as the default stamp on new documents
          </label>
          <Button className="primary-button signature-upload-button" type="submit" disabled={isUploading}>
            {isUploading ? "Uploading…" : "Upload signature"}
          </Button>
        </div>
        {error && (
          <p className="signature-error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="signature-notice" role="status">
            {notice}
          </p>
        )}
      </form>

      {stamps.length ? (
        <ul className="signature-grid">
          {stamps.map((stamp) => (
            <li key={stamp.id} className={`signature-card${stamp.isDefault ? " is-default" : ""}`}>
              <div className="signature-card-preview">
                <img src={compactPngPreview(stamp.preview)} alt={`${stamp.label} signature preview`} />
              </div>
              <div className="signature-card-body">
                <strong>{stamp.label}</strong>
                <code>{stamp.fileName}</code>
                {stamp.isDefault ? <span className="signature-default-badge">Default</span> : <span className="signature-card-spacer" />}
              </div>
              <div className="signature-card-actions">
                <Button
                  className="signature-text-action"
                  type="button"
                  disabled={stamp.isDefault || busyId === stamp.id}
                  onClick={() => selectDefault(stamp.id)}
                >
                  {stamp.isDefault ? "Default stamp" : "Set as default"}
                </Button>
                <Button
                  className="signature-text-action signature-delete-action"
                  type="button"
                  disabled={busyId === stamp.id}
                  onClick={() => removeStamp(stamp)}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="signature-empty-state">
          <strong>No signature stamps yet</strong>
          <p>Upload a PNG to use it on quotations, proforma invoices, tax invoices, and delivery challans.</p>
        </div>
      )}
    </div>
  );
}
