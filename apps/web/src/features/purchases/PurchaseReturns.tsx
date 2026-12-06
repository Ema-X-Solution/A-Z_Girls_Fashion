import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Printer, Search } from "lucide-react";
import { api } from "../../api";
import { Button } from "../../components/ui/button";
import { Pagination } from "../../components/application/Pagination";
import { TableSkeleton } from "../../components/application/Skeleton";
import { usePagination } from "../../hooks/usePagination";
import { useDebouncedSearch } from "../../hooks/useDebouncedSearch";
import { useData } from "../../hooks/useData";
import { ErrorState, Modal, Table } from "../../components/application/Primitives";
import { formatDigits, formatDate, formatMoney as fm } from "../../i18n";
import { type Row } from "../../app/types";
import { PurchaseReturnDocument } from "./PurchaseReturnDocument";

const refundLabel = (value: string) =>
  value === "CASH" ? "استرداد نقدي" : "على رصيد المورد";

export function PurchaseReturns() {
  const [q, setQ] = useState(""),
    [selected, setSelected] = useState<Row | null>(null),
    { debounced, searchPending } = useDebouncedSearch(q),
    paging = usePagination(debounced),
    query = useData(
      `/purchase-returns?${paging.query}${debounced ? `&q=${encodeURIComponent(debounced)}` : ""}`,
      !searchPending,
    ),
    detail = useQuery({
      queryKey: ["purchase-return", selected?.id],
      queryFn: ({ signal }) =>
        api(`/purchase-returns/${selected!.id}`, { signal }),
      enabled: !!selected,
    });
  return (
    <>
      <div className="toolbar">
        <div className="search">
          <Search size={18} />
          <input
            placeholder="ابحث برقم المستند أو المورد أو السبب..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              paging.setPage(1);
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
            onRowClick={(row) => setSelected(row)}
            columns={[
              {
                label: "المستند",
                render: (row) => (
                  <strong>مرتجع #{formatDigits(row.number)}</strong>
                ),
              },
              { label: "التاريخ", render: (row) => formatDate(row.createdAt) },
              { label: "المورد", render: (row) => row.supplier.name },
              {
                label: "الفاتورة الأصلية",
                render: (row) => `#${formatDigits(row.invoice.number)}`,
              },
              {
                label: "الكمية",
                render: (row) => formatDigits(String(row.quantity)),
              },
              { label: "الإجمالي", render: (row) => fm(row.total) },
              {
                label: "التسوية",
                render: (row) => refundLabel(row.refundMethod),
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
            disabled={query.isFetching}
          />
        </>
      )}
      <Modal
        title="مستند مرتجع المشتريات"
        open={!!selected}
        onClose={() => setSelected(null)}
      >
        {detail.isLoading ? (
          <TableSkeleton />
        ) : detail.error ? (
          <ErrorState error={detail.error} retry={() => void detail.refetch()} />
        ) : (
          detail.data && (
            <>
              <PurchaseReturnDocument document={detail.data.data} />
              <div className="purchase-invoice-actions no-print">
                <Button
                  className="no-print"
                  variant="outline"
                  onClick={() => window.print()}
                >
                  <Printer size={17} />
                  طباعة المستند
                </Button>
              </div>
            </>
          )
        )}
      </Modal>
    </>
  );
}
