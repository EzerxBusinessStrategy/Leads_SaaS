"use client";

import { useState } from "react";

import type { SectionDefinition, SectionDraft, SettingField } from "./settings-sections";

type Props = {
  definition: SectionDefinition;
  draft: SectionDraft;
  disabled: boolean;
  onChange: (name: string, value: string | null) => void;
  onError: (message: string) => void;
};

export function SettingsSectionForm({ definition, draft, disabled, onChange, onError }: Props) {
  return (
    <div className="settings-groups">
      {definition.groups.map((group) => (
        <fieldset className="settings-group" key={group.title} disabled={disabled}>
          <legend>{group.title}</legend>
          <div className="settings-fields">
            {group.fields.map((field) => (
              <SettingFieldControl
                key={field.key}
                field={field}
                sectionKey={definition.key}
                value={draft[field.key] ?? null}
                onChange={(value) => onChange(field.key, value)}
                onError={onError}
                taxDisabled={
                  definition.key === "invoice_rules" && field.key === "taxRatePercent" && draft.taxMode === "none"
                }
              />
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

type FieldProps = {
  field: SettingField;
  sectionKey: string;
  value: string | null;
  taxDisabled: boolean;
  onChange: (value: string | null) => void;
  onError: (message: string) => void;
};

function SettingFieldControl({ field, sectionKey, value, taxDisabled, onChange, onError }: FieldProps) {
  const id = `setting-${sectionKey}-${field.key}`;
  const helpId = field.help ? `${id}-help` : undefined;
  const className = field.wide ? "settings-field settings-field-wide" : "settings-field";
  const text = value ?? "";

  if (field.kind === "image") {
    return (
      <div className={`${className} settings-field-wide`}>
        <ImageField id={id} field={field} value={value} onChange={onChange} onError={onError} />
      </div>
    );
  }

  return (
    <div className={className}>
      <label htmlFor={id}>{field.label}</label>
      {field.kind === "textarea" ? (
        <textarea
          id={id}
          rows={3}
          value={text}
          maxLength={field.maxLength}
          aria-describedby={helpId}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : field.kind === "select" ? (
        <select id={id} value={text} aria-describedby={helpId} onChange={(event) => onChange(event.target.value)}>
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : field.kind === "color" ? (
        <div className="inv-color">
          <input
            type="color"
            aria-label={`${field.label} picker`}
            value={/^#[0-9A-Fa-f]{6}$/.test(text) ? text : "#1d4ed8"}
            onChange={(event) => onChange(event.target.value)}
          />
          <input id={id} value={text} maxLength={7} aria-describedby={helpId} onChange={(event) => onChange(event.target.value)} />
        </div>
      ) : field.kind === "number" ? (
        <div className="settings-number">
          <input
            id={id}
            type="number"
            inputMode="decimal"
            value={text}
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            disabled={taxDisabled}
            aria-describedby={helpId}
            onChange={(event) => onChange(event.target.value)}
          />
          {field.suffix && <span aria-hidden="true">{field.suffix}</span>}
        </div>
      ) : (
        <input
          id={id}
          type={field.kind}
          value={text}
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          aria-describedby={helpId}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {field.help && (
        <small id={helpId} className="settings-help">
          {field.help}
        </small>
      )}
    </div>
  );
}

function ImageField({
  id,
  field,
  value,
  onChange,
  onError,
}: {
  id: string;
  field: SettingField;
  value: string | null;
  onChange: (value: string | null) => void;
  onError: (message: string) => void;
}) {
  const [fileName, setFileName] = useState("");
  const limit = field.maxBytes ?? 180000;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > limit) {
      onError(`Upload a PNG, JPEG, or WebP ${field.label.toLowerCase()} smaller than ${Math.round(limit / 1000)} KB.`);
      return;
    }
    try {
      onChange(await readDataUrl(file));
      setFileName(file.name);
      onError("");
    } catch {
      onError(`The ${field.label.toLowerCase()} could not be read.`);
    }
  };

  return (
    <div className="inv-field">
      <span className="inv-label" id={`${id}-label`}>
        {field.label}
      </span>
      <div className="inv-uploader" aria-labelledby={`${id}-label`}>
        <input
          id={id}
          className="inv-uploader-input"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            void pick(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <span className="inv-uploader-thumb" aria-hidden="true">
          {value ? <img src={value} alt="" /> : "None"}
        </span>
        <span className="inv-uploader-text">
          <strong>{value ? fileName || "Image uploaded" : "No file selected"}</strong>
          <small>{field.help}</small>
        </span>
        <label className="inv-uploader-button" htmlFor={id}>
          {value ? "Replace" : "Upload"}
        </label>
        {value && (
          <button
            className="inv-uploader-remove"
            type="button"
            onClick={() => {
              onChange(null);
              setFileName("");
            }}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

function readDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Unable to read the file."));
    };
    reader.onerror = () => reject(new Error("Unable to read the file."));
    reader.readAsDataURL(file);
  });
}
