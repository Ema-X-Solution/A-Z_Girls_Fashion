import { useState } from "react";
import { Trash2 } from "lucide-react";
import { patch, post, del } from "../../api";
import { formatMoney as fm } from "../../i18n";
import { Button } from "../../components/ui/button";
import { useData } from "../../hooks/useData";
import { useAction } from "../../app/notifications";
import { Loading, ErrorState, Field, Header, Table } from "../../components/application/Primitives";
import { type Row } from "../../app/types";
import "./store.css";

export function StoreShipping() {
  const query = useData("/store/shipping-zones"),
    action = useAction(),
    [gov, setGov] = useState(""),
    [fee, setFee] = useState(""),
    [freeOver, setFreeOver] = useState(""),
    [editing, setEditing] = useState<Row | null>(null);
  const zones: Row[] = query.data?.data ?? [];
  const free: string[] = (query.data?.governorates ?? []).filter((g: string) => !zones.some((z) => z.governorate === g));
  const reset = () => { setGov(""); setFee(""); setFreeOver(""); setEditing(null); };
  const save = () =>
    action.run(
      () =>
        editing
          ? patch(`/store/shipping-zones/${editing.id}`, { fee, freeOver })
          : post("/store/shipping-zones", { governorate: gov, fee, freeOver }),
      reset,
      true,
    );
  return (
    <>
      <Header title="مناطق الشحن" subtitle="سعر الشحن لكل محافظة، وحد الشحن المجاني" />
      <section className="panel store-pad">
        <div className="store-form">
          <Field label="المحافظة">
            {editing ? (
              <input value={editing.governorate} disabled />
            ) : (
              <select value={gov} onChange={(e) => setGov(e.target.value)}>
                <option value="">اختر المحافظة</option>
                {free.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            )}
          </Field>
          <Field label="سعر الشحن">
            <input type="number" min="0" step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} />
          </Field>
          <Field label="شحن مجاني عند طلبات أكبر من" hint="اتركه فارغًا لعدم تفعيل الشحن المجاني">
            <input type="number" min="0" step="0.01" value={freeOver} onChange={(e) => setFreeOver(e.target.value)} />
          </Field>
          <div className="form-actions">
            <Button disabled={action.busy || (!editing && !gov) || fee === ""} onClick={save}>{editing ? "حفظ التعديل" : "إضافة المنطقة"}</Button>
            {editing && <Button variant="ghost" onClick={reset}>إلغاء</Button>}
          </div>
        </div>
        {action.error && <p className="error" role="alert">{action.error}</p>}
      </section>
      <section className="panel">
        {query.isLoading ? <Loading /> : query.error ? <ErrorState error={query.error} retry={() => query.refetch()} /> : (
          <Table
            rows={zones}
            columns={[
              { label: "المحافظة", render: (z) => z.governorate },
              { label: "سعر الشحن", render: (z) => fm(z.fee) },
              { label: "شحن مجاني فوق", render: (z) => (z.freeOver ? fm(z.freeOver) : "-") },
              {
                label: "",
                render: (z) => (
                  <div className="inline-actions">
                    <Button variant="ghost" onClick={() => { setEditing(z); setFee(String(z.fee)); setFreeOver(z.freeOver ? String(z.freeOver) : ""); }}>تعديل</Button>
                    <Button variant="ghost" aria-label="حذف" disabled={action.busy} onClick={() => action.run(() => del(`/store/shipping-zones/${z.id}`), undefined, true)}><Trash2 size={15} /></Button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </section>
    </>
  );
}
