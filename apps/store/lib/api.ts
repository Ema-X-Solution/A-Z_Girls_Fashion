// Same origin in production (nginx proxies /api); a build-time URL only for previews and tests.
export const apiBase = (
  (typeof window === "undefined" ? process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL : process.env.NEXT_PUBLIC_API_URL) ?? ""
).replace(/\/$/, "");

export type Card = {
  id: string;
  slug: string;
  title: string;
  price: number;
  compareAtPrice: number | null;
  image: string | null;
  images: string[];
  inStock: boolean;
  sizes: string[];
  colors: string[];
  variants: Variant[];
  category: { id: string; name: string };
};
export type CategorySeo = { titleAr: string; titleEn: string; descriptionAr: string; descriptionEn: string };
export type Category = {
  id: string;
  name: string;
  nameEn: string;
  slug: string;
  seo: CategorySeo;
  products: number;
};
export type ShippingZone = { governorate: string; fee: number; freeOver: number | null };
export type StoreSocialLink = { kind: string; label: string; url: string };
export type StoreInfo = {
  name: string;
  supportPhone: string;
  supportEmail: string;
  onlinePayment: boolean;
  cashOnDelivery: boolean;
  shipping: ShippingZone[];
  socialLinks: StoreSocialLink[];
};
export type StorePageSection = {
  id: string;
  position: number;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
};
export type StorePageData = {
  slug: string;
  kind: "doc" | "faq";
  titleAr: string;
  titleEn: string;
  introAr: string;
  introEn: string;
  published: boolean;
  sections: StorePageSection[];
};
export type Variant = { id: string; size: string; color: string; price: number; available: number };
export type ProductSeo = {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  image: string | null;
  // The owner wrote a store title in the dashboard, so it is used as it is.
  customTitle: boolean;
  updatedAt: string | null;
};
export type Product = {
  id: string;
  slug: string;
  title: string;
  description: string;
  seo: ProductSeo;
  price: number;
  compareAtPrice: number | null;
  images: { url: string; color: string }[];
  variants: Variant[];
  inStock: boolean;
  category: { id: string; name: string; nameEn: string; slug: string };
};
export type SitemapData = {
  products: { slug: string; updatedAt: string | null }[];
  categories: { slug: string }[];
};
export type OrderLine = { name: string; size: string; color: string; quantity: number; unitPrice: number; total: number };
export type TrackedOrder = {
  number: string;
  status: "NEW" | "PREPARING" | "SHIPPED" | "DELIVERED" | "CANCELLED";
  createdAt: string;
  subtotal: number;
  shipping: number;
  total: number;
  paymentMethod: "PAYMOB" | "COD";
  customerName: string;
  governorate: string;
  items: OrderLine[];
};

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function body<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${apiBase}/api${path}`, { cache: "no-store", ...init });
  const payload = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(payload?.error?.code ?? "ERROR", payload?.error?.message ?? "حصلت مشكلة، جربي تاني.", res.status);
  return payload as T;
}

export const money = (value: number) =>
  `${new Intl.NumberFormat("en-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value ?? 0))} EGP`;

export const getStore = () => body<{ data: StoreInfo }>("/storefront/store").then((r) => r.data);
export const getCategories = () => body<{ data: Category[] }>("/storefront/categories").then((r) => r.data);
export const getProducts = (query = "") =>
  body<{ data: Card[]; total: number; page: number; pageSize: number }>(`/storefront/products?${query}`);
export const getPage = (slug: string) =>
  body<{ data: StorePageData }>(`/storefront/pages/${encodeURIComponent(slug)}`).then((r) => r.data);
export const getSitemap = () =>
  body<{ data: SitemapData }>("/storefront/sitemap").then((r) => r.data);
export const getProduct = (slug: string) =>
  body<{ data: Product }>(`/storefront/products/${encodeURIComponent(slug)}`).then((r) => r.data);
export const trackOrder = (number: string, phone: string) =>
  body<{ data: TrackedOrder }>(`/storefront/orders/${encodeURIComponent(number)}?phone=${encodeURIComponent(phone)}`).then((r) => r.data);

export type NewOrder = {
  customerName: string;
  customerPhone: string;
  governorate: string;
  address: string;
  notes?: string;
  paymentMethod: "PAYMOB" | "COD";
  items: { variantId: string; quantity: number }[];
};
export const createOrder = (order: NewOrder) =>
  body<{ data: { id: string; number: string; status: string; subtotal: number; shipping: number; total: number; paymentMethod: string } }>(
    "/storefront/orders",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(order) },
  ).then((r) => r.data);

export const statusLabel: Record<TrackedOrder["status"], string> = {
  NEW: "تم استلام الطلب",
  PREPARING: "جاري التجهيز",
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التسليم",
  CANCELLED: "ملغي",
};
