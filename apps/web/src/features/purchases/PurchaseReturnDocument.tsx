import { formatDigits, formatDate, formatMoney as fm } from "../../i18n";
import { type Row } from "../../app/types";

const optionsLabel = (options: Record<string, string>) =>
  formatDigits(Object.values(options ?? {}).join(" / ")) || "—";

// The return document mirrors the purchase invoice layout so the owner can
// print it and hand it to the supplier as the paper trail for the credit note.
export function PurchaseReturnDocument({ document }: { document: Row }) {
  const quantity = document.items.reduce(
    (sum: number, item: Row) => sum + item.quantity,
    0,
  );
  return (
    <div className="print-zone purchase-invoice">
      <div className="invoice-head">
        <div>
          <strong className="invoice-brand">A&Z Girls Fashion</strong>
          <p className="invoice-sub">مرتجع مشتريات</p>
        </div>
        <div className="invoice-doc-number">
          <span>رقم المستند</span>
          <strong>{formatDigits(document.number)}</strong>
        </div>
      </div>
      <div className="invoice-meta">
        <div>
          <span>المورد</span>
          <strong>{document.supplier.name}</strong>
        </div>
        <div>
          <span>الفاتورة الأصلية</span>
          <strong>فاتورة #{formatDigits(document.invoice.number)}</strong>
        </div>
        <div>
          <span>التاريخ</span>
          <strong>{formatDate(document.createdAt)}</strong>
        </div>
        <div>
          <span>التسوية</span>
          <strong>
            {document.refundMethod === "CASH" ? "استرداد نقدي" : "على رصيد المورد"}
          </strong>
        </div>
      </div>
      <table className="invoice-table">
        <thead>
          <tr>
            <th>الصنف</th>
            <th>المقاس / اللون</th>
            <th>الكمية المرتجعة</th>
            <th>تكلفة الوحدة</th>
            <th>القيمة</th>
          </tr>
        </thead>
        <tbody>
          {document.items.map((item: Row) => {
            const variant = item.receiptItem.purchaseItem.variant;
            return (
              <tr key={item.id}>
                <td>{variant.product.nameAr}</td>
                <td>{optionsLabel(variant.options)}</td>
                <td>{formatDigits(String(item.quantity))}</td>
                <td>
                  <span className="invoice-money" dir="ltr">
                    {fm(item.receiptItem.unitCost)}
                  </span>
                </td>
                <td>
                  <span className="invoice-money" dir="ltr">
                    {fm(item.amount)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>الإجمالي</td>
            <td></td>
            <td>{formatDigits(String(quantity))}</td>
            <td></td>
            <td>
              <span className="invoice-money" dir="ltr">
                {fm(document.total)}
              </span>
            </td>
          </tr>
        </tfoot>
      </table>
      <p className="invoice-reason">السبب: {document.reason}</p>
    </div>
  );
}
