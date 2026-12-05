import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { patch, post, del } from "../../api";
import { formatMoney as fm } from "../../i18n";
import { Button } from "../../components/ui/button";
import { useData } from "../../hooks/useData";
import { useAction } from "../../app/notifications";
import { Loading, ErrorState, Header, Modal, Table } from "../../components/application/Primitives";
import { EntryForm, simple } from "../../components/application/EntryForm";
import { type Row } from "../../app/types";
import "../settings/settings.css";
import "./store.css";

const feeFields = [
  { ...simple("fee", "سعر الشحن", "number"), min: 0, step: "0.01" },
  {
    ...simple("freeOver", "شحن مجاني للطلبات فوق", "number", false),
    min: 0,
    step: "0.01",
    hint: "اتركه فارغًا لعدم تفعيل الشحن المجاني",
  },
];

export function StoreShipping() {
  const query = useData("/store/shipping-zones"),
    action = useAction(),
    [editing, setEditing] = useState<Row | null>(null),
    [formKey, setFormKey] = useState(0);
  const zones: Row[] = query.data?.data ?? [];
  const available: string[] = (query.data?.governorates ?? []).filter(
    (g: string) => !zones.some((z) => z.governorate === g),
  );
  return (
    <>
      <Header title="مناطق الشحن" subtitle="سعر الشحن لكل محافظة وحد الشحن المجاني" />
      <section className="panel settings-panel store-zone-panel">
        <h2>إضافة منطقة شحن</h2>
        <EntryForm
          key={formKey}
          inlineSubmit
          fields={[
            { key: "governorate", label: "المحافظة", options: available.map((g) => ({ value: g, label: g })) },
            ...feeFields,
          ]}
          error={action.error}
          busy={action.busy}
          submit={(body) =>
            void action.run(
              () => post("/store/shipping-zones", { governorate: body.governorate, fee: body.fee, freeOver: body.freeOver ?? "" }),
              () => setFormKey((k) => k + 1),
              true,
            )
          }
        />
      </section>
      <section className="panel store-zone-table">
        {query.isLoading ? (
          <Loading />
        ) : query.error ? (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        ) : (
          <div className="store-table store-table-zones">
            <Table
              rows={zones}
              columns={[
                { label: "المحافظة", render: (z) => <strong>{z.governorate}</strong> },
                { label: "سعر الشحن", render: (z) => fm(z.fee) },
                { label: "شحن مجاني فوق", render: (z) => (z.freeOver ? fm(z.freeOver) : <span className="store-muted">-</span>) },
                {
                  label: "",
                  render: (z) => (
                    <div className="inline-actions">
                      <Button variant="ghost" onClick={() => setEditing(z)}>
                        <Pencil size={15} />
                        تعديل
                      </Button>
                      <Button variant="ghost" disabled={action.busy} onClick={() => void action.run(() => del(`/store/shipping-zones/${z.id}`), undefined, true)}>
                        <Trash2 size={15} />
                        حذف
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        )}
      </section>
      <Modal title={editing ? `تعديل شحن ${editing.governorate}` : ""} open={!!editing} onClose={() => setEditing(null)}>
        {editing && (
          <div className="store-zone-edit">
          <EntryForm
            inlineSubmit
            initial={{ fee: String(editing.fee), freeOver: editing.freeOver ? String(editing.freeOver) : "" }}
            fields={feeFields}
            error={action.error}
            busy={action.busy}
            submit={(body) =>
              void action.run(
                () => patch(`/store/shipping-zones/${editing.id}`, { fee: body.fee, freeOver: body.freeOver ?? "" }),
                () => setEditing(null),
                true,
              )
            }
          />
          </div>
        )}
      </Modal>
    </>
  );
}
