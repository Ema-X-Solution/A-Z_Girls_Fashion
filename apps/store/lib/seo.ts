// Absolute links for metadata, the sitemap and share cards. In production nginx
// serves the store on its own host, so SITE_URL is set at build time.
export const siteUrl = (
  process.env.SITE_URL ??
  process.env.NEXT_PUBLIC_SITE_URL ??
  "http://localhost:3100"
).replace(/\/$/, "");

export const absoluteUrl = (path: string) => `${siteUrl}${path.startsWith("/") ? path : `/${path}`}`;

export const brandName = "A&Z Girls Fashion";

// A share card is only useful with an absolute image; the product's first photo
// wins, otherwise the store logo.
export const shareImage = (url: string | null | undefined) =>
  absoluteUrl(url && url.trim() ? url : "/brand/og-default.jpg");
