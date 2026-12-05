import type { MetadataRoute } from "next";
import { getSitemap } from "@/lib/api";
import { absoluteUrl } from "@/lib/seo";

// Every public page the store has: the fixed ones, then each visible category and
// product straight from the API. A failed lookup still ships the fixed pages.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed = ["/", "/contact", "/faq", "/track", "/privacy", "/terms", "/returns", "/shipping"].map((path) => ({
    url: absoluteUrl(path),
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: path === "/" ? 1 : 0.5,
  }));

  const data = await getSitemap().catch(() => ({ products: [], categories: [] }));
  return [
    ...fixed,
    ...data.categories.map((category) => ({
      url: absoluteUrl(`/c/${category.slug}`),
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...data.products.map((product) => ({
      url: absoluteUrl(`/p/${product.slug}`),
      lastModified: product.updatedAt ? new Date(product.updatedAt) : new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
