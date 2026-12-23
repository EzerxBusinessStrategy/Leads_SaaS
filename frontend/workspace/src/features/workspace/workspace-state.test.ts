import { describe, expect, it } from "vitest";
import { parseWorkspaceState, supportLine, workspaceNotices } from "./workspace-state";

const base = {
  status: "active",
  access: "full",
  expired: false,
  writeAllowed: true,
  usageRestricted: false,
  usageDetail: null,
  planName: "Starter",
  renewalAt: "2027-01-14T00:00:00.000Z",
  graceEndsAt: null,
  daysToRenewal: 23,
  reminder: false,
  support: { productName: "Leads Console", email: "help@example.test", phone: "", website: "" },
  defaults: { locale: "en-IN", timezone: "Asia/Kolkata", currency: "INR" },
};

describe("workspace subscription state", () => {
  it("rejects malformed or unknown access values", () => {
    expect(parseWorkspaceState(base)?.planName).toBe("Starter");
    expect(parseWorkspaceState({ ...base, access: "admin" })).toBeNull();
    expect(parseWorkspaceState({ ...base, defaults: { locale: "", timezone: "x", currency: "INR" } })).toBeNull();
    expect(parseWorkspaceState(null)).toBeNull();
  });

  it("shows nothing for a healthy subscription", () => {
    const state = parseWorkspaceState(base);
    expect(state && workspaceNotices(state)).toEqual([]);
  });

  it("shows a reminder, a grace warning, a read-only notice and a usage notice", () => {
    const reminder = parseWorkspaceState({ ...base, reminder: true, daysToRenewal: 3 });
    expect(reminder && workspaceNotices(reminder)[0]?.title).toBe("Subscription renews in 3 days");

    const trial = parseWorkspaceState({ ...base, status: "trial", reminder: true, daysToRenewal: 1 });
    expect(trial && workspaceNotices(trial)[0]?.title).toBe("Trial ends in 1 day");

    const grace = parseWorkspaceState({ ...base, status: "grace", expired: true, graceEndsAt: "2027-01-21T00:00:00.000Z" });
    expect(grace && workspaceNotices(grace)[0]?.id).toBe("grace");

    const readOnly = parseWorkspaceState({ ...base, access: "read_only", writeAllowed: false, expired: true });
    expect(readOnly && workspaceNotices(readOnly)[0]?.id).toBe("read-only");

    const usage = parseWorkspaceState({ ...base, usageRestricted: true, usageDetail: "Exceeded email" });
    expect(usage && workspaceNotices(usage).map((notice) => notice.id)).toEqual(["usage"]);
  });

  it("names only the support contacts that are configured", () => {
    const state = parseWorkspaceState(base);
    expect(state && supportLine(state)).toBe("Contact Leads Console: help@example.test.");
    const bare = parseWorkspaceState({ ...base, support: { productName: "", email: "", phone: "", website: "" } });
    expect(bare && supportLine(bare)).toBe("Contact your platform administrator.");
  });
});
