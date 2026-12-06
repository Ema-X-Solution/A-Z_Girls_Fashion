import { useMemo, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { variantOption } from "@az/shared";
import { EntitySelect } from "../../components/application/EntitySelect";
import { Pagination } from "../../components/application/Pagination";
import { TableSkeleton } from "../../components/application/Skeleton";
import { usePagination } from "../../hooks/usePagination";
import { useDebouncedSearch } from "../../hooks/useDebouncedSearch";
import { useData } from "../../hooks/useData";
import { ErrorState } from "../../components/application/Primitives";
import { formatDigits } from "../../i18n";
import { type Row } from "../../app/types";
import { boundary, localDate, rangeValid } from "../management/reportRange";
import "./supplier-flow.css";

const today = () => localDate(new Date());
const monthStart = () => `${today().slice(0, 8)}01`;

type Group = { key: string; name: string; rows: Row[]; received: number };

// Rows are grouped per supplier, and a size/color bought from two suppliers
// shows under each of them. Sold and on-hand belong to the size/color itself,
// so only "جبت" is added up per supplier; adding the other two would count the
// same pieces twice.
function groupBySupplier(rows: Row[]): Group[] {
  const groups = new Map<string, Group>();
  for (const row of rows) {
    const key = String(row.supplierId || row.supplierName);
    const group = groups.get(key) ?? {
      key,
      name: String(row.supplierName),
      rows: [],
      received: 0,
    };
    group.rows.push(row);
    group.received += Number(row.received ?? 0);
    groups.set(key, group);
  }
  return [...groups.values()];
}

const optionsLabel = (row: Row) =>
  [variantOption(row.options, "size"), variantOption(row.options, "color")]
    .filter(Boolean)
    .map((value) => formatDigits(value))
    .join(" / ") || "—";

// "باقي" is the stock on hand in the chosen branch right now, never received
// minus sold, so a supplier return or a stocktake adjustment shows up in the
// variance column instead of silently distorting the count.
export function SupplierFlow() {
  const [from, setFrom] = useState(monthStart),
    [to, setTo] = useState(today),
    [locationId, setLocationId] = useState(""),
    [q, setQ] = useState(""),
    [collapsed, setCollapsed] = useState<string[]>([]),
    { debounced, searchPending } = useDebouncedSearch(q),
    valid = rangeValid(from, to),
    paging = usePagination(`${from}|${to}|${locationId}|${debounced}`),
    params = new URLSearchParams({
      from: valid ? boundary(from) : "",
      to: valid ? boundary(to, true) : "",
      q: debounced,
      ...(locationId ? { locationId } : {}),
    }),
    query = useData(
      `/inventory/supplier-flow?${params}&${paging.query}`,
      valid && !searchPending,
    ),
    rows: Row[] = query.data?.data ?? [],
    groups = useMemo(() => groupBySupplier(rows), [rows]),
    toggle = (key: string) =>
      setCollapsed((open) =>
        open.includes(key) ? open.filter((k) => k !== key) : [...open, key],
      );
  return (
    <>
      <div className="toolbar supplier-flow-toolbar">
        <div className="search">
          <Search size={18} />
          <input
            placeholder="ابحث بالاسم أو الباركود أو الكود..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              paging.setPage(1);
            }}
          />
        </div>
        <div className="supplier-flow-location">
          <EntitySelect
            kind="locations"
            name="locationFilter"
            id="supplier-flow-location"
            label="المخزن / الفرع"
            required={false}
            value={locationId}
            onChange={(value) => {
              setLocationId(value);
              paging.setPage(1);
            }}
          />
        </div>
        <label className="supplier-flow-date">
          من تاريخ
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              paging.setPage(1);
            }}
          />
        </label>
        <label className="supplier-flow-date">
          إلى تاريخ
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              paging.setPage(1);
            }}
          />
        </label>
      </div>
      <p className="note supplier-flow-note">
        الباقي = رصيد المخزون الحالي في الفرع المختار، والفرق = (جبت − اتباع) −
        الباقي، فبيوضح أي مرتجع للمورد أو تسوية جرد. لو الصنف اتجاب من أكتر من
        مورد بيظهر تحت كل مورد، عشان كده إجمالي المورد بيجمع "جبت" بس، واتباع
        والباقي بيتقرأوا سطر بسطر.
      </p>
      {!valid ? (
        <p className="note">اختار فترة صحيحة لا تتجاوز سنة.</p>
      ) : query.isLoading ? (
        <TableSkeleton />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : !groups.length ? (
        <div className="empty">لا توجد حركة مشتريات أو مبيعات في الفترة.</div>
      ) : (
        <>
          {groups.map((group) => {
            const open = !collapsed.includes(group.key);
            return (
              <section className="supplier-flow-group" key={group.key}>
                <button
                  className="supplier-flow-head"
                  aria-expanded={open}
                  onClick={() => toggle(group.key)}
                >
                  <ChevronDown
                    size={18}
                    className={open ? "chevron open" : "chevron"}
                  />
                  <strong>{group.name}</strong>
                  <span className="supplier-flow-count">
                    {formatDigits(String(group.rows.length))} سطر
                  </span>
                  <span
                    className="supplier-flow-totals"
                    title="إجمالي جبت من هذا المورد. اتباع والباقي على مستوى المقاس/اللون نفسه."
                  >
                    <span>
                      جبت <b>{formatDigits(String(group.received))}</b>
                    </span>
                  </span>
                </button>
                {open && (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>الصنف</th>
                          <th>المقاس / اللون</th>
                          <th>جبت</th>
                          <th>اتباع</th>
                          <th>باقي</th>
                          <th>الفرق</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.rows.map((row: Row) => {
                          const variance = Number(row.variance ?? 0);
                          return (
                            <tr key={`${row.variantId}-${row.supplierId}`}>
                              <td data-label="الصنف">
                                <strong>{row.productName}</strong>
                                <small>{row.sku}</small>
                              </td>
                              <td data-label="المقاس / اللون">
                                {optionsLabel(row)}
                              </td>
                              <td data-label="جبت">
                                {formatDigits(String(row.received))}
                              </td>
                              <td data-label="اتباع">
                                {formatDigits(String(row.sold))}
                              </td>
                              <td data-label="باقي">
                                {formatDigits(String(row.onHand))}
                              </td>
                              <td
                                data-label="الفرق"
                                className={variance ? "flow-gap" : ""}
                              >
                                {formatDigits(String(variance))}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
          <Pagination
            page={paging.page}
            pageSize={paging.pageSize}
            onPageChange={paging.setPage}
            onPageSizeChange={paging.setPageSize}
            length={rows.length}
            total={query.data?.total ?? 0}
            disabled={query.isFetching}
          />
        </>
      )}
    </>
  );
}
