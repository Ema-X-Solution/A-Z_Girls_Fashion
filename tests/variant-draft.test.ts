import { describe, it, expect } from "vitest";
import {
  emptyVariantDraft,
  variantDraftError,
  variantDraftPayload,
} from "../apps/web/src/features/products/variantDraft.js";

// The "+ لون/مقاس" row: the price is optional (a new size/color is added at 0
// and priced later from the purchase invoice), the pair must be new and at
// least a size or a color is needed.
const draft = (over: Partial<typeof emptyVariantDraft> = {}) => ({
  ...emptyVariantDraft,
  size: "L",
  color: "أزرق",
  ...over,
});

describe("variant draft", () => {
  it("accepts a row with no price and saves it as 0", () => {
    expect(variantDraftError(draft({ price: "" }))).toBe("");
    expect(variantDraftPayload(draft({ price: "" }))).toEqual({
      options: { المقاس: "L", اللون: "أزرق" },
      price: "0.00",
      minStock: 2,
    });
    expect(variantDraftPayload(draft({ price: "0" })).price).toBe("0.00");
  });

  it("keeps a typed price, with two decimals", () => {
    expect(variantDraftPayload(draft({ price: "350" })).price).toBe("350.00");
    expect(variantDraftPayload(draft({ price: "12.5" })).price).toBe("12.50");
    expect(variantDraftError(draft({ price: "12.345" }))).toContain("سعر بيع");
    expect(variantDraftError(draft({ price: "-5" }))).toContain("سعر بيع");
    expect(variantDraftError(draft({ price: "abc" }))).toContain("سعر بيع");
  });

  it("needs a size or a color", () => {
    expect(variantDraftError(draft({ size: "  ", color: "" }))).toContain(
      "المقاس أو اللون",
    );
  });

  it("refuses a size/color the product already has, however it is typed", () => {
    const existing = [{ options: { المقاس: "M", اللون: "أحمر" } }];
    expect(variantDraftError(draft({ size: "m", color: "احمر" }), existing)).toContain(
      "موجودين بالفعل",
    );
    expect(variantDraftError(draft({ size: "L", color: "أحمر" }), existing)).toBe("");
  });

  it("keeps the minimum stock a whole number", () => {
    expect(variantDraftError(draft({ minStock: "2.5" }))).toContain("الحد الأدنى");
    expect(variantDraftPayload(draft({ minStock: "" })).minStock).toBeUndefined();
  });
});
