import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { Button } from "../../components/ui/button";
import { Field } from "../../components/application/Primitives";
import { TableSkeleton } from "../../components/application/Skeleton";
import { formatDigits, formatMoney as fm } from "../../i18n";
import { type Row } from "../../app/types";

const optionsLabel = (options: Record<string, string>) =>
  formatDigits(Object.values(options ?? {}).join(" / ")) || "—";

export type ReturnInput = {
  invoiceId: string;
  reason: string;
  refund: "CREDIT" | "CASH";
  shiftId?: string;
  items: { receiptItemId: string; quantity: number }[];
};

// Quantities are typed per received line; the form refuses a line above what is
// still returnable, and warns when the shelf no longer holds that many pieces
// (the server refuses that too, so the warning lands before the error).
export function SupplierReturnDialog({
  order,
  busy,
  submit,
}: {
  order: Row;
  busy: boolean;
  submit: (input: ReturnInput) => void;
}) {
  const context = useQuery({
      queryKey: ["purchase-return-context", order.id],
      queryFn: ({ signal }) =>
        api(`/purchases/${order.id}/return-context`, { signal }),
    }),
    [quantity, setQuantity] = useState<Record<string, number>>({}),
    [refund, setRefund] = useState<"CREDIT" | "CASH">("CREDIT"),
    [reason, setReason] = useState(""),
    // Cash only comes back once the invoice is paid: on an open invoice the return
    // has to come off the supplier balance instead.
    paidInFull = context.data?.data?.paidInFull !== false,
    refundMethod: "CREDIT" | "CASH" = paidInFull ? refund : "CREDIT",
    shift = useQuery({
      queryKey: ["supplier-return-shift"],
      queryFn: () => api("/shifts/current"),
      enabled: refundMethod === "CASH",
    }),
    lines: Row[] = context.data?.data?.lines ?? [],
    chosen = lines.filter((line) => (quantity[line.receiptItemId] ?? 0) > 0),
    total = chosen.reduce(
      (sum, line) =>
        sum + (quantity[line.receiptItemId] ?? 0) * Number(line.unitCost),
      0,
    ),
    overStock = chosen.filter(
      (line) => (quantity[line.receiptItemId] ?? 0) > line.stock,
    ),
    valid =
      chosen.length > 0 &&
      reason.trim().length >= 3 &&
      !overStock.length &&
      (refundMethod === "CREDIT" || !!shift.data?.data);
  if (context.isLoading) return <TableSkeleton />;
  if (context.error)
    return (
      <p className="barcode-error" role="alert">
        تعذر تحميل بنود الفاتورة. اقفل النافذة وحاول مرة أخرى.
      </p>
    );
  const data = context.data!.data;
  return (
    <form
      className="entry-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        submit({
          invoiceId: data.invoiceId,
          reason: reason.trim(),
          refund: refundMethod,
          ...(refundMethod === "CASH" ? { shiftId: shift.data?.data?.id } : {}),
          items: chosen.map((line) => ({
            receiptItemId: line.receiptItemId,
            quantity: quantity[line.receiptItemId]!,
          })),
        });
      }}
    >
      <p className="note">
        فاتورة #{formatDigits(data.invoiceNumber)} • {data.supplierName} •{" "}
        {data.locationName}. الكمية تنزل من المخزون فورًا، والقيمة تخصم من حساب
        المورد أو تُرد نقدًا.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>الصنف</th>
              <th>المستلم</th>
              <th>مرتجع قبل كده</th>
              <th>المتاح للإرجاع</th>
              <th>المخزون الحالي</th>
              <th>الكمية المرتجعة</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line: Row) => (
              <tr key={line.receiptItemId}>
                <td>
                  <strong>{line.productName}</strong>
                  <small>{optionsLabel(line.options)}</small>
                </td>
                <td>{formatDigits(String(line.received))}</td>
                <td>{formatDigits(String(line.returned))}</td>
                <td>{formatDigits(String(line.remaining))}</td>
                <td className={line.stock < line.remaining ? "flow-gap" : ""}>
                  {formatDigits(String(line.stock))}
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    max={Math.min(line.remaining, line.stock)}
                    step="1"
                    aria-label={`الكمية المرتجعة من ${line.productName}`}
                    disabled={line.remaining === 0}
                    value={quantity[line.receiptItemId] ?? ""}
                    onChange={(e) => {
                      const raw = Number(e.target.value || 0);
                      setQuantity((current) => ({
                        ...current,
                        [line.receiptItemId]: Number.isFinite(raw)
                          ? Math.max(0, Math.trunc(raw))
                          : 0,
                      }));
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {overStock.map((line) => (
        <p className="barcode-error" role="alert" key={line.receiptItemId}>
          {line.productName} ({optionsLabel(line.options)}): المخزون الحالي{" "}
          {formatDigits(String(line.stock))} أقل من الكمية المرتجعة{" "}
          {formatDigits(String(quantity[line.receiptItemId]))}. قلّل الكمية أو
          راجع المخزون.
        </p>
      ))}
      {paidInFull ? (
        <Field label="التسوية">
          <select
            value={refund}
            onChange={(e) => setRefund(e.target.value as "CREDIT" | "CASH")}
          >
            <option value="CREDIT">على رصيد المورد (مديونيته تقل)</option>
            <option value="CASH">استرداد نقدي (يتسجل في الخزنة)</option>
          </select>
        </Field>
      ) : (
        <p className="note">
          الفاتورة لسه عليها مستحقات، فالمرتجع بيتخصم من حساب المورد بس ومفيش
          كاش بيتحرك.
        </p>
      )}
      {refundMethod === "CASH" && (
        <p className="notice">
          {shift.data?.data
            ? "سيُسجل المبلغ في ورديتك المفتوحة."
            : "افتح وردية أولًا لتسجيل استرداد نقدي."}
        </p>
      )}
      <Field label="سبب المرتجع">
        <textarea
          required
          minLength={3}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <p className="note">
        إجمالي المرتجع: <strong>{fm(total)}</strong>
      </p>
      <Button disabled={busy || !valid}>اعتماد مرتجع المشتريات</Button>
    </form>
  );
}
