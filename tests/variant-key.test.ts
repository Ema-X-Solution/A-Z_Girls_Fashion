import { describe, it, expect } from "vitest";
import { variantKey } from "@az/shared";

// One size + color identity, so the product screen and the API agree on what
// counts as the same variant.
describe("variantKey", () => {
  it("treats the same size and color typed differently as one variant", () => {
    const key = variantKey({ المقاس: "L", اللون: "أزرق" });
    expect(variantKey({ المقاس: " l ", اللون: "ازرق" })).toBe(key);
    expect(variantKey({ المقاس: "L", اللون: "أزرق " })).toBe(key);
    expect(variantKey({ المقاس: "L", اللون: "ازرق" })).toBe(key);
    expect(variantKey({ المقاس: "L", اللون: "أزرق" })).toBe(key);
    // English keys from older/imported variants.
    expect(variantKey({ size: "L", color: "أزرق" })).toBe(key);
    // Arabic-Indic digits and tatweel are ignored too.
    expect(variantKey({ المقاس: "٤٠", اللون: "أحمر" })).toBe(
      variantKey({ المقاس: "40", اللون: "أحمر" }),
    );
    expect(variantKey({ المقاس: "مـــقاس", اللون: "" })).toBe(
      variantKey({ المقاس: "مقاس", اللون: "" }),
    );
  });

  it("keeps different sizes and colors apart", () => {
    const key = variantKey({ المقاس: "L", اللون: "أزرق" });
    expect(variantKey({ المقاس: "M", اللون: "أزرق" })).not.toBe(key);
    expect(variantKey({ المقاس: "L", اللون: "أحمر" })).not.toBe(key);
    expect(variantKey({ المقاس: "L" })).not.toBe(key);
    expect(variantKey({})).toBe("|");
  });
});
