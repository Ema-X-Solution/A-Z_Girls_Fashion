import { EntitySelect } from "../../components/application/EntitySelect";
import { TableSkeleton } from "../../components/application/Skeleton";
import { Pagination } from "../../components/application/Pagination";
import { usePagination } from "../../hooks/usePagination";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Plus,
  Search,
  X,
  Printer,
  Pencil,
  Trash2,
  Check,
  Archive,
  RotateCcw,
  ListFilter,
  Download,
  Link2,
} from "lucide-react";
import {
  ProductImage,
  ProductImageEditor,
  ProductImagePicker,
} from "../shared/ProductImage";
import { patch, post } from "../../api";
import { formatDigits, ar, formatMoney as fm } from "../../i18n";
import { Button } from "../../components/ui/button";
import { BarcodeLabels } from "../barcodes/BarcodeLabels";
import { AddVariantRow } from "./AddVariantRow";
import { SIZE_KEY, COLOR_KEY } from "./variantDraft";
import { useDebouncedSearch } from "../../hooks/useDebouncedSearch";
import { useAction, readableError, notify } from "../../app/notifications";
import { copyText, storeProductLink } from "../shared/store-link";
import { useData, useAllowed } from "../../hooks/useData";
import {
  Loading,
  ErrorState,
  Modal,
  Field,
  Header,
  Badge,
  Table,
} from "../../components/application/Primitives";
import { EntryForm, simple } from "../../components/application/EntryForm";
import { StoreProductSection } from "../store/StoreProducts";
import "./products.css";
import { type Row } from "../../app/types";

export function Products() {
  const [exportOpen, setExportOpen] = useState(false),
    [supplierFilter, setSupplierFilter] = useState(""),
    [supplierCodeFilter, setSupplierCodeFilter] = useState(""),
    [locationFilter, setLocationFilter] = useState(""),
    [stockFilter, setStockFilter] = useState(""),
    [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters =
    (supplierFilter ? 1 : 0) + (supplierCodeFilter.trim() ? 1 : 0) + (locationFilter ? 1 : 0) + (stockFilter ? 1 : 0);
  const [q, setQ] = useState(""),
    { debounced: debouncedQ, searchPending } = useDebouncedSearch(q),
    [open, setOpen] = useState(false),
    [label, setLabel] = useState<Row | null>(null),
    [categoryOpen, setCategoryOpen] = useState(false),
    [selected, setSelected] = useState<Row | null>(null),
    [productTab, setProductTab] = useState<"active" | "archived">("active"),
    paging = usePagination(
      `${q.trim()}|${productTab}|${supplierFilter}|${supplierCodeFilter.trim()}|${locationFilter}|${stockFilter}`,
    ),
    [statusChange, setStatusChange] = useState<{
      product: Row;
      restore: boolean;
    } | null>(null),
    [statusError, setStatusError] = useState(""),
    [saveError, setSaveError] = useState(""),
    query = useData(
      `/products?q=${encodeURIComponent(debouncedQ)}&${paging.query}${productTab === "archived" ? "&archived=1" : ""}${supplierFilter ? `&supplierId=${encodeURIComponent(supplierFilter)}` : ""}${supplierCodeFilter.trim() ? `&supplierCode=${encodeURIComponent(supplierCodeFilter.trim())}` : ""}${locationFilter ? `&locationId=${encodeURIComponent(locationFilter)}` : ""}${stockFilter ? `&stock=${stockFilter}` : ""}`,
      true,
      searchPending,
    ),
    action = useAction(),
    create = useAllowed("products.create"),
    edit = useAllowed("products.update"),
    changePrice = useAllowed("products.change_price"),
    archive = useAllowed("products.archive"),
    canStore = useAllowed("store.products.manage");
  const [catFormKey, setCatFormKey] = useState(0);
  // Count badge for the tab the table query is not currently showing.
  const otherTabCount = useData(
    `/products?countOnly=1&q=${encodeURIComponent(debouncedQ)}${productTab === "archived" ? "" : "&archived=1"}${supplierFilter ? `&supplierId=${encodeURIComponent(supplierFilter)}` : ""}${supplierCodeFilter.trim() ? `&supplierCode=${encodeURIComponent(supplierCodeFilter.trim())}` : ""}${locationFilter ? `&locationId=${encodeURIComponent(locationFilter)}` : ""}${stockFilter ? `&stock=${stockFilter}` : ""}`,
    archive,
    searchPending,
  );
  const tabTotal = (tab: "active" | "archived") =>
    (tab === "archived") === (productTab === "archived")
      ? query.data?.total
      : otherTabCount.data?.total;
  const [editingCat, setEditingCat] = useState<string | null>(null),
    [editingName, setEditingName] = useState(""),
    [confirmRemoveCat, setConfirmRemoveCat] = useState<string | null>(null),
    [catTab, setCatTab] = useState<"active" | "archived">("active"),
    categoryPaging = usePagination(catTab, categoryOpen, "local"),
    activeCategories = useData(
      `/categories?${categoryPaging.query}`,
      categoryOpen && catTab === "active",
    ),
    archivedCategories = useData(
      `/categories?archived=1&${categoryPaging.query}`,
      categoryOpen && catTab === "archived",
    );
  return (
    <>
      <Header title={ar.products} subtitle="منتجاتك، بكل مقاس ولون وتفصيلة">
        <Link className="btn btn-outline" to="/products/barcodes">
          <Printer size={16} />
          طباعة الباركود
        </Link>
        <div className="export-menu">
          <Button
            variant="outline"
            aria-haspopup="menu"
            aria-expanded={exportOpen}
            onClick={() => setExportOpen((value) => !value)}
          >
            <Download size={16} />
            تصدير
          </Button>
          {exportOpen && (
            <div className="export-menu-list" role="menu">
              {(
                [
                  ["pdf", "PDF كتالوج"],
                  ["xlsx", "Excel"],
                  ["csv", "CSV"],
                ] as const
              ).map(([format, label]) => (
                <a
                  key={format}
                  role="menuitem"
                  href={`/api/products/export?format=${format}&q=${encodeURIComponent(debouncedQ)}${productTab === "archived" ? "&archived=1" : ""}${supplierFilter ? `&supplierId=${encodeURIComponent(supplierFilter)}` : ""}${supplierCodeFilter.trim() ? `&supplierCode=${encodeURIComponent(supplierCodeFilter.trim())}` : ""}${locationFilter ? `&locationId=${encodeURIComponent(locationFilter)}` : ""}${stockFilter ? `&stock=${stockFilter}` : ""}`}
                  download
                  onClick={() => setExportOpen(false)}
                >
                  {label}
                </a>
              ))}
            </div>
          )}
        </div>
        <Button variant="outline" onClick={() => setCategoryOpen(true)}>
          {ar.category}
        </Button>
        {create && (
          <Button onClick={() => setOpen(true)}>
            <Plus size={18} />
            إضافة منتج
          </Button>
        )}
      </Header>
      <section className="panel products-panel">
        {archive && (
          <div
            className="cat-tabs"
            style={{ padding: "18px 22px 0" }}
            role="group"
            aria-label="عرض المنتجات"
          >
            <Button
              variant={productTab === "active" ? "default" : "outline"}
              onClick={() => {
                setProductTab("active");
              }}
            >
              المنتجات الحالية
              <span className="tab-count" aria-hidden="true">
                {formatDigits(String(tabTotal("active") ?? 0))}
              </span>
            </Button>
            <Button
              variant={productTab === "archived" ? "default" : "outline"}
              onClick={() => {
                setProductTab("archived");
              }}
            >
              أرشيف المنتجات
              <span className="tab-count" aria-hidden="true">
                {formatDigits(String(tabTotal("archived") ?? 0))}
              </span>
            </Button>
          </div>
        )}
        <div className="toolbar">
          <div className="search">
            <Search size={18} />
            <input
              placeholder={ar.search}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
              }}
            />
          </div>
          <Button
            variant="outline"
            className="filters-toggle"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <ListFilter size={16} />
            الفلاتر
            {activeFilters > 0 && (
              <span className="tab-count" aria-hidden="true">
                {formatDigits(String(activeFilters))}
              </span>
            )}
          </Button>
          <div className={`products-filters${filtersOpen ? " is-open" : ""}`}>
            <EntitySelect
              kind="suppliers"
              name="supplierFilter"
              label="المورد"
              required={false}
              value={supplierFilter}
              onChange={setSupplierFilter}
            />
            <input
              className="filter-select"
              name="supplierCodeFilter"
              dir="ltr"
              aria-label="كود المورد"
              placeholder="كود المورد"
              value={supplierCodeFilter}
              onChange={(event) => setSupplierCodeFilter(event.target.value)}
            />
            <EntitySelect
              kind="locations"
              name="locationFilter"
              label="المخزن"
              required={false}
              value={locationFilter}
              onChange={setLocationFilter}
            />
            <select
              className="filter-select"
              aria-label="حالة المخزون"
              value={stockFilter}
              onChange={(event) => setStockFilter(event.target.value)}
            >
              <option value="">كل الحالات</option>
              <option value="in">متوفر</option>
              <option value="low">منخفض في المخزون</option>
              <option value="out">منتهي</option>
            </select>
          </div>
        </div>
        {query.isLoading ? (
          <TableSkeleton columns={7} label="جارٍ تحميل المنتجات" />
        ) : query.error ? (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        ) : (
          <>
            <Table
              rows={query.data?.data ?? []}
              columns={[
                {
                  label: "المنتج",
                  render: (r) => (
                    <div className="product-cell">
                      <div className="product-symbol">
                        <ProductImage url={r.imageUrl} name={r.nameAr} />
                      </div>
                      <div>
                        <strong>
                          {r.supplierCode
                            ? `${r.nameAr} - ${r.supplierCode}`
                            : r.nameAr}
                        </strong>
                        <small dir="ltr">{r.sku}</small>
                      </div>
                    </div>
                  ),
                },
                { label: ar.category, render: (r) => r.category?.name },
                {
                  label: "المتغيرات",
                  render: (r) => <span>{r.variants.length} مقاس / لون</span>,
                },
                {
                  label: "السعر من",
                  render: (r) =>
                    fm(
                      Math.min(...r.variants.map((v: Row) => Number(v.price))),
                    ),
                },
                {
                  label: ar.quantity,
                  render: (r) =>
                    r.variants.reduce(
                      (s: number, v: Row) =>
                        s +
                        v.balances.reduce(
                          (n: number, b: Row) => n + b.quantity,
                          0,
                        ),
                      0,
                    ),
                },
                { label: ar.status, render: (r) => <Badge value={r.status} /> },
                {
                  label: ar.actions,
                  render: (r) => (
                    <div className="inline-actions">
                      <Button variant="ghost" onClick={() => setSelected(r)}>
                        التفاصيل
                      </Button>
                      <Button variant="ghost" onClick={() => setLabel(r)}>
                        <Printer size={16} />
                        باركود
                      </Button>
                      {r.storeSlug && r.storeVisible && (
                        <Button
                          variant="ghost"
                          title={storeProductLink(r.storeSlug)}
                          onClick={() => {
                            void copyText(storeProductLink(r.storeSlug)).then(
                              () => notify("تم نسخ رابط المنتج في المتجر"),
                            );
                          }}
                        >
                          <Link2 size={16} />
                          نسخ الرابط
                        </Button>
                      )}
                      {archive && (
                        <Button
                          variant="ghost"
                          disabled={action.busy}
                          onClick={() => {
                            setStatusError("");
                            setStatusChange({
                              product: r,
                              restore: productTab === "archived",
                            });
                          }}
                        >
                          {productTab === "archived" ? (
                            <RotateCcw size={16} />
                          ) : (
                            <Archive size={16} />
                          )}
                          {productTab === "archived" ? "استعادة" : "أرشفة"}
                        </Button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
            <Pagination
              page={paging.page}
              pageSize={paging.pageSize}
              onPageChange={paging.setPage}
              onPageSizeChange={paging.setPageSize}
              length={query.data?.data.length ?? 0}
              total={query.data?.total ?? 0}
              disabled={query.isFetching || searchPending}
              unit="منتج"
            />
          </>
        )}
      </section>
      <Modal
        title={statusChange?.restore ? "استعادة المنتج" : "أرشفة المنتج"}
        open={!!statusChange}
        onClose={() => {
          if (!action.busy) setStatusChange(null);
        }}
      >
        {statusChange && (
          <>
            <p>
              <strong>{statusChange.product.nameAr}</strong>
            </p>
            <p className="note">
              {statusChange.restore
                ? "سيظهر المنتج في قائمة المنتجات والبيع من جديد، مع الاحتفاظ بسجلاته السابقة."
                : "يمكن أرشفة المنتج فقط إذا كانت كمية كل مقاس ولون في كل المخازن صفرًا، ولا توجد كميات قيد التحويل أو محجورة. لن تُحذف الفواتير أو المشتريات السابقة."}
            </p>
            {statusError && (
              <p role="alert" className="form-error">
                {statusError}
              </p>
            )}
            <div
              className="inline-actions"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 12,
                maxWidth: 320,
                marginTop: 18,
              }}
            >
              <Button
                disabled={action.busy}
                onClick={() =>
                  void action.run(
                    async () => {
                      setStatusError("");
                      try {
                        const result = await post(
                          `/products/${statusChange.product.id}/${statusChange.restore ? "restore" : "archive"}`,
                          {},
                        );
                        return result?.data?.message;
                      } catch (error) {
                        setStatusError(readableError(error));
                        throw error;
                      }
                    },
                    () => {
                      setStatusChange(null);
                      setSelected(null);
                    },
                  )
                }
              >
                {statusChange.restore ? "تأكيد الاستعادة" : "تأكيد الأرشفة"}
              </Button>
              <Button
                variant="outline"
                disabled={action.busy}
                onClick={() => setStatusChange(null)}
              >
                إلغاء
              </Button>
            </div>
          </>
        )}
      </Modal>
      <Modal title="منتج جديد" open={open} onClose={() => setOpen(false)}>
        <ProductForm
          busy={action.busy}
          submit={(body) =>
            void action.run(
              () => post("/products", body),
              () => setOpen(false),
            )
          }
        />
      </Modal>
      <Modal
        title="التصنيفات"
        open={categoryOpen}
        onClose={() => setCategoryOpen(false)}
      >
        <div className="cat-tabs">
          <Button
            variant={catTab === "active" ? "default" : "outline"}
            onClick={() => setCatTab("active")}
          >
            الأقسام
          </Button>
          <Button
            variant={catTab === "archived" ? "default" : "outline"}
            onClick={() => setCatTab("archived")}
          >
            الأرشيف
          </Button>
        </div>
        <Pagination
          page={categoryPaging.page}
          pageSize={categoryPaging.pageSize}
          onPageChange={categoryPaging.setPage}
          onPageSizeChange={categoryPaging.setPageSize}
          total={
            (catTab === "active" ? activeCategories : archivedCategories).data
              ?.total ?? 0
          }
          length={
            (catTab === "active" ? activeCategories : archivedCategories).data
              ?.data.length ?? 0
          }
          disabled={
            (catTab === "active" ? activeCategories : archivedCategories)
              .isFetching
          }
        />
        {catTab === "archived" ? (
          <>
            <p className="note">
              الأقسام المؤرشفة مخفية من القوائم، ومنتجاتها تبقى ظاهرة في
              المنتجات كما هي.
            </p>
            {archivedCategories.isLoading ? (
              <Loading />
            ) : archivedCategories.error ? (
              <ErrorState
                error={archivedCategories.error}
                retry={() => void archivedCategories.refetch()}
              />
            ) : (archivedCategories.data?.data ?? []).length === 0 ? (
              <p className="note">لا توجد أقسام مؤرشفة.</p>
            ) : (
              <ul className="list">
                {(archivedCategories.data?.data ?? []).map((c: Row) => (
                  <li
                    key={c.id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "minmax(0, 1fr) auto",
                      alignItems: "center",
                      gap: 16,
                      paddingBlock: 12,
                    }}
                  >
                    <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                      {c.name}
                    </span>
                    {archive && (
                      <Button
                        variant="outline"
                        title="استعادة القسم من الأرشيف"
                        style={{ width: 96, minHeight: 44 }}
                        disabled={action.busy}
                        onClick={() =>
                          void action.run(async () => {
                            const r = await post(
                              `/categories/${c.id}/restore`,
                              {},
                            );
                            return r?.data?.message;
                          })
                        }
                      >
                        استعادة
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <>
            <ul className="list">
              {activeCategories.data?.data.map((c: Row) => (
                <li
                  key={c.id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) auto",
                    alignItems: "center",
                    gap: 16,
                    paddingBlock: 12,
                  }}
                >
                  {editingCat === c.id ? (
                    <div
                      className="cat-edit-row"
                      style={{
                        gridColumn: "1 / -1",
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 1fr) 72px 64px",
                        gap: 8,
                      }}
                    >
                      <input
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        aria-label={`اسم القسم ${c.name}`}
                        style={{ width: "100%", minWidth: 0, minHeight: 44 }}
                      />
                      <Button
                        variant="outline"
                        style={{ minHeight: 44, paddingInline: 8 }}
                        disabled={action.busy || !editingName.trim()}
                        onClick={() =>
                          void action.run(
                            () =>
                              patch(`/categories/${c.id}`, {
                                name: editingName.trim(),
                              }),
                            () => setEditingCat(null),
                          )
                        }
                      >
                        <Check size={16} />
                        حفظ
                      </Button>
                      <Button
                        variant="outline"
                        style={{ minHeight: 44, paddingInline: 8 }}
                        onClick={() => setEditingCat(null)}
                      >
                        إلغاء
                      </Button>
                    </div>
                  ) : (
                    <>
                      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                        {c.name}
                      </span>
                      <div
                        style={{
                          display: "flex",
                          gap: 8,
                          justifyContent: "flex-end",
                          minWidth: 96,
                        }}
                      >
                        {edit && (
                          <Button
                            variant="outline"
                            style={{ width: 44, height: 44, padding: 0 }}
                            title="تعديل اسم القسم"
                            onClick={() => {
                              setEditingCat(c.id);
                              setEditingName(c.name);
                              setConfirmRemoveCat(null);
                            }}
                          >
                            <Pencil size={16} />
                          </Button>
                        )}
                        {archive && (
                          <Button
                            variant={
                              confirmRemoveCat === c.id
                                ? "destructive"
                                : "outline"
                            }
                            style={{ width: 44, height: 44, padding: 0 }}
                            title={
                              confirmRemoveCat === c.id
                                ? "اضغط مرة أخرى للتأكيد"
                                : "حذف أو أرشفة القسم"
                            }
                            onClick={() => {
                              if (confirmRemoveCat !== c.id) {
                                setConfirmRemoveCat(c.id);
                                return;
                              }
                              void action.run(
                                async () => {
                                  const r = await post(
                                    `/categories/${c.id}/remove`,
                                    {},
                                  );
                                  return r?.data?.message;
                                },
                                () => setConfirmRemoveCat(null),
                              );
                            }}
                          >
                            {confirmRemoveCat === c.id ? (
                              "تأكيد؟"
                            ) : (
                              <Trash2 size={16} />
                            )}
                          </Button>
                        )}
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {create && (
              <EntryForm
                key={catFormKey}
                fields={[
                  simple("name", ar.name),
                  {
                    key: "parentId",
                    label: "تصنيف رئيسي",
                    required: false,
                    pickerEndpoint: "/options/categories",
                  },
                ]}
                busy={action.busy}
                submit={(body) =>
                  void action.run(
                    () =>
                      post("/categories", {
                        name: body.name,
                        ...(body.parentId ? { parentId: body.parentId } : {}),
                      }),
                    () => setCatFormKey((k) => k + 1),
                  )
                }
              />
            )}
          </>
        )}
      </Modal>
      <Modal
        title={selected?.nameAr ?? "المنتج"}
        open={!!selected}
        onClose={() => {
          setSelected(null);
          setSaveError("");
        }}
      >
        {selected && (
          <div className="product-edit">
            {edit && (
              <ProductImageEditor
                key={selected.id}
                product={{
                  id: selected.id,
                  nameAr: selected.nameAr,
                  imageUrl: selected.imageUrl,
                }}
                onChange={(imageUrl) =>
                  setSelected((current) =>
                    current?.id === selected.id
                      ? { ...current, imageUrl }
                      : current,
                  )
                }
              />
            )}
            <section className="pe-section">
              <h3 className="pe-title">المتغيرات والأسعار</h3>
              <Table
                rows={selected.variants}
                columns={[
                  { label: ar.sku, render: (r) => r.sku },
                  {
                    label: "المقاس / اللون",
                    render: (r) =>
                      formatDigits(Object.values(r.options).join(" / ")) || "—",
                  },
                  {
                    label: ar.barcode,
                    render: (r) => <code>{r.barcode}</code>,
                  },
                  { label: ar.price, render: (r) => fm(r.price) },
                  {
                    label: "المخزون",
                    render: (r) => {
                      const total = (r.balances ?? []).reduce(
                        (s: number, b: Row) => s + b.quantity,
                        0,
                      );
                      return (
                        <span
                          className={total <= r.minStock ? "low-stock" : ""}
                        >
                          {total} قطعة
                        </span>
                      );
                    },
                  },
                ]}
              />
              {create && (
                <AddVariantRow
                  productId={selected.id}
                  variants={selected.variants}
                  onAdded={(product) =>
                    setSelected((current) =>
                      current?.id === product.id ? product : current,
                    )
                  }
                />
              )}
            </section>
            <section className="pe-section">
              <h3 className="pe-title">المخزون حسب المخزن</h3>
              <Table
                rows={selected.variants.flatMap((v: Row) =>
                  (v.balances ?? []).map((b: Row) => ({ ...b, variant: v })),
                )}
                columns={[
                  {
                    label: "المتغير",
                    render: (r) =>
                      formatDigits(
                        Object.values(r.variant.options).join(" / "),
                      ) || r.variant.sku,
                  },
                  {
                    label: "المخزن",
                    render: (r) => r.location?.name ?? "—",
                  },
                  {
                    label: "الكمية",
                    render: (r) => (
                      <span
                        className={
                          r.quantity <= r.variant.minStock ? "low-stock" : ""
                        }
                      >
                        {r.quantity}
                      </span>
                    ),
                  },
                  {
                    label: "الحد الأدنى",
                    render: (r) => r.variant.minStock,
                  },
                ]}
              />
            </section>
            {(edit || changePrice) && (
              <section className="pe-section pe-form">
                <h3 className="pe-title">
                  {edit ? "بيانات المنتج" : "تغيير سعر متغير"}
                </h3>
                <EntryForm
                  initial={selected}
                  error={saveError}
                  fields={[
                    ...(edit
                      ? [
                          simple("nameAr", "الاسم بالعربية"),
                          {
                            key: "primarySupplierId",
                            label: "المورد الأساسي",
                            pickerEndpoint: "/options/suppliers",
                            required: false,
                            hint: "اختياري. يظهر كود المورد على ملصق كل مقاس ولون للمنتج.",
                          },
                          simple("supplierCode", "كود المورد", "text", false),
                          simple(
                            "description",
                            ar.description,
                            "textarea",
                            false,
                          ),
                          {
                            key: "returnRule",
                            label: "سياسة إرجاع هذا المنتج",
                            options: [
                              { value: "STANDARD", label: "استرجاع عادي" },
                              { value: "DEFECT_ONLY", label: "عيب صناعة فقط" },
                            ],
                          },
                        ]
                      : []),
                    ...(changePrice
                      ? [
                          {
                            key: "variant-section",
                            type: "section",
                            label: edit
                              ? "تغيير سعر متغير (اختياري)"
                              : "بيانات المتغير",
                          },
                          {
                            key: "variantId",
                            label: "المتغير",
                            required: !edit,
                            hint: edit
                              ? "اختياري. اختر المتغير فقط لو هتغيّر سعره أو حده الأدنى مع نفس الحفظ."
                              : undefined,
                            options: selected.variants.map((v: Row) => ({
                              value: v.id,
                              label: `${v.sku} ${formatDigits(Object.values(v.options).join(" / "))} (الحد الأدنى الحالي: ${v.minStock})`,
                            })),
                          },
                          simple("price", "سعر البيع الجديد", "number", false),
                          simple(
                            "minStock",
                            "الحد الأدنى للمخزون الجديد (ديناميكي)",
                            "number",
                            false,
                          ),
                        ]
                      : []),
                  ]}
                  busy={action.busy}
                  submit={(body) => {
                    setSaveError("");
                    const data: Row = {};
                    if (changePrice && body.price) data.price = body.price;
                    if (
                      changePrice &&
                      body.minStock !== "" &&
                      body.minStock !== undefined
                    ) {
                      data.minStock = Number(body.minStock);
                    }
                    const changeVariant = Object.keys(data).length > 0;
                    if (changeVariant && !body.variantId) {
                      setSaveError(
                        "اختر المتغير اللي عايز تغيّر سعره أو حده الأدنى قبل الحفظ.",
                      );
                      return;
                    }
                    void action.run(
                      async () => {
                        if (edit) {
                          await patch(`/products/${selected.id}`, {
                            nameAr: body.nameAr,
                            primarySupplierId: body.primarySupplierId,
                            supplierCode: String(body.supplierCode ?? "").trim(),
                            description: body.description,
                            returnRule: body.returnRule,
                          });
                        }
                        if (changeVariant) {
                          await patch(`/variants/${body.variantId}`, data);
                        }
                      },
                      () => setSelected(null),
                    );
                  }}
                />
              </section>
            )}
            {canStore && (
              <section className="pe-section pe-store">
                <h3 className="pe-title">المتجر</h3>
                <StoreProductSection productId={selected.id} />
              </section>
            )}
          </div>
        )}
      </Modal>
      <Modal
        title="طباعة الباركود"
        open={!!label}
        onClose={() => setLabel(null)}
      >
        {label && (
          <BarcodeLabels
            product={label as { id: string; nameAr: string; variants: any[] }}
          />
        )}
      </Modal>
    </>
  );
}

export function ProductForm({
  busy,
  submit,
}: {
  busy: boolean;
  submit: (body: Row) => void;
}) {
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null),
    [imageBusy, setImageBusy] = useState(false);
  const [variants, setVariants] = useState([
    { size: "", color: "", minStock: "2" },
  ]);
  return (
    <form
      className="entry-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy || imageBusy) return;
        const f = Object.fromEntries(new FormData(e.currentTarget));
        submit({
          nameAr: f.nameAr,
          categoryId: f.categoryId,
          ...(f.brandId ? { brandId: f.brandId } : {}),
          description: f.description ?? "",
          primarySupplierId: f.primarySupplierId || null,
          supplierCode: String(f.supplierCode ?? "").trim(),
          returnRule: f.returnRule,
          ...(imageDataUrl ? { imageDataUrl } : {}),
          variants: variants.map((v) => ({
            options: {
              ...(v.size ? { [SIZE_KEY]: v.size } : {}),
              ...(v.color ? { [COLOR_KEY]: v.color } : {}),
            },
            ...(v.minStock !== "" ? { minStock: Number(v.minStock) } : {}),
          })),
        });
      }}
    >
      <div className="form-grid">
        <Field label="اسم المنتج بالعربية">
          <input name="nameAr" required />
        </Field>
        <Field
          label="المورد الأساسي"
          hint="اختياري. يظهر كود المورد على ملصق كل مقاس ولون للمنتج."
        >
          <EntitySelect
            kind="suppliers"
            id="product-primary-supplier"
            name="primarySupplierId"
            label="المورد الأساسي"
            required={false}
          />
        </Field>
        <Field
          label="كود المورد"
          hint="اختياري. حروف أو أرقام أو الاتنين. بتقدر تفلتر وتبحث بيه."
        >
          <input name="supplierCode" dir="ltr" maxLength={50} />
        </Field>
        <Field label={ar.category}>
          <EntitySelect
            kind="categories"
            id="product-category"
            name="categoryId"
            label={ar.category}
          />
        </Field>
        <Field label="العلامة التجارية">
          <EntitySelect
            kind="brands"
            id="product-brand"
            name="brandId"
            label="العلامة التجارية"
            required={false}
          />
        </Field>
      </div>
      <p className="note">
        كود المنتج وكود كل مقاس/لون والباركود تُنشأ تلقائيًا عند الحفظ.
      </p>
      <ProductImagePicker
        value={imageDataUrl}
        onChange={setImageDataUrl}
        onBusyChange={setImageBusy}
        disabled={busy}
      />
      <h3>المتغيرات</h3>
      <Field label="سياسة إرجاع هذا المنتج">
        <select name="returnRule" defaultValue="STANDARD">
          <option value="STANDARD">استبدال واسترجاع عادي</option>
          <option value="DEFECT_ONLY">
            عيب صناعة فقط (الملابس الداخلية وما شابه)
          </option>
        </select>
      </Field>
      {variants.map((v, i) => (
        <div className="variant-row" key={i}>
          {(["size", "color"] as const).map((key) => (
            <Field
              key={key}
              label={
                {
                  size: ar.size,
                  color: ar.color,
                }[key]
              }
            >
              <input
                value={v[key]}
                type="text"
                onChange={(e) =>
                  setVariants((rows) =>
                    rows.map((r, j) =>
                      j === i ? { ...r, [key]: e.target.value } : r,
                    ),
                  )
                }
              />
            </Field>
          ))}
          <Field label="الحد الأدنى">
            <input
              value={v.minStock ?? "2"}
              type="number"
              min="0"
              placeholder="الحد الأدنى"
              onChange={(e) =>
                setVariants((rows) =>
                  rows.map((r, j) =>
                    j === i ? { ...r, minStock: e.target.value } : r,
                  ),
                )
              }
            />
          </Field>
          {variants.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              aria-label="حذف المتغير"
              onClick={() =>
                setVariants((rows) => rows.filter((_, j) => j !== i))
              }
            >
              <X size={16} />
            </Button>
          )}
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        onClick={() =>
          setVariants((v) => [...v, { size: "", color: "", minStock: "2" }])
        }
      >
        <Plus size={16} />
        مقاس / لون آخر
      </Button>
      <Button className="form-submit" disabled={busy || imageBusy}>
        {ar.save}
      </Button>
    </form>
  );
}
