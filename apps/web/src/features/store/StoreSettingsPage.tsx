import { useState } from "react";
import { api } from "../../api";
import { Button } from "../../components/ui/button";
import { useData } from "../../hooks/useData";
import { useAction } from "../../app/notifications";
import { Loading, ErrorState, Field, Header } from "../../components/application/Primitives";
import { type Row } from "../../app/types";
import "./store.css";

const secrets: [string, string][] = [
  ["paymobApiKey", "مفتاح Paymob API"],
  ["paymobIntegrationId", "رقم Integration ID"],
  ["paymobIframeId", "رقم Iframe ID"],
  ["paymobHmacSecret", "مفتاح HMAC"],
];

export function StoreSettingsPage() {
  const query = useData("/store/settings");
  if (!query.data) return query.error ? <><Header title="إعدادات المتجر" /><ErrorState error={query.error} retry={() => query.refetch()} /></> : <Loading />;
  return <SettingsForm s={query.data.data} />;
}

function SettingsForm({ s }: { s: Row }) {
  const action = useAction(),
    [f, setF] = useState({
      storeName: s.storeName ?? "", supportPhone: s.supportPhone ?? "", supportEmail: s.supportEmail ?? "",
      paymobWebhookUrl: s.paymobWebhookUrl ?? "", onlinePaymentEnabled: !!s.onlinePaymentEnabled, cashOnDeliveryEnabled: !!s.cashOnDeliveryEnabled,
    }),
    [keys, setKeys] = useState<Record<string, string>>({}),
    [clear, setClear] = useState<string[]>([]);
  const text = (k: keyof typeof f) => ({ value: String(f[k]), onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value })) });
  const save = () =>
    action.run(
      async () => {
        await api("/store/settings", { method: "PUT", body: JSON.stringify({ ...f, ...keys, ...(clear.length ? { clearSecrets: clear } : {}) }) });
        setKeys({});
        setClear([]);
      },
      undefined,
      true,
    );
  return (
    <>
      <Header title="إعدادات المتجر" subtitle="بيانات المتجر العامة وربط الدفع الإلكتروني Paymob" />
      <section className="panel store-pad">
        <h3 className="pe-title">بيانات عامة</h3>
        <div className="store-form">
          <Field label="اسم المتجر"><input {...text("storeName")} /></Field>
          <Field label="هاتف خدمة العملاء"><input dir="ltr" {...text("supportPhone")} /></Field>
          <Field label="بريد خدمة العملاء"><input dir="ltr" {...text("supportEmail")} /></Field>
          <label className="store-switch-row">
            <input type="checkbox" role="switch" className="switch" checked={f.onlinePaymentEnabled} onChange={(e) => setF((x) => ({ ...x, onlinePaymentEnabled: e.target.checked }))} />
            الدفع الإلكتروني مفعل
          </label>
          <label className="store-switch-row">
            <input type="checkbox" role="switch" className="switch" checked={f.cashOnDeliveryEnabled} onChange={(e) => setF((x) => ({ ...x, cashOnDeliveryEnabled: e.target.checked }))} />
            الدفع عند الاستلام مفعل
          </label>
        </div>
      </section>
      <section className="panel store-pad">
        <h3 className="pe-title">مفاتيح Paymob</h3>
        <p className="note">المفاتيح المحفوظة لا تظهر مرة أخرى. اكتب قيمة جديدة فقط عند الرغبة في تغييرها.</p>
        <div className="store-form">
          {secrets.map(([k, label]) => (
            <Field key={k} label={label} hint={s[`${k}Set`] && !clear.includes(k) ? "محفوظ" : "غير محدد"}>
              <input
                dir="ltr"
                type="password"
                autoComplete="off"
                placeholder={s[`${k}Set`] ? "••••••••" : ""}
                value={keys[k] ?? ""}
                onChange={(e) => setKeys((x) => ({ ...x, [k]: e.target.value }))}
              />
              {s[`${k}Set`] && (
                <label className="store-clear"><input type="checkbox" checked={clear.includes(k)} onChange={(e) => setClear((c) => (e.target.checked ? [...c, k] : c.filter((x) => x !== k)))} /> مسح القيمة المحفوظة</label>
              )}
            </Field>
          ))}
          <div className="wide"><Field label="رابط Webhook (للمعاملات)"><input dir="ltr" {...text("paymobWebhookUrl")} /></Field></div>
        </div>
        {action.error && <p className="error" role="alert">{action.error}</p>}
        <div className="form-actions"><Button disabled={action.busy} onClick={save}>حفظ الإعدادات</Button></div>
      </section>
    </>
  );
}
