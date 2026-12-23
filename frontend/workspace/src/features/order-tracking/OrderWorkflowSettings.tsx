"use client";

import { useEffect, useState } from "react";
import { Button } from "@crms/ui";
import { orderTrackingWorkflowTemplates } from "../workspace/demo-tenant-config";
import {
  fetchInvoiceSettings,
  fetchOrderWorkflow,
  saveInvoiceSettings,
  saveOrderWorkflow,
  type OrderWorkflow,
  type WorkflowStage,
  type WorkflowTemplateId,
} from "./order-tracking-api";

type Load = { phase: "loading" | "ready" | "error"; workflow: OrderWorkflow | null; message: string };

const templateIds = Object.keys(orderTrackingWorkflowTemplates) as WorkflowTemplateId[];
const maxStages = 20;

const failureMessage = (failure: unknown, fallback: string) =>
  failure instanceof Error && failure.message ? failure.message : fallback;

const slugOf = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Returns the first problem with a workflow draft, mirroring the rules the database enforces. */
export function workflowProblem(stages: WorkflowStage[]): string {
  const names = stages.map((stage) => stage.name.trim().toLowerCase());
  if (stages.length < 1 || stages.length > maxStages) return `A workflow needs between 1 and ${maxStages} stages.`;
  if (stages.some((stage) => !stage.name.trim())) return "Every stage needs a name.";
  if (new Set(names).size !== names.length) return "Stage names must be unique.";
  if (!stages.some((stage) => stage.enabled && stage.required)) return "Keep at least one active required stage.";
  if (
    stages.some(
      (stage) =>
        stage.defaultExpectedHours !== null &&
        (!Number.isFinite(stage.defaultExpectedHours) || stage.defaultExpectedHours <= 0 || stage.defaultExpectedHours > 8760),
    )
  ) {
    return "Expected hours must be above zero and at most 8,760, or blank for no SLA.";
  }
  return "";
}

function templateStages(template: WorkflowTemplateId, existing: WorkflowStage[]): WorkflowStage[] {
  const names: readonly string[] = orderTrackingWorkflowTemplates[template].stages.length
    ? orderTrackingWorkflowTemplates[template].stages
    : ["New stage"];
  return names.map((name, index) => ({
    id: existing[index]?.id ?? `${template}-${index + 1}-${slugOf(name)}`.slice(0, 64),
    name,
    sequence: index + 1,
    defaultExpectedHours: null,
    enabled: true,
    required: true,
  }));
}

/**
 * The company's order tracking workflow, read from and saved to the database. A saved change creates a new
 * workflow version for new orders; existing orders keep the stages they were created with.
 */
export function OrderWorkflowSettings({ canConfigure, onNotify }: { canConfigure: boolean; onNotify: (message: string) => void }) {
  const [load, setLoad] = useState<Load>({ phase: "loading", workflow: null, message: "" });
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState<WorkflowStage[]>([]);
  const [template, setTemplate] = useState<WorkflowTemplateId>("general-business");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [autoGenerate, setAutoGenerate] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoad((current) => ({ ...current, phase: "loading", message: "" }));
    Promise.all([fetchOrderWorkflow(controller.signal), fetchInvoiceSettings(controller.signal)])
      .then(([workflow, settings]) => {
        if (controller.signal.aborted) return;
        setLoad({ phase: "ready", workflow, message: "" });
        setDraft(workflow.stages);
        setTemplate(workflow.template);
        setAutoGenerate(settings.autoGenerate);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setLoad((current) => ({ phase: "error", workflow: current.workflow, message: failureMessage(failure, "The workflow could not be loaded.") }));
      });
    return () => controller.abort();
  }, [retry]);

  const saved = load.workflow;
  const dirty = saved !== null && (template !== saved.template || JSON.stringify(draft) !== JSON.stringify(saved.stages));

  const update = (id: string, updates: Partial<WorkflowStage>) =>
    setDraft((current) => current.map((stage) => (stage.id === id ? { ...stage, ...updates } : stage)));
  const resequence = (stages: WorkflowStage[]) => stages.map((stage, index) => ({ ...stage, sequence: index + 1 }));
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.length) return;
    const reordered = [...draft];
    [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
    setDraft(resequence(reordered));
  };
  const add = () => {
    if (draft.length >= maxStages) return;
    setTemplate("custom");
    setDraft((current) =>
      resequence([
        ...current,
        { id: `optional-${window.crypto.randomUUID()}`, name: "New stage", sequence: current.length + 1, defaultExpectedHours: null, enabled: true, required: false },
      ]),
    );
  };
  const remove = (id: string) => {
    if (draft.length <= 1) return;
    if (!window.confirm("Remove this stage from the new workflow version? Existing orders keep their saved stages.")) return;
    setDraft((current) => resequence(current.filter((stage) => stage.id !== id)));
    setTemplate("custom");
  };
  const chooseTemplate = (next: WorkflowTemplateId) => {
    if (dirty && !window.confirm("Replace the unsaved workflow changes with this template?")) return;
    setTemplate(next);
    setDraft(templateStages(next, draft));
  };
  const reset = () => {
    if (!saved) return;
    setDraft(saved.stages);
    setTemplate(saved.template);
    setError("");
  };

  const save = async () => {
    if (!saved || saving) return;
    const problem = workflowProblem(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const next = await saveOrderWorkflow({
        template,
        stages: draft.map(({ id, name, defaultExpectedHours, enabled, required }) => ({
          id,
          name: name.trim(),
          defaultExpectedHours,
          enabled,
          required,
        })),
      });
      setLoad({ phase: "ready", workflow: next, message: "" });
      setDraft(next.stages);
      setTemplate(next.template);
      onNotify(next.version === saved.version ? "Order tracking workflow unchanged" : `Order tracking workflow saved as version ${next.version}`);
    } catch (failure) {
      setError(failureMessage(failure, "The workflow could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  const locked = !canConfigure || saving;

  return (
    <div className="workflow-preview order-workflow-editor" data-tour="order-workflow">
      <div className="order-workflow-heading">
        <div>
          <h3>Order Tracking Configuration</h3>
          <p>
            Customize your company&apos;s fulfillment stages. Changes apply to new orders; existing orders keep their saved stages.
            {saved && ` Current workflow: version ${saved.version}${saved.saved ? "" : " (default, not yet saved)"}.`}
          </p>
        </div>
      </div>
      {load.phase === "error" && (
        <div className="leads-data-banner" role="alert">
          <span>{load.message}</span>
          <button type="button" onClick={() => setRetry((value) => value + 1)}>
            Try again
          </button>
        </div>
      )}
      {load.phase === "loading" && !saved && <p className="order-tracking-help">Loading the workflow…</p>}
      {saved && (
        <>
          <label className="field order-workflow-template">
            <span>Automatic invoice generation</span>
            <select
              value={autoGenerate ? "on" : "off"}
              disabled={locked || settingsSaving}
              onChange={(event) => {
                const next = event.target.value === "on";
                setSettingsSaving(true);
                void saveInvoiceSettings(next)
                  .then((settings) => {
                    setAutoGenerate(settings.autoGenerate);
                    onNotify(
                      settings.autoGenerate
                        ? "Invoices will be generated when an order is recorded as received"
                        : "Invoices will be generated manually from the invoice screen",
                    );
                  })
                  .catch((failure: unknown) => setError(failureMessage(failure, "Invoice settings could not be saved.")))
                  .finally(() => setSettingsSaving(false));
              }}
            >
              <option value="off">Off — generate from the invoice screen after dispatch or receipt</option>
              <option value="on">On — generate when Customer Acceptance is completed</option>
            </select>
          </label>
          <p className="order-tracking-help">
            Automatic generation uses the recorded receipt stage. The platform cannot send email; after the invoice is
            generated, send it from the customer mail app and mark it sent.
          </p>
          <label className="field order-workflow-template">
            <span>Workflow template</span>
            <select value={template} disabled={locked} onChange={(event) => chooseTemplate(event.target.value as WorkflowTemplateId)}>
              {templateIds.map((id) => (
                <option value={id} key={id}>
                  {orderTrackingWorkflowTemplates[id].name}
                </option>
              ))}
            </select>
          </label>
          <div className="order-workflow-stage-list">
            <div className="order-workflow-heading">
              <h4>Workflow stages</h4>
              <Button className="order-workflow-action-button is-primary" onClick={add} disabled={locked || draft.length >= maxStages}>
                + Add stage
              </Button>
            </div>
            {draft.map((stage, index) => (
              <div className="order-workflow-stage-row" key={stage.id}>
                <span className="order-workflow-sequence">{index + 1}</span>
                <label className="field">
                  <span>Stage name</span>
                  <input value={stage.name} maxLength={80} disabled={locked} onChange={(event) => update(stage.id, { name: event.target.value })} />
                </label>
                <label className="field">
                  <span>Default expected hours</span>
                  <input
                    type="number"
                    min="0.1"
                    max="8760"
                    step="0.5"
                    placeholder="No SLA"
                    value={stage.defaultExpectedHours ?? ""}
                    disabled={locked}
                    onChange={(event) => update(stage.id, { defaultExpectedHours: event.target.value.trim() ? Number(event.target.value) : null })}
                  />
                </label>
                <label className="order-workflow-enabled">
                  <input
                    type="checkbox"
                    checked={stage.required}
                    disabled={locked}
                    onChange={(event) => update(stage.id, { required: event.target.checked, enabled: stage.enabled || event.target.checked })}
                  />
                  <span>Required</span>
                </label>
                <label className="order-workflow-enabled">
                  <input
                    type="checkbox"
                    checked={stage.enabled}
                    disabled={locked || stage.required}
                    onChange={(event) => update(stage.id, { enabled: event.target.checked })}
                  />
                  <span>Active</span>
                </label>
                <div className="order-workflow-order-actions">
                  <Button className="order-workflow-action-button is-icon" aria-label={`Move ${stage.name} up`} disabled={locked || index === 0} onClick={() => move(index, -1)}>
                    ↑
                  </Button>
                  <Button
                    className="order-workflow-action-button is-icon"
                    aria-label={`Move ${stage.name} down`}
                    disabled={locked || index === draft.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    ↓
                  </Button>
                  <Button
                    className="order-workflow-action-button is-danger"
                    aria-label={`Delete ${stage.name}`}
                    disabled={locked || draft.length <= 1}
                    onClick={() => remove(stage.id)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="order-workflow-footer">
            <Button className="order-workflow-action-button" onClick={reset} disabled={!dirty || saving}>
              Cancel
            </Button>
            <Button className="order-workflow-action-button" onClick={() => chooseTemplate("general-business")} disabled={locked}>
              Restore Template Defaults
            </Button>
            <Button className="order-workflow-action-button is-primary" onClick={() => void save()} disabled={locked || !dirty}>
              {saving ? "Saving…" : "Save workflow"}
            </Button>
          </div>
          {!canConfigure && (
            <p className="settings-note">Only a company admin with the Operations module can change the order tracking workflow.</p>
          )}
        </>
      )}
    </div>
  );
}
