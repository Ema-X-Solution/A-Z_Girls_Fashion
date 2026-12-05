"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { money } from "@/lib/api";
import { useLang } from "@/lib/lang-provider";

type LastOrder = { number: string; total: number; subtotal: number; shipping: number; paymentMethod: string; phone: string };

export default function OrderPage() {
  const params = useParams<{ number: string }>();
  const [order, setOrder] = useState<LastOrder | null>(null);
  const { t } = useLang();

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem("az-last-order");
      if (stored) {
        const parsed = JSON.parse(stored) as LastOrder;
        if (String(parsed.number) === String(params.number)) setOrder(parsed);
      }
    } catch {
      /* ignore */
    }
  }, [params.number]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-5 py-10 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-full border border-gold/60 text-2xl text-gold">✓</div>
      <h1 className="text-2xl font-bold text-cream">{t("order.thanks")}</h1>
      <p className="text-sm text-muted">{t("order.note")}</p>
      <div className="w-full rounded-2xl border border-line/80 bg-surface p-5 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-muted">{t("order.number")}</span>
          <span className="font-bold text-gold">#{String(params.number)}</span>
        </div>
        {order && (
          <>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-muted">{t("order.total")}</span>
              <span className="text-cream">{money(order.total)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-muted">{t("order.payment")}</span>
              <span className="text-cream">{order.paymentMethod === "COD" ? t("order.cod") : t("order.online")}</span>
            </div>
          </>
        )}
      </div>
      <div className="flex w-full flex-col gap-2">
        <Link href={`/track?number=${String(params.number)}`} className="rounded-full bg-gold px-6 py-3 text-sm font-bold text-ink">
          {t("order.track")}
        </Link>
        <Link href="/" className="rounded-full border border-line px-6 py-3 text-sm text-cream">
          {t("order.continue")}
        </Link>
      </div>
    </div>
  );
}
