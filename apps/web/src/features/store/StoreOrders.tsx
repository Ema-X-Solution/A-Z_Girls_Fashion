import { useState } from "react";
import { Search } from "lucide-react";
import { api, patch, post } from "../../api";
import { formatMoney as fm } from "../../i18n";
import { Eye } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Pagination } from "../../components/application/Pagination";
import { usePagination } from "../../hooks/usePagination";
import { useDebouncedSearch } from "../../hooks/useDebouncedSearch";
import { useData, useAllowed } from "../../hooks/useData";
import { useAction } from "../../app/notifications";
import { Loading, ErrorState, Modal, Header, Table } from "../../components/application/Primitives";
import { type Row } from "../../app/types";
import { FormField } from "../management/Tools";
import "../management/management.css";
import "./store.css";

export const orderStatusLabels: Record<string, string> = {
  NEW: "جديد",
  PREPARING: "قيد التجهيز",
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التسليم",
  CANCELLED: "ملغي",
};
const nextOf: Record<string, string> = { NEW: "PREPARING", PREPARING: "SHIPPED", SHIPPED: "DELIVERED" };
const nextLabel: Record<string, string> = {
  PREPARING: "بدء التجهيز",
  SHIPPED: "تأكيد الشحن",
  DELIVERED: "تأكيد التسليم",
};
const dateText = (v: string) =>
  new Date(v)
    .toLocaleString("en-GB", { timeZone: "Africa/Cairo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })
    .replace(",", "");
function DateCell({ value }: { value: string }) {
  return <span dir="ltr" className="store-date-cell">{dateText(value)}</span>;
}

function StatusPill({ status }: { status: string }) {
  return <span className={`store-status store-status-${status.toLowerCase()}`}>{orderStatusLabels[status] ?? status}</span>;
}

export function StoreOrders() {
  const [q, setQ] = useState(""),
    [status, setStatus] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    { debounced, searchPending } = useDebouncedSearch(q),
    paging = usePagination(`${q.trim()}|${status}|${from}|${to}`),
    [open, setOpen] = useState<string | null>(null),
    query = useData(
      `/store/orders?q=${encodeURIComponent(debounced)}${status ? `&status=${status}` : ""}${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}&${paging.query}`,
      true,
      searchPending,
    );
  const rows: Row[] = query.data?.data ?? [];
  return (
    <>
      <Header title="طلبات المتجر" subtitle="طلبات العملاء من المتجر الإلكتروني وحالة كل طلب" />
      <section className="panel">
        <div className="management-tools store-filters">
          <FormField label="بحث">
            <div className="search">
              <Search size={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="رقم الطلب أو اسم العميل أو الهاتف" />
            </div>
          </FormField>
          <FormField label="الحالة">
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">كل الحالات</option>
              {Object.entries(orderStatusLabels).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </FormField>
          <FormField label="من تاريخ">
            <input type="date" lang="en-GB" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} />
          </FormField>
          <FormField label="إلى تاريخ">
            <input type="date" lang="en-GB" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} />
          </FormField>
        </div>
        {query.isLoading ? (
          <Loading />
        ) : query.error ? (
          <ErrorState error={query.error} retry={() => query.refetch()} />
        ) : (
          <>
            <div className="store-table store-table-orders">
            <Table
              rows={rows}
              onRowClick={(r) => setOpen(r.id)}
              columns={[
                { label: "رقم الطلب", render: (r) => `#${r.number}` },
                { label: "التاريخ", render: (r) => <DateCell value={r.createdAt} /> },
                { label: "العميل", render: (r) => <div className="store-person"><strong>{r.customerName}</strong><small dir="ltr">{r.customerPhone}</small></div> },
                { label: "المحافظة", render: (r) => r.governorate },
                { label: "الأصناف", render: (r) => r._count?.items ?? 0 },
                { label: "الإجمالي", render: (r) => fm(r.total) },
                { label: "الحالة", render: (r) => <StatusPill status={r.status} /> },
                { label: "الفاتورة", render: (r) => (r.sale ? <span className="store-invoice">#{r.sale.number}</span> : <span className="store-muted">-</span>) },
                {
                  label: "الإجراءات",
                  render: (r) => (
                    <div className="inline-actions">
                      <Button
                        variant="ghost"
                        aria-label="تفاصيل الطلب"
                        title="تفاصيل الطلب"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpen(r.id);
                        }}
                      >
                        <Eye size={16} />
                      </Button>
                    </div>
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
              unit="طلب"
            />
          </>
        )}
      </section>
      {open && (
        <Modal title="تفاصيل الطلب" open onClose={() => setOpen(null)}>
          <OrderDetail id={open} />
        </Modal>
      )}
    </>
  );
}

function OrderDetail({ id }: { id: string }) {
  const query = useData(`/store/orders/${id}`),
    manage = useAllowed("store.orders.manage"),
    canSell = useAllowed("sales.create"),
    canRefund = useAllowed("sales.refund"),
    shift = useData("/shifts/current"),
    warehouses = useData("/store/warehouses"),
    action = useAction(),
    [cancelling, setCancelling] = useState(false),
    [reason, setReason] = useState(""),
    [fulfil, setFulfil] = useState(""),
    [mismatch, setMismatch] = useState(false);
  const o: Row | undefined = query.data?.data;
  if (!o) return query.error ? <ErrorState error={query.error} retry={() => query.refetch()} /> : <Loading />;
  const shiftId = shift.data?.data?.id as string | undefined;
  const stores: Row[] = warehouses.data?.data ?? [];
  const shiftLocationId = shift.data?.data?.register?.locationId as
    | string
    | undefined;
  // Default to the shift's own warehouse when it is one of the store's warehouses.
  const chosen =
    fulfil ||
    (shiftLocationId && stores.some((w) => w.id === shiftLocationId)
      ? shiftLocationId
      : (stores[0]?.id as string | undefined)) ||
    "";
  const active = o.status !== "CANCELLED";
  const next = nextOf[o.status];
  const convert = (acceptPosPrices: boolean) =>
    action.run(
      async () => {
        try {
          await post(`/store/orders/${id}/convert`, {
            shiftId,
            acceptPosPrices,
            ...(chosen ? { storeLocationId: chosen } : {}),
          });
        } catch (e: any) {
          if (e?.code === "PRICE_MISMATCH") setMismatch(true);
          throw e;
        }
        setMismatch(false);
      },
      undefined,
      true,
    );
  return (
    <div className="product-edit">
      <div className="store-order-head">
        <strong>طلب #{o.number}</strong>
        <StatusPill status={o.status} />
        <small><DateCell value={o.createdAt} /></small>
      </div>
      {manage && active && (
        <div className="store-order-actions">
          {next && <Button disabled={action.busy} onClick={() => action.run(() => patch(`/store/orders/${id}/status`, { status: next }), undefined, true)}>{nextLabel[next]}</Button>}
          {!o.sale && canSell && (
            <>
              <label className="store-fulfil">
                <span>يصرف من مخزن</span>
                <select
                  value={chosen}
                  disabled={action.busy || stores.length === 0}
                  onChange={(e) => setFulfil(e.target.value)}
                >
                  {stores.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.branchName ? `${w.name} — ${w.branchName}` : w.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button variant="outline" disabled={action.busy || !shiftId} onClick={() => convert(false)}>تحويل إلى فاتورة بيع</Button>
            </>
          )}
          <Button variant="ghost" onClick={() => setCancelling(true)}>إلغاء الطلب</Button>
        </div>
      )}
      <section className="pe-section">
        <h3 className="pe-title">العميل والعنوان</h3>
        <p><strong>{o.customerName}</strong> <span dir="ltr">{o.customerPhone}</span></p>
        <p>{o.governorate} - {o.address}</p>
        {o.notes && <p className="note">{o.notes}</p>}
      </section>
      <section className="pe-section">
        <h3 className="pe-title">الأصناف</h3>
        <Table
          rows={o.items}
          columns={[
            { label: "الصنف", render: (i: Row) => <div>{i.name}<small>{[i.size, i.color].filter(Boolean).join(" / ")}</small></div> },
            { label: "الكمية", render: (i: Row) => i.quantity },
            { label: "السعر", render: (i: Row) => fm(i.unitPrice) },
            { label: "الإجمالي", render: (i: Row) => fm(i.total) },
          ]}
        />
        <div className="store-totals">
          <div><span>المجموع</span><span>{fm(o.subtotal)}</span></div>
          <div><span>الشحن</span><span>{fm(o.shipping)}</span></div>
          {Number(o.discount) > 0 && (
            <div><span>الخصم</span><span>{fm(o.discount)}</span></div>
          )}
          <div className="store-total-row"><span>الإجمالي</span><strong>{fm(o.total)}</strong></div>
          <div><span>الدفع</span><small>{o.paidAt ? `مدفوع أونلاين ${dateText(o.paidAt)}` : "لم يتم الدفع بعد"}</small></div>
        </div>
      </section>
      {o.sale && <p className="note">محوّل إلى فاتورة رقم #{o.sale.number}</p>}
      {manage && active && !o.sale && canSell && !shiftId && !shift.isLoading && (
        <p className="note">افتح وردية أولًا لتحويل الطلب إلى فاتورة، وسيخرج المخزون عند التحويل.</p>
      )}
      {mismatch && (
        <div className="store-bulk" role="alert">
          <span>سعر الفاتورة من قائمة أسعار الكاشير يختلف عن إجمالي الطلب.</span>
          <span className="spacer" />
          <Button disabled={action.busy} onClick={() => convert(true)}>متابعة بأسعار الكاشير</Button>
        </div>
      )}
      {cancelling && (
        <section className="pe-section">
          <h3 className="pe-title">إلغاء الطلب</h3>
          <p className="note">
            {o.sale
              ? "الطلب محوّل إلى فاتورة، فسيتم إرجاع الأصناف إلى المخزون ورد المبلغ في الوردية المفتوحة."
              : "لم يخرج أي مخزون لهذا الطلب، فسيتغير الطلب إلى ملغي فقط."}
          </p>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="سبب الإلغاء" aria-label="سبب الإلغاء" />
          <div className="form-actions">
            <Button
              disabled={action.busy || reason.trim().length < 3 || (!!o.sale && (!shiftId || !canRefund))}
              onClick={() =>
                action.run(
                  () => api(`/store/orders/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason, ...(o.sale ? { shiftId } : {}) }) }),
                  () => setCancelling(false),
                  true,
                )
              }
            >
              تأكيد الإلغاء
            </Button>
            <Button variant="ghost" onClick={() => setCancelling(false)}>تراجع</Button>
          </div>
        </section>
      )}
      {action.error && <p className="error" role="alert">{action.error}</p>}
    </div>
  );
}
