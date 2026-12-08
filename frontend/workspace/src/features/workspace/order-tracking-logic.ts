import type { OrderTrackingDetails, OrderTrackingStage } from "./mock-data";

export function isValidOrderTrackingWorkflow(
  stages: Array<{ name: string; required: boolean; expectedHours: number | null; enabled?: boolean }>,
) {
  const names = stages.map((stage) => stage.name.trim().toLowerCase());
  return stages.some((stage) => stage.required && stage.enabled !== false) &&
    names.every(Boolean) &&
    new Set(names).size === names.length &&
    stages.every((stage) => stage.expectedHours === null || (
      Number.isFinite(stage.expectedHours) && stage.expectedHours > 0 && stage.expectedHours <= 8760
    ));
}

export function stageForWorkflowDefinition(
  stages: OrderTrackingStage[],
  definition: Pick<OrderTrackingStage, "id" | "sequence">,
) {
  return stages.find((stage) => stage.id === definition.id)
    ?? stages.find((stage) => stage.sequence === definition.sequence);
}

export function expectedCompletion(details: OrderTrackingDetails) {
  const current = details.stages.find((stage) => stage.status !== "Completed");
  if (!current) return "";
  const previous = details.stages
    .filter((stage) => stage.sequence < current.sequence && stage.status === "Completed")
    .sort((left, right) => right.sequence - left.sequence)[0];
  const anchor = current.status === "In Progress" ? current.startedAt : previous?.completedAt;
  const remainingStages = details.stages.filter((stage) => stage.sequence >= current.sequence);
  if (!anchor || remainingStages.some((stage) => stage.expectedHours === null)) return "";
  const remainingHours = remainingStages.reduce((total, stage) => total + (stage.expectedHours ?? 0), 0);
  const expected = new Date(new Date(anchor).getTime() + remainingHours * 3_600_000);
  return Number.isNaN(expected.getTime()) ? "" : expected.toISOString();
}
