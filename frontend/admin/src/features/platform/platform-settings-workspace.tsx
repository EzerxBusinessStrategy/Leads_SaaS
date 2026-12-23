"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { InvoiceTemplatePanel } from "./invoice-template-panel";
import { loadPlatformBranding, setPlatformBrandingPreview } from "./platform-branding";
import { SettingsSectionForm } from "./settings-section-form";
import {
  formatSavedAt,
  isDirty,
  previewInvoiceNumber,
  readSettingSection,
  readSettingSections,
  sectionDefinition,
  sectionDefinitions,
  toPayload,
  type SectionDraft,
  type SettingSection,
  type SettingSectionKey,
} from "./settings-sections";

type SaveState = "idle" | "saving";

export function PlatformSettingsWorkspace({ setToast }: { setToast: (message: string) => void }) {
  const [saved, setSaved] = useState<SettingSection[] | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<SettingSectionKey, SectionDraft>>>({});
  const [active, setActive] = useState<SettingSectionKey>("profile");
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const response = await fetch("/api/platform/setting-sections", { cache: "no-store" });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const body: unknown = await response.json();
      const sections = readSettingSections(body);
      if (!response.ok || !sections) throw new Error(messageOf(body, "Platform settings are unavailable."));
      setSaved(sections);
      setDrafts({});
    } catch (error: unknown) {
      setLoadError(error instanceof Error ? error.message : "Platform settings are unavailable.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const savedByKey = useMemo(() => new Map((saved ?? []).map((section) => [section.key, section])), [saved]);
  const dirtyKeys = useMemo(
    () =>
      sectionDefinitions
        .map((definition) => definition.key)
        .filter((key) => {
          const draft = drafts[key];
          const stored = savedByKey.get(key);
          return Boolean(draft && stored && isDirty(draft, stored.values));
        }),
    [drafts, savedByKey],
  );

  useEffect(() => {
    if (dirtyKeys.length === 0) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirtyKeys.length]);

  // Show profile and branding edits in the console header and sidebar as they are typed.
  useEffect(() => {
    if (!saved) return;
    const profile = drafts.profile ?? savedByKey.get("profile")?.values;
    const branding = drafts.branding ?? savedByKey.get("branding")?.values;
    const productName = profile?.productName?.trim() ?? "";
    const accent = branding?.accentColor ?? "";
    setPlatformBrandingPreview({
      productName: productName || savedByKey.get("profile")?.values.productName?.trim() || "CRMS",
      accentColor: /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : "#2257a6",
      logoDataUrl: branding?.logoDataUrl ?? null,
      faviconDataUrl: branding?.faviconDataUrl ?? null,
    });
  }, [saved, drafts, savedByKey]);

  useEffect(
    () => () => {
      setPlatformBrandingPreview(null);
      void loadPlatformBranding();
    },
    [],
  );

  const definition = sectionDefinition(active);
  const stored = savedByKey.get(active);
  const draft = drafts[active] ?? stored?.values;
  const dirty = dirtyKeys.includes(active);
  const saving = saveState === "saving";

  const select = (key: SettingSectionKey) => {
    setActive(key);
    setFormError("");
    setConflict(false);
  };

  const change = (name: string, value: string | null) => {
    if (!stored || !draft) return;
    setFormError("");
    setDrafts((current) => ({ ...current, [active]: { ...(current[active] ?? stored.values), [name]: value } }));
  };

  const discard = () => {
    setFormError("");
    setConflict(false);
    setDrafts((current) => {
      const next = { ...current };
      delete next[active];
      return next;
    });
  };

  const save = async () => {
    if (!stored || !draft || !dirty) return;
    setSaveState("saving");
    setFormError("");
    try {
      const response = await fetch(`/api/platform/setting-sections/${active}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: toPayload(active, draft), expectedVersion: stored.version }),
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const body: unknown = await response.json();
      if (response.status === 409) {
        setConflict(true);
        setFormError(messageOf(body, "These settings were changed by someone else."));
        return;
      }
      const section = readSettingSection(body && typeof body === "object" && "section" in body ? body.section : null);
      if (!response.ok || !section) throw new Error(messageOf(body, "Settings could not be saved."));
      setSaved((current) => (current ?? []).map((item) => (item.key === section.key ? section : item)));
      setDrafts((current) => {
        const next = { ...current };
        delete next[section.key];
        return next;
      });
      setConflict(false);
      setToast(`${definition.title} saved.`);
    } catch (error: unknown) {
      setFormError(error instanceof Error ? error.message : "Settings could not be saved.");
    } finally {
      setSaveState("idle");
    }
  };

  return (
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">
        <ul>
          {sectionDefinitions.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                className={item.key === active ? "settings-nav-item settings-nav-active" : "settings-nav-item"}
                aria-current={item.key === active ? "page" : undefined}
                onClick={() => select(item.key)}
              >
                <span>{item.navLabel}</span>
                {dirtyKeys.includes(item.key) && <em>Unsaved</em>}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="settings-content">
        {loadError ? (
          <section className="panel settings-card" role="alert">
            <h3>Settings are unavailable</h3>
            <p className="settings-card-note">{loadError}</p>
            <button className="secondary-button" type="button" onClick={() => void load()}>
              Try again
            </button>
          </section>
        ) : !saved || !draft || !stored ? (
          <section className="panel settings-card">
            <p className="tenant-module-empty">Loading platform settings.</p>
          </section>
        ) : (
          <>
            <section className="panel settings-card" aria-labelledby="settings-section-title">
              <header className="settings-card-header">
                <div>
                  <h3 id="settings-section-title">{definition.title}</h3>
                </div>
                <p className="settings-saved-at">
                  {stored.version === 0
                    ? "Using defaults. Not saved yet."
                    : `Last saved ${formatSavedAt(stored.updatedAt)}${stored.updatedBy ? ` by ${stored.updatedBy}` : ""}`}
                </p>
              </header>
              {active === "invoice_rules" && (
                <p className="settings-preview">
                  Next invoice number example: <strong>{previewInvoiceNumber("INV-", draft) || "Check the numbering fields"}</strong>{" "}
                  (uses the prefix from the invoice template).
                </p>
              )}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void save();
                }}
              >
                <SettingsSectionForm
                  definition={definition}
                  draft={draft}
                  disabled={saving}
                  onChange={change}
                  onError={setFormError}
                />
                {formError && (
                  <p className="setting-form-error" role="alert">
                    {formError}
                  </p>
                )}
                <footer className="settings-footer">
                  {conflict ? (
                    <button className="secondary-button" type="button" onClick={() => void load()}>
                      Reload latest settings
                    </button>
                  ) : (
                    <>
                      <button className="secondary-button" type="button" disabled={!dirty || saving} onClick={discard}>
                        Discard changes
                      </button>
                      <button className="primary-button" type="submit" disabled={!dirty || saving}>
                        {saving ? "Saving..." : "Save changes"}
                      </button>
                    </>
                  )}
                </footer>
              </form>
            </section>
            {active === "invoice_rules" && <InvoiceTemplatePanel setToast={setToast} />}
          </>
        )}
      </div>
    </div>
  );
}

function messageOf(value: unknown, fallback: string) {
  return value && typeof value === "object" && "message" in value && typeof value.message === "string"
    ? value.message
    : fallback;
}
