"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/lib/cart";
import { useLang } from "@/lib/lang-provider";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  const { count } = useCart();
  const { lang, setLang, t } = useLang();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const links = [
    { href: "/", label: t("nav.home") },
    { href: "/c/all", label: t("nav.categories") },
    { href: "/track", label: t("nav.track") },
    { href: "/contact", label: t("nav.contact") },
  ];

  // While the drawer is open: lock the page behind it, close on Esc, and put focus on its close button.
  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const cartLabel = count > 0 ? t("nav.cartCount", { count }) : t("nav.cart");

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line/70 bg-ink/90 backdrop-blur">
        {/* Desktop: unchanged three-part row (logo, links, controls). */}
        <div className="mx-auto hidden w-full max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6 md:flex">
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
              aria-label={cartLabel}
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

        {/* Mobile: one 56px row — logo at the start edge, cart + theme + menu grouped at the end. */}
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-3 sm:px-4 md:hidden">
          <Link href="/" aria-label={t("nav.homeLink")} className="flex items-center">
            <img src="/brand/logo.png" alt="" className="h-11 w-11 object-contain" />
            <span className="sr-only">A&Z Girls Fashion</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/cart"
              aria-label={cartLabel}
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
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={t("nav.menu")}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              className="grid h-11 w-11 place-items-center rounded-full border border-line text-cream transition hover:border-gold hover:text-gold"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true" className="h-5 w-5">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Drawer lives outside the header: the header's backdrop-blur would otherwise trap a fixed child. */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
            className="absolute inset-0 bg-black/60"
          />
          <div
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label={t("nav.menu")}
            className="absolute inset-y-0 start-0 flex w-[82%] max-w-xs flex-col border-e border-line bg-ink shadow-2xl"
          >
            <div className="flex h-14 items-center justify-between border-b border-line/60 px-4">
              <Link href="/" onClick={() => setMenuOpen(false)} aria-label={t("nav.homeLink")} className="flex items-center gap-2">
                <img src="/brand/logo.png" alt="" className="h-9 w-9 object-contain" />
                <span className="text-sm font-semibold text-cream">A&Z Girls Fashion</span>
              </Link>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label={t("nav.closeMenu")}
                className="grid h-11 w-11 place-items-center rounded-full border border-line text-muted transition hover:border-gold hover:text-gold"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true" className="h-5 w-5">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-2 py-3">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex h-12 items-center rounded-xl px-4 text-base text-cream transition hover:bg-line/40 hover:text-gold"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
            <div className="border-t border-line/60 p-3">
              <button
                type="button"
                onClick={() => {
                  setLang(lang === "ar" ? "en" : "ar");
                  setMenuOpen(false);
                }}
                aria-label={t("lang.label")}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line px-4 text-base text-muted transition hover:border-gold hover:text-gold"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" className="h-5 w-5">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M3 12h18M12 3c2.4 2.4 3.6 5.4 3.6 9s-1.2 6.6-3.6 9c-2.4-2.4-3.6-5.4-3.6-9S9.6 5.4 12 3Z" />
                </svg>
                <span>{t("lang.switch")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
