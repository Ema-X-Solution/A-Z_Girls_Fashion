"use client";

import Link from "next/link";
import { money } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useLang } from "@/lib/lang-provider";
import { ProductMedia } from "@/components/ProductMedia";

export default function CartPage() {
  const { items, subtotal, setQuantity, remove, ready } = useCart();
  const { t } = useLang();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-cream">{t("cart.title")}</h1>
      {!ready ? (
        <p className="text-sm text-muted">{t("cart.loading")}</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center">
          <p className="text-sm text-cream">{t("cart.empty")}</p>
          <Link href="/" className="mt-4 inline-block rounded-full bg-gold px-6 py-3 text-sm font-bold text-ink">
            {t("cart.browse")}
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="flex flex-col gap-3">
            {items.map((item) => (
              <div key={item.variantId} className="flex gap-3 rounded-2xl border border-line/80 bg-surface p-3">
                <div className="h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-media">
                  <ProductMedia src={item.image} alt={item.title} />
                </div>
                <div className="flex flex-1 flex-col gap-1">
                  <Link href={`/p/${item.slug}`} className="text-sm font-semibold text-cream hover:text-gold">
                    {item.title}
                  </Link>
                  <p className="text-[11px] text-muted">
                    {[item.size, item.color].filter(Boolean).join(" · ")}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 rounded-full border border-line px-2 py-1">
                      <button type="button" onClick={() => setQuantity(item.variantId, item.quantity - 1)} className="px-1 text-sm text-muted">
                        −
                      </button>
                      <span className="min-w-6 text-center text-xs text-cream">{item.quantity}</span>
                      <button type="button" onClick={() => setQuantity(item.variantId, item.quantity + 1)} className="px-1 text-sm text-muted">
                        +
                      </button>
                    </div>
                    <span className="text-sm font-bold text-gold">{money(item.price * item.quantity)}</span>
                  </div>
                </div>
                <button type="button" onClick={() => remove(item.variantId)} className="self-start text-[11px] text-muted hover:text-danger">
                  {t("cart.remove")}
                </button>
              </div>
            ))}
          </div>

          <aside className="h-fit rounded-2xl border border-line/80 bg-surface p-5">
            <h2 className="text-sm font-bold text-cream">{t("cart.summary")}</h2>
            <div className="mt-4 flex items-center justify-between text-xs text-muted">
              <span>{t("cart.subtotal")}</span>
              <span className="text-cream">{money(subtotal)}</span>
            </div>
            <Link
              href="/checkout"
              className="mt-5 block rounded-full bg-gold px-6 py-3 text-center text-sm font-bold text-ink transition hover:bg-gold-soft"
            >
              {t("cart.checkout")}
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
