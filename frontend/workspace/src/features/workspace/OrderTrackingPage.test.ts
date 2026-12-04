import { describe, expect, it } from "vitest";
import { expectedCompletion } from "./order-tracking-logic";
import type { OrderTrackingDetails } from "./mock-data";

const order: OrderTrackingDetails = {
  invoiceId: "TI-001",
  invoiceDate: "2026-12-01",
  orderDate: "2026-12-01",
  assignedUserId: "",
  contactPerson: "",
  contactMobile: "",
  email: "",
  billingAddress: "",
  shippingAddress: "",
  productDetails: "",
  quantity: "",
  invoiceValue: 0,
  currency: "INR",
  courierName: "",
  trackingNumber: "",
  remarks: "",
  workflowVersion: "1",
  stages: [
    {
      id: "dispatch",
      name: "Dispatch",
      sequence: 1,
      expectedHours: 4,
      status: "In Progress",
      startedAt: "2026-12-01T08:00:00.000Z",
      notes: "",
      details: {},
    },
    {
      id: "handover",
      name: "Handover",
      sequence: 2,
      expectedHours: 8,
      status: "Pending",
      notes: "",
      details: {},
    },
  ],
  activityHistory: [],
};

describe("expectedCompletion", () => {
  it("adds the current and remaining stage SLAs to the active stage start", () => {
    expect(expectedCompletion(order)).toBe("2026-12-01T20:00:00.000Z");
  });

  it("waits for a workflow timestamp and known SLAs before showing an estimate", () => {
    const pending = {
      ...order,
      stages: order.stages.map((stage) => ({ ...stage, status: "Pending" as const })),
    };
    const unknownSla = {
      ...order,
      stages: order.stages.map((stage) => ({ ...stage, expectedHours: null })),
    };

    expect(expectedCompletion(pending)).toBe("");
    expect(expectedCompletion(unknownSla)).toBe("");
  });
});
