"use client";

import Link from "next/link";
import { useLang } from "@/lib/lang-provider";
import { legalLinks } from "@/lib/legal";
import { socialLabel, type SocialLink } from "@/lib/social";
import { SocialIcon } from "./SocialIcon";

export function SiteFooter({ social = [] }: { social?: SocialLink[] }) {
  const { t, lang } = useLang();
  return (
    <footer className="border-t border-line/70 py-8">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-5 px-4 text-center sm:px-6">
        <div className="gold-rule w-24" />
        <div className="flex flex-col items-center gap-1">
          <p className="text-cream">A&Z Girls Fashion</p>
          <p className="text-xs text-muted">{t("footer.tagline")}</p>
        </div>
        <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs">
          {legalLinks.map((link) => (
            <Link
              key={link.slug}
              href={link.href}
              className="text-muted transition hover:text-gold"
            >
              {lang === "ar" ? link.ar : link.en}
            </Link>
          ))}
        </nav>
        {social.length > 0 && (
          <div className="flex items-center justify-center gap-2">
            {social.map((link) => (
              <a
                key={`${link.kind}-${link.url}`}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                aria-label={socialLabel(link, lang)}
                className="grid h-9 w-9 place-items-center rounded-full border border-line/70 text-muted transition hover:border-gold hover:text-gold"
              >
                <SocialIcon kind={link.kind} className="h-4 w-4" />
              </a>
            ))}
          </div>
        )}
        <p className="text-xs text-muted">
          © {new Date().getFullYear()} {t("footer.rights")}
        </p>
      </div>
    </footer>
  );
}
