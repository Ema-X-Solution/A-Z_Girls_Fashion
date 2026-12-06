import type { Metadata } from "next";
import { getCategories } from "@/lib/api";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { absoluteUrl, brandDescription, brandName, shareImage, shareImageSize } from "@/lib/seo";

// Category pages are client-rendered, so their metadata comes from this server
// layout: the category's own SEO title and description when the owner filled them.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const lang = await getLang();
  const all = await getCategories().catch(() => []);
  const category = id === "all" ? null : all.find((row) => row.slug === id || row.id === id);
  const label = category ? (lang === "en" ? category.nameEn || category.name : category.name) : t(lang, "list.all");
  const seoTitle = category ? (lang === "en" ? category.seo?.titleEn || category.seo?.titleAr : category.seo?.titleAr || category.seo?.titleEn) : "";
  const seoDescription = category
    ? lang === "en"
      ? category.seo?.descriptionEn || category.seo?.descriptionAr
      : category.seo?.descriptionAr || category.seo?.descriptionEn
    : "";
  // The layout's title template adds "| A&Z Girls Fashion", so this title must
  // not carry the brand or it lands twice.
  const title = seoTitle || label;
  const description = (seoDescription || `${label} من ${brandName}: ${brandDescription}`).slice(0, 300);
  const canonical = absoluteUrl(`/c/${category?.slug ?? id}`);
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
      images: [{ url: shareImage(null), ...shareImageSize, alt: brandName }],
      locale: lang === "en" ? "en_US" : "ar_EG",
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${brandName}`,
      description,
      images: [shareImage(null)],
    },
  };
}

export default function CategoryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
