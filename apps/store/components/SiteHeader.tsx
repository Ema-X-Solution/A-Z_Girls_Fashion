"use client";

import Link from "next/link";
import { useCart } from "@/lib/cart";
import { useLang } from "@/lib/lang-provider";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  const { count } = useCart();
  const { lang, setLang, t } = useLang();
  const links = [
    { href: "/", label: t("nav.home") },
    { href: "/c/all", label: t("nav.categories") },
    { href: "/track", label: t("nav.track") },
    { href: "/contact", label: t("nav.contact") },
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-ink/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <Link href="/" aria-label={t("nav.homeLink")} className="flex items-center">
          <img src="/brand/logo.png" alt="" className="h-11 w-11 object-contain" />
          <span className="sr-only">A&Z Girls Fashion</span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-muted md:flex">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="transition hover:text-gold">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLang(lang === "ar" ? "en" : "ar")}
            aria-label={t("lang.label")}
            className="flex h-11 items-center gap-1.5 rounded-full border border-line px-3 text-xs text-muted transition hover:border-gold hover:text-gold"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" className="h-4 w-4">
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3c2.4 2.4 3.6 5.4 3.6 9s-1.2 6.6-3.6 9c-2.4-2.4-3.6-5.4-3.6-9S9.6 5.4 12 3Z" />
            </svg>
            <span>{t("lang.switch")}</span>
          </button>
          <ThemeToggle />
          <Link
            href="/cart"
            aria-label={count > 0 ? t("nav.cartCount", { count }) : t("nav.cart")}
            className="relative grid h-11 w-11 place-items-center rounded-full border border-line text-cream transition hover:border-gold hover:text-gold"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
              <path d="M3 4h2l2.3 11.3a2 2 0 0 0 2 1.7h8.2a2 2 0 0 0 2-1.6L21 8H6" />
              <circle cx="9.5" cy="20" r="1.4" />
              <circle cx="17.5" cy="20" r="1.4" />
            </svg>
            {count > 0 && (
              <span className="absolute -left-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[11px] font-bold text-ink">
                {count}
              </span>
            )}
          </Link>
        </div>
      </div>
      <nav className="flex items-center justify-center gap-5 border-t border-line/50 py-2 text-[11px] text-muted md:hidden">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className="transition hover:text-gold">
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
