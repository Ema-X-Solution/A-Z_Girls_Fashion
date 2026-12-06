import type { Metadata } from "next";
import "@fontsource/cairo/400.css";
import "@fontsource/cairo/600.css";
import "@fontsource/cairo/700.css";
import "./globals.css";
import { CartProvider } from "@/lib/cart";
import { LangProvider } from "@/lib/lang-provider";
import { ThemeProvider } from "@/lib/theme";
import { dir } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { getTheme } from "@/lib/theme-cookie";
import { getStore } from "@/lib/api";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { brandDescription, brandName, shareImage, shareImageSize, siteUrl } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: brandName, template: `%s | ${brandName}` },
  description: brandDescription,
  applicationName: brandName,
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/brand/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/brand/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: brandName,
    title: brandName,
    description: brandDescription,
    images: [{ url: shareImage(null), ...shareImageSize, alt: brandName }],
    locale: "ar_EG",
  },
  twitter: {
    card: "summary_large_image",
    title: brandName,
    description: brandDescription,
    images: [shareImage(null)],
  },
  robots: { index: true, follow: true },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const theme = await getTheme();
  // Contact links for the footer; a failed lookup just leaves the footer without them.
  const social = await getStore()
    .then((store) => (store.socialLinks ?? []).filter((link) => link.url.trim()))
    .catch(() => []);
  return (
    <html lang={lang} dir={dir(lang)} data-theme={theme}>
      <body className="antialiased">
        <ThemeProvider initial={theme}>
        <LangProvider initial={lang}>
          <CartProvider>
            <SiteHeader />
            <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 sm:px-6">{children}</main>
            <SiteFooter social={social} />
          </CartProvider>
        </LangProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
