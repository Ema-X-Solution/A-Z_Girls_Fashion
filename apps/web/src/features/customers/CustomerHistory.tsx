import { Pagination } from "../../components/application/Pagination";
import { TableSkeleton } from "../../components/application/Skeleton";
import { usePagination } from "../../hooks/usePagination";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { formatDate, formatMoney } from "../../i18n";
import { Button } from "../../components/ui/button";
import { ErrorMessage } from "../shared/Controls";
import { Table } from "../../components/application/Primitives";
import { notify, readableError } from "../../app/notifications";
import { SaleModal } from "../sales/SaleModal";
import { CustomerLoyalty } from "./Loyalty";
import { CustomerDiscount } from "./CustomerDiscount";
import { type Row } from "../../app/types";

export function CustomerHistory({ customerId }: { customerId: string }) {
  const [tab, setTab] = useState<"sales" | "returns">("sales");
  const [opened, setOpened] = useState<Row | null>(null);
  const paging = usePagination(`${customerId}|${tab}`,true,"local");
  const query = useQuery({
    queryKey: ["customer-history", customerId, paging.page, paging.pageSize],
    queryFn: ({ signal }) =>
      api(`/customers/${customerId}/history?${paging.query}`, { signal }),
  });
  // Open the invoice itself, so a return starts from the receipt the customer
  // is asking about instead of copying its number.
  const openInvoice = async (row: Row) => {
    const saleId = row.sale?.id ?? row.id;
    try {
      const res = await api(`/sales/${saleId}`);
      setOpened(res.data);
    } catch (error) {
      notify(readableError(error), true);
    }
  };
  const data = query.data?.data;
  if (query.isLoading) return <TableSkeleton />;
  if (query.error)
    return (
      <>
        <ErrorMessage message={query.error.message} />
        <Button variant="outline" onClick={() => void query.refetch()}>
          إعادة المحاولة
        </Button>
      </>
    );
  if (!data) return null;
  const rows = data[tab];
  const total = tab === "sales" ? data.total : data.returnCount;
  const invoiceLabel = (row: Row) =>
    row.receiptNumber ?? row.sale?.receiptNumber ?? `#${row.number ?? row.sale?.number}`;
  return (
    <div>
      <CustomerLoyalty customerId={customerId} />
      <CustomerDiscount
        key={customerId}
        customerId={customerId}
        percent={data.customer.discountPercent ?? "0"}
      />
      <p>
        <bdi dir="ltr" className="customer-phone">
          {data.customer.phone}
        </bdi>{" "}
        {data.customer.email ? ` • ${data.customer.email}` : ""}
      </p>
      {data.scope === "OWN" && (
        <p role="status">الأرقام والسجل يخصان مبيعاتك فقط حسب صلاحياتك.</p>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>عدد الفواتير</th>
              <th>إجمالي المشتريات</th>
              <th>قيمة المرتجعات</th>
              <th>صافي الإنفاق</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{data.summary.purchaseCount}</td>
              <td>{formatMoney(data.summary.purchases)}</td>
              <td>{formatMoney(data.summary.returns)}</td>
              <td>
                <strong>{formatMoney(data.summary.netSpending)}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="head-actions" style={{ marginBlock: "16px" }}>
        <Button
          variant={tab === "sales" ? "default" : "outline"}
          onClick={() => {
            setTab("sales");
            paging.setPage(1);
          }}
        >
          المشتريات
        </Button>
        <Button
          variant={tab === "returns" ? "default" : "outline"}
          onClick={() => {
            setTab("returns");
            paging.setPage(1);
          }}
        >
          المرتجعات
        </Button>
      </div>
      {!rows.length ? (
        <p>لا توجد {tab === "sales" ? "مشتريات" : "مرتجعات"} مسجلة.</p>
      ) : (
        <>
          <p className="muted-text" style={{ fontSize: "0.82rem" }}>
            اضغط على أي فاتورة لعرضها أو عمل مرتجع منها.
          </p>
          <Table
            rows={rows}
            onRowClick={(row) => void openInvoice(row)}
            columns={[
              {
                label: "التاريخ",
                render: (row) => formatDate(row.createdAt),
              },
              {
                label: "الفاتورة",
                render: (row) => <strong>{invoiceLabel(row)}</strong>,
              },
              {
                label: "الأصناف",
                render: (row) => (
                  <>
                    {row.items.map((item: Row) => (
                      <div key={item.id ?? item.saleItem.sku}>
                        {item.name ?? item.saleItem.name} × {item.quantity}
                        {item.returned ? ` (مرتجع: ${item.returned})` : ""}
                      </div>
                    ))}
                  </>
                ),
              },
              {
                label: "القيمة",
                render: (row) => formatMoney(row.total),
              },
              ...(tab === "returns"
                ? [{ label: "سبب الإرجاع", render: (row: Row) => row.reason }]
                : []),
            ]}
          />
        </>
      )}
      <Pagination page={paging.page} pageSize={paging.pageSize} onPageChange={paging.setPage} onPageSizeChange={paging.setPageSize} total={total} length={rows.length} disabled={query.isFetching} />
      {opened && (
        <SaleModal
          key={opened.id}
          sale={opened}
          onClose={() => setOpened(null)}
        />
      )}
    </div>
  );
}
