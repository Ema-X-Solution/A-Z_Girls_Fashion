"use client";

import { useEffect, useRef, useState } from "react";
import { money, type Product } from "@/lib/api";
import { useLang } from "@/lib/lang-provider";

// Sharing sits under the add-to-cart row. WhatsApp and Facebook get their own
// buttons because they are what shoppers here actually use; the phone's own
// share sheet covers every other app (Instagram, Telegram, Messages…), and it
// only exists on devices that have one, so the button follows the browser.
export function ProductShare({ product }: { product: Product }) {
  const { t, lang } = useLang();
  const [nativeShare, setNativeShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // Built at click time: the origin is only known in the browser, and reading it
  // during render would make the server and client markup disagree.
  const link = () => `${window.location.origin}/p/${product.slug}`;
  const message = () =>
    t("product.shareText", { title: product.title, price: money(product.price) });

  const open = (url: string) => {
    const popup = window.open(url, "_blank", "noopener,noreferrer,width=600,height=640");
    if (popup) popup.opener = null;
  };

  const whatsapp = () => open(`https://wa.me/?text=${encodeURIComponent(`${message()}\n${link()}`)}`);
  const facebook = () =>
    open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link())}`);

  const share = async () => {
    try {
      await navigator.share({ title: product.title, text: message(), url: link() });
    } catch {
      // A cancelled share sheet is the shopper's choice, not an error to show.
    }
  };

  const copy = async () => {
    const url = link();
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Older browsers, and any page not served over https, have no clipboard API.
      const field = document.createElement("textarea");
      field.value = url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      document.execCommand("copy");
      document.body.removeChild(field);
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11px] text-muted">{t("product.share")}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={whatsapp} className={chip}>
          <WhatsappIcon />
          {t("product.shareWhatsapp")}
        </button>
        <button type="button" onClick={facebook} className={chip}>
          <FacebookIcon />
          {t("product.shareFacebook")}
        </button>
        {nativeShare && (
          <button type="button" onClick={share} className={chip}>
            <ShareIcon />
            {t("product.shareMore")}
          </button>
        )}
        <button type="button" onClick={copy} className={chip} aria-live="polite">
          {copied ? <CheckIcon /> : <LinkIcon />}
          {copied ? t("product.copied") : t("product.copyLink")}
        </button>
      </div>
    </div>
  );
}

const chip =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-2.5 py-2 text-[11px] text-cream transition hover:border-gold hover:text-gold";

// Drawn, not icon-font: the icons stay crisp, inherit the text colour, and no
// extra request is needed for four small marks.
function WhatsappIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.11.82.83-3.04-.2-.31a8.19 8.19 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.24-8.23 2.2 0 4.26.86 5.82 2.41a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.15-.25-.02-.39.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.83-.2-.48-.4-.41-.56-.42h-.47c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07s.89 2.4 1.01 2.57c.13.16 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.47-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.14-1.18-.06-.11-.22-.17-.47-.29Z" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.5-3.92 3.77-3.92 1.09 0 2.23.2 2.23.2v2.46h-1.26c-1.24 0-1.63.78-1.63 1.57v1.9h2.78l-.44 2.91h-2.34V22c4.78-.76 8.45-4.92 8.45-9.94Z" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4" />
      <path d="M8 8l4-4 4 4" />
      <path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.7 5.23" />
      <path d="M14 11a5 5 0 0 0-7.07 0L4.81 13.1a5 5 0 0 0 7.07 7.07l1.42-1.42" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12.5l5 5L20 6.5" />
    </svg>
  );
}
