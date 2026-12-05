"use client";

import { useEffect, useState } from "react";
import { ApiError, money, trackOrder, type TrackedOrder } from "@/lib/api";
import { useLang } from "@/lib/lang-provider";

const steps: TrackedOrder["status"][] = ["NEW", "PREPARING", "SHIPPED", "DELIVERED"];

export default function TrackPage() {
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { t } = useLang();

  useEffect(() => {
    const preset = new URLSearchParams(window.location.search).get("number");
    if (preset) setNumber(preset);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setOrder(null);
    setBusy(true);
    try {
      setOrder(await trackOrder(number.trim(), phone.trim()));
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : t("track.error"));
    } finally {
      setBusy(false);
    }
  }

  const current = order ? steps.indexOf(order.status) : -1;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <h1 className="text-2xl font-bold text-cream">{t("track.title")}</h1>
      <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-line/80 bg-surface p-5">
        <label className="flex flex-col gap-1 text-[11px] text-muted">
          {t("track.number")}
          <input
            required
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder={t("track.numberPlaceholder")}
            className="rounded-xl border border-line bg-ink px-3 py-2.5 text-sm text-cream outline-none focus:border-gold"
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] text-muted">
          {t("track.phone")}
          <input
            required
            dir="ltr"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="01xxxxxxxxx"
            className="rounded-xl border border-line bg-ink px-3 py-2.5 text-sm text-cream outline-none focus:border-gold"
          />
        </label>
        {error && <p className="rounded-xl border border-danger/40 bg-danger/10 p-2 text-[11px] text-danger">{error}</p>}
        <button type="submit" disabled={busy} className="rounded-full bg-gold px-6 py-3 text-sm font-bold text-ink disabled:opacity-60">
          {busy ? t("track.loading") : t("track.submit")}
        </button>
      </form>

      {order && (
        <div className="rounded-2xl border border-line/80 bg-surface p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-cream">طلب #{order.number}</p>
            <span className="rounded-full border border-gold/50 px-3 py-1 text-[11px] text-gold">{t(("status." + order.status) as "status.NEW")}</span>
          </div>
          {order.status === "CANCELLED" ? (
            <p className="mt-4 text-xs text-danger">{t("track.cancelled")}</p>
          ) : (
            <ol className="mt-4 flex flex-col gap-3">
              {steps.map((step, index) => (
                <li key={step} className="flex items-center gap-3 text-xs">
                  <span
                    className={`grid h-6 w-6 place-items-center rounded-full border text-[10px] ${
                      index <= current ? "border-gold bg-gold text-ink" : "border-line text-muted"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <span className={index <= current ? "text-cream" : "text-muted"}>{t(("status." + step) as "status.NEW")}</span>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-5 flex flex-col gap-1 border-t border-line pt-3 text-xs">
            {order.items.map((item, index) => (
              <div key={index} className="flex items-center justify-between">
                <span className="text-cream">
                  {item.name} <span className="text-muted">{[item.size, item.color].filter(Boolean).join(" · ")} ×{item.quantity}</span>
                </span>
                <span className="text-muted">{money(item.total)}</span>
              </div>
            ))}
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-cream">الإجمالي</span>
              <span className="font-bold text-gold">{money(order.total)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
