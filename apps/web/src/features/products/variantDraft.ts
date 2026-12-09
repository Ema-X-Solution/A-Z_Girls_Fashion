import { variantKey } from "@az/shared";

// The product form stores options under these Arabic keys; the API reads both
// them and the English ones through variantOption/variantKey.
export const SIZE_KEY = "المقاس";
export const COLOR_KEY = "اللون";

export type VariantDraft = {
  size: string;
  color: string;
  minStock: string;
  price: string;
};

export const emptyVariantDraft: VariantDraft = {
  size: "",
  color: "",
  minStock: "2",
  price: "",
};

export const variantDraftOptions = (draft: VariantDraft) => ({
  ...(draft.size.trim() ? { [SIZE_KEY]: draft.size.trim() } : {}),
  ...(draft.color.trim() ? { [COLOR_KEY]: draft.color.trim() } : {}),
});

// The price is optional: a new size/color is added at 0 and its price is set
// later, when the purchase invoice is received.
export function variantDraftError(
  draft: VariantDraft,
  existing: { options?: unknown }[] = [],
): string {
  if (!draft.size.trim() && !draft.color.trim())
    return "اكتب المقاس أو اللون على الأقل.";
  const price = draft.price.trim();
  if (price && !/^\d{1,10}(\.\d{1,2})?$/.test(price))
    return "اكتب سعر بيع صحيح: أرقام بحد أقصى منزلتين عشريتين، أو سيبه فاضي.";
  const minStock = draft.minStock.trim();
  if (minStock && !/^\d{1,6}$/.test(minStock))
    return "الحد الأدنى لازم يكون رقم صحيح من 0 أو أكبر.";
  const key = variantKey(variantDraftOptions(draft));
  if (existing.some((variant) => variantKey(variant.options) === key))
    return "المقاس واللون دول موجودين بالفعل لهذا المنتج.";
  return "";
}

// Only what the new row owns: the code, the barcode and the stock are left to
// the API, which generates the first two and starts the stock at zero. An empty
// price is saved as 0.
export function variantDraftPayload(draft: VariantDraft) {
  const minStock = draft.minStock.trim(),
    price = draft.price.trim();
  return {
    options: variantDraftOptions(draft),
    price: price ? Number(price).toFixed(2) : "0.00",
    ...(minStock ? { minStock: Number(minStock) } : {}),
  };
}
