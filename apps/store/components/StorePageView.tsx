import type { Lang } from "@/lib/i18n";
import type { StorePageData } from "@/lib/api";

const pick = (lang: Lang, ar: string, en: string) => (lang === "ar" ? ar || en : en || ar);

const lines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

// Renders a page exactly as the owner saved it in the dashboard, in the chosen language.
export function StorePageView({ lang, page }: { lang: Lang; page: StorePageData }) {
  const title = pick(lang, page.titleAr, page.titleEn);
  const intro = pick(lang, page.introAr, page.introEn);
  const faq = page.kind === "faq";
  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-cream sm:text-3xl">{title}</h1>
        {intro && <p className="mt-3 text-sm leading-relaxed text-muted">{intro}</p>}
        <div className="gold-rule mt-5 w-24" />
      </header>
      <div className="flex flex-col gap-4">
        {page.sections.map((section) => {
          const heading = pick(lang, section.titleAr, section.titleEn);
          const body = lines(pick(lang, section.bodyAr, section.bodyEn));
          return (
            <section key={section.id} className="rounded-2xl border border-line/80 bg-surface p-5">
              {heading && (
                <h2 className="flex items-start gap-2 text-sm font-bold text-cream">
                  {faq && (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-gold">
                      <path d="M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8v.5" />
                      <path d="M12 17.2h.01" />
                    </svg>
                  )}
                  {heading}
                </h2>
              )}
              {body.map((line) => (
                <p key={line} className="mt-2 text-xs leading-relaxed text-muted">
                  {line}
                </p>
              ))}
            </section>
          );
        })}
      </div>
    </article>
  );
}
