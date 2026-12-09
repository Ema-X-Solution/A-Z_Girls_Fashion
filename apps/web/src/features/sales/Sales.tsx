import { Pagination } from "../../components/application/Pagination";
import { TableSkeleton } from "../../components/application/Skeleton";
import { usePagination } from "../../hooks/usePagination";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, Printer, ArrowRightLeft, RotateCcw, Eye } from "lucide-react";
import { ExchangeDialog } from "../pos/ExchangeDialog";
import { ar, formatDate, formatMoney as fm, statuses } from "../../i18n";
import { Button } from "../../components/ui/button";
import { useDebouncedSearch } from "../../hooks/useDebouncedSearch";
import { useData, useAllowed } from "../../hooks/useData";
import { ErrorState, Header, Badge, Table } from "../../components/application/Primitives";
import { SaleModal, type SaleModalMode } from "./SaleModal";
import { type Row } from "../../app/types";

const label = (r: Row) => r.receiptNumber ?? `#${r.number}`;

export function Sales() {
  const [exchangeSale, setExchangeSale] = useState<Row | null>(null);
  const [number, setNumber] = useState(""),
    { debounced: debouncedNumber, searchPending } = useDebouncedSearch(number),
    paging = usePagination(number.trim()),
    query = useData(
      `/sales?${paging.query}${debouncedNumber ? `&number=${encodeURIComponent(debouncedNumber)}` : ""}`,
      true,
      searchPending,
    ),
    [opened, setOpened] = useState<{
      sale: Row;
      mode: SaleModalMode;
    } | null>(null),
    refund = useAllowed("sales.refund"),
    open = (sale: Row, mode: SaleModalMode = "view") => setOpened({ sale, mode });
  return (
    <>
      <Header title={ar.sales} subtitle="سجل الفواتير والمرتجعات">
        <Link className="btn btn-primary" to="/pos">
          <Plus size={18} />
          بيع جديد
        </Link>
      </Header>
      <section className="panel sales-panel">
        <div className="toolbar">
          <div className="search">
            <Search size={18} />
            <input
              placeholder="ابحث برقم الفاتورة، باركود المنتج، أو رقم تليفون العميل..."
              value={number}
              onChange={(e) => {
                setNumber(e.target.value.trim());
              }}
            />
          </div>
        </div>
        {query.isLoading ? (
          <TableSkeleton />
        ) : query.error ? (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        ) : (
          <>
            <Table
              rows={query.data?.data ?? []}
              onRowClick={(r) => open(r)}
              columns={[
                {
                  label: "رقم الفاتورة",
                  render: (r) => (
                    <>
                      <strong>{r.receiptNumber ?? `#${r.number}`}</strong>
                      {r.customer && (
                        <div
                          className="muted-text"
                          style={{ fontSize: "0.78rem", lineHeight: 1.4 }}
                          data-testid="sale-row-customer"
                        >
                          {r.customer.name || "بدون اسم"}
                          {r.customer.phone && (
                            <span dir="ltr"> • {r.customer.phone}</span>
                          )}
                        </div>
                      )}
                    </>
                  ),
                },
                { label: ar.date, render: (r) => formatDate(r.createdAt) },
                {
                  label: "الأصناف",
                  render: (r) => (
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", maxWidth: "240px" }}>
                      {r.items?.map((it: Row) => (
                        <div key={it.id} style={{ fontSize: "0.82rem", lineHeight: 1.3 }}>
                          <span className="muted-text">{it.quantity} × </span>
                          <span>{it.name}</span>
                        </div>
                      ))}
                    </div>
                  ),
                },
                { label: "الكاشير", render: (r) => r.user.name },
                {
                  label: ar.total,
                  render: (r) => (
                    <div>
                      <strong>{fm(r.total)}</strong>
                      {Number(r.returnedTotal) > 0 && (
                        <div
                          className="muted-text"
                          style={{ fontSize: "0.78rem", lineHeight: 1.4 }}
                          data-testid="sale-row-net"
                        >
                          مرتجع −{fm(r.returnedTotal)} • الصافي {fm(r.netTotal)}
                        </div>
                      )}
                      {r.exchangedFrom && (
                        <div
                          className="muted-text"
                          style={{ fontSize: "0.78rem", lineHeight: 1.4 }}
                        >
                          استبدال من {label(r.exchangedFrom)}
                        </div>
                      )}
                      {r.exchangedTo?.length > 0 && (
                        <div
                          className="muted-text"
                          style={{ fontSize: "0.78rem", lineHeight: 1.4 }}
                        >
                          استبدال بـ {r.exchangedTo.map(label).join("، ")}
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  label: "الدفع",
                  render: (r) =>
                    r.payments.map((p: Row) => statuses[p.method]).join(" / "),
                },
                { label: ar.status, render: (r) => <Badge value={r.status} /> },
                {
                  label: ar.actions,
                  render: (r) => (
                    <div
                      className="sales-row-actions"
                      role="group"
                      aria-label={`إجراءات فاتورة ${r.receiptNumber ?? r.number}`}
                    >
                      <Button
                        variant="outline"
                        title="عرض الفاتورة"
                        aria-label="عرض الفاتورة"
                        onClick={() => open(r)}
                      >
                        <Eye size={17} />
                      </Button>
                      <Button
                        variant="outline"
                        title="طباعة الفاتورة"
                        aria-label="طباعة الفاتورة"
                        onClick={() => open(r, "print")}
                      >
                        <Printer size={17} />
                      </Button>
                      {refund && r.status !== "FULLY_RETURNED" && (
                        <>
                          <Button
                            variant="outline"
                            title="استبدال منتجات"
                            aria-label="استبدال منتجات"
                            onClick={() => setExchangeSale(r)}
                          >
                            <ArrowRightLeft size={17} />
                          </Button>
                          <Button
                            variant="outline"
                            title="إرجاع منتجات"
                            aria-label="إرجاع منتجات"
                            onClick={() => open(r, "return")}
                          >
                            <RotateCcw size={17} />
                          </Button>
                        </>
                      )}
                    </div>
                  ),
                },
              ]}
            />
            <Pagination page={paging.page} pageSize={paging.pageSize} onPageChange={paging.setPage} onPageSizeChange={paging.setPageSize} length={query.data?.data.length ?? 0} total={query.data?.total ?? 0} disabled={query.isFetching} />
          </>
        )}
      </section>
      {opened && (
        <SaleModal
          key={`${opened.sale.id}-${opened.mode}`}
          sale={opened.sale}
          mode={opened.mode}
          onClose={() => setOpened(null)}
        />
      )}
      {exchangeSale && (
        <ExchangeDialog
          sale={exchangeSale}
          close={() => setExchangeSale(null)}
        />
      )}
    </>
  );
}
