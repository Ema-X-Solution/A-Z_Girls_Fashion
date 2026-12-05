"use client";

import Link from "next/link";
import { useState } from "react";
import { money, type Product } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useLang } from "@/lib/lang-provider";
import { ProductMedia } from "./ProductMedia";

export function ProductDetail({ product }: { product: Product }) {
  const { add } = useCart();
  const { t } = useLang();
  const [image, setImage] = useState(0);
  const sizes = [...new Set(product.variants.map((variant) => variant.size).filter(Boolean))];
  const colors = [...new Set(product.variants.map((variant) => variant.color).filter(Boolean))];
  const [size, setSize] = useState(sizes[0] ?? "");
  const [color, setColor] = useState(colors[0] ?? "");
  const [added, setAdded] = useState(false);

  const matches = product.variants.filter(
    (variant) => (!size || variant.size === size) && (!color || variant.color === color),
  );
  const chosen = matches.find((variant) => variant.available > 0) ?? matches[0];
  const soldOut = !chosen || chosen.available <= 0;
  const pictures = product.images.length ? product.images : [];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        <div className="relative aspect-[3/4] overflow-hidden rounded-3xl border border-line/80 bg-media">
          <ProductMedia src={pictures[image]?.url} alt={product.title} />
        </div>
        {pictures.length > 1 && (
          <div className="flex gap-2 overflow-x-auto">
            {pictures.map((picture, index) => (
              <button
                key={picture.url}
                type="button"
                onClick={() => setImage(index)}
                className={`h-16 w-14 shrink-0 overflow-hidden rounded-xl border ${
                  index === image ? "border-gold" : "border-line"
                }`}
              >
                <img src={picture.url} alt="" className="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <div>
          <p className="text-[11px] text-muted">{product.category.name}</p>
          <h1 className="mt-1 text-2xl font-bold text-cream">{product.title}</h1>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-gold">{money(product.price)}</span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="text-xs text-muted line-through">{money(product.compareAtPrice)}</span>
            )}
          </div>
        </div>

        {sizes.length > 0 && (
          <div>
            <p className="mb-2 text-xs text-muted">{t("product.size")}</p>
            <div className="flex flex-wrap gap-2">
              {sizes.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setSize(option)}
                  className={`rounded-full border px-4 py-2 text-xs transition ${
                    option === size ? "border-gold bg-gold/15 text-gold" : "border-line text-cream hover:border-gold/60"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        )}

        {colors.length > 0 && (
          <div>
            <p className="mb-2 text-xs text-muted">{t("product.color")}</p>
            <div className="flex flex-wrap gap-2">
              {colors.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setColor(option)}
                  className={`rounded-full border px-4 py-2 text-xs transition ${
                    option === color ? "border-gold bg-gold/15 text-gold" : "border-line text-cream hover:border-gold/60"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        )}

        <p className={`text-xs ${soldOut ? "text-danger" : "text-ok"}`}>
          {soldOut ? t("product.outOfStock") : t("product.inStock", { count: chosen.available })}
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={soldOut}
            onClick={() => {
              if (!chosen) return;
              add({
                variantId: chosen.id,
                slug: product.slug,
                title: product.title,
                size: chosen.size,
                color: chosen.color,
                price: chosen.price,
                image: pictures[0]?.url ?? null,
                quantity: 1,
              });
              setAdded(true);
            }}
            className="flex-1 rounded-full bg-gold px-6 py-3 text-sm font-bold text-ink transition hover:bg-gold-soft disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
          >
            {soldOut ? t("product.unavailable") : t("product.add")}
          </button>
          <Link
            href="/cart"
            className="rounded-full border border-line px-6 py-3 text-sm text-cream transition hover:border-gold hover:text-gold"
          >
            {t("nav.cart")}
          </Link>
        </div>
        {added && (
          <p className="text-xs text-ok">
            {t("product.added")}{" "}
            <Link href="/checkout" className="text-gold underline">
              {t("product.finish")}
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
