import { useState } from "react";
import { ArrowRight, ArrowLeft, Search, Trash2, Upload, Copy } from "lucide-react";
import { api, patch, post, del } from "../../api";
import { ar, formatMoney as fm } from "../../i18n";
import { Button } from "../../components/ui/button";
import { Pagination } from "../../components/application/Pagination";
import { usePagination } from "../../hooks/usePagination";
import { useDebouncedSearch } from "../../hooks/useDebouncedSearch";
import { useData } from "../../hooks/useData";
import { useAction, readableError, notify } from "../../app/notifications";
import { copyText, storeProductLink } from "../shared/store-link";
import {
  Loading,
  ErrorState,
  Modal,
  Field,
  Header,
  Table,
} from "../../components/application/Primitives";
import { prepareProductImage } from "../shared/ProductImage";
import { type Row } from "../../app/types";
import { FormField } from "../management/Tools";
import "../management/management.css";
import "./store.css";

const text = (v: unknown) => (v == null ? "" : String(v));

export function StoreProducts() {
  const [q, setQ] = useState(""),
    [visible, setVisible] = useState(""),
    { debounced, searchPending } = useDebouncedSearch(q),
    paging = usePagination(`${q.trim()}|${visible}`),
    [selected, setSelected] = useState<string[]>([]),
    [editing, setEditing] = useState<string | null>(null),
    action = useAction(),
    query = useData(
      `/store/products?q=${encodeURIComponent(debounced)}${visible ? `&visible=${visible}` : ""}&${paging.query}`,
      true,
      searchPending,
    );
  const rows: Row[] = query.data?.data ?? [];
  const ids = rows.map((r) => r.id);
  const allSelected = ids.length > 0 && ids.every((i) => selected.includes(i));
  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const setOne = (r: Row, value: boolean) =>
    action.run(() => patch(`/store/products/${r.id}`, { storeVisible: value }));
  const bulk = (value: boolean) =>
    action.run(
      async () => {
        const res = await post("/store/products/bulk-visibility", { ids: selected, visible: value });
        const skipped = res.data.skipped.length;
        return skipped
          ? `تم تحديث ${res.data.updated} منتج، وتخطي ${skipped} بدون صور`
          : `تم تحديث ${res.data.updated} منتج`;
      },
      () => setSelected([]),
    );
  return (
    <>
      <Header title="منتجات المتجر" subtitle="تحكم في ما يظهر في المتجر الإلكتروني وبياناته وصوره" />
      <section className="panel">
        <div className="management-tools store-filters">
          <FormField label="بحث">
            <div className="search">
              <Search size={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="الاسم أو الكود أو الرابط" />
            </div>
          </FormField>
          <FormField label="الظهور في المتجر">
            <select value={visible} onChange={(e) => setVisible(e.target.value)}>
              <option value="">كل المنتجات</option>
              <option value="1">ظاهر في المتجر</option>
              <option value="0">مخفي</option>
            </select>
          </FormField>
          <div className="store-filter-action">
            <Button
              variant="outline"
              disabled={!ids.length}
              onClick={() =>
                setSelected((s) => (allSelected ? s.filter((x) => !ids.includes(x)) : [...new Set([...s, ...ids])]))
              }
            >
              {allSelected ? "إلغاء اختيار الصفحة" : "اختيار كل منتجات الصفحة"}
            </Button>
          </div>
        </div>
        {selected.length > 0 && (
          <div className="store-bulk" role="region" aria-label="إجراءات جماعية">
            <span>تم اختيار {selected.length} منتج</span>
            <span className="spacer" />
            <Button disabled={action.busy} onClick={() => bulk(true)}>إظهار في المتجر</Button>
            <Button variant="outline" disabled={action.busy} onClick={() => bulk(false)}>إخفاء من المتجر</Button>
            <Button variant="ghost" onClick={() => setSelected([])}>إلغاء الاختيار</Button>
          </div>
        )}
        {query.isLoading ? (
          <Loading />
        ) : query.error ? (
          <ErrorState error={query.error} retry={() => query.refetch()} />
        ) : (
          <>
            <div className="store-table store-table-products">
            <Table
              rows={rows}
              columns={[
                {
                  label: "",
                  render: (r) => (
                    <input
                      type="checkbox"
                      aria-label={`اختيار ${r.nameAr}`}
                      checked={selected.includes(r.id)}
                      onChange={() => toggle(r.id)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  ),
                },
                {
                  label: "المنتج",
                  render: (r) => (
                    <div className="store-cell store-person">
                      {r.storeImages[0]?.url ? (
                        <img className="store-thumb" src={r.storeImages[0].url} alt="" />
                      ) : (
                        <div className="store-thumb" />
                      )}
                      <div>
                        <strong>{r.storeTitleAr || r.nameAr}</strong>
                        <small dir="ltr">{r.sku}</small>
                      </div>
                    </div>
                  ),
                },
                {
                  label: "سعر الكاشير",
                  render: (r) =>
                    r.posPriceMin == null
                      ? "-"
                      : r.posPriceMin === r.posPriceMax
                        ? fm(r.posPriceMin)
                        : `من ${fm(r.posPriceMin)}`,
                },
                { label: "سعر المتجر", render: (r) => (r.storePrice ? fm(r.storePrice) : "نفس سعر الكاشير") },
                { label: "الصور", render: (r) => r.storeImages.length },
                {
                  label: "ظاهر في المتجر",
                  render: (r) => (
                    <div>
                      <input
                        type="checkbox"
                        role="switch"
                        className="switch"
                        aria-label={`إظهار ${r.nameAr} في المتجر`}
                        checked={r.storeVisible}
                        disabled={action.busy}
                        onChange={(e) => setOne(r, e.target.checked)}
                      />
                      {!r.storeVisible && r.storeImages.length === 0 && (
                        <small className="store-noimg">يحتاج صورة للنشر</small>
                      )}
                    </div>
                  ),
                },
                {
                  label: "",
                  render: (r) => (
                    <Button variant="ghost" onClick={() => setEditing(r.id)}>
                      تعديل بيانات المتجر
                    </Button>
                  ),
                },
              ]}
            />
            </div>
            <Pagination
              page={paging.page}
              pageSize={paging.pageSize}
              onPageChange={paging.setPage}
              onPageSizeChange={paging.setPageSize}
              length={rows.length}
              total={query.data?.total ?? 0}
              disabled={query.isFetching || searchPending}
              unit="منتج"
            />
          </>
        )}
      </section>
      {editing && (
        <StoreProductModal
          key={editing}
          id={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

export function StoreProductSection({ productId, onClose }: { productId: string; onClose?: () => void }) {
  const query = useData(`/store/products/${productId}`);
  const p: Row | undefined = query.data?.data;
  if (!p)
    return query.error ? <ErrorState error={query.error} retry={() => query.refetch()} /> : <Loading />;
  return <StoreProductForm key={productId} product={p} onClose={onClose} />;
}

function StoreProductModal({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useData(`/store/products/${id}`);
  const p: Row | undefined = query.data?.data;
  return (
    <Modal title="بيانات المنتج في المتجر" open onClose={onClose}>
      {query.isLoading || !p ? (
        query.error ? <ErrorState error={query.error} retry={() => query.refetch()} /> : <Loading />
      ) : (
        <StoreProductForm product={p} onClose={onClose} />
      )}
    </Modal>
  );
}

function StoreProductForm({ product: p, onClose }: { product: Row; onClose?: () => void }) {
  const action = useAction(),
    imagesQuery = useData(`/store/products/${p.id}`),
    images: Row[] = imagesQuery.data?.data.storeImages ?? p.storeImages,
    [f, setF] = useState({
      storeVisible: !!p.storeVisible,
      storeSlug: text(p.storeSlug),
      storeTitleAr: text(p.storeTitleAr),
      storeTitleEn: text(p.storeTitleEn),
      storeDescAr: text(p.storeDescAr),
      storeDescEn: text(p.storeDescEn),
      storePrice: text(p.storePrice),
      compareAtPrice: text(p.compareAtPrice),
      weightGrams: text(p.weightGrams),
      lengthCm: text(p.lengthCm),
      widthCm: text(p.widthCm),
      heightCm: text(p.heightCm),
    }),
    [error, setError] = useState(""),
    set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
      setF((s) => ({ ...s, [k]: e.target.value }));
  const run = (fn: () => Promise<unknown>) => action.run(fn, undefined, true);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError("");
    try {
      for (const file of Array.from(files)) {
        const dataUrl = await prepareProductImage(file);
        await post(`/store/products/${p.id}/images`, { dataUrl });
      }
      await imagesQuery.refetch();
    } catch (e) {
      setError(readableError(e));
    }
  };
  const move = (index: number, dir: -1 | 1) => {
    const next = [...images];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j]!, next[index]!];
    run(async () => {
      await api(`/store/products/${p.id}/images/order`, {
        method: "PUT",
        body: JSON.stringify({ ids: next.map((i) => i.id) }),
      });
      await imagesQuery.refetch();
    });
  };
  const remove = (imageId: string) =>
    run(async () => {
      await del(`/store/products/${p.id}/images/${imageId}`);
      await imagesQuery.refetch();
    });
  const save = () =>
    action.run(
      () => patch(`/store/products/${p.id}`, f),
      onClose,
      true,
    );
  return (
    <div className="product-edit">
      <p>
        <strong>{p.nameAr}</strong> <small dir="ltr">{p.sku}</small>
      </p>
      <div className="store-form">
        <label className="store-switch-row wide">
          <input
            type="checkbox"
            role="switch"
            className="switch"
            checked={f.storeVisible}
            onChange={(e) => setF((s) => ({ ...s, storeVisible: e.target.checked }))}
          />
          ظاهر في المتجر
        </label>
        <Field label="الاسم في المتجر (عربي)">
          <input value={f.storeTitleAr} onChange={set("storeTitleAr")} placeholder={p.nameAr} />
        </Field>
        <Field label="الاسم في المتجر (إنجليزي)">
          <input dir="ltr" value={f.storeTitleEn} onChange={set("storeTitleEn")} placeholder={p.nameEn ?? ""} />
        </Field>
        <Field label="رابط المنتج" hint="يُنشأ تلقائيًا من اسم المنتج لو تركته فارغًا">
          <input dir="ltr" value={f.storeSlug} onChange={set("storeSlug")} />
        </Field>
        {f.storeSlug && (
          <div className="wide store-product-link">
            <span dir="ltr">{storeProductLink(f.storeSlug)}</span>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void copyText(storeProductLink(f.storeSlug)).then(() =>
                  notify("تم نسخ رابط المنتج في المتجر"),
                );
              }}
            >
              <Copy size={16} />
              نسخ الرابط
            </Button>
          </div>
        )}
        <Field label="الوزن (جرام)">
          <input type="number" min="1" value={f.weightGrams} onChange={set("weightGrams")} />
        </Field>
        <Field label="سعر المتجر" hint="اتركه فارغًا لاستخدام سعر الكاشير">
          <input type="number" min="0" step="0.01" value={f.storePrice} onChange={set("storePrice")} />
        </Field>
        <Field label="السعر قبل الخصم">
          <input type="number" min="0" step="0.01" value={f.compareAtPrice} onChange={set("compareAtPrice")} />
        </Field>
        <Field label="الطول (سم)">
          <input type="number" min="0" step="0.1" value={f.lengthCm} onChange={set("lengthCm")} />
        </Field>
        <Field label="العرض (سم)">
          <input type="number" min="0" step="0.1" value={f.widthCm} onChange={set("widthCm")} />
        </Field>
        <Field label="الارتفاع (سم)">
          <input type="number" min="0" step="0.1" value={f.heightCm} onChange={set("heightCm")} />
        </Field>
        <div className="wide">
          <Field label="الوصف (عربي)">
            <textarea value={f.storeDescAr} onChange={set("storeDescAr")} />
          </Field>
        </div>
        <div className="wide">
          <Field label="الوصف (إنجليزي)">
            <textarea dir="ltr" value={f.storeDescEn} onChange={set("storeDescEn")} />
          </Field>
        </div>
      </div>
      <div>
        <strong>صور المتجر</strong> <small>الصورة الأولى هي الرئيسية</small>
        <div className="store-images">
          {images.map((img, i) => (
            <div className="store-image" key={img.id}>
              <img src={img.url} alt="" />
              {i === 0 && <span className="first">الرئيسية</span>}
              <div className="row">
                <Button variant="ghost" aria-label="تقديم" disabled={i === 0 || action.busy} onClick={() => move(i, -1)}>
                  <ArrowRight size={14} />
                </Button>
                <Button variant="ghost" aria-label="تأخير" disabled={i === images.length - 1 || action.busy} onClick={() => move(i, 1)}>
                  <ArrowLeft size={14} />
                </Button>
                <Button variant="ghost" aria-label="حذف الصورة" disabled={action.busy} onClick={() => remove(img.id)}>
                  <Trash2 size={14} />
                </Button>
              </div>
            </div>
          ))}
          <label className="btn btn-outline">
            <Upload size={16} />
            رفع صور
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              hidden
              onChange={(e) => {
                void upload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </div>
      {f.storeVisible && images.length === 0 && (
        <p className="note" role="note">لا يمكن نشر المنتج في المتجر بدون صورة واحدة على الأقل، أضف صورة قبل الحفظ.</p>
      )}
      {(error || action.error) && <p className="error" role="alert">{error || action.error}</p>}
      <div className="form-actions">
        <Button disabled={action.busy} onClick={save}>{ar.save}</Button>
        {onClose && <Button variant="ghost" onClick={onClose}>إلغاء</Button>}
      </div>
    </div>
  );
}
