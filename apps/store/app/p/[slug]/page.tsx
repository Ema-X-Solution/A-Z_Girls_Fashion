import Link from "next/link";
import type { Metadata } from "next";
import { getProduct, money, type Product } from "@/lib/api";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { ProductDetail } from "@/components/ProductDetail";
import { absoluteUrl, brandName, shareImage, shareImageSize } from "@/lib/seo";

export const dynamic = "force-dynamic";

// The title, description and share card come from the product's own SEO fields,
// written in the dashboard. Missing ones fall back to the Arabic name and text.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const lang = await getLang();
  const product = await getProduct(slug).catch(() => null);
  if (!product) return { title: t(lang, "product.missing"), robots: { index: false, follow: false } };
  const seo = product.seo;
  const seoTitle = lang === "en" ? seo?.titleEn || seo?.titleAr : seo?.titleAr || seo?.titleEn;
  // A dashboard title is the owner's call and goes as written; otherwise the name
  // plus the price is what a shopper scans for. The layout adds the brand after.
  const title = seo?.customTitle && seoTitle ? seoTitle : `${product.title} - ${money(product.price)}`;
  const description = (
    (lang === "en" ? seo?.descriptionEn || seo?.descriptionAr : seo?.descriptionAr || seo?.descriptionEn) ||
    product.description ||
    `${product.title} بسعر ${money(product.price)} من ${brandName}، بتوصيل لكل محافظات مصر والدفع عند الاستلام.`
  ).slice(0, 300);
  const ownImage = seo?.image ?? product.images[0]?.url;
  const image = shareImage(ownImage);
  const canonical = absoluteUrl(`/p/${product.slug}`);
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      url: canonical,
      siteName: brandName,
      title: `${title} | ${brandName}`,
      description,
      // The 1200x630 size only belongs to the store's own share card; a product
      // photo keeps its own proportions.
      images: [{ url: image, alt: title, ...(ownImage && ownImage.trim() ? {} : shareImageSize) }],
      locale: lang === "en" ? "en_US" : "ar_EG",
    },
    twitter: { card: "summary_large_image", title: `${title} | ${brandName}`, description: description.slice(0, 200), images: [image] },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lang = await getLang();
  let product: Product | null = null;
  try {
    product = await getProduct(slug);
  } catch {
    product = null;
  }
  if (!product)
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center">
        <p className="text-sm text-cream">{t(lang, "product.missing")}</p>
        <Link href="/" className="mt-4 inline-block text-xs text-gold">
          {t(lang, "product.back")}
        </Link>
      </div>
    );

  // Product structured data, so the search result can show price and availability.
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.seo?.titleAr || product.title,
    description: product.seo?.descriptionAr || product.description,
    image: [shareImage(product.seo?.image ?? product.images[0]?.url)],
    sku: product.id,
    brand: { "@type": "Brand", name: brandName },
    offers: {
      "@type": "Offer",
      url: absoluteUrl(`/p/${product.slug}`),
      priceCurrency: "EGP",
      price: product.price,
      availability: product.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <div className="flex flex-col gap-6">
      <script
        type="application/ld+json"
        // Escaped so a quote inside the copy can never break out of the tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
      />
      <nav className="text-[11px] text-muted">
        <Link href="/" className="hover:text-gold">
          {t(lang, "list.home")}
        </Link>{" "}
        /{" "}
        <Link href={`/c/${product.category.slug || product.category.id}`} className="hover:text-gold">
          {product.category.name}
        </Link>{" "}
        / {product.title}
      </nav>
      <ProductDetail product={product} />
      {product.description && (
        <section className="rounded-2xl border border-line/80 bg-surface p-5">
          <h2 className="text-sm font-bold text-cream">{t(lang, "product.details")}</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{product.description}</p>
        </section>
      )}
    </div>
  );
}
