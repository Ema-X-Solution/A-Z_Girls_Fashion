import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";

// The dashboard is built under /admin, so the bundled logo lives at
// <base>/brand/az-logo.jpg. The API hands back a site-root path (/brand/...),
// which 404s on the dashboard; uploaded logos (/api/brand-assets/...) are
// already absolute and stay as they are.
const brandPath = (url: string) =>
  url.startsWith("/brand/") ? `${import.meta.env.BASE_URL}${url.slice(1)}` : url;

export function BrandLogo({ className = "" }: { className?: string }) {
  const query = useQuery({
    queryKey: ["branding"],
    queryFn: () => api("/branding"),
    staleTime: 60000,
  });
  return (
    <img
      className={`store-logo ${className}`}
      src={brandPath(query.data?.data.logoUrl ?? "/brand/az-logo.jpg")}
      alt="A&Z Girls Fashion"
    />
  );
}
