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
