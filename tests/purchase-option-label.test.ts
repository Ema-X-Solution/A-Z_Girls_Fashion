import { describe, it, expect } from "vitest";
import { purchaseOptionLabel } from "../apps/web/src/features/purchases/purchaseOptionLabel";

const variant = (extra: Record<string, unknown> = {}) => ({
  id: "v1",
  productNameAr: "بنطالون",
  options: { المقاس: "32", اللون: "أسود" },
  ...extra,
});

describe("purchase item picker label", () => {
  it("shows name, size/colour and the manual supplier code", () => {
    expect(purchaseOptionLabel(variant({ supplierCode: "27001" }))).toBe(
      "بنطالون • 32 / أسود • كود المورد 27001",
    );
  });

  it("falls back to the auto supplier code when there is no manual one", () => {
    expect(
      purchaseOptionLabel(
        variant({ supplierCode: null, supplierAutoCode: "SUP-0002" }),
      ),
    ).toBe("بنطالون • 32 / أسود • كود المورد SUP-0002");
  });

  it("keeps name and size when the product carries no supplier code", () => {
    expect(purchaseOptionLabel(variant({ options: { المقاس: "34" } }))).toBe(
      "بنطالون • 34",
    );
  });

  it("says so when a variant has no size or colour", () => {
    expect(
      purchaseOptionLabel(variant({ options: {}, supplierCode: "27001" })),
    ).toBe("بنطالون • بدون مقاس أو لون • كود المورد 27001");
  });

  it("normalizes Arabic-Indic digits in sizes and codes", () => {
    expect(
      purchaseOptionLabel(
        variant({ options: { المقاس: "٣٢" }, supplierCode: "٢٧٠٠١" }),
      ),
    ).toBe("بنطالون • 32 • كود المورد 27001");
  });
});
