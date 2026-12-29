"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type ChangeEvent,
} from "react";
import { Button } from "@crms/ui";
import styles from "./AppearanceStudio.module.css";
import {
  appearanceValidationErrors,
  contrastRatio,
  contrastingTextColor,
  defaultTenantAppearance,
  fontStackFor,
  tenantFontScale,
  tenantFontSizePixels,
  hexToRgb,
  parseColorInput,
  parseTenantAppearance,
  rgbToHsl,
  validateAppearanceAssetFile,
  type AppearanceAssetChanges,
  type AppearanceAssetUrls,
  type TenantAppearance,
  type TenantAssetKind,
} from "./appearance-theme";

type StudioProps = {
  tenantKey: string;
  tenantName: string;
  appearance: TenantAppearance;
  assetUrls: AppearanceAssetUrls;
  onApply: (
    appearance: TenantAppearance,
    assetChanges: AppearanceAssetChanges,
  ) => void | Promise<void>;
  onReset: () => void | Promise<void>;
  notify: (message: string) => void;
};

type PrimaryColorDraft = { hex: string; rgb: string; hsl: string };
type ColorKey =
  | "primaryColor"
  | "accentColor"
  | "backgroundColor"
  | "surfaceColor"
  | "textColor"
  | "mutedTextColor"
  | "borderColor"
  | "sidebarBackground"
  | "sidebarForeground"
  | "headerBackground"
  | "activeNavigationBackground"
  | "primaryButtonColor"
  | "overlayColor";

const appearanceDraftPrefix = "crms-appearance-draft-v1:";

function readableRgb(value: string) {
  const rgb = hexToRgb(value);
  return rgb ? `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` : "";
}

function readableHsl(value: string) {
  const rgb = hexToRgb(value);
  if (!rgb) return "";
  const hsl = rgbToHsl(rgb);
  return `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
}

function makeColorDraft(value: string): PrimaryColorDraft {
  return { hex: value, rgb: readableRgb(value), hsl: readableHsl(value) };
}

function radiusFor(appearance: TenantAppearance) {
  switch (appearance.cornerPreset) {
    case "rectangular":
      return 0;
    case "rounded":
      return 14;
    case "fully-rounded":
      return 24;
    case "custom":
      return appearance.customBorderRadius;
    default:
      return 9;
  }
}

function colorBackgroundStyle(color: string): CSSProperties {
  return { backgroundColor: color };
}

export default function AppearanceStudio({
  tenantKey,
  tenantName,
  appearance,
  assetUrls,
  onApply,
  onReset,
  notify,
}: StudioProps) {
  const idPrefix = useId();
  const storageKey = `${appearanceDraftPrefix}${encodeURIComponent(tenantKey)}`;
  const appearanceFingerprint = JSON.stringify(appearance);
  const fallback = useMemo(
    () => defaultTenantAppearance(tenantName, appearance.primaryColor),
    [appearance.primaryColor, tenantName],
  );
  const [draft, setDraft] = useState<TenantAppearance>(appearance);
  const [assetChanges, setAssetChanges] = useState<AppearanceAssetChanges>({});
  const [localAssetUrls, setLocalAssetUrls] = useState<Partial<Record<TenantAssetKind, string>>>(
    {},
  );
  const [loadedTenantKey, setLoadedTenantKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [systemPrefersDark, setSystemPrefersDark] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [colorDraft, setColorDraft] = useState<PrimaryColorDraft>(() =>
    makeColorDraft(appearance.primaryColor),
  );
  const [storageIssue, setStorageIssue] = useState("");

  useEffect(() => {
    let saved: unknown;
    try {
      const serialized = window.localStorage.getItem(storageKey);
      saved = serialized ? JSON.parse(serialized) : appearance;
      setStorageIssue("");
    } catch {
      saved = appearance;
      setStorageIssue("Browser storage is unavailable. Draft changes will stay on this page.");
    }
    setDraft(parseTenantAppearance(saved, fallback));
    setAssetChanges({});
    setValidationErrors([]);
    setColorDraft(makeColorDraft(parseTenantAppearance(saved, fallback).primaryColor));
    setLoadedTenantKey(tenantKey);
  }, [appearanceFingerprint, fallback, storageKey, tenantKey]);

  useEffect(() => {
    if (loadedTenantKey !== tenantKey) return;
    if (JSON.stringify(draft) === appearanceFingerprint && Object.keys(assetChanges).length === 0) {
      window.localStorage.removeItem(storageKey);
      return;
    }
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(draft));
      setStorageIssue("");
    } catch {
      setStorageIssue("Browser storage is unavailable. Draft changes will stay on this page.");
    }
  }, [appearanceFingerprint, assetChanges, draft, loadedTenantKey, storageKey, tenantKey]);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const updatePreference = () => setSystemPrefersDark(preference.matches);
    updatePreference();
    preference.addEventListener("change", updatePreference);
    return () => preference.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    const next: Partial<Record<TenantAssetKind, string>> = {};
    const files: [TenantAssetKind, File | null | undefined][] = [
      ["logo", assetChanges.logo],
      ["favicon", assetChanges.favicon],
      ["background", assetChanges.background],
    ];
    for (const [kind, file] of files)
      if (file instanceof File) next[kind] = URL.createObjectURL(file);
    setLocalAssetUrls(next);
    return () => Object.values(next).forEach((url) => url && URL.revokeObjectURL(url));
  }, [assetChanges.background, assetChanges.favicon, assetChanges.logo]);

  const update = useCallback(
    <K extends keyof TenantAppearance>(key: K, value: TenantAppearance[K]) => {
      setDraft((current) => ({ ...current, [key]: value }));
      setValidationErrors([]);
    },
    [],
  );

  const updatePrimaryColor = useCallback((raw: string, format: keyof PrimaryColorDraft) => {
    setColorDraft((current) => ({ ...current, [format]: raw }));
    const parsed = parseColorInput(raw);
    if (parsed) {
      setDraft((current) => ({
        ...current,
        primaryColor: parsed,
        accentColor: parsed,
        primaryButtonColor: parsed,
      }));
      setColorDraft(makeColorDraft(parsed));
      setValidationErrors([]);
    }
  }, []);

  const updateColor = useCallback(
    (key: ColorKey, raw: string) => {
      const parsed = parseColorInput(raw);
      if (parsed) update(key, parsed);
    },
    [update],
  );

  const setImage = (kind: TenantAssetKind, file: File | null) => {
    if (file) {
      const issue = validateAppearanceAssetFile(file, kind);
      if (issue) {
        notify(issue);
        return;
      }
    }
    const field =
      kind === "logo" ? "logoAssetId" : kind === "favicon" ? "faviconAssetId" : "backgroundAssetId";
    setAssetChanges((current) => ({ ...current, [kind]: file }));
    setDraft((current) => ({
      ...current,
      [field]: file ? current[field] : null,
      ...(kind === "background" ? { backgroundType: file ? "image" : "solid" } : {}),
    }));
    setValidationErrors([]);
  };

  const chooseImage = (kind: TenantAssetKind) => (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (file) setImage(kind, file);
  };

  const cancelDraft = () => {
    const original = parseTenantAppearance(appearance, fallback);
    setDraft(original);
    setColorDraft(makeColorDraft(original.primaryColor));
    setAssetChanges({});
    setValidationErrors([]);
    try {
      window.localStorage.removeItem(storageKey);
      setStorageIssue("");
    } catch {
      setStorageIssue("Browser storage is unavailable. Draft changes will stay on this page.");
    }
    notify("Appearance draft discarded.");
  };

  const resetTheme = async () => {
    setSaving(true);
    try {
      await onReset();
      const reset = defaultTenantAppearance(tenantName, "#2358A7");
      setDraft(reset);
      setColorDraft(makeColorDraft(reset.primaryColor));
      setAssetChanges({ logo: null, favicon: null, background: null });
      setValidationErrors([]);
      window.localStorage.removeItem(storageKey);
      notify("Workspace appearance restored to defaults.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not reset workspace appearance.");
    } finally {
      setSaving(false);
    }
  };

  const changesForApply = (): AppearanceAssetChanges => {
    const changes = { ...assetChanges };
    if (!Object.hasOwn(changes, "logo") && appearance.logoAssetId && !draft.logoAssetId)
      changes.logo = null;
    if (!Object.hasOwn(changes, "favicon") && appearance.faviconAssetId && !draft.faviconAssetId)
      changes.favicon = null;
    if (
      !Object.hasOwn(changes, "background") &&
      appearance.backgroundAssetId &&
      !draft.backgroundAssetId
    )
      changes.background = null;
    return changes;
  };

  const apply = async () => {
    const candidate = parseTenantAppearance(draft, fallback);
    const errors = appearanceValidationErrors(candidate);
    if (
      !parseColorInput(colorDraft.hex) ||
      !parseColorInput(colorDraft.rgb) ||
      !parseColorInput(colorDraft.hsl)
    ) {
      errors.push("Enter valid HEX, RGB, and HSL values for the primary color.");
    }
    setValidationErrors(errors);
    if (errors.length) {
      notify("Fix the highlighted appearance settings before applying.");
      return;
    }
    setSaving(true);
    try {
      await onApply(candidate, changesForApply());
      window.localStorage.removeItem(storageKey);
      setAssetChanges({});
      setDraft(candidate);
      notify("Appearance saved and applied for this company.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not apply workspace appearance.");
    } finally {
      setSaving(false);
    }
  };

  const logoUrl =
    localAssetUrls.logo ?? (draft.logoAssetId ? assetUrls[draft.logoAssetId] : undefined);
  const faviconUrl =
    localAssetUrls.favicon ?? (draft.faviconAssetId ? assetUrls[draft.faviconAssetId] : undefined);
  const selectedBackgroundUrl =
    localAssetUrls.background ??
    (draft.backgroundAssetId ? assetUrls[draft.backgroundAssetId] : undefined);
  const backgroundUrl = draft.backgroundType === "image" ? selectedBackgroundUrl : undefined;
  const previewIsDark =
    draft.themeMode === "dark" || (draft.themeMode === "system" && systemPrefersDark);
  const previewColors = previewIsDark
    ? {
        background: "#111A27",
        surface: "#1A2738",
        text: "#E5EDF7",
        muted: "#A7B5C6",
        border: "#354357",
        sidebar: "#172334",
        sidebarText: "#DBE5F0",
        header: "#1A2738",
        activeNavigation: "#263B55",
      }
    : {
        background: draft.backgroundColor,
        surface: draft.surfaceColor,
        text: draft.textColor,
        muted: draft.mutedTextColor,
        border: draft.borderColor,
        sidebar: draft.sidebarBackground,
        sidebarText: draft.sidebarForeground,
        header: draft.headerBackground,
        activeNavigation: draft.activeNavigationBackground,
      };
  const backgroundStyle = backgroundUrl
    ? {
        backgroundImage: `linear-gradient(${draft.overlayColor}${Math.round(
          draft.overlayOpacity * 255,
        )
          .toString(16)
          .padStart(2, "0")}, ${draft.overlayColor}${Math.round(draft.overlayOpacity * 255)
          .toString(16)
          .padStart(2, "0")}), url("${backgroundUrl}")`,
        backgroundPosition: draft.backgroundPosition,
        backgroundSize: draft.backgroundFit,
      }
    : { backgroundColor: draft.backgroundColor };
  const previewStyle = {
    "--studio-background": draft.backgroundColor,
    "--studio-surface": draft.surfaceColor,
    "--studio-text": draft.textColor,
    "--studio-muted": draft.mutedTextColor,
    "--studio-border": draft.borderColor,
    "--studio-primary": draft.primaryColor,
    "--studio-button": draft.primaryButtonColor,
    "--studio-sidebar": draft.sidebarBackground,
    "--studio-header": draft.headerBackground,
    "--studio-active-nav": draft.activeNavigationBackground,
    "--studio-font": fontStackFor(draft.fontFamily),
    "--studio-font-size": `${tenantFontSizePixels[draft.fontSize]}px`,
    "--studio-font-scale": String(tenantFontScale(draft.fontSize)),
    "--studio-font-weight": draft.bodyFontWeight,
    "--studio-heading-weight": draft.headingFontWeight,
    "--studio-radius": `${radiusFor(draft)}px`,
    "--studio-density":
      draft.density === "compact" ? "8px" : draft.density === "spacious" ? "16px" : "12px",
  } as CSSProperties;
  const previewImageStyle = {
    ...backgroundStyle,
    opacity: draft.backgroundOpacity,
    filter: `blur(${draft.backgroundBlur}px)`,
  } as CSSProperties;
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <div className={styles.studio} style={previewStyle}>
      <style>{`@media (max-width: 940px) { .${styles.studio} .${styles.columns} { grid-template-columns: 1fr; } .${styles.studio} .${styles.previewColumn} { position: static; } }`}</style>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>THEME &amp; BRANDING</p>
          <h2>Theme &amp; Branding Studio</h2>
          <p className={styles.pageDescription}>
            Customize {tenantName}&apos;s workspace and review the changes before applying them.
          </p>
        </div>
        <span className={styles.localBadge}>Company appearance</span>
      </header>

      <div className={styles.actions}>
        <span className={styles.draftNote} role="status">
          Draft stays in this browser until you save it to the company.
        </span>
        <div className={styles.actionButtons}>
          <Button type="button" onClick={cancelDraft} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => void resetTheme()}
            disabled={saving}
            className={styles.resetButton}
          >
            Restore defaults
          </Button>
          <Button
            type="button"
            onClick={() => void apply()}
            disabled={saving}
            className={styles.applyButton}
          >
            {saving ? "Applying…" : "Save & apply"}
          </Button>
        </div>
      </div>
      {storageIssue && (
        <p className={styles.storageWarning} role="status">
          {storageIssue}
        </p>
      )}
      {validationErrors.length > 0 && (
        <div className={styles.validationSummary} role="alert" aria-live="assertive">
          <strong>Review these settings before applying:</strong>
          <ul>
            {validationErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.columns}>
        <div className={styles.editor}>
          <section className={styles.section} aria-labelledby={id("branding-title")}>
            <div className={styles.sectionHeading}>
              <div>
                <h2 id={id("branding-title")}>Company branding</h2>
                <p>Set the company name and brand images used in the workspace.</p>
              </div>
            </div>
            <div className={styles.formGrid}>
              <label className={styles.field} htmlFor={id("workspace-name")}>
                <span>Workspace name</span>
                <input
                  id={id("workspace-name")}
                  maxLength={120}
                  value={draft.workspaceDisplayName}
                  onChange={(event) => update("workspaceDisplayName", event.target.value)}
                />
              </label>
              <div className={styles.fileField}>
                <span className={styles.fieldLabel}>Company logo</span>
                <div className={styles.assetRow}>
                  <div className={styles.assetPreview}>
                    {logoUrl ? (
                      <img src={logoUrl} alt="Company logo preview" />
                    ) : (
                      <span aria-hidden="true">
                        {draft.workspaceDisplayName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <label className={styles.uploadButton} htmlFor={id("logo-file")}>
                    Upload logo
                    <input
                      id={id("logo-file")}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={chooseImage("logo")}
                    />
                  </label>
                  {(logoUrl || draft.logoAssetId) && (
                    <Button
                      type="button"
                      onClick={() => setImage("logo", null)}
                      className={styles.quietButton}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <small>PNG, JPEG or WebP; up to 2 MB.</small>
              </div>
              <div className={styles.fileField}>
                <span className={styles.fieldLabel}>Favicon</span>
                <div className={styles.assetRow}>
                  <div className={`${styles.assetPreview} ${styles.faviconPreview}`}>
                    {faviconUrl ? (
                      <img src={faviconUrl} alt="Favicon preview" />
                    ) : (
                      <span aria-hidden="true">
                        {draft.workspaceDisplayName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <label className={styles.uploadButton} htmlFor={id("favicon-file")}>
                    Upload favicon
                    <input
                      id={id("favicon-file")}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={chooseImage("favicon")}
                    />
                  </label>
                  {(faviconUrl || draft.faviconAssetId) && (
                    <Button
                      type="button"
                      onClick={() => setImage("favicon", null)}
                      className={styles.quietButton}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <small>PNG, JPEG or WebP; up to 2 MB.</small>
              </div>
            </div>
          </section>

          <section className={styles.section} aria-labelledby={id("colors-title")}>
            <div className={styles.sectionHeading}>
              <div>
                <h2 id={id("colors-title")}>Theme colors</h2>
                <p>
                  Use a preset or enter a precise color. Text contrast is checked before applying.
                </p>
              </div>
            </div>
            <div className={styles.palette} aria-label="Brand color presets">
              {[
                "#2358A7",
                "#C90F24",
                "#167953",
                "#6843A6",
                "#B85A2A",
                "#172B43",
                "#0795AE",
                "#D52D76",
              ].map((color) => (
                <button
                  key={color}
                  type="button"
                  className={styles.swatch}
                  style={{ backgroundColor: color }}
                  aria-label={`Use ${color} brand palette`}
                  aria-pressed={draft.primaryColor === color}
                  onClick={() => updatePrimaryColor(color, "hex")}
                />
              ))}
            </div>
            <div className={styles.formGrid}>
              <label className={styles.field} htmlFor={id("brand-color")}>
                <span>Primary color</span>
                <div className={styles.colorControl}>
                  <input
                    id={id("brand-color")}
                    type="color"
                    value={draft.primaryColor}
                    onChange={(event) => updatePrimaryColor(event.target.value, "hex")}
                  />
                  <span>{draft.primaryColor}</span>
                </div>
              </label>
              <label className={styles.field} htmlFor={id("brand-hex")}>
                <span>Custom HEX</span>
                <input
                  id={id("brand-hex")}
                  value={colorDraft.hex}
                  onChange={(event) => updatePrimaryColor(event.target.value, "hex")}
                  aria-invalid={!parseColorInput(colorDraft.hex)}
                />
              </label>
              <label className={styles.field} htmlFor={id("brand-rgb")}>
                <span>RGB color</span>
                <input
                  id={id("brand-rgb")}
                  value={colorDraft.rgb}
                  onChange={(event) => updatePrimaryColor(event.target.value, "rgb")}
                  aria-invalid={!parseColorInput(colorDraft.rgb)}
                />
              </label>
              <label className={styles.field} htmlFor={id("brand-hsl")}>
                <span>HSL color</span>
                <input
                  id={id("brand-hsl")}
                  value={colorDraft.hsl}
                  onChange={(event) => updatePrimaryColor(event.target.value, "hsl")}
                  aria-invalid={!parseColorInput(colorDraft.hsl)}
                />
              </label>
            </div>
            <div className={styles.colorGrid}>
              {(
                [
                  ["accentColor", "Accent color"],
                  ["backgroundColor", "Workspace background"],
                  ["surfaceColor", "Surface"],
                  ["textColor", "Text"],
                  ["mutedTextColor", "Muted text"],
                  ["borderColor", "Borders"],
                  ["primaryButtonColor", "Button background"],
                ] as [ColorKey, string][]
              ).map(([key, label]) => (
                <label key={key} className={styles.colorField}>
                  <span>{label}</span>
                  <div className={styles.colorControl}>
                    <input
                      type="color"
                      value={draft[key]}
                      aria-label={`${label} color`}
                      onChange={(event) => updateColor(key, event.target.value)}
                    />
                    <code>{draft[key]}</code>
                  </div>
                </label>
              ))}
            </div>
            <p className={styles.contrastNote}>
              Text contrast: {contrastRatioLabel(draft.textColor, draft.backgroundColor)} on the
              workspace, {contrastRatioLabel(draft.textColor, draft.surfaceColor)} on surfaces, and{" "}
              {contrastRatioLabel(draft.sidebarForeground, draft.sidebarBackground)} on the sidebar;
              {" "}{contrastRatioLabel(draft.textColor, draft.activeNavigationBackground)} on active
              navigation and {contrastRatioLabel("#FFFFFF", draft.primaryButtonColor)} on buttons.
            </p>
          </section>

          <section className={styles.section} aria-labelledby={id("background-title")}>
            <div className={styles.sectionHeading}>
              <div>
                <h2 id={id("background-title")}>Background</h2>
                <p>Choose a solid color or a company image for the workspace preview.</p>
              </div>
            </div>
            <div className={styles.segmented} role="group" aria-label="Workspace background type">
              {(["solid", "image"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={draft.backgroundType === type}
                  className={draft.backgroundType === type ? styles.selectedOption : ""}
                  onClick={() => update("backgroundType", type)}
                >
                  {type === "solid" ? "Solid color" : "Image"}
                </button>
              ))}
            </div>
            {draft.backgroundType === "image" && (
              <div className={styles.formGrid}>
                <div className={styles.fileField}>
                  <span className={styles.fieldLabel}>Background image</span>
                  <div className={styles.assetRow}>
                    <label className={styles.uploadButton} htmlFor={id("background-file")}>
                      Upload background
                      <input
                        id={id("background-file")}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={chooseImage("background")}
                      />
                    </label>
                    {(selectedBackgroundUrl || draft.backgroundAssetId) && (
                      <Button
                        type="button"
                        onClick={() => setImage("background", null)}
                        className={styles.quietButton}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                  <small>PNG, JPEG or WebP; up to 5 MB.</small>
                </div>
                <label className={styles.field} htmlFor={id("background-position")}>
                  <span>Position</span>
                  <select
                    id={id("background-position")}
                    value={draft.backgroundPosition}
                    onChange={(event) =>
                      update(
                        "backgroundPosition",
                        event.target.value as TenantAppearance["backgroundPosition"],
                      )
                    }
                  >
                    <option value="center">Center</option>
                    <option value="top">Top</option>
                    <option value="bottom">Bottom</option>
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                  </select>
                </label>
                <label className={styles.field} htmlFor={id("background-fit")}>
                  <span>Image fit</span>
                  <select
                    id={id("background-fit")}
                    value={draft.backgroundFit}
                    onChange={(event) =>
                      update(
                        "backgroundFit",
                        event.target.value as TenantAppearance["backgroundFit"],
                      )
                    }
                  >
                    <option value="cover">Fill area</option>
                    <option value="contain">Fit image</option>
                  </select>
                </label>
                <label className={styles.field} htmlFor={id("background-scope")}>
                  <span>Apply background to</span>
                  <select
                    id={id("background-scope")}
                    value={draft.backgroundScope}
                    onChange={(event) =>
                      update(
                        "backgroundScope",
                        event.target.value as TenantAppearance["backgroundScope"],
                      )
                    }
                  >
                    <option value="workspace">Full workspace</option>
                    <option value="dashboard">Dashboard area</option>
                  </select>
                </label>
                <RangeField
                  id={id("background-opacity")}
                  label="Image opacity"
                  value={draft.backgroundOpacity}
                  min={0}
                  max={1}
                  step={0.05}
                  display={`${Math.round(draft.backgroundOpacity * 100)}%`}
                  onChange={(value) => update("backgroundOpacity", value)}
                />
                <label className={styles.field} htmlFor={id("overlay-color")}>
                  <span>Overlay color</span>
                  <div className={styles.colorControl}>
                    <input
                      id={id("overlay-color")}
                      type="color"
                      value={draft.overlayColor}
                      onChange={(event) => updateColor("overlayColor", event.target.value)}
                    />
                    <span>{draft.overlayColor}</span>
                  </div>
                </label>
                <RangeField
                  id={id("overlay-opacity")}
                  label="Overlay opacity"
                  value={draft.overlayOpacity}
                  min={0}
                  max={1}
                  step={0.05}
                  display={`${Math.round(draft.overlayOpacity * 100)}%`}
                  onChange={(value) => update("overlayOpacity", value)}
                />
                <RangeField
                  id={id("background-blur")}
                  label="Background blur"
                  value={draft.backgroundBlur}
                  min={0}
                  max={20}
                  step={1}
                  display={`${draft.backgroundBlur}px`}
                  onChange={(value) => update("backgroundBlur", value)}
                />
              </div>
            )}
          </section>

          <section className={styles.section} aria-labelledby={id("type-title")}>
            <div className={styles.sectionHeading}>
              <div>
                <h2 id={id("type-title")}>Typography</h2>
                <p>Choose a local or system font and set readable weights.</p>
              </div>
            </div>
            <div className={styles.formGrid}>
              <label className={styles.field} htmlFor={id("font-family")}>
                <span>Font family</span>
                <select
                  id={id("font-family")}
                  value={draft.fontFamily}
                  onChange={(event) =>
                    update("fontFamily", event.target.value as TenantAppearance["fontFamily"])
                  }
                >
                  {[
                    "system",
                    "Inter",
                    "Poppins",
                    "Roboto",
                    "Open Sans",
                    "Lato",
                    "Montserrat",
                    "Manrope",
                    "DM Sans",
                    "Plus Jakarta Sans",
                    "Nunito Sans",
                    "Source Sans 3",
                    "IBM Plex Sans",
                    "Work Sans",
                    "Outfit",
                    "Urbanist",
                    "Arial",
                    "Verdana",
                    "Georgia",
                  ].map((font) => (
                    <option key={font} value={font}>
                      {font === "system" ? "System default" : font}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field} htmlFor={id("font-size")}>
                <span>Font size</span>
                <select
                  id={id("font-size")}
                  value={draft.fontSize}
                  onChange={(event) =>
                    update("fontSize", event.target.value as TenantAppearance["fontSize"])
                  }
                >
                  <option value="small">Small</option>
                  <option value="medium">Medium</option>
                  <option value="large">Large</option>
                  <option value="extra-large">Extra large</option>
                </select>
              </label>
              <label className={styles.field} htmlFor={id("body-weight")}>
                <span>Body font weight</span>
                <select
                  id={id("body-weight")}
                  value={draft.bodyFontWeight}
                  onChange={(event) =>
                    update(
                      "bodyFontWeight",
                      Number(event.target.value) as TenantAppearance["bodyFontWeight"],
                    )
                  }
                >
                  {[400, 500, 600].map((weight) => (
                    <option key={weight} value={weight}>
                      {weight}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field} htmlFor={id("heading-weight")}>
                <span>Heading font weight</span>
                <select
                  id={id("heading-weight")}
                  value={draft.headingFontWeight}
                  onChange={(event) =>
                    update(
                      "headingFontWeight",
                      Number(event.target.value) as TenantAppearance["headingFontWeight"],
                    )
                  }
                >
                  {[500, 600, 700].map((weight) => (
                    <option key={weight} value={weight}>
                      {weight}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className={styles.section} aria-labelledby={id("layout-title")}>
            <div className={styles.sectionHeading}>
              <div>
                <h2 id={id("layout-title")}>Layout and components</h2>
                <p>Adjust control corners and the amount of space between workspace items.</p>
              </div>
            </div>
            <fieldset className={styles.choiceFieldset}>
              <legend>Component corner style</legend>
              <div className={styles.choiceGrid}>
                {(
                  [
                    ["rectangular", "Rectangular"],
                    ["default", "Default"],
                    ["rounded", "Rounded"],
                    ["fully-rounded", "Fully rounded"],
                    ["custom", "Custom"],
                  ] as [TenantAppearance["cornerPreset"], string][]
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={draft.cornerPreset === value ? styles.selectedOption : ""}
                    aria-pressed={draft.cornerPreset === value}
                    onClick={() => update("cornerPreset", value)}
                  >
                    <span
                      className={styles.shapeSample}
                      style={{
                        borderRadius:
                          value === "rectangular"
                            ? 0
                            : value === "default"
                              ? 5
                              : value === "rounded"
                                ? 11
                                : value === "fully-rounded"
                                  ? 20
                                  : `${draft.customBorderRadius}px`,
                        backgroundColor: draft.primaryColor,
                      }}
                    />
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            {draft.cornerPreset === "custom" && (
              <RangeField
                id={id("custom-radius")}
                label="Custom corner radius"
                value={draft.customBorderRadius}
                min={0}
                max={32}
                step={1}
                display={`${draft.customBorderRadius}px`}
                onChange={(value) => update("customBorderRadius", value)}
              />
            )}
            <fieldset className={styles.choiceFieldset}>
              <legend>Layout density</legend>
              <div className={styles.segmented}>
                {(["compact", "comfortable", "spacious"] as const).map((density) => (
                  <button
                    key={density}
                    type="button"
                    aria-pressed={draft.density === density}
                    className={draft.density === density ? styles.selectedOption : ""}
                    onClick={() => update("density", density)}
                  >
                    {density[0]!.toUpperCase() + density.slice(1)}
                  </button>
                ))}
              </div>
            </fieldset>
          </section>

          <section className={styles.section} aria-labelledby={id("sidebar-title")}>
            <div className={styles.sectionHeading}>
              <div>
                <h2 id={id("sidebar-title")}>Sidebar and theme mode</h2>
                <p>Configure navigation surfaces and the preferred color mode.</p>
              </div>
            </div>
            <div className={styles.formGrid}>
              <label className={styles.field} htmlFor={id("sidebar-color")}>
                <span>Sidebar background</span>
                <div className={styles.colorControl}>
                  <input
                    id={id("sidebar-color")}
                    type="color"
                    value={draft.sidebarBackground}
                    onChange={(event) => updateColor("sidebarBackground", event.target.value)}
                  />
                  <span>{draft.sidebarBackground}</span>
                </div>
              </label>
              <label className={styles.field} htmlFor={id("sidebar-foreground")}>
                <span>Sidebar text</span>
                <div className={styles.colorControl}>
                  <input
                    id={id("sidebar-foreground")}
                    type="color"
                    value={draft.sidebarForeground}
                    onChange={(event) => updateColor("sidebarForeground", event.target.value)}
                  />
                  <span>{draft.sidebarForeground}</span>
                </div>
              </label>
              <label className={styles.field} htmlFor={id("header-color")}>
                <span>Header background</span>
                <div className={styles.colorControl}>
                  <input
                    id={id("header-color")}
                    type="color"
                    value={draft.headerBackground}
                    onChange={(event) => updateColor("headerBackground", event.target.value)}
                  />
                  <span>{draft.headerBackground}</span>
                </div>
              </label>
              <label className={styles.field} htmlFor={id("active-nav-color")}>
                <span>Active navigation background</span>
                <div className={styles.colorControl}>
                  <input
                    id={id("active-nav-color")}
                    type="color"
                    value={draft.activeNavigationBackground}
                    onChange={(event) =>
                      updateColor("activeNavigationBackground", event.target.value)
                    }
                  />
                  <span>{draft.activeNavigationBackground}</span>
                </div>
              </label>
            </div>
            <fieldset className={styles.choiceFieldset}>
              <legend>Theme mode</legend>
              <div className={styles.segmented}>
                {(["light", "dark", "system"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={draft.themeMode === mode}
                    className={draft.themeMode === mode ? styles.selectedOption : ""}
                    onClick={() => update("themeMode", mode)}
                  >
                    {mode === "system" ? "System default" : mode[0]!.toUpperCase() + mode.slice(1)}
                  </button>
                ))}
              </div>
            </fieldset>
          </section>
        </div>

        <aside className={styles.previewColumn} aria-label="Workspace preview">
          <div className={styles.previewCard}>
            <div className={styles.previewHeader}>
              <div>
                <p className={styles.eyebrow}>LIVE PREVIEW</p>
                <h2>Workspace</h2>
              </div>
              <span className={styles.previewMode}>
                {draft.themeMode === "system" ? "System" : draft.themeMode}
              </span>
            </div>
            <div
              className={styles.previewBody}
              style={{ backgroundColor: previewColors.background }}
            >
              <div
                className={styles.previewBackground}
                style={previewImageStyle}
                aria-hidden="true"
              />
              <div
                className={styles.previewWorkspace}
                data-preview-mode={draft.themeMode}
                style={{
                  colorScheme: previewIsDark ? "dark" : "light",
                  backgroundColor: previewColors.background,
                }}
              >
                <div
                  className={styles.previewSidebar}
                  style={{
                    backgroundColor: previewColors.sidebar,
                    color: previewColors.sidebarText,
                  }}
                >
                  <div className={styles.previewBrand}>
                    <div className={styles.previewLogo}>
                      {logoUrl ? (
                        <img src={logoUrl} alt="" />
                      ) : faviconUrl ? (
                        <img src={faviconUrl} alt="" />
                      ) : (
                        <span>{draft.workspaceDisplayName.slice(0, 1).toUpperCase()}</span>
                      )}
                    </div>
                    <strong>{draft.workspaceDisplayName || "Your workspace"}</strong>
                  </div>
                  <span className={styles.previewNavLabel}>WORKSPACE</span>
                  <div className={styles.previewNavItem} style={{ color: previewColors.muted }}>
                    Dashboard
                  </div>
                  <div
                    className={styles.previewNavItem}
                    style={{
                      color: previewColors.text,
                      backgroundColor: previewColors.activeNavigation,
                      borderRadius: `${radiusFor(draft)}px`,
                    }}
                  >
                    Leads
                  </div>
                  <div className={styles.previewNavItem} style={{ color: previewColors.muted }}>
                    Customers
                  </div>
                </div>
                <div className={styles.previewMain} style={{ backgroundColor: previewColors.background }}>
                  <div
                    className={styles.previewTopbar}
                    style={{
                      backgroundColor: previewColors.header,
                      borderColor: previewColors.border,
                    }}
                  >
                    <span style={{ color: previewColors.muted }}>Workspace overview</span>
                    <span
                      className={styles.previewAvatar}
                      style={{
                        backgroundColor: draft.primaryColor,
                        color: contrastingTextColor(draft.primaryColor),
                      }}
                    >
                      A
                    </span>
                  </div>
                  <div
                    className={styles.previewContent}
                    style={{
                      color: previewColors.text,
                      backgroundColor:
                        draft.backgroundScope === "dashboard"
                          ? "transparent"
                          : previewColors.background,
                    }}
                  >
                    <span className={styles.previewNavLabel} style={{ color: draft.primaryColor }}>
                      OVERVIEW
                    </span>
                    <h3 style={{ color: previewColors.text }}>Good morning</h3>
                    <p style={{ color: previewColors.muted }}>
                      A quick view of work in this company.
                    </p>
                    <div className={styles.previewMetrics}>
                      <div
                        className={styles.previewMetric}
                        style={{
                          borderColor: previewColors.border,
                          backgroundColor: previewColors.surface,
                          borderRadius: `${radiusFor(draft)}px`,
                        }}
                      >
                        <span style={{ color: previewColors.muted }}>Open leads</span>
                        <strong>24</strong>
                      </div>
                      <div
                        className={styles.previewMetric}
                        style={{
                          borderColor: previewColors.border,
                          backgroundColor: previewColors.surface,
                          borderRadius: `${radiusFor(draft)}px`,
                        }}
                      >
                        <span style={{ color: previewColors.muted }}>Follow-ups</span>
                        <strong>8</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={styles.previewAction}
                      style={{
                        backgroundColor: draft.primaryButtonColor,
                        color: contrastingTextColor(draft.primaryButtonColor),
                        borderRadius: `${radiusFor(draft)}px`,
                      }}
                    >
                      Create new
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <p className={styles.previewCaption}>
              Preview updates while you edit. Saving applies the theme for everyone in this company.
            </p>
          </div>
          <div className={styles.previewPalette}>
            <span>Primary</span>
            <i style={colorBackgroundStyle(draft.primaryColor)} />
            <span>Surface</span>
            <i style={colorBackgroundStyle(draft.surfaceColor)} />
            <span>Active nav</span>
            <i style={colorBackgroundStyle(draft.activeNavigationBackground)} />
          </div>
        </aside>
      </div>
      <div className={styles.bottomActions}>
        <Button type="button" onClick={cancelDraft} disabled={saving}>
          Cancel
        </Button>
        <Button
          type="button"
          onClick={() => void apply()}
          disabled={saving}
          className={styles.applyButton}
        >
          {saving ? "Applying…" : "Save & apply appearance"}
        </Button>
      </div>
    </div>
  );
}

function contrastRatioLabel(foreground: string, background: string) {
  return `${contrastRatio(foreground, background).toFixed(1)}:1`;
}

function RangeField({
  id,
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className={styles.rangeField} htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output htmlFor={id}>{display}</output>
    </label>
  );
}
