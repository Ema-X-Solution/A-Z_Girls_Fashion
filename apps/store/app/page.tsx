import Link from "next/link";
import type { Metadata } from "next";
import { getProducts, type Card } from "@/lib/api";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { ProductCard } from "@/components/ProductCard";
import { brandDescription, brandName, shareImage, shareImageSize } from "@/lib/seo";

export const dynamic = "force-dynamic";

// The home page is the root segment, where the layout's title template does not
// reach, so its title carries the brand itself.
const homeTitle = "فساتين وملابس وأحذية وشنط وإكسسوارات بناتي";
export const metadata: Metadata = {
  title: `${homeTitle} | ${brandName}`,
  description: brandDescription,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: brandName,
    title: `${homeTitle} | ${brandName}`,
    description: brandDescription,
    images: [{ url: shareImage(null), ...shareImageSize, alt: brandName }],
    locale: "ar_EG",
  },
  twitter: {
    card: "summary_large_image",
    title: `${homeTitle} | ${brandName}`,
    description: brandDescription,
    images: [shareImage(null)],
  },
};

export default async function HomePage() {
  const lang = await getLang();
  let newest: Card[] = [];
  let featured: Card[] = [];
  let failed = false;
  try {
    const [fresh, picks] = await Promise.all([
      getProducts("sort=newest&pageSize=8"),
      getProducts("sort=price_desc&pageSize=4"),
    ]);
    newest = fresh.data;
    featured = picks.data;
  } catch {
    failed = true;
  }

  return (
    <div className="flex flex-col gap-12">
      <section className="relative overflow-hidden rounded-3xl border border-line/70 bg-surface px-6 py-12 sm:px-10 sm:py-16">
        <div className="absolute -left-24 -top-24 h-64 w-64 rounded-full bg-gold/10 blur-3xl" />
        <p className="text-xs tracking-[0.3em] text-gold">{t(lang, "home.eyebrow")}</p>
        <h1 className="mt-4 max-w-xl text-3xl font-bold leading-snug text-cream sm:text-5xl sm:leading-tight">
          {t(lang, "home.title")} <span className="text-gold">{t(lang, "home.titleAccent")}</span>
        </h1>
        <p className="mt-4 max-w-md text-sm text-muted sm:text-base">{t(lang, "home.lead")}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="#new" className="rounded-full bg-gold px-6 py-3 text-sm font-bold text-ink transition hover:bg-gold-soft">
            {t(lang, "home.shopNew")}
          </Link>
          <Link href="/track" className="rounded-full border border-line px-6 py-3 text-sm text-cream transition hover:border-gold hover:text-gold">
            {t(lang, "home.track")}
          </Link>
        </div>
      </section>

      {failed && (
        <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">{t(lang, "home.failed")}</p>
      )}

      <section id="new" className="flex flex-col gap-4">
        <SectionTitle title={t(lang, "home.new")} action={{ href: "/c/all?sort=newest", label: t(lang, "home.all") }} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {newest.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {featured.length > 0 && (
        <section className="flex flex-col gap-4">
          <SectionTitle title={t(lang, "home.picks")} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

    </div>
  );
}

function SectionTitle({ title, action }: { title: string; action?: { href: string; label: string } }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <h2 className="text-lg font-bold text-cream sm:text-xl">{title}</h2>
      {action && (
        <Link href={action.href} className="text-xs text-gold transition hover:text-gold-soft">
          {action.label}
        </Link>
      )}
    </div>
  );
}
