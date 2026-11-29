import { useState } from "react";
import { FileSpreadsheet, FileText, Printer } from "lucide-react";
import { ErrorMessage } from "../shared/Controls";
import { Grid, useRows, FormField, PageState } from "./Tools";
import { Pagination } from "../../components/application/Pagination";
import { usePagination } from "../../hooks/usePagination";
import { boundary, localDate, rangeValid } from "./reportRange";
import "./management.css";

// One row per day: what the day sold, returned, discounted and spent, then the
// cash the drawer should hold at close next to what was actually counted.
export function DailyClosing() {
  const [from, setFrom] = useState(
      localDate(new Date(Date.now() - 30 * 86400000)),
    ),
    [to, setTo] = useState(localDate(new Date()));
  const valid = rangeValid(from, to);
  const paging = usePagination(`${from}|${to}`);
  const params = new URLSearchParams({
    from: valid ? boundary(from) : "",
    to: valid ? boundary(to, true) : "",
  });
  const base = `/reports/detail/daily-closing?${params}`,
    query = useRows(`${base}&${paging.query}`, valid),
    columns: { key: string; label: string }[] = query.data?.columns ?? [],
    rows = valid ? (query.data?.data ?? []) : [],
    totals = query.data?.totals,
    exportLimited = (query.data?.total ?? 0) > 10000;
  return (
    <>
      <section className="panel management-card">
        <div className="report-top">
          <div className="management-tools report-controls">
            <FormField label="من تاريخ">
              <input
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  paging.setPage(1);
                }}
              />
            </FormField>
            <FormField label="إلى تاريخ">
              <input
                type="date"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  paging.setPage(1);
                }}
              />
            </FormField>
          </div>
          <ErrorMessage
            message={!valid ? "اختار فترة صحيحة لا تتجاوز 366 يومًا" : ""}
          />
          {(query.data?.total ?? 0) >= 10000 && (
            <div className="notice" role="status">
              وصل التقرير إلى حد التصدير: 10,000 صف.
            </div>
          )}
          <div className="inline-actions report-controls">
            {valid && (
              <>
                <a
                  className="btn btn-outline report-action"
                  aria-disabled={exportLimited}
                  href={exportLimited ? undefined : `/api${base}&format=xlsx`}
                >
                  <FileSpreadsheet size={16} />
                  تصدير Excel
                </a>
                <a
                  className="btn btn-outline report-action"
                  aria-disabled={exportLimited}
                  href={exportLimited ? undefined : `/api${base}&format=pdf`}
                >
                  <FileText size={16} />
                  تصدير PDF
                </a>
                <button
                  className="btn report-print-btn"
                  onClick={() => {
                    document.body.classList.add("report-print");
                    window.print();
                    document.body.classList.remove("report-print");
                  }}
                >
                  <Printer size={16} />
                  طباعة الصفحة الحالية
                </button>
              </>
            )}
          </div>
        </div>
        <h2>{query.data?.title ?? "تقفيلة اليوم"}</h2>
        <p className="management-note">
          {from} — {to} • {query.data?.total ?? 0} يوم. صافي المبيعات شامل
          الضريبة وبعد خصم المرتجعات، وصافي اليوم = صافي المبيعات − المصروفات
          المعتمدة (نقدي وبطاقة). مجموعة الدرج منفصلة وبتتحسب من حركات الكاش بس:
          المتوقع في الدرج = النقد الافتتاحي + التحصيل النقدي − المصروفات النقدية
          − مدفوعات الموردين النقدية ± حركات الكاش، فمبيعات البطاقة والمحفظة مش
          بتدخل الدرج. المعدود والفرق بيتسجلوا وقت قفل وردية اليوم.
        </p>
        <PageState query={query} />
        {valid && (
          <>
            <div className="report-daily-cards">
              <Grid
                rows={rows}
                columns={columns.map((c) => ({
                  label: c.label,
                  render: (r: Record<string, unknown>) => {
                    const value = String(r[c.key] ?? "—");
                    // Keep the sign on the left of the number inside RTL text.
                    if (c.key === "label") return value;
                    const negative = value.startsWith("-") ? " negative" : "";
                    const emphasis =
                      c.key === "dayNet" || c.key === "expected"
                        ? `closing-lead${negative}`
                        : c.key === "counted"
                          ? "closing-check"
                          : c.key === "difference"
                            ? `closing-check${negative}`
                            : "";
                    return (
                      <bdi dir="ltr" className={emphasis || undefined}>
                        {value}
                      </bdi>
                    );
                  },
                }))}
                footer={
                  totals
                    ? { label: "إجمالي الفترة", ...totals }
                    : undefined
                }
              />
            </div>
            <div className="report-controls">
              <Pagination
                page={paging.page}
                pageSize={paging.pageSize}
                onPageChange={paging.setPage}
                onPageSizeChange={paging.setPageSize}
                length={rows.length}
                total={query.data?.total ?? 0}
                disabled={query.isFetching}
                unit="يوم"
              />
            </div>
          </>
        )}
      </section>
    </>
  );
}
