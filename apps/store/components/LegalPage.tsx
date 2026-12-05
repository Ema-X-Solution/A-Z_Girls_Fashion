import type { Lang } from "@/lib/i18n";
import { legal, type LegalSlug } from "@/lib/legal";

export function LegalPage({ lang, slug }: { lang: Lang; slug: Exclude<LegalSlug, "contact"> }) {
  const doc = legal[lang][slug];
  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-cream sm:text-3xl">{doc.title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">{doc.intro}</p>
        <p className="mt-3 text-[11px] text-muted">{doc.updated}</p>
        <div className="gold-rule mt-5 w-24" />
      </header>
      <div className="flex flex-col gap-4">
        {doc.blocks.map((block) => (
          <section key={block.heading} className="rounded-2xl border border-line/80 bg-surface p-5">
            <h2 className="text-sm font-bold text-cream">{block.heading}</h2>
            {block.body.map((line) => (
              <p key={line} className="mt-2 text-xs leading-relaxed text-muted">
                {line}
              </p>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
