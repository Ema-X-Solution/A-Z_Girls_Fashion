import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { StorePageView } from "@/components/StorePageView";
import { getPage } from "@/lib/api";
import { getLang } from "@/lib/lang";
import { legal } from "@/lib/legal";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const page = await getPage("shipping").catch(() => null);
  const saved = page ? (lang === "ar" ? page.titleAr || page.titleEn : page.titleEn || page.titleAr) : "";
  return { title: `${saved || legal[lang].shipping.title} — A&Z Girls Fashion` };
}

export default async function Page() {
  const lang = await getLang();
  const page = await getPage("shipping").catch(() => null);
  if (!page) return <LegalPage lang={lang} slug="shipping" />;
  return <StorePageView lang={lang} page={page} />;
}
