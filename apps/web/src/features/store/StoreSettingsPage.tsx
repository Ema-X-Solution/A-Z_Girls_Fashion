import { api } from "../../api";
import { useData } from "../../hooks/useData";
import { useAction } from "../../app/notifications";
import { Loading, ErrorState, Header } from "../../components/application/Primitives";
import { EntryForm, simple } from "../../components/application/EntryForm";
import { type Row } from "../../app/types";
import { SocialLinksEditor } from "./SocialLinksEditor";
import "../settings/settings.css";

const secretKeys = ["paymobApiKey", "paymobIntegrationId", "paymobIframeId", "paymobHmacSecret"];

export function StoreSettingsPage() {
  const query = useData("/store/settings"),
    action = useAction();
  const s: Row | undefined = query.data?.data;
  return (
    <>
      <Header title="إعدادات المتجر الإلكتروني" subtitle="بيانات المتجر الإلكتروني وربط الدفع عبر Paymob" />
      <section className="panel settings-panel store-settings-panel">
        {query.isLoading ? (
          <Loading />
        ) : query.error || !s ? (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        ) : (
          <EntryForm
            key={query.dataUpdatedAt}
            initial={{
              ...s,
              onlinePaymentEnabled: String(!!s.onlinePaymentEnabled),
              cashOnDeliveryEnabled: String(!!s.cashOnDeliveryEnabled),
              storeLocationIds: (s.storeLocationIds as string[] | undefined) ?? [],
            }}
            fields={[
              { key: "general", label: "بيانات المتجر", type: "section" },
              { ...simple("storeName", "اسم المتجر"), maxLength: 100, wide: true },
              {
                key: "storeLocationIds",
                label: "مخازن المتجر",
                type: "multicheck",
                required: false,
                hint: "المتجر يعرض مجموع الكميات من المخازن المختارة بس، ومش من كل المخازن",
                options: ((s.locations as Row[] | undefined) ?? []).map((l) => ({
                  value: String(l.id),
                  label: l.branchName ? `${l.name} — ${l.branchName}` : String(l.name),
                })),
              },
              { ...simple("supportPhone", "هاتف خدمة العملاء", "text", false), maxLength: 30 },
              { ...simple("supportEmail", "بريد خدمة العملاء", "text", false), maxLength: 120 },
              { key: "payment", label: "طرق الدفع", type: "section" },
              {
                key: "onlinePaymentEnabled",
                label: "الدفع الإلكتروني",
                type: "switch",
                required: false,
                hint: "يسمح للعميل بالدفع بالبطاقة أو المحفظة عبر Paymob",
              },
              {
                key: "cashOnDeliveryEnabled",
                label: "الدفع عند الاستلام",
                type: "switch",
                required: false,
                hint: "يدفع العميل للمندوب عند التسليم",
              },
              { key: "paymob", label: "مفاتيح Paymob", type: "section" },
              ...([
                ["paymobApiKey", "مفتاح API"],
                ["paymobIntegrationId", "Integration ID"],
                ["paymobIframeId", "Iframe ID"],
                ["paymobHmacSecret", "مفتاح HMAC"],
              ] as [string, string][]).map(([key, label]) => ({
                key,
                label,
                type: "password",
                required: false,
                hint: s[`${key}Set`] ? "محفوظ. اتركه فارغًا للإبقاء عليه، أو اكتب قيمة جديدة لتغييره" : "غير محدد",
              })),
              {
                ...simple("paymobWebhookUrl", "رابط Webhook", "text", false),
                maxLength: 300,
                wide: true,
              },
              ...(secretKeys.some((k) => s[`${k}Set`])
                ? [
                    {
                      key: "clearSecrets",
                      label: "مسح المفاتيح المحفوظة",
                      type: "switch",
                      required: false,
                      hint: "عند التفعيل تُمسح مفاتيح Paymob الأربعة عند الحفظ، وتُدخل المفاتيح من جديد",
                    },
                  ]
                : []),
            ]}
            error={action.error}
            busy={action.busy}
            submit={(body) =>
              void action.run(
                () =>
                  api("/store/settings", {
                    method: "PUT",
                    body: JSON.stringify({
                      storeName: body.storeName,
                      supportPhone: body.supportPhone ?? "",
                      supportEmail: body.supportEmail ?? "",
                      paymobWebhookUrl: body.paymobWebhookUrl ?? "",
                      onlinePaymentEnabled: body.onlinePaymentEnabled === "true",
                      cashOnDeliveryEnabled: body.cashOnDeliveryEnabled === "true",
                      storeLocationIds: (body.storeLocationIds as string[]) ?? [],
                      ...Object.fromEntries(secretKeys.map((k) => [k, String(body[k] ?? "")])),
                      ...(body.clearSecrets === "true" ? { clearSecrets: secretKeys } : {}),
                    }),
                  }),
                undefined,
                true,
              )
            }
          />
        )}
      </section>
      {s && (
        <SocialLinksEditor
          key={`social-${query.dataUpdatedAt}`}
          initial={(s.socialLinks as { kind: string; label: string; url: string }[] | undefined) ?? []}
          onSaved={() => void query.refetch()}
        />
      )}
    </>
  );
}
