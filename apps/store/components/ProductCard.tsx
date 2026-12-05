"use client";

import Link from "next/link";
import { useState } from "react";
import { money, type Card } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useLang } from "@/lib/lang-provider";
import { ProductMedia } from "./ProductMedia";

// One card in the home rows and the product list. The quick-add button adds the
// product without opening its page: a product with sizes or colours opens a small
// picker first, and a product without them goes straight into the cart.
export function ProductCard({ product }: { product: Card }) {
  const { t } = useLang();
  const { add } = useCart();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState(false);

  const sizes = [...new Set(product.variants.map((variant) => variant.size).filter(Boolean))];
  const colors = [...new Set(product.variants.map((variant) => variant.color).filter(Boolean))];
  const [size, setSize] = useState(sizes[0] ?? "");
  const [color, setColor] = useState(colors[0] ?? "");

  const matches = product.variants.filter(
    (variant) => (!size || variant.size === size) && (!color || variant.color === color),
  );
  const chosen = matches.find((variant) => variant.available > 0) ?? matches[0];

  function put(variantId: string) {
    add({
      variantId,
      slug: product.slug,
      title: product.title,
      size,
      color,
      price: product.price,
      image: product.image,
      quantity: 1,
    });
    setOpen(false);
    setToast(true);
    window.setTimeout(() => setToast(false), 2200);
  }

  function quickAdd() {
    if (!product.inStock) return;
    if (sizes.length > 1 || colors.length > 1) return setOpen(true);
    if (chosen && chosen.available > 0) put(chosen.id);
  }

  return (
    <div className="group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line/80 bg-surface transition hover:border-gold/60">
      <Link href={`/p/${product.slug}`} className="flex flex-col">
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-media">
          <ProductMedia src={product.image} alt={product.title} />
          {!product.inStock && (
            <span className="absolute inset-x-3 bottom-3 rounded-full bg-ink/85 py-1 text-center text-[11px] text-muted">
              {t("card.soldOut")}
            </span>
          )}
          {product.compareAtPrice && product.compareAtPrice > product.price && (
            <span className="absolute right-3 top-3 rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold text-ink">
              {t("card.offer")}
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1 p-3 pb-2">
          <p className="line-clamp-2 text-sm font-semibold text-cream">{product.title}</p>
          <p className="text-[11px] text-muted">{product.category.name}</p>
          <div className="mt-auto flex items-baseline gap-2 pt-2">
            <span className="whitespace-nowrap text-sm font-bold text-gold">{money(product.price)}</span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="whitespace-nowrap text-[11px] text-muted line-through">{money(product.compareAtPrice)}</span>
            )}
          </div>
        </div>
      </Link>

      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={quickAdd}
          disabled={!product.inStock}
          className="w-full rounded-full border border-gold/70 px-3 py-2 text-[12px] font-bold text-gold transition hover:bg-gold hover:text-ink disabled:border-line disabled:text-muted"
        >
          {product.inStock ? t("card.quickAdd") : t("card.soldOut")}
        </button>
      </div>

      {open && (
        <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-1.5 rounded-b-2xl border-t border-line/70 bg-ink/97 p-2.5 text-cream backdrop-blur-sm">
          <p className="line-clamp-1 text-[12px] font-bold">{product.title}</p>
          {sizes.length > 1 && (
            <div>
              <p className="mb-1 text-[10px] text-muted">{t("product.size")}</p>
              <div className="flex flex-wrap gap-1">
                {sizes.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setSize(option)}
                    className={`rounded-full border px-2 py-0.5 text-[11px] ${
                      option === size ? "border-gold bg-gold text-ink" : "border-line text-muted"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          )}
          {colors.length > 1 && (
            <div>
              <p className="mb-1 text-[10px] text-muted">{t("product.color")}</p>
              <div className="flex flex-wrap gap-1">
                {colors.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setColor(option)}
                    className={`rounded-full border px-2 py-0.5 text-[11px] ${
                      option === color ? "border-gold bg-gold text-ink" : "border-line text-muted"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => chosen && put(chosen.id)}
              disabled={!chosen || chosen.available <= 0}
              className="flex-1 rounded-full bg-gold px-3 py-1.5 text-[12px] font-bold text-ink disabled:opacity-60"
            >
              {t("card.quickConfirm")}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full border border-line px-3 py-1.5 text-[12px] text-muted"
            >
              {t("card.quickCancel")}
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 rounded-full bg-gold px-3 py-2 text-center text-[11px] font-bold text-ink">
          {t("card.added")}
        </div>
      )}
    </div>
  );
}
