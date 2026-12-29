import { describe, expect, it } from "vitest";
import { compactPngPreview, stampFromDetails, stampIdFromDetails } from "./signature-stamp";

const stamps = [
  { id: "stamp-1", label: "Director", preview: "data:image/png;base64,aaa", isDefault: true },
  { id: "stamp-2", label: "Manager", preview: "data:image/png;base64,bbb", isDefault: false },
];

describe("signature stamps", () => {
  it("strips newlines from PNG previews", () => {
    expect(compactPngPreview("data:image/png;base64,iVBORw0KGgo\nAAA")).toBe("data:image/png;base64,iVBORw0KGgoAAA");
  });

  it("resolves a saved stamp id, then a label, then the default", () => {
    expect(
      stampFromDetails(
        [{ section: "Authorized signatory", fields: [{ label: "Signature stamp id", value: "stamp-2" }] }],
        stamps,
      )?.label,
    ).toBe("Manager");
    expect(
      stampIdFromDetails(
        [{ section: "Authorized signatory", fields: [{ label: "Signature stamp", value: "Director" }] }],
        stamps,
      ),
    ).toBe("stamp-1");
    expect(stampFromDetails(undefined, stamps)?.id).toBe("stamp-1");
    expect(
      stampFromDetails(
        [{ section: "Authorized signatory", fields: [{ label: "Signature stamp", value: "None" }] }],
        stamps,
      )?.id,
    ).toBe("stamp-1");
    expect(
      stampFromDetails(
        [
          {
            section: "Authorized signatory",
            fields: [
              { label: "Signature stamp", value: "None" },
              { label: "Signature stamp id", value: "none" },
            ],
          },
        ],
        stamps,
      ),
    ).toBeNull();
  });
});
