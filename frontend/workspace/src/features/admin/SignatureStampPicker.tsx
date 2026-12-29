"use client";

import { compactPngPreview, type SignatureStampRef } from "./signature-stamp";

export function SignatureStampPicker({
  stamps,
  value,
  onChange,
  emptyHint = "Upload signature stamps in Admin → Signatures.",
}: {
  stamps: SignatureStampRef[];
  value: string;
  onChange: (id: string) => void;
  emptyHint?: string;
}) {
  const selected = stamps.find((stamp) => stamp.id === value) ?? null;
  return (
    <div className="stamp-picker">
      <div className="stamp-picker-options" role="listbox" aria-label="Signature stamp">
        <button
          type="button"
          role="option"
          aria-selected={!value}
          className={`stamp-picker-option${!value ? " is-selected" : ""}`}
          onClick={() => onChange("")}
        >
          <span className="stamp-picker-none">No signature</span>
        </button>
        {stamps.map((stamp) => (
          <button
            type="button"
            role="option"
            aria-selected={value === stamp.id}
            key={stamp.id}
            className={`stamp-picker-option${value === stamp.id ? " is-selected" : ""}`}
            onClick={() => onChange(stamp.id)}
          >
            <span className="stamp-picker-preview">
              <img src={compactPngPreview(stamp.preview)} alt="" />
            </span>
            <strong>{stamp.label}</strong>
            {stamp.isDefault && <small>Default</small>}
          </button>
        ))}
      </div>
      {selected && (
        <div className="stamp-picker-selected">
          <span>Selected stamp</span>
          <img src={compactPngPreview(selected.preview)} alt={`${selected.label} signature`} />
        </div>
      )}
      {!stamps.length && <p className="settings-note">{emptyHint}</p>}
    </div>
  );
}
