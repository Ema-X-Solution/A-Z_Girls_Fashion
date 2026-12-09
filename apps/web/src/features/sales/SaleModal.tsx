import { useState } from "react";
import { ArrowRightLeft, RotateCcw } from "lucide-react";
import { ReceiptView } from "../receipts/ReceiptView";
import { ExchangeDialog } from "../pos/ExchangeDialog";
import { api, post } from "../../api";
import { ar, formatMoney as fm } from "../../i18n";
import { Button } from "../../components/ui/button";
import { useAction } from "../../app/notifications";
import { useData, useAllowed } from "../../hooks/useData";
import { Modal, Field } from "../../components/application/Primitives";
import { type Row } from "../../app/types";

export type SaleModalMode = "view" | "return" | "print";

const label = (r: Row) => r.receiptNumber ?? `#${r.number}`;

function NetSummary({ sale }: { sale: Row }) {
  const [linked, setLinked] = useState<Row | null>(null),
    returned = Number(sale.returnedTotal ?? 0),
    to: Row[] = sale.exchangedTo ?? [],
    from: Row | null = sale.exchangedFrom ?? null;
  if (!returned && !to.length && !from) return null;
  const open = async (ref: Row) => {
    const res = await api(`/sales/${ref.id}`);
    setLinked(res.data);
  };
  const link = (ref: Row) => (
    <button
      type="button"
      className="link-button"
      onClick={() => void open(ref)}
    >
      {label(ref)}
    </button>
  );
  return (
    <>
      <div className="sale-net-summary" data-testid="sale-net-summary">
        {returned > 0 && (
          <div>
            <span>إجمالي الفاتورة: {fm(sale.total)}</span>
            {" • "}
            <span>المرتجع: −{fm(sale.returnedTotal)}</span>
            {" • "}
            <strong>الصافي بعد المرتجع: {fm(sale.netTotal)}</strong>
          </div>
        )}
        {to.length > 0 && (
          <div>
            تم استبدال أصناف منها بفاتورة:{" "}
            {to.map((ref, i) => (
              <span key={ref.id}>
                {i > 0 && "، "}
                {link(ref)}
              </span>
            ))}
          </div>
        )}
        {from && (
          <div>
            فاتورة استبدال، مدفوعة برصيد المرتجع من الفاتورة: {link(from)}
          </div>
        )}
      </div>
      {linked && (
        <SaleModal
          key={linked.id}
          sale={linked}
          onClose={() => setLinked(null)}
        />
      )}
    </>
  );
}

// One invoice with its receipt, print, return and exchange actions. Shared by
// the sales log and the customer history so an invoice opens from either place.
export function SaleModal({
  sale,
  mode = "view",
  onClose,
}: {
  sale: Row;
  mode?: SaleModalMode;
  onClose: () => void;
}) {
  const [returning, setReturning] = useState(mode === "return"),
    [printOnOpen] = useState(mode === "print"),
    [exchangeSale, setExchangeSale] = useState<Row | null>(null),
    [returnedReceipt, setReturnedReceipt] = useState<{
      sale: Row;
      returned: Row;
    } | null>(null),
    action = useAction(),
    shift = useData("/shifts/current"),
    refund = useAllowed("sales.refund");
  if (exchangeSale)
    return (
      <ExchangeDialog
        sale={exchangeSale}
        close={() => {
          setExchangeSale(null);
          onClose();
        }}
      />
    );
  if (returnedReceipt)
    return (
      <Modal title="إيصال المرتجع" open onClose={onClose}>
        <ReceiptView
          sale={returnedReceipt.sale}
          returned={returnedReceipt.returned}
        />
      </Modal>
    );
  return (
    <Modal
      title={returning ? "مرتجع مبيعات" : `فاتورة #${sale.number ?? ""}`}
      open
      onClose={onClose}
    >
      {sale.receiptSnapshot?.promotion?.returnRule === "FULL_BUNDLE" && (
        <p className="notice">
          هذه الفاتورة تشمل عرض هدية. أرجع أو استبدل جميع الأصناف المشمولة
          بالعرض معًا بالقيمة المدفوعة.
        </p>
      )}
      {returning ? (
        <>
          <p className="notice">
            {!shift.data?.data && "يجب فتح وردية لمعالجة الاسترداد. "}
            يُعاد المخزون فقط للمنتجات الصالحة للبيع.
          </p>
          <form
            className="entry-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void action.run(
                async () => {
                  const result = await post(
                    `/sales/${sale.id}/returns`,
                    {
                      shiftId: shift.data?.data?.id,
                      reason: f.get("reason"),
                      reasonType: f.get("reasonType"),
                      method: f.get("method"),
                      items: sale.items
                        .map((i: Row) => ({
                          saleItemId: i.id,
                          quantity: Number(f.get(i.id)),
                          sellable: f.get(`s${i.id}`) === "on",
                        }))
                        .filter((i: Row) => i.quantity > 0),
                    },
                    crypto.randomUUID(),
                  );
                  setReturnedReceipt({ sale, returned: result.data });
                },
              );
            }}
          >
            {sale.items
              .filter((i: Row) => i.quantity > i.returned)
              .map((i: Row) => (
                <div className="return-line" key={i.id}>
                  <Field label={`${i.name} • متاح ${i.quantity - i.returned}`}>
                    <input
                      name={i.id}
                      type="number"
                      min="0"
                      max={i.quantity - i.returned}
                      step="1"
                      defaultValue="0"
                    />
                  </Field>
                  <label className="checkbox">
                    <input name={`s${i.id}`} type="checkbox" defaultChecked />
                    صالح للبيع
                  </label>
                </div>
              ))}
            <Field label={ar.reason}>
              <textarea required name="reason" minLength={3} />
            </Field>
            <Field label="نوع سبب الإرجاع">
              <select name="reasonType">
                <option value="CHANGE_MIND">
                  تغيير مقاس / لون / رغبة العميل
                </option>
                <option value="MANUFACTURING_DEFECT">عيب صناعة</option>
              </select>
            </Field>
            <Field label="طريقة الاسترداد">
              <select name="method">
                <option value="CASH">نقدي</option>
                <option value="CARD">بطاقة</option>
                <option value="WALLET">محفظة</option>
                <option value="BANK">تحويل</option>
              </select>
            </Field>
            <Button disabled={action.busy || !shift.data?.data}>
              اعتماد المرتجع
            </Button>
          </form>
        </>
      ) : (
        <>
          <NetSummary sale={sale} />
          <ReceiptView
            sale={sale}
            autoPrint={printOnOpen}
            actions={
              <>
                {refund && sale.status !== "FULLY_RETURNED" && (
                  <Button
                    className="no-print"
                    variant="outline"
                    onClick={() => setExchangeSale(sale)}
                  >
                    <ArrowRightLeft size={18} />
                    استبدال منتجات
                  </Button>
                )}
                {refund && sale.status !== "FULLY_RETURNED" && (
                  <Button
                    className="no-print"
                    variant="outline"
                    onClick={() => setReturning(true)}
                  >
                    <RotateCcw size={18} />
                    إرجاع منتجات
                  </Button>
                )}
              </>
            }
          />
        </>
      )}
    </Modal>
  );
}
