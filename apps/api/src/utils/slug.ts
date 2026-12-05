// URL slug for the online store. Keeps Arabic and Latin letters and digits.
export function slugify(input: string): string {
  return input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export function slugCandidates(base: string, fallback: string): string[] {
  const root = slugify(base) || slugify(fallback) || "product";
  return [root, ...Array.from({ length: 50 }, (_, i) => `${root}-${i + 2}`)];
}

// Latin-only slug for storefront URLs. Arabic names are transliterated so a
// category or product created in Arabic still gets a readable Latin link.
const ARABIC: Record<string, string> = {
  ا: "a", أ: "a", إ: "e", آ: "a", ى: "a", ب: "b", ت: "t", ث: "th", ج: "g", ح: "h",
  خ: "kh", د: "d", ذ: "z", ر: "r", ز: "z", س: "s", ش: "sh", ص: "s", ض: "d", ط: "t",
  ظ: "z", ع: "a", غ: "gh", ف: "f", ق: "k", ك: "k", ل: "l", م: "m", ن: "n", ه: "h",
  و: "w", ي: "y", ئ: "y", ء: "", ة: "a", "٠": "0", "١": "1", "٢": "2", "٣": "3",
  "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
};

export function latinSlug(input: string): string {
  const transliterated = input
    .normalize("NFKC")
    .split("")
    .map((char) => ARABIC[char] ?? char)
    .join("");
  return slugify(transliterated).replace(/[^a-z0-9-]/g, "");
}

export function latinSlugCandidates(base: string, fallback: string): string[] {
  const root = latinSlug(base) || latinSlug(fallback) || "category";
  return [root, ...Array.from({ length: 50 }, (_, i) => `${root}-${i + 2}`)];
}
