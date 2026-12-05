"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, createOrder, getStore, money, type StoreInfo } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useLang } from "@/lib/lang-provider";

export default function CheckoutPage() {
  const router = useRouter();
  const { items, subtotal, clear, ready } = useCart();
  const { t } = useLang();
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [form, setForm] = useState({ customerName: "", customerPhone: "", governorate: "", address: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getStore().then(setStore).catch(() => setStore(null));
  }, []);

  const zone = useMemo(
    () => store?.shipping.find((row) => row.governorate === form.governorate) ?? null,
    [store, form.governorate],
  );
  const shipping = zone ? (zone.freeOver != null && subtotal >= zone.freeOver ? 0 : zone.fee) : 0;
  const total = subtotal + shipping;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!items.length) return setError(t("checkout.cartEmpty"));
    if (!form.governorate) return setError(t("checkout.pickError"));
    setBusy(true);
    try {
      const order = await createOrder({
        customerName: form.customerName,
        customerPhone: form.customerPhone,
        governorate: form.governorate,
        address: form.address,
        notes: form.notes,
        paymentMethod: "COD",
        items: items.map((item) => ({ variantId: item.variantId, quantity: item.quantity })),
      });
      sessionStorage.setItem("az-last-order", JSON.stringify({ ...order, phone: form.customerPhone }));
      clear();
      router.push(`/order/${order.number}`);
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : t("checkout.error"));
    } finally {
      setBusy(false);
    }
  }

  if (ready && items.length === 0)
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center">
        <p className="text-sm text-cream">{t("checkout.empty")}</p>
        <Link href="/" className="mt-4 inline-block text-xs text-gold">
          {t("cart.browse")}
        </Link>
      </div>
    );

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold text-cream">{t("checkout.title")}</h1>

        <section className="grid gap-3 rounded-2xl border border-line/80 bg-surface p-5 sm:grid-cols-2">
          <Field label={t("checkout.name")}>
            <input required value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} placeholder={t("checkout.namePlaceholder")} />
          </Field>
          <Field label={t("checkout.phone")}>
            <input required inputMode="tel" value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} placeholder="01xxxxxxxxx" dir="ltr" />
          </Field>
          <Field label={t("checkout.governorate")}>
            <select required value={form.governorate} onChange={(e) => setForm({ ...form, governorate: e.target.value })}>
              <option value="">{t("checkout.pickGovernorate")}</option>
              {(store?.shipping ?? []).map((row) => (
                <option key={row.governorate} value={row.governorate}>
                  {row.governorate} · {money(row.fee)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("checkout.address")}>
            <input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder={t("checkout.addressPlaceholder")} />
          </Field>
          <div className="sm:col-span-2">
            <Field label={t("checkout.notes")}>
              <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={t("checkout.notesPlaceholder")} />
            </Field>
          </div>
        </section>

        <section className="rounded-2xl border border-line/80 bg-surface p-5">
          <h2 className="text-sm font-bold text-cream">{t("checkout.payment")}</h2>
          <label className="mt-3 flex items-center gap-3 rounded-xl border border-gold/60 bg-gold/10 p-3 text-sm text-cream">
            <input type="radio" checked readOnly className="accent-[#c3a04b]" />
            {t("checkout.cod")}
          </label>
          <label className="mt-2 flex items-center gap-3 rounded-xl border border-line p-3 text-sm text-muted">
            <input type="radio" disabled className="accent-[#c3a04b]" />
            {t("checkout.card")}
          </label>
        </section>
      </div>

      <aside className="h-fit rounded-2xl border border-line/80 bg-surface p-5">
        <h2 className="text-sm font-bold text-cream">{t("cart.summary")}</h2>
        <div className="mt-4 flex flex-col gap-2">
          {items.map((item) => (
            <div key={item.variantId} className="flex items-start justify-between gap-3 text-xs">
              <span className="text-cream">
                {item.title} <span className="text-muted">×{item.quantity}</span>
              </span>
              <span className="text-muted">{money(item.price * item.quantity)}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-col gap-2 border-t border-line pt-3 text-xs">
          <Row label={t("checkout.items")} value={money(subtotal)} />
          <Row
            label={t("checkout.shipping")}
            value={zone ? (shipping === 0 ? t("checkout.freeShipping") : money(shipping)) : t("checkout.pickFirst")}
          />
          <div className="flex items-center justify-between pt-1 text-sm">
            <span className="text-cream">{t("checkout.total")}</span>
            <span className="font-bold text-gold">{money(total)}</span>
          </div>
        </div>
        {error && <p className="mt-3 rounded-xl border border-danger/40 bg-danger/10 p-2 text-[11px] text-danger">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="mt-5 w-full rounded-full bg-gold px-6 py-3 text-sm font-bold text-ink transition hover:bg-gold-soft disabled:opacity-60"
        >
          {busy ? t("checkout.confirming") : t("checkout.confirm")}
        </button>
        <p className="mt-3 text-[11px] text-muted">{t("checkout.note")}</p>
      </aside>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-[11px] text-muted">
      {label}
      <span className="[&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-line [&_input]:bg-ink [&_input]:px-3 [&_input]:py-2.5 [&_input]:text-sm [&_input]:text-cream [&_input]:outline-none [&_input:focus]:border-gold [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-line [&_select]:bg-ink [&_select]:px-3 [&_select]:py-2.5 [&_select]:text-sm [&_select]:text-cream [&_select:focus]:border-gold [&_textarea]:resize-none [&_textarea]:w-full [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-line [&_textarea]:bg-ink [&_textarea]:px-3 [&_textarea]:py-2.5 [&_textarea]:text-sm [&_textarea]:text-cream [&_textarea:focus]:border-gold">
        {children}
      </span>
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-muted">
      <span>{label}</span>
      <span className="text-cream">{value}</span>
    </div>
  );
}
