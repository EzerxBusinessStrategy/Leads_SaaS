"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@crms/ui";
import type { DemoRecord } from "../workspace/mock-data";

let scrollLocks = 0;

function lockPageScroll() {
  scrollLocks += 1;
  if (scrollLocks === 1) document.body.style.overflow = "hidden";
  return () => {
    scrollLocks = Math.max(0, scrollLocks - 1);
    if (scrollLocks === 0) document.body.style.overflow = "";
  };
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ProformaDecisionDialog({
  quotations,
  selectedCode,
  busy,
  error,
  onSelect,
  onDecision,
  onClose,
}: {
  quotations: DemoRecord[];
  selectedCode: string;
  busy: boolean;
  error: string;
  onSelect: (code: string) => void;
  onDecision: (decision: "yes" | "no") => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const [mounted, setMounted] = useState(false);
  const selected = quotations.find((item) => item.id === selectedCode) ?? null;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const unlock = lockPageScroll();
    dialogRef.current?.focus();
    return () => {
      unlock();
      previous?.focus();
    };
  }, [mounted]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  useEffect(() => {
    const node = dialogRef.current;
    if (!mounted || !node) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const focusable = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (element) => element.offsetParent !== null || element === document.activeElement,
      );
      if (focusable.length === 0) {
        event.preventDefault();
        node.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === node)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    node.addEventListener("keydown", onKey);
    return () => node.removeEventListener("keydown", onKey);
  }, [mounted]);

  if (!mounted) return null;

  return createPortal(
    <div
      className="modal-backdrop order-tracking-backdrop"
      onMouseDown={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="modal-card proforma-decision-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
      >
        <button className="modal-close" type="button" onClick={onClose} aria-label="Close dialog" disabled={busy}>
          ×
        </button>
        <h2 id={titleId}>Do you want to create proforma?</h2>
        <p id={descriptionId} className="modal-description">
          Yes opens the proforma invoice form with this quotation and its lead. No keeps the quotation and records
          the answer in the audit log.
        </p>
        {quotations.length > 1 && (
          <label className="field">
            <span>Quotation</span>
            <select value={selectedCode} onChange={(event) => onSelect(event.target.value)} disabled={busy}>
              {quotations.map((quotation) => (
                <option key={quotation.id} value={quotation.id}>
                  {quotation.id} · {quotation.name}
                  {quotation.leadId ? ` · ${quotation.leadId}` : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        {selected && (
          <p className="proforma-decision-meta">
            Quotation {selected.id}
            {selected.leadId ? ` · Lead ${selected.leadId}` : " · No lead linked"}
          </p>
        )}
        {error && (
          <p className="leads-data-banner" role="alert">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <Button type="button" disabled={busy || !selected} onClick={() => onDecision("no")}>
            {busy ? "Saving…" : "No"}
          </Button>
          <Button type="button" className="primary-button" disabled={busy || !selected} onClick={() => onDecision("yes")}>
            {busy ? "Saving…" : "Yes"}
          </Button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
