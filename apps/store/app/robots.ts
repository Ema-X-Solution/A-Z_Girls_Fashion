import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

// The cart, checkout and order pages are per-visitor: keep them out of search.
// Read the host at request time so SITE_URL set on the server is the one used.
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/cart", "/checkout", "/order/", "/track"] }],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: absoluteUrl("/"),
  };
}
