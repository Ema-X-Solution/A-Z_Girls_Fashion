import { useState } from "react";
import {
  Banknote,
  PackageCheck,
  RotateCcw,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { useData } from "../../hooks/useData";
import { formatMoney as fm, formatDate } from "../../i18n";
import { Header, ErrorState, Loading, Table } from "../../components/application/Primitives";
import { FormField } from "../management/Tools";
import { boundary, localDate, rangeValid } from "../management/reportRange";
import { type Row } from "../../app/types";
import "../management/management.css";
import "./store.css";

const statusLabels: Record<string, string> = {
  NEW: "جديد",
  PREPARING: "قيد التجهيز",
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التسليم",
  CANCELLED: "ملغي",
};

export function StoreReports() {
  const [from, setFrom] = useState(
      localDate(new Date(Date.now() - 30 * 86400000)),
    ),
    [to, setTo] = useState(localDate(new Date()));
  const valid = rangeValid(from, to);
  const query = useData(
    `/store/reports?from=${encodeURIComponent(boundary(from))}&to=${encodeURIComponent(boundary(to, true))}`,
    valid,
  );
  const d: Row | undefined = query.data?.data;
  const totals: Row = d?.totals ?? {};
  return (
    <>
      <Header
        title="تقارير المتجر"
        subtitle="مبيعات المتجر الإلكتروني وحالات الطلبات والأكثر مبيعًا في الفترة المختارة"
      />
      <section className="panel">
        <div className="management-tools store-filters">
          <FormField label="من تاريخ">
            <input
              type="date"
              lang="en-GB"
              dir="ltr"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </FormField>
          <FormField label="إلى تاريخ">
            <input
              type="date"
              lang="en-GB"
              dir="ltr"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </FormField>
        </div>
      </section>
      {!valid ? (
        <section className="panel store-pad">
          <p className="note">اختر فترة صحيحة لا تزيد عن سنة.</p>
        </section>
      ) : query.isLoading ? (
        <section className="panel store-pad">
          <Loading />
        </section>
      ) : query.error ? (
        <section className="panel store-pad">
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        </section>
      ) : (
        <>
          <div className="stat-grid">
            {[
              {
                label: "مبيعات أونلاين",
                value: fm(totals.onlineSales ?? "0"),
                icon: Banknote,
                note: `${totals.orders ?? 0} طلب في الفترة`,
              },
              {
                label: "متوسط قيمة الطلب",
                value: fm(totals.averageOrder ?? "0"),
                icon: ShoppingBag,
                note: `${totals.itemsSold ?? 0} قطعة`,
              },
              {
                label: "الشحن المحصّل",
                value: fm(totals.shippingCollected ?? "0"),
                icon: Truck,
                note: `${totals.converted ?? 0} طلب اتحوّل لفاتورة`,
              },
              {
                label: "طلبات ملغاة أو مرتجعة",
                value: `${totals.cancelled ?? 0} / ${totals.returned ?? 0}`,
                icon: RotateCcw,
                note: `قيمة الملغي ${fm(totals.cancelledValue ?? "0")}`,
              },
            ].map((s, i) => (
              <section
                className={`stat-card ${i === 0 ? "featured" : ""}`}
                key={s.label}
              >
                <div className="stat-top">
                  <span>{s.label}</span>
                  <s.icon size={19} />
                </div>
                <strong>{s.value}</strong>
                <small>{s.note}</small>
              </section>
            ))}
          </div>
          <section className="panel">
            <div className="panel-title">
              <div>
                <h2>الطلبات حسب الحالة</h2>
                <p>عدد الطلبات وقيمتها في الفترة المختارة</p>
              </div>
              <PackageCheck size={18} />
            </div>
            <Table
              rows={(d?.byStatus as Row[]) ?? []}
              columns={[
                {
                  label: "الحالة",
                  render: (r) => (
                    <span
                      className={`store-status store-status-${String(r.status).toLowerCase()}`}
                    >
                      {statusLabels[String(r.status)] ?? r.status}
                    </span>
                  ),
                },
                { label: "عدد الطلبات", render: (r) => r.count },
                { label: "القيمة", render: (r) => fm(r.value) },
              ]}
            />
          </section>
          <section className="panel">
            <div className="panel-title">
              <div>
                <h2>الأكثر مبيعًا أونلاين</h2>
                <p>أعلى 10 أصناف بالكمية في الفترة</p>
              </div>
            </div>
            {((d?.topProducts as Row[]) ?? []).length === 0 && (
              <p className="note store-pad">لا توجد مبيعات أونلاين في الفترة.</p>
            )}
            <Table
              rows={(d?.topProducts as Row[]) ?? []}
              columns={[
                { label: "الصنف", render: (r) => <strong>{r.name}</strong> },
                { label: "الكمية", render: (r) => r.quantity },
                { label: "الإيراد", render: (r) => fm(r.revenue) },
              ]}
            />
          </section>
          <section className="panel">
            <div className="panel-title">
              <div>
                <h2>طلبات ملغاة</h2>
                <p>آخر الطلبات الملغاة في الفترة وسبب الإلغاء</p>
              </div>
            </div>
            {((d?.recentCancelled as Row[]) ?? []).length === 0 && (
              <p className="note store-pad">لا توجد طلبات ملغاة في الفترة.</p>
            )}
            <Table
              rows={(d?.recentCancelled as Row[]) ?? []}
              columns={[
                { label: "رقم الطلب", render: (r) => `#${r.number}` },
                {
                  label: "العميل",
                  render: (r) => (
                    <div className="store-person">
                      <strong>{r.customerName}</strong>
                      <small dir="ltr">{r.customerPhone}</small>
                    </div>
                  ),
                },
                {
                  label: "التاريخ",
                  render: (r) => (
                    <span className="store-date-cell" dir="ltr">
                      {formatDate(r.createdAt)}
                    </span>
                  ),
                },
                { label: "القيمة", render: (r) => fm(r.total) },
                {
                  label: "المخزون",
                  render: (r) =>
                    r.returned ? (
                      <span className="store-muted">رجع للمخزن</span>
                    ) : (
                      <span className="store-muted">لم يُحوّل</span>
                    ),
                },
                {
                  label: "السبب",
                  render: (r) => (
                    <span className="store-muted">{r.reason || "-"}</span>
                  ),
                },
              ]}
            />
          </section>
        </>
      )}
    </>
  );
}
