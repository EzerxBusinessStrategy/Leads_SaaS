"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DemoRecord } from "../workspace/mock-data";
import { createChallan, fetchChallanPrefill, type ApiChallan, type ChallanPrefill, type EligibleChallanInvoice } from "./challan-api";
import { ChallanForm } from "./ChallanForm";
import { ChallanSourcePicker } from "./ChallanSourcePicker";
import {
  draftFromPrefill,
  emptyDraft,
  toCreateValues,
  validateDraft,
  type ChallanDraft,
  type ChallanStamp,
  type DraftDefaults,
} from "./challan-model";

type PrefillState =
  | { phase: "idle" }
  | { phase: "loading"; code: string }
  | { phase: "error"; code: string; message: string }
  | { phase: "ready"; prefill: ChallanPrefill };

const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

/** Create flow: choose a lead/invoice, then review and save the challan the server prefilled from it. */
export function ChallanCreate({
  leads,
  stamps,
  companyName,
  externalRefresh,
  onSaved,
}: {
  leads: DemoRecord[];
  stamps: ChallanStamp[];
  companyName: string;
  externalRefresh: number;
  onSaved: (challan: ApiChallan) => void;
}) {
  const defaultStamp = stamps.find((stamp) => stamp.isDefault)?.id ?? "";
  const defaults = (): DraftDefaults => ({ today: localDate(), companyName, stampId: defaultStamp });
  const [selected, setSelected] = useState<EligibleChallanInvoice | null>(null);
  const [state, setState] = useState<PrefillState>({ phase: "idle" });
  const [draft, setDraft] = useState<ChallanDraft>(() => emptyDraft(defaults()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [reloadPrefill, setReloadPrefill] = useState(0);
  const code = selected?.code ?? null;

  useEffect(() => {
    if (!code) {
      setState({ phase: "idle" });
      return;
    }
    const controller = new AbortController();
    setState({ phase: "loading", code });
    setError("");
    fetchChallanPrefill(code, controller.signal)
      .then((prefill) => {
        if (controller.signal.aborted) return;
        setDraft(draftFromPrefill(prefill, defaults()));
        setState({ phase: "ready", prefill });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          phase: "error",
          code,
          message: failure instanceof Error && failure.message ? failure.message : "The tax invoice details could not be loaded.",
        });
      });
    return () => controller.abort();
    // defaults() only reads values that must not retrigger the fetch (today's date, stamp, company name).
  }, [code, reloadPrefill]);

  // Challans were saved or cancelled elsewhere on the page: re-read the invoice so the quantities left
  // and earlier-challan notes are current, but keep what the user has already typed.
  const refreshTotal = refreshKey + externalRefresh;
  const seenRefresh = useRef(refreshTotal);
  useEffect(() => {
    if (seenRefresh.current === refreshTotal) return;
    seenRefresh.current = refreshTotal;
    if (!code) return;
    const controller = new AbortController();
    fetchChallanPrefill(code, controller.signal)
      .then((prefill) => {
        if (!controller.signal.aborted) setState({ phase: "ready", prefill });
      })
      .catch(() => {
        // The earlier prefill stays on screen; saving is still checked against the database.
      });
    return () => controller.abort();
  }, [refreshTotal, code]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || state.phase !== "ready" || !code) return;
    const problem = validateDraft(draft, state.prefill);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const created = await createChallan(toCreateValues(code, draft));
      setSelected(null);
      setDraft(emptyDraft(defaults()));
      setRefreshKey((value) => value + 1);
      onSaved(created);
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : "The challan could not be saved.");
      // Another challan may have used the quantity; re-read the invoice so remaining amounts are current.
      setRefreshKey((value) => value + 1);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ChallanSourcePicker leads={leads} selectedCode={code} refreshKey={refreshKey + externalRefresh} onSelect={setSelected} />
      {state.phase === "loading" && (
        <p className="einv-step-hint" role="status">
          Reading {state.code} and its lead…
        </p>
      )}
      {state.phase === "error" && (
        <div className="leads-data-banner" role="alert">
          <span>{state.message}</span>
          <button type="button" onClick={() => setReloadPrefill((value) => value + 1)}>
            Try again
          </button>
        </div>
      )}
      {state.phase === "ready" && (
        <ChallanForm
          prefill={state.prefill}
          draft={draft}
          setDraft={setDraft}
          stamps={stamps}
          saving={saving}
          error={error}
          onSubmit={submit}
          onReset={() => setDraft(draftFromPrefill(state.prefill, defaults()))}
        />
      )}
      {state.phase === "idle" && (
        <p className="einv-step-hint">Choose a lead or tax invoice above to fill in the challan.</p>
      )}
    </>
  );
}