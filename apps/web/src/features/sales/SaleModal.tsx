import { useEffect, useState } from "react";
import { ArrowRightLeft, RotateCcw, UserRoundCog } from "lucide-react";
import { ReceiptView } from "../receipts/ReceiptView";
import { ExchangeDialog } from "../pos/ExchangeDialog";
import { api, post } from "../../api";
import { ar, formatDate, formatMoney as fm } from "../../i18n";
import { Button } from "../../components/ui/button";
import { useAction } from "../../app/notifications";
import { useData, useAllowed } from "../../hooks/useData";
import { Modal, Field } from "../../components/application/Primitives";
import { type Row } from "../../app/types";

export type SaleModalMode = "view" | "return" | "print";

const label = (r: Row) => r.receiptNumber ?? `#${r.number}`;

function NetSummary({
  sale,
  onOpen,
}: {
  sale: Row;
  onOpen: (ref: Row) => void;
}) {
  const returned = Number(sale.returnedTotal ?? 0),
    to: Row[] = sale.exchangedTo ?? [],
    from: Row | null = sale.exchangedFrom ?? null;
  if (!returned && !to.length && !from) return null;
  const link = (ref: Row) => (
    <button type="button" className="link-button" onClick={() => onOpen(ref)}>
      {label(ref)}
    </button>
  );
  return (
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
  const [current, setCurrent] = useState(sale),
    [returning, setReturning] = useState(mode === "return"),
    [printOnOpen] = useState(mode === "print"),
    [exchangeSale, setExchangeSale] = useState<Row | null>(null),
    [changingCashier, setChangingCashier] = useState(false),
    [returnedReceipt, setReturnedReceipt] = useState<{
      sale: Row;
      returned: Row;
    } | null>(null),
    action = useAction(),
    detail = useData(`/sales/${sale.id}`, mode !== "return"),
    shift = useData("/shifts/current"),
    cashiers = useData("/sales/cashiers", changingCashier),
    canChangeCashier = useAllowed("sales.change_cashier"),
    refund = useAllowed("sales.refund"),
    // An exchange invoice and its replacement are one attribution unit, so the
    // cashier is changed from neither side: the server refuses it too.
    inExchange = Boolean(
      current.exchangedFrom || (current.exchangedTo ?? []).length,
    );
  // The log row carries totals only; the invoice itself carries its returns,
  // so load the full document when the modal opens.
  const loaded = detail.data?.data;
  useEffect(() => {
    if (loaded) setCurrent((prev: Row) => ({ ...prev, ...loaded }));
  }, [loaded]);
  const openLinked = async (ref: Row) => {
    const res = await api(`/sales/${ref.id}`);
    setCurrent(res.data);
    setReturning(false);
  };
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
      title={returning ? "مرتجع مبيعات" : `فاتورة #${current.number ?? ""}`}
      open
      onClose={onClose}
    >
      {current.receiptSnapshot?.promotion?.returnRule === "FULL_BUNDLE" && (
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
                    `/sales/${current.id}/returns`,
                    {
                      shiftId: shift.data?.data?.id,
                      reason: f.get("reason"),
                      reasonType: f.get("reasonType"),
                      method: f.get("method"),
                      items: current.items
                        .map((i: Row) => ({
                          saleItemId: i.id,
                          quantity: Number(f.get(i.id)),
                          sellable: f.get(`s${i.id}`) === "on",
                        }))
                        .filter((i: Row) => i.quantity > 0),
                    },
                    crypto.randomUUID(),
                  );
                  setReturnedReceipt({ sale: current, returned: result.data });
                },
              );
            }}
          >
            {current.items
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
          <NetSummary sale={current} onOpen={(ref) => void openLinked(ref)} />
          <p className="invoice-cashier" data-testid="invoice-cashier">
            الكاشير: <strong>{current.user?.name ?? "—"}</strong>
            {current.receiptSnapshot?.cashierName &&
              current.receiptSnapshot.cashierName !== current.user?.name && (
                <span className="muted-text">
                  {" "}
                  • الإيصال المطبوع الأصلي باسم{" "}
                  {current.receiptSnapshot.cashierName}
                </span>
              )}
          </p>
          {(current.returns ?? []).length > 0 && (
            <section className="invoice-returns" data-testid="invoice-returns">
              <h3>المرتجعات على هذه الفاتورة</h3>
              {(current.returns as Row[]).map((r: Row) => (
                <div
                  className="invoice-return-row"
                  key={r.id}
                  data-testid="invoice-return-row"
                >
                  <div className="invoice-return-head">
                    <strong>{`RET-${r.number ?? ""}`}</strong>
                    <span className="muted-text">
                      {" "}
                      • {formatDate(r.createdAt)} • {r.user?.name ?? "—"}
                    </span>
                  </div>
                  <div>
                    {(r.items as Row[])
                      .map((it: Row) => {
                        const original = (current.items as Row[]).find(
                          (i: Row) => i.id === it.saleItemId,
                        );
                        return `${original?.name ?? "صنف"} × ${it.quantity}`;
                      })
                      .join("، ")}
                  </div>
                  <div className="invoice-return-foot">
                    <span>
                      المردود: <strong>{fm(r.total)}</strong>
                      {r.reason ? (
                        <span className="muted-text"> • {r.reason}</span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() =>
                        setReturnedReceipt({ sale: current, returned: r })
                      }
                    >
                      إعادة طباعة الإيصال
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}
          {changingCashier && (
            <form
              className="entry-form cashier-change"
              data-testid="cashier-change-form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  picked = cashiers.data?.data?.find(
                    (c: Row) => c.id === f.get("cashierId"),
                  );
                void action.run(
                  async () => {
                    await post(
                      `/sales/${current.id}/cashier`,
                      { cashierId: f.get("cashierId") },
                      crypto.randomUUID(),
                    );
                    const res = await api(`/sales/${current.id}`);
                    setCurrent(res.data);
                    return `تم تغيير الكاشير إلى ${picked?.name ?? ""}`;
                  },
                  () => setChangingCashier(false),
                );
              }}
            >
              <p className="note">
                الكاشير الحالي: {current.user?.name ?? "—"}. التقارير والعمولة
                بتتحسب على الكاشير الجديد بعد التغيير. الوردية والإيصال المطبوع
                الأصلي بيفضلوا زي ما هما.
              </p>
              <Field label="الكاشير الجديد">
                <select name="cashierId" required defaultValue="">
                  <option value="" disabled>
                    اختر الكاشير
                  </option>
                  {(cashiers.data?.data ?? [])
                    .filter((c: Row) => c.id !== current.userId)
                    .map((c: Row) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </Field>
              <Button disabled={action.busy}>تأكيد التغيير</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setChangingCashier(false)}
              >
                إلغاء
              </Button>
            </form>
          )}
          <ReceiptView
            sale={sale}
            autoPrint={printOnOpen}
            actions={
              <>
                {refund && current.status !== "FULLY_RETURNED" && (
                  <Button
                    className="no-print"
                    variant="outline"
                    onClick={() => setExchangeSale(current)}
                  >
                    <ArrowRightLeft size={18} />
                    استبدال منتجات
                  </Button>
                )}
                {canChangeCashier && !inExchange && (
                  <Button
                    className="no-print"
                    variant="outline"
                    onClick={() => setChangingCashier((v) => !v)}
                  >
                    <UserRoundCog size={18} />
                    تغيير الكاشير
                  </Button>
                )}
                {refund && current.status !== "FULLY_RETURNED" && (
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
