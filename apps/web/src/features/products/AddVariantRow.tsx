import { useState, type ChangeEvent, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { api, post } from "../../api";
import { Button } from "../../components/ui/button";
import { Field } from "../../components/application/Primitives";
import { ar } from "../../i18n";
import { useAction } from "../../app/notifications";
import type { Row } from "../../app/types";
import {
  emptyVariantDraft,
  variantDraftError,
  variantDraftPayload,
  type VariantDraft,
} from "./variantDraft";

// Adds one size/color to a product that already exists, from the product screen.
export function AddVariantRow({
  productId,
  variants,
  onAdded,
}: {
  productId: string;
  variants: Row[];
  onAdded: (product: Row) => void;
}) {
  const action = useAction(),
    [open, setOpen] = useState(false),
    [draft, setDraft] = useState<VariantDraft>(emptyVariantDraft),
    [error, setError] = useState("");
  const change =
    (key: keyof VariantDraft) => (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setDraft((current) => ({ ...current, [key]: value }));
      setError("");
    };
  const close = () => {
    setOpen(false);
    setDraft(emptyVariantDraft);
    setError("");
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (action.busy) return;
    const problem = variantDraftError(draft, variants);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    void action.run(
      async () => {
        await post(`/products/${productId}/variants`, variantDraftPayload(draft));
        const fresh = await api(`/products/${productId}`);
        onAdded(fresh.data);
      },
      close,
      true,
    );
  };
  if (!open)
    return (
      <div className="variant-add-toggle">
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          <Plus size={16} aria-hidden="true" />
          لون/مقاس
        </Button>
      </div>
    );
  return (
    <form className="variant-add" onSubmit={submit} noValidate>
      <div className="variant-add-fields">
        <Field label={ar.size}>
          <input
            value={draft.size}
            onChange={change("size")}
            placeholder="S / M / XL"
            maxLength={100}
          />
        </Field>
        <Field label={ar.color}>
          <input
            value={draft.color}
            onChange={change("color")}
            placeholder="أحمر / أسود"
            maxLength={100}
          />
        </Field>
        <Field label="الحد الأدنى">
          <input
            type="number"
            min="0"
            step="1"
            value={draft.minStock}
            onChange={change("minStock")}
            placeholder="2"
          />
        </Field>
        <Field label={ar.price} hint="اختياري. لو سيبه فاضي بيتسجل 0، وبيتحدد من فاتورة المشتريات.">
          <input
            type="number"
            min="0"
            step="0.01"
            value={draft.price}
            onChange={change("price")}
            placeholder="0.00"
          />
        </Field>
      </div>
      <p className="variant-add-note">
        الكود والباركود بيتولّدوا تلقائيًا، والمخزون يبدأ صفر لحد استلام فاتورة
        شراء، والسعر بيتحدد من فاتورة المشتريات.
      </p>
      {(error || action.error) && (
        <p className="form-error" role="alert">
          {error || action.error}
        </p>
      )}
      <div className="variant-add-actions">
        <Button disabled={action.busy}>إضافة</Button>
        <Button type="button" variant="ghost" onClick={close}>
          إلغاء
        </Button>
      </div>
    </form>
  );
}
