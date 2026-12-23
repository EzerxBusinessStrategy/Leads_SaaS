"use client";

import { useSyncExternalStore } from "react";

export type PlatformBranding = {
  productName: string;
  accentColor: string;
  logoDataUrl: string | null;
  faviconDataUrl: string | null;
};

const fallbackBranding: PlatformBranding = {
  productName: "CRMS",
  accentColor: "#2257a6",
  logoDataUrl: null,
  faviconDataUrl: null,
};

const listeners = new Set<() => void>();
let saved: PlatformBranding = fallbackBranding;
let preview: PlatformBranding | null = null;
let snapshot: PlatformBranding = fallbackBranding;

function publish() {
  const next = preview ?? saved;
  if (isSameBranding(next, snapshot)) return;
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function isSameBranding(left: PlatformBranding, right: PlatformBranding) {
  return (
    left.productName === right.productName &&
    left.accentColor === right.accentColor &&
    left.logoDataUrl === right.logoDataUrl &&
    left.faviconDataUrl === right.faviconDataUrl
  );
}

/** Branding currently shown in the console shell; updates the moment settings change. */
export function usePlatformBranding() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
    () => fallbackBranding,
  );
}

/** Shows unsaved or just-saved settings immediately; pass null to return to the stored branding. */
export function setPlatformBrandingPreview(next: PlatformBranding | null) {
  preview = next;
  publish();
}

export async function loadPlatformBranding() {
  try {
    const response = await fetch("/api/platform/public-branding", { cache: "no-store" });
    const next = readPlatformBranding(await response.json());
    if (next) {
      saved = next;
      publish();
    }
  } catch {
    // Keep the branding already shown.
  }
}

export function readPlatformBranding(value: unknown): PlatformBranding | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.productName !== "string" || !row.productName.trim()) return null;
  if (typeof row.accentColor !== "string" || !/^#[0-9a-fA-F]{6}$/.test(row.accentColor)) return null;
  return {
    productName: row.productName.trim(),
    accentColor: row.accentColor,
    logoDataUrl: readImage(row.logoDataUrl),
    faviconDataUrl: readImage(row.faviconDataUrl),
  };
}

function readImage(value: unknown) {
  return typeof value === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(value) ? value : null;
}
