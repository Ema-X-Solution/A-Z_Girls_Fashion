const optionKeys = {
  size: ["size", "المقاس"],
  color: ["color", "اللون"],
} as const;

// The product form writes Arabic keys; older/imported variants may use English.
// Read both without rewriting stored options or guessing from product names.
export function variantOption(
  options: unknown,
  kind: keyof typeof optionKeys,
): string {
  if (!options || typeof options !== "object" || Array.isArray(options))
    return "";
  const values = options as Record<string, unknown>;
  for (const key of optionKeys[kind]) {
    const value = values[key];
    if (
      (typeof value === "string" || typeof value === "number") &&
      String(value).trim() !== ""
    )
      return String(value);
  }
  return "";
}

const arabicIndicDigits = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹";

// Same size and color typed differently is still one variant: Arabic letter
// forms, diacritics, tatweel, case, Arabic-Indic digits and spacing are ignored.
function normalizedOption(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩۰-۹]/g, (digit) =>
      String(arabicIndicDigits.indexOf(digit) % 10),
    )
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// One comparable identity for a size + color pair, so the same duplicate rule
// applies in the API and in the product screen.
export function variantKey(options: unknown): string {
  return `${normalizedOption(variantOption(options, "size"))}|${normalizedOption(
    variantOption(options, "color"),
  )}`;
}
