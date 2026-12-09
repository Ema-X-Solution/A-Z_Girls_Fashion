import { variantOption } from "@az/shared";
import { formatDigits } from "../../i18n";
import { type Row } from "../../app/types";

// One purchase item picker row: name, size/colour, then the supplier code, so
// two products with the same name stay distinguishable (Amr, 2026-12-09).
// Size comes first like the rest of the system; any other variant option is
// appended after it. The manual supplier article number wins over the auto
// SUP-xxxx code, which is used when the product has no manual one.
export function purchaseOptionLabel(variant: Row) {
  const options = (variant.options ?? {}) as Record<string, unknown>;
  const size = formatDigits(variantOption(options, "size"));
  const color = formatDigits(variantOption(options, "color"));
  const others = Object.entries(options)
    .filter(([key, value]) => {
      const normalized = key.trim().toLowerCase();
      return (
        !["size", "المقاس", "color", "اللون"].includes(normalized) &&
        String(value ?? "").trim() !== ""
      );
    })
    .map(([, value]) => formatDigits(String(value).trim()));
  const code = formatDigits(
    String(variant.supplierCode ?? "").trim() ||
      String(variant.supplierAutoCode ?? "").trim(),
  );
  return [
    variant.productNameAr ?? variant.sku ?? "صنف",
    [size, color, ...others].filter(Boolean).join(" / ") || "بدون مقاس أو لون",
    code ? `كود المورد ${code}` : "",
  ]
    .filter(Boolean)
    .join(" • ");
}
