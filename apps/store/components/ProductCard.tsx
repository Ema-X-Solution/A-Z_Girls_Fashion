"use client";

import Link from "next/link";
import { money, type Card } from "@/lib/api";
import { useLang } from "@/lib/lang-provider";
import { ProductMedia } from "./ProductMedia";

export function ProductCard({ product }: { product: Card }) {
  const { t } = useLang();
  return (
    <Link
      href={`/p/${product.slug}`}
      className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line/80 bg-surface transition hover:border-gold/60"
    >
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
      <div className="flex flex-1 flex-col gap-1 p-3">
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
  );
}
