"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { dir, t, type Key, type Lang } from "./i18n";

type Ctx = { lang: Lang; setLang: (lang: Lang) => void; t: (key: Key, vars?: Record<string, string | number>) => string };
const LangContext = createContext<Ctx | null>(null);

export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, setState] = useState<Lang>(initial);
  const router = useRouter();
  const setLang = useCallback(
    (next: Lang) => {
      setState(next);
      document.cookie = `az_lang=${next}; path=/; max-age=31536000; samesite=lax`;
      localStorage.setItem("az-lang", next);
      document.documentElement.lang = next;
      document.documentElement.dir = dir(next);
      router.refresh();
    },
    [router],
  );
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (key, vars) => t(lang, key, vars) }), [lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  const context = useContext(LangContext);
  if (!context) throw new Error("useLang outside LangProvider");
  return context;
}
