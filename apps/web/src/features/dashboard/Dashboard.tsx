import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ShoppingBag, ScanBarcode, Boxes, Receipt, ChartNoAxesCombined, Plus, ArrowUpLeft } from "lucide-react";
import { useSession } from "../../api";
import { ar, formatMoney as fm } from "../../i18n";
import { useData, useAllowed } from "../../hooks/useData";
import { ErrorState, Empty, Header } from "../../components/application/Primitives";
import { DashboardSkeleton } from "../../components/application/Skeleton";

import { dashboardInterval, defaultDashboardDays } from "./dashboard-period";
import "./dashboard.css";

const dmy = (iso: string) => iso.split("-").reverse().join("/");

export function Dashboard({ reports = false }: { reports?: boolean }) {
  const posAllowed = useAllowed("pos.access");
  const [range, setRange] = useState(() => defaultDashboardDays()),
    [draft, setDraft] = useState(range),
    interval = useMemo(() => dashboardInterval(range)!, [range]),
    validDraft = useMemo(() => dashboardInterval(draft), [draft]),
    from = interval.from,
    to = interval.to,
    query = useData(`/reports/dashboard?${new URLSearchParams(interval)}`),
    d = query.data?.data,
    user = useSession((s) => s.user)!;
  const unapplied = draft.from !== range.from || draft.to !== range.to;
  function applyPeriod(event: FormEvent) {
    event.preventDefault();
    if (validDraft) setRange({ ...draft });
  }
  return (
    <>
      <Header
        title={reports ? ar.reports : `أهلاً، ${user.name}`}
        subtitle={
          reports
            ? "الأرقام التي تساعدك على اتخاذ القرار"
            : "كل ما تحتاجه لمتابعة متجرك، في مكان واحد."
        }
      >
        <form className="dashboard-period" onSubmit={applyPeriod}>
          <div className="dashboard-period-fields">
            <label>
              من تاريخ
              <input
                type="date"
                lang="en-GB"
                dir="ltr"
                required
                value={draft.from}
                onChange={(event) => {
                  setDraft({ ...draft, from: event.target.value });
                }}
              />
            </label>
            <label>
              إلى تاريخ
              <input
                type="date"
                lang="en-GB"
                dir="ltr"
                required
                value={draft.to}
                onChange={(event) => {
                  setDraft({ ...draft, to: event.target.value });
                }}
              />
            </label>
            <button className="btn btn-primary" disabled={!validDraft || !unapplied}>
              تطبيق
            </button>
          </div>
          <p className="dashboard-period-summary" aria-live="polite">
            الفترة المعروضة: <bdi dir="ltr">{dmy(range.from)}</bdi> إلى{" "}
            <bdi dir="ltr">{dmy(range.to)}</bdi> · بتوقيت القاهرة
            {validDraft && unapplied && " · اضغط تطبيق لعرض الفترة الجديدة"}
          </p>
          {!validDraft && (
            <p className="dashboard-period-error" role="alert">
              اختار تاريخ بداية ونهاية صحيحين، والنهاية لا تسبق البداية، بحد أقصى 366 يومًا.
            </p>
          )}
        </form>
        {reports ? (
          <a
            className="btn btn-outline"
            href={`/api/reports/sales/export?from=${from}&to=${to}`}
          >
            تصدير Excel
          </a>
        ) : (
          posAllowed && (
            <Link className="btn btn-primary" to="/pos">
              <Plus size={18} /> عملية بيع جديدة
            </Link>
          )
        )}
      </Header>
      {query.isLoading ? (
        <DashboardSkeleton />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : (
        d && (
          <>
            <div className="stat-grid">
              {[
                {
                  label: "إجمالي المبيعات شامل الضريبة",
                  value: fm(d.totalSalesWithTax),
                  icon: Receipt,
                },
                {
                  label: "الفواتير المكتملة",
                  value: d.orders,
                  icon: ShoppingBag,
                },
                {
                  label:
                    d.grossProfit !== undefined
                      ? "مجمل الربح"
                      : "إجمالي المرتجعات",
                  value: fm(d.grossProfit ?? d.returns),
                  icon: ChartNoAxesCombined,
                },
                {
                  label: "منتجات منخفضة المخزون",
                  value: d.lowStock ?? "—",
                  icon: Boxes,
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
                  <small>
                    {i === 3 ? "تابع مستويات المخزون" : "خلال الفترة المحددة"}
                  </small>
                </section>
              ))}
            </div>
            <div className="dashboard-grid">
              <section className="panel chart">
                <div className="panel-title">
                  <div>
                    <h2>حركة المبيعات</h2>
                    <p>إجمالي الفواتير حسب اليوم</p>
                  </div>
                  <span className="legend">
                    <i />
                    المبيعات
                  </span>
                </div>
                {d.daily.length ? (
                  <ResponsiveContainer width="100%" height={290}>
                    <BarChart
                      data={d.daily}
                      margin={{ top: 20, left: 10, right: 10, bottom: 10 }}
                    >
                      <CartesianGrid vertical={false} stroke="#ededed" />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip formatter={(v: any) => fm(v)} />
                      <Bar
                        dataKey="sales"
                        fill="#c5a24a"
                        radius={[5, 5, 0, 0]}
                        maxBarSize={36}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Empty />
                )}
              </section>
              <section className="panel summary">
                <div className="panel-title">
                  <h2>ملخص الفترة</h2>
                </div>
                {[
                  ["إجمالي المبيعات شامل الضريبة", d.totalSalesWithTax],
                  ["صافي المبيعات قبل الضريبة", d.netSales],
                  ["الخصومات", d.discounts],
                  ["المرتجعات", d.returns],
                  ["رد خارجي", d.externalRefund],
                  ["رصيد استبدال", d.exchangeCredit],
                  ["الضريبة", d.tax],
                  ...(d.expenses !== undefined
                    ? [
                        ["المصروفات", d.expenses],
                        [
                          "فروق تقييم مرتجعات المشتريات",
                          d.purchaseReturnVariance ?? "0",
                        ],
                        ["تكلفة شطب التالف", d.stockDamageCost ?? "0"],
                        ["صافي الربح", d.netProfit],
                      ]
                    : []),
                ].map(([label, value]) => (
                  <div className="summary-row" key={label}>
                    <span>{label}</span>
                    <strong>{fm(value)}</strong>
                  </div>
                ))}
                <p className="note">
                  التقارير تعتمد على أسعار وتكلفة كل عملية وقت تسجيلها.
                </p>
              </section>
              {d.cashiers?.length > 0 && (
                <section className="panel summary cashier-performance">
                  <div className="panel-title">
                    <div>
                      <h2>أداء الكاشير</h2>
                      <p>المبيعات والمرتجعات شامل الضريبة، والصافي بعد خصم المرتجعات</p>
                    </div>
                  </div>
                  <div className="cashier-performance-head">
                    <span>الكاشير</span><span>الفواتير</span><span>المبيعات بالضريبة</span><span>المرتجعات</span><span>بعد خصم المرتجعات</span>
                  </div>
                  {d.cashiers.map((cashier: any) => (
                    <div className="cashier-performance-row" key={cashier.id}>
                      <span className="cashier-identity">{cashier.name} <code className="cashier-code" dir="ltr">{cashier.sellerCode}</code></span>
                      <strong className="cashier-invoices" data-label="الفواتير">{cashier.invoices}</strong>
                      <span className="cashier-value" data-label="المبيعات بالضريبة"><strong>{fm(cashier.salesWithTax, "latn")}</strong></span>
                      <span className="cashier-value" data-label="المرتجعات"><strong>{fm(cashier.returnsWithTax, "latn")}</strong></span>
                      <span className="cashier-value cashier-net" data-label="بعد خصم المرتجعات"><strong>{fm(cashier.grossSales, "latn")}</strong></span>
                    </div>
                  ))}
                </section>
              )}
            </div>
            <section className="quick-grid">
              {[
                {
                  to: "/pos",
                  title: "بيع جديد",
                  sub: "افتح نقطة البيع وابدأ المسح",
                  icon: ScanBarcode,
                  p: "pos.access",
                },
                {
                  to: "/products",
                  title: "كتالوج المنتجات",
                  sub: "المقاسات والألوان والباركود",
                  icon: ShoppingBag,
                  p: "products.view",
                },
                {
                  to: "/inventory",
                  title: "متابعة المخزون",
                  sub: "الأرصدة والحركات والتسويات",
                  icon: Boxes,
                  p: "inventory.view",
                },
              ]
                .filter((x) => user.permissions.includes(x.p))
                .map((x) => (
                  <Link className="quick-card" key={x.to} to={x.to}>
                    <div className="quick-icon">
                      <x.icon size={22} />
                    </div>
                    <div>
                      <h3>{x.title}</h3>
                      <p>{x.sub}</p>
                    </div>
                    <ArrowUpLeft size={18} />
                  </Link>
                ))}
            </section>
          </>
        )
      )}
    </>
  );
}
