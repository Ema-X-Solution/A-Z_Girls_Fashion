"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { getCategories, getProducts, type Card, type Category } from "@/lib/api";
import { useLang } from "@/lib/lang-provider";
import { ProductCard } from "@/components/ProductCard";

export default function ProductsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const { t } = useLang();

  const category = search.get("category") ?? (params.id !== "all" ? params.id : "");
  const sort = search.get("sort") ?? "newest";
  const query = search.get("q") ?? "";
  const size = search.get("size") ?? "";
  const color = search.get("color") ?? "";

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const search = new URLSearchParams({ sort, pageSize: "60" });
    if (category) search.set("category", category);
    if (query) search.set("q", query);
    getProducts(search.toString())
      .then((result) => alive && setProducts(result.data))
      .catch(() => alive && setProducts([]))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [category, sort, query]);

  const update = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(search.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === "") next.delete(key);
        else next.set(key, value);
      }
      const target = params.id === "all" ? "/c/all" : `/c/${params.id}`;
      const queryString = next.toString();
      router.replace(queryString ? `${target}?${queryString}` : target, { scroll: false });
    },
    [params.id, router, search],
  );

  const sizes = [...new Set(products.flatMap((product) => product.sizes))];
  const colors = [...new Set(products.flatMap((product) => product.colors))];
  const shown = products.filter(
    (product) => (!size || product.sizes.includes(size)) && (!color || product.colors.includes(color)),
  );
  const total = categories.reduce((sum, row) => sum + row.products, 0);
  const activeName = categories.find((row) => row.id === category)?.name;
  const sorts = [
    { value: "newest", label: t("sort.newest") },
    { value: "price_asc", label: t("sort.priceAsc") },
    { value: "price_desc", label: t("sort.priceDesc") },
  ];

  return (
    <div className="flex flex-col gap-5">
      <nav className="text-[11px] text-muted">
        <Link href="/" className="hover:text-gold">
          {t("list.home")}
        </Link>{" "}
        / {activeName ?? t("list.all")}
      </nav>

      <div className="sticky top-[103px] z-20 -mx-4 border-b border-line/60 bg-ink/95 px-4 py-2 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:px-0 md:py-0">
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] md:flex-wrap md:overflow-visible md:pb-0">
          <FilterChip active={!category} onClick={() => update({ category: null })} label={t("list.all")} count={total} />
          {categories.map((row) => (
            <FilterChip
              key={row.id}
              active={row.id === category || row.slug === category}
              onClick={() => router.replace(`/c/${row.slug || row.id}`, { scroll: false })}
              label={row.name}
              count={row.products}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">{loading ? "…" : t("list.count", { count: shown.length })}</p>
        <div className="flex flex-wrap gap-2">
          {sorts.map((option) => (
            <Chip key={option.value} active={option.value === sort} onClick={() => update({ sort: option.value })}>
              {option.label}
            </Chip>
          ))}
        </div>
      </div>

      {(sizes.length > 0 || colors.length > 0) && (
        <div className="flex flex-wrap gap-2">
          {sizes.map((option) => (
            <Chip key={option} active={option === size} onClick={() => update({ size: option === size ? null : option })}>
              {t("size.label", { size: option })}
            </Chip>
          ))}
          {colors.map((option) => (
            <Chip key={option} active={option === color} onClick={() => update({ color: option === color ? null : option })}>
              {option}
            </Chip>
          ))}
        </div>
      )}

      {shown.length === 0 && !loading ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-center text-sm text-muted">{t("list.empty")}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs transition ${
        active
          ? "border-gold bg-gold text-ink shadow-[0_10px_24px_-14px_rgba(195,160,75,0.8)]"
          : "border-line bg-surface text-cream hover:border-gold/60 hover:text-gold"
      }`}
    >
      <span className="font-semibold">{label}</span>
      <span className={`text-[10px] ${active ? "text-ink/70" : "text-muted"}`}>{count}</span>
    </button>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1.5 text-xs transition ${
        active ? "border-gold bg-gold/15 text-gold" : "border-line text-muted hover:border-gold/60 hover:text-cream"
      }`}
    >
      {children}
    </button>
  );
}
