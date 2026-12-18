"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { money, type Product } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useLang } from "@/lib/lang-provider";
import { ProductMedia } from "./ProductMedia";
import { ProductShare } from "./ProductShare";

export function ProductDetail({ product }: { product: Product }) {
  const { add } = useCart();
  const { t, lang } = useLang();
  // In Arabic the gallery reads right to left: the left arrow is the next picture
  // and a swipe to the right moves forward, the mirror of the English behaviour.
  const rtl = lang === "ar";
  const [image, setImage] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const touch = useRef<{ x: number; y: number } | null>(null);
  // A finished swipe must not also count as a press, or the magnifier would
  // open every time the customer swipes to the next picture.
  const swiped = useRef(false);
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
  const move = (step: number) => {
    setZoomed(false);
    setImage((current) => (current + step + pictures.length) % Math.max(pictures.length, 1));
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        <div
          className={`relative aspect-[3/4] max-lg:aspect-auto max-lg:h-[min(48svh,400px)] overflow-hidden rounded-3xl border border-line/80 bg-media ${
            zoomed ? "cursor-zoom-out" : "cursor-zoom-in"
          }`}
          onMouseMove={(event) => {
            if (!zoomed) return;
            const box = event.currentTarget.getBoundingClientRect();
            setOrigin({
              x: ((event.clientX - box.left) / box.width) * 100,
              y: ((event.clientY - box.top) / box.height) * 100,
            });
          }}
          onClick={(event) => {
            // The magnifier belongs to the photo itself: a press on the picture
            // toggles it, while the arrows, the dots and a swipe never do.
            if (swiped.current) {
              swiped.current = false;
              return;
            }
            if ((event.target as HTMLElement).closest("button")) return;
            setZoomed((value) => !value);
          }}
          onTouchStart={(event) => {
            touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
          }}
          onTouchEnd={(event) => {
            const start = touch.current;
            if (!start) return;
            const dx = event.changedTouches[0].clientX - start.x;
            const dy = event.changedTouches[0].clientY - start.y;
            touch.current = null;
            if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
              swiped.current = true;
              const forward = rtl ? dx > 0 : dx < 0;
              move(forward ? 1 : -1);
            }
          }}
        >
          <ProductMedia
            src={pictures[image]?.url}
            alt={product.title}
            className="max-lg:object-contain"
            style={{
              transition: "transform 120ms ease-out",
              transform: zoomed ? "scale(2)" : "scale(1)",
              transformOrigin: `${origin.x}% ${origin.y}%`,
            }}
          />
          {pictures.length > 1 && (
            <>
              <button
                type="button"
                aria-label="next"
                onClick={(event) => {
                  event.stopPropagation();
                  move(1);
                }}
                dir="ltr"
                className="absolute left-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-ink/70 text-cream transition hover:bg-ink"
              >
                <Chevron dir={rtl ? "left" : "right"} />
              </button>
              <button
                type="button"
                aria-label="previous"
                onClick={(event) => {
                  event.stopPropagation();
                  move(-1);
                }}
                dir="ltr"
                className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-ink/70 text-cream transition hover:bg-ink"
              >
                <Chevron dir={rtl ? "right" : "left"} />
              </button>
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1">
                {pictures.map((picture, index) => (
                  <span
                    key={picture.url}
                    className={`h-1.5 w-1.5 rounded-full ${index === image ? "bg-gold" : "bg-cream/40"}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
        {pictures.length > 1 && (
          <div className="flex gap-2 overflow-x-auto">
            {pictures.map((picture, index) => (
              <button
                key={picture.url}
                type="button"
                onClick={() => {
                  setZoomed(false);
                  setImage(index);
                }}
                className={`h-16 w-14 shrink-0 overflow-hidden rounded-xl border ${
                  index === image ? "border-gold" : "border-line"
                }`}
              >
                <img src={picture.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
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
        <ProductShare product={product} />
        {product.description && (
          <p className="line-clamp-4 border-t border-line/70 pt-3 text-xs leading-relaxed text-muted">
            {product.description}
          </p>
        )}
        <p className="rounded-xl border border-line/70 bg-surface px-3 py-2 text-[11px] text-muted">
          {t("product.shippingNote")}
        </p>
      </div>
    </div>
  );
}

// Drawn rather than typed: guillemet characters get mirrored by the browser in
// right-to-left text, which flipped the arrow meant to point left.
function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}
