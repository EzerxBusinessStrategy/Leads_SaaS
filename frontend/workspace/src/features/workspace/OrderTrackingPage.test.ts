import { describe, expect, it } from "vitest";
import { defaultWorkspaceConfiguration, orderTrackingWorkflowTemplates, parseWorkspaceConfiguration, tenantConfigId } from "./demo-tenant-config";
import { expectedCompletion, isValidOrderTrackingWorkflow, stageForWorkflowDefinition } from "./order-tracking-logic";
import { tenants, type OrderTrackingDetails } from "./mock-data";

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

describe("stageForWorkflowDefinition", () => {
  it("matches renamed workflow stages by stable ID or legacy sequence", () => {
    const legacyStage = order.stages[0]!;
    expect(stageForWorkflowDefinition([legacyStage], { id: "renamed-stage-id", sequence: 1 })).toBe(legacyStage);
    expect(stageForWorkflowDefinition([legacyStage], { id: legacyStage.id, sequence: 2 })).toBe(legacyStage);
  });
});

describe("isValidOrderTrackingWorkflow", () => {
  it("requires unique named stages and an active required stage", () => {
    const validStage = { name: "Confirm", required: true, expectedHours: null };
    expect(isValidOrderTrackingWorkflow([validStage])).toBe(true);
    expect(isValidOrderTrackingWorkflow([{ ...validStage, name: " " }])).toBe(false);
    expect(isValidOrderTrackingWorkflow([validStage, { ...validStage, name: "confirm", required: false }])).toBe(false);
    expect(isValidOrderTrackingWorkflow([{ ...validStage, required: false }])).toBe(false);
  });
});

describe("parseWorkspaceConfiguration order tracking defaults", () => {
  it("uses the requested General Business stages with no default SLA", () => {
    const configuration = defaultWorkspaceConfiguration();
    const tenantKey = tenantConfigId(tenants[0]!);
    expect(configuration[tenantKey]?.orderTrackingTemplate).toBe("general-business");
    expect(configuration[tenantKey]?.orderTrackingWorkflow.map(({ name, sequence, defaultExpectedHours, required }) => ({ name, sequence, defaultExpectedHours, required }))).toEqual(
      orderTrackingWorkflowTemplates["general-business"].stages.map((name, index) => ({ name, sequence: index + 1, defaultExpectedHours: null, required: true })),
    );
  });

  it("renames only the built-in stages and preserves custom stage names", () => {
    const tenant = tenants[0]!;
    const key = tenantConfigId(tenant);
    const previousStages = [
      { id: "courier-booking", name: "Courier Booking" },
      { id: "device-handover", name: "Device Handover" },
      { id: "customer-onboarding", name: "Customer Onboarding" },
      { id: "product-received", name: "Product Received" },
      { id: "training", name: "Training" },
      { id: "feedback", name: "Feedback" },
    ];
    const nextNames = [
      "Order Confirmation",
      "Processing",
      "Fulfillment",
      "Delivery / Handover",
      "Customer Acceptance",
      "Closure",
    ];
    const configuration = parseWorkspaceConfiguration(JSON.stringify({
      [key]: {
        orderTrackingWorkflow: previousStages.map(({ id, name }, index) => ({
          id,
          name,
          sequence: index + 1,
          defaultExpectedHours: 4,
          enabled: true,
          required: true,
        })),
      },
    }));

    expect(configuration[key]?.orderTrackingWorkflow.map((stage) => stage.name)).toEqual(nextNames);

    const customized = parseWorkspaceConfiguration(JSON.stringify({
      [key]: {
        orderTrackingWorkflow: [{
          id: "courier-booking",
          name: "Sales Approved",
          sequence: 1,
          defaultExpectedHours: 4,
          enabled: true,
          required: true,
        }],
      },
    }));
    expect(customized[key]?.orderTrackingWorkflow[0]?.name).toBe("Sales Approved");
  });
});
