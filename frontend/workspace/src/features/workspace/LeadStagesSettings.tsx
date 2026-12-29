"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@crms/ui";
import { fetchLeadPipeline, saveLeadPipeline } from "./workspace-customization-api";
import { leadStages as defaultLeadStages } from "../leads/lead-views";

export function LeadStagesSettings({
  canConfigure,
  onSaved,
  onNotify,
}: {
  canConfigure: boolean;
  onSaved: (stages: string[]) => void;
  onNotify: (message: string) => void;
}) {
  const [stages, setStages] = useState<string[]>([...defaultLeadStages]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [persisted, setPersisted] = useState(false);
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void fetchLeadPipeline(controller.signal)
      .then((body) => {
        setStages(body.stages);
        setPersisted(body.persisted);
        onSavedRef.current(body.stages);
        setError("");
      })
      .catch((failure: unknown) => {
        setError(failure instanceof Error ? failure.message : "Lead stages are unavailable.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [onSaved]);

  const move = (index: number, direction: -1 | 1) => {
    const next = index + direction;
    if (next < 0 || next >= stages.length) return;
    setStages((current) => {
      const copy = [...current];
      const [item] = copy.splice(index, 1);
      if (!item) return current;
      copy.splice(next, 0, item);
      return copy;
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = await saveLeadPipeline(stages);
      setStages(body.stages);
      setPersisted(true);
      onSaved(body.stages);
      setError("");
      onNotify("Lead stages saved");
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "Lead stages could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="workflow-preview">
      <h3>Lead stages</h3>
      <p>
        {persisted
          ? "These stages are saved for this company and used on the pipeline."
          : "Default stages are shown until this company saves its pipeline."}
      </p>
      {loading ? <p>Loading lead stages…</p> : null}
      {error ? (
        <p className="login-error" role="alert">
          {error}
        </p>
      ) : null}
      <ol className="lead-stage-editor">
        {stages.map((stage, index) => (
          <li key={`${stage}-${index}`}>
            <input
              aria-label={`Stage ${index + 1} name`}
              value={stage}
              disabled={!canConfigure}
              onChange={(event) =>
                setStages((current) => current.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)))
              }
            />
            {canConfigure ? (
              <span>
                <Button type="button" onClick={() => move(index, -1)} disabled={index === 0}>
                  Up
                </Button>
                <Button type="button" onClick={() => move(index, 1)} disabled={index === stages.length - 1}>
                  Down
                </Button>
                <Button
                  type="button"
                  onClick={() => setStages((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  disabled={stages.length <= 2}
                >
                  Remove
                </Button>
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      {canConfigure ? (
        <div className="lead-stage-actions">
          <input
            aria-label="New stage name"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="New stage"
          />
          <Button
            type="button"
            onClick={() => {
              const name = draft.trim();
              if (!name) return;
              setStages((current) => [...current, name]);
              setDraft("");
            }}
            disabled={stages.length >= 12}
          >
            Add stage
          </Button>
          <Button className="primary-button" type="button" onClick={() => void save()} disabled={saving || loading}>
            {saving ? "Saving…" : "Save lead stages"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
