import { describe, expect, it } from "vitest";
import type { JourneyEvent, LeadJourney } from "./lead-journey-api";
import {
  buildStages,
  canArchive,
  dayLabel,
  dayOffset,
  journeyState,
  leadDisplayName,
  paymentTone,
  statusTone,
  visibleEvents,
} from "./lead-journey-model";

function event(kind: JourneyEvent["kind"], code: string, status: string, patch: Partial<JourneyEvent> = {}): JourneyEvent {
  return {
    kind,
    code,
    title: "Rao Clinic",
    status,
    at: "2026-12-20T10:00:00+05:30",
    amount: null,
    currency: null,
    ownerName: "Owner",
    facts: [],
    refs: [],
    payment: null,
    ...patch,
  };
}

function journey(patch: Partial<LeadJourney> = {}): LeadJourney {
  return {
    lead: {
      code: "LD-000001",
      firstName: "Asha",
      lastName: "Rao",
      email: "",
      phone: "",
      organization: "Rao Clinic",
      purpose: "",
      requestFor: "",
      origin: "Manual entry",
      status: "Pending",
      ownerName: "Owner",
      amount: "0.00",
      followUp: null,
      journeyArchivedAt: null,
      createdAt: "2026-12-20T09:00:00+05:30",
    },
    today: "2026-12-22",
    generatedAt: "2026-12-22T10:00:00+05:30",
    defaultCurrency: "INR",
    access: { documents: true, operations: true, payments: true },
    counts: { outreach: 1, quotations: 1, proformas: 0, taxInvoices: 1, issuedTaxInvoices: 1, payments: 1, eInvoices: 0, eWaybills: 0, challans: 0, orders: 0 },
    money: { currency: "INR", invoiced: "1180.00", received: "0.00", outstanding: "1180.00", overdue: "0.00", overdueCount: 0 },
    truncated: false,
    events: [
      event("lead", "LD-000001", "Pending"),
      event("outreach", "OUT-000001", "Draft"),
      event("quotation", "QT-000001", "Sent"),
      event("tax_invoice", "INV-000001", "Issued"),
      event("payment", "PAY-000001", "Pending"),
    ],
    ...patch,
  };
}

describe("lead journey model", () => {
  it("marks each step done, started, none or locked", () => {
    const stages = buildStages(journey({ access: { documents: true, operations: false, payments: true } }));
    const state = (key: string) => stages.find((stage) => stage.key === key)?.state;
    expect(state("lead")).toBe("done");
    expect(state("outreach")).toBe("started");
    expect(state("quotation")).toBe("done");
    expect(state("proforma")).toBe("none");
    expect(state("tax_invoice")).toBe("done");
    expect(state("payment")).toBe("started");
    expect(state("e_invoice")).toBe("locked");
  });

  it("tracks delivery challans as their own step, locked without the operations module", () => {
    const withChallan = journey({
      counts: { ...journey().counts, challans: 1 },
      events: [...journey().events, event("challan", "DC-000001", "Created")],
    });
    const stage = (value: LeadJourney, key: string) => buildStages(value).find((item) => item.key === key);
    expect(stage(withChallan, "challan")).toMatchObject({ state: "done", count: 1, done: 1 });
    expect(stage(journey(), "challan")).toMatchObject({ state: "none", count: 0 });
    const cancelled = journey({
      counts: { ...journey().counts, challans: 1 },
      events: [...journey().events, event("challan", "DC-000001", "Cancelled")],
    });
    expect(stage(cancelled, "challan")).toMatchObject({ state: "started", count: 1, done: 0 });
    expect(stage(journey({ access: { documents: true, operations: false, payments: true } }), "challan")?.state).toBe("locked");
    expect(statusTone("Created")).toBe("registered");
  });

  it("tracks order tracking as its own step: done only once the order is completed", () => {
    const stage = (value: LeadJourney) => buildStages(value).find((item) => item.key === "order");
    const completed = journey({
      counts: { ...journey().counts, orders: 1 },
      events: [...journey().events, event("order", "OT-000001", "Completed")],
    });
    expect(stage(completed)).toMatchObject({ state: "done", count: 1, done: 1 });
    const moving = journey({
      counts: { ...journey().counts, orders: 1 },
      events: [...journey().events, event("order", "OT-000001", "In Progress")],
    });
    expect(stage(moving)).toMatchObject({ state: "started", count: 1, done: 0 });
    expect(stage(journey())).toMatchObject({ state: "none", count: 0 });
    expect(stage(journey({ access: { documents: true, operations: false, payments: true } }))?.state).toBe("locked");
  });

  it("describes where the journey stands", () => {
    expect(journeyState(journey()).label).toBe("Invoiced, payment due");
    expect(journeyState(journey({ counts: { ...journey().counts, issuedTaxInvoices: 0 } })).label).toBe("In progress");
    const paid = journey({ money: { currency: "INR", invoiced: "1180.00", received: "1180.00", outstanding: "0.00", overdue: "0.00", overdueCount: 0 } });
    expect(journeyState(paid).label).toBe("Paid in full");
    const overdue = journey({ money: { currency: "INR", invoiced: "1180.00", received: "0.00", outstanding: "1180.00", overdue: "1180.00", overdueCount: 1 } });
    expect(journeyState(overdue).label).toBe("Payment overdue");
    const archived = journey({ lead: { ...journey().lead, journeyArchivedAt: "2026-12-21T00:00:00Z" } });
    expect(journeyState(archived).label).toBe("Archived");
  });

  it("allows archiving only once an invoice is issued and the journey is not archived", () => {
    expect(canArchive(journey())).toBe(true);
    expect(canArchive(journey({ counts: { ...journey().counts, issuedTaxInvoices: 0 } }))).toBe(false);
    expect(canArchive(journey({ lead: { ...journey().lead, journeyArchivedAt: "2026-12-21T00:00:00Z" } }))).toBe(false);
  });

  it("maps statuses to tones", () => {
    expect(statusTone("Received")).toBe("paid");
    expect(statusTone("Sent")).toBe("registered");
    expect(statusTone("Draft")).toBe("unpaid");
    expect(statusTone("Expired")).toBe("overdue");
    expect(statusTone("Cancelled")).toBe("muted");
    expect(paymentTone({ status: "Unpaid", paid: "0", outstanding: "10", overdue: true })).toBe("overdue");
    expect(paymentTone({ status: "Paid", paid: "10", outstanding: "0", overdue: false })).toBe("paid");
  });

  it("filters the timeline by step and keeps archive notes visible", () => {
    const events = [...journey().events, event("archive", "LD-000001", "Archived")];
    expect(visibleEvents(events, "quotation", false).map((item) => item.kind)).toEqual(["quotation", "archive"]);
    expect(visibleEvents(events, "all", true)[0]?.kind).toBe("archive");
    expect(visibleEvents(events, "all", false)).toHaveLength(6);
  });

  it("counts calendar days since the lead was created", () => {
    expect(dayOffset("2026-12-20T09:00:00", "2026-12-20T18:00:00")).toBe(0);
    expect(dayOffset("2026-12-20T09:00:00", "2026-12-23T01:00:00")).toBe(3);
    expect(dayOffset("bad", "2026-12-23T01:00:00")).toBeNull();
    expect(dayLabel(0)).toBe("Same day");
    expect(dayLabel(1)).toBe("Day 1");
    expect(dayLabel(5)).toBe("Day 5");
    expect(dayLabel(null)).toBe("");
  });

  it("names a lead by person, then organization, then code", () => {
    expect(leadDisplayName({ firstName: "Asha", lastName: "Rao", organization: "X", code: "LD-1" })).toBe("Asha Rao");
    expect(leadDisplayName({ firstName: "", lastName: "", organization: "Rao Clinic", code: "LD-1" })).toBe("Rao Clinic");
    expect(leadDisplayName({ firstName: "", lastName: "", organization: "", code: "LD-1" })).toBe("LD-1");
  });
});