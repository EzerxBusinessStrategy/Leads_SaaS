"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@crms/ui";
import { updateOrderStage, type ApiOrder, type ApiOrderDetail, type OrderStage } from "./order-tracking-api";
import { stageMoveUpdates, type StageMoveStatus } from "./order-tracking-model";
import { OrderModal } from "./OrderModal";

const stageStatus = (stage: OrderStage): StageMoveStatus => (stage.status === "Skipped" ? "Pending" : stage.status);

/** Changes the order's stage and status. Later stages return to pending and earlier unfinished stages close first. */
export function StageDialog({
  order,
  stage,
  onClose,
  onSaved,
}: {
  order: Pick<ApiOrder, "code" | "stages">;
  stage: OrderStage;
  onClose: () => void;
  onSaved: (order: ApiOrderDetail) => void;
}) {
  const stages = [...order.stages].sort((left, right) => left.sequence - right.sequence);
  const [stageKey, setStageKey] = useState(stage.key);
  const [status, setStatus] = useState<StageMoveStatus>(stageStatus(stage));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const selected = stages.find((item) => item.key === stageKey) ?? stage;

  const chooseStage = (key: string) => {
    const next = stages.find((item) => item.key === key);
    if (!next) return;
    setStageKey(next.key);
    setStatus(stageStatus(next));
    setError("");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const plan = stageMoveUpdates(order, stageKey, status);
    if (typeof plan === "string") {
      setError(plan);
      return;
    }
    setSaving(true);
    setError("");
    try {
      let saved: ApiOrderDetail | null = null;
      for (const step of plan) {
        saved = await updateOrderStage(order.code, step.key, step.values);
      }
      if (!saved) {
        setError("The stage could not be saved.");
        return;
      }
      onSaved(saved);
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : "The stage could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <OrderModal title={`Update stage · ${order.code}`} description="Choose the stage and status for this order." onClose={onClose}>
      <form className="order-tracking-form" onSubmit={submit} noValidate>
        <div className="order-tracking-form-grid">
          <label className="field">
            <span>Stage</span>
            <select value={selected.key} onChange={(event) => chooseStage(event.target.value)}>
              {stages.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value as StageMoveStatus)}>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </label>
        </div>
        {error && (
          <p className="order-tracking-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <Button type="button" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" className="primary-button" disabled={saving}>
            {saving ? "Saving…" : "Save stage"}
          </Button>
        </div>
      </form>
    </OrderModal>
  );
}
