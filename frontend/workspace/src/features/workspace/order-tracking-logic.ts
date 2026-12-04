import type { OrderTrackingDetails } from "./mock-data";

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
