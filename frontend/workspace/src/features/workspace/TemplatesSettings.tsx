"use client";

import { useEffect, useState } from "react";
import { Button } from "@crms/ui";
import {
  fetchWorkspaceTemplates,
  saveWorkspaceTemplate,
  type WorkspaceTemplate,
} from "./workspace-customization-api";

export function TemplatesSettings({
  canConfigure,
  onNotify,
}: {
  canConfigure: boolean;
  onNotify: (message: string) => void;
}) {
  const [templates, setTemplates] = useState<WorkspaceTemplate[]>([]);
  const [selected, setSelected] = useState<WorkspaceTemplate["key"] | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [persisted, setPersisted] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void fetchWorkspaceTemplates(controller.signal)
      .then((response) => {
        setTemplates(response.templates);
        setPersisted(response.persisted);
        setError("");
      })
      .catch((failure: unknown) => {
        setError(failure instanceof Error ? failure.message : "Templates are unavailable.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const open = (template: WorkspaceTemplate) => {
    setSelected(template.key);
    setTitle(template.title);
    setBody(template.body);
  };

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const response = await saveWorkspaceTemplate(selected, title, body);
      setTemplates(response.templates);
      setPersisted(true);
      setError("");
      onNotify("Template saved");
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "The template could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="template-list">
      <p className="settings-note">
        {persisted
          ? "Saved templates stay with this company and load from the workspace database."
          : "Default templates are shown until this company saves them."}
      </p>
      {loading ? <p>Loading templates…</p> : null}
      {error ? (
        <p className="login-error" role="alert">
          {error}
        </p>
      ) : null}
      {templates.map((template) => (
        <div key={template.key}>
          <span className="template-icon">▤</span>
          <span>
            <strong>{template.title}</strong>
            <small>{template.updatedAt ? "Saved template" : "Default template"}</small>
          </span>
          <Button type="button" onClick={() => open(template)}>
            {canConfigure ? "Edit" : "Preview"}
          </Button>
        </div>
      ))}
      {selected ? (
        <div className="template-editor">
          <label className="field">
            <span>Title</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} disabled={!canConfigure} />
          </label>
          <label className="field">
            <span>Template text</span>
            <textarea value={body} onChange={(event) => setBody(event.target.value)} disabled={!canConfigure} rows={8} />
          </label>
          <p className="settings-note">Use placeholders such as {"{{company}}"}, {"{{lead}}"}, {"{{amount}}"}, and {"{{email}}"}.</p>
          {canConfigure ? (
            <Button className="primary-button" type="button" onClick={() => void save()} disabled={saving}>
              {saving ? "Saving…" : "Save template"}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
