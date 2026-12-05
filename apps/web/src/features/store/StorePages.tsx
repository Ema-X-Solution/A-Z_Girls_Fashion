import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from "lucide-react";
import { del, patch, post, put } from "../../api";
import { Button } from "../../components/ui/button";
import { useData } from "../../hooks/useData";
import { notify, useAction, readableError } from "../../app/notifications";
import { ErrorState, Header, Loading } from "../../components/application/Primitives";
import "../settings/settings.css";
import "./store.css";
import "./store-pages.css";

type Section = {
  key: string;
  id?: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
};

type Page = {
  slug: string;
  kind: string;
  titleAr: string;
  titleEn: string;
  introAr: string;
  introEn: string;
  published: boolean;
  sections: { id: string; titleAr: string; titleEn: string; bodyAr: string; bodyEn: string }[];
};

type Draft = {
  titleAr: string;
  titleEn: string;
  introAr: string;
  introEn: string;
  sections: Section[];
};

const blank = (): Section => ({ key: `new-${Math.random().toString(36).slice(2)}`, titleAr: "", titleEn: "", bodyAr: "", bodyEn: "" });

const draftOf = (page: Page): Draft => ({
  titleAr: page.titleAr,
  titleEn: page.titleEn,
  introAr: page.introAr,
  introEn: page.introEn,
  sections: page.sections.map((section) => ({
    key: section.id,
    id: section.id,
    titleAr: section.titleAr,
    titleEn: section.titleEn,
    bodyAr: section.bodyAr,
    bodyEn: section.bodyEn,
  })),
});

export function StorePages() {
  const query = useData("/store/pages"),
    action = useAction(),
    [slug, setSlug] = useState(""),
    [draft, setDraft] = useState<Draft | null>(null),
    [removed, setRemoved] = useState<string[]>([]);
  const pages: Page[] = query.data?.data ?? [];
  const page = pages.find((row) => row.slug === slug) ?? pages[0];

  useEffect(() => {
    if (!page) return;
    setSlug(page.slug);
    setDraft(draftOf(page));
    setRemoved([]);
  }, [page?.slug, query.dataUpdatedAt]);

  const set = (patchValue: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...patchValue } : current));
  const setSection = (index: number, patchValue: Partial<Section>) =>
    setDraft((current) =>
      current ? { ...current, sections: current.sections.map((section, i) => (i === index ? { ...section, ...patchValue } : section)) } : current,
    );
  const move = (index: number, by: number) =>
    setDraft((current) => {
      if (!current) return current;
      const target = index + by;
      if (target < 0 || target >= current.sections.length) return current;
      const sections = [...current.sections];
      const moved = sections[index];
      const swapped = sections[target];
      if (!moved || !swapped) return current;
      sections[index] = swapped;
      sections[target] = moved;
      return { ...current, sections };
    });
  const remove = (index: number) =>
    setDraft((current) => {
      if (!current) return current;
      const section = current.sections[index];
      if (section?.id) setRemoved((ids) => [...ids, section.id!]);
      return { ...current, sections: current.sections.filter((_, i) => i !== index) };
    });

  const save = () => {
    if (!page || !draft) return;
    void action.run(async () => {
      await patch(`/store/pages/${page.slug}`, {
        titleAr: draft.titleAr,
        titleEn: draft.titleEn,
        introAr: draft.introAr,
        introEn: draft.introEn,
        published: page.published,
      });
      const order: string[] = [];
      for (const section of draft.sections) {
        const body = { titleAr: section.titleAr, titleEn: section.titleEn, bodyAr: section.bodyAr, bodyEn: section.bodyEn };
        if (section.id) {
          await patch(`/store/pages/${page.slug}/sections/${section.id}`, body);
          order.push(section.id);
        } else {
          const created = await post(`/store/pages/${page.slug}/sections`, body);
          order.push(created.data.id);
        }
      }
      for (const id of removed) await del(`/store/pages/${page.slug}/sections/${id}`);
      if (order.length) await put(`/store/pages/${page.slug}/sections/order`, { ids: order });
      setRemoved([]);
      await query.refetch();
      notify("تم حفظ الصفحة");
    }, undefined, true);
  };

  if (query.isLoading) return <Loading />;
  if (query.error) return <ErrorState error={query.error} retry={() => void query.refetch()} />;
  if (!page || !draft) return null;
  const faq = page.kind === "faq";

  return (
    <>
      <Header title="صفحات المتجر" subtitle="نصوص صفحات المتجر بالعربي والإنجليزي، من غير أي كود" />
      <div className="store-pages">
        <aside className="panel store-pages-tabs">
          <h2>الصفحات</h2>
          {pages.map((row) => (
            <button
              key={row.slug}
              type="button"
              className={row.slug === page.slug ? "store-page-tab active" : "store-page-tab"}
              onClick={() => {
                setSlug(row.slug);
                setDraft(draftOf(row));
                setRemoved([]);
              }}
            >
              {row.titleAr || row.slug}
              <small>{row.kind === "faq" ? "سؤال وجواب" : `${row.sections.length} أقسام`}</small>
            </button>
          ))}
        </aside>

        <section className="panel store-pages-editor">
          <div className="store-pages-head">
            <div>
              <h2>{page.titleAr || page.slug}</h2>
              <small>
                {faq
                  ? "كل سؤال قسم لوحده: السؤال في العنوان، والإجابة في النص"
                  : "كل قسم = عنوان + نص، وتقدر ترتبهم زي ما تحب"}
              </small>
            </div>
            <Button disabled={action.busy} onClick={save}>
              <Save size={16} />
              {action.busy ? "جاري الحفظ…" : "حفظ الصفحة"}
            </Button>
          </div>

          <div className="store-page-fields">
            <label>
              <span>عنوان الصفحة (عربي)</span>
              <input value={draft.titleAr} onChange={(event) => set({ titleAr: event.target.value })} />
            </label>
            <label dir="ltr">
              <span>Page title (English)</span>
              <input value={draft.titleEn} onChange={(event) => set({ titleEn: event.target.value })} />
            </label>
            <label>
              <span>المقدمة (عربي)</span>
              <textarea value={draft.introAr} onChange={(event) => set({ introAr: event.target.value })} />
            </label>
            <label dir="ltr">
              <span>Intro (English)</span>
              <textarea value={draft.introEn} onChange={(event) => set({ introEn: event.target.value })} />
            </label>
          </div>

          <div className="store-page-sections">
            {draft.sections.map((section, index) => (
              <article key={section.key} className="store-page-section">
                <header>
                  <strong>{faq ? `سؤال ${index + 1}` : `قسم ${index + 1}`}</strong>
                  <div className="inline-actions">
                    <Button variant="ghost" disabled={index === 0} onClick={() => move(index, -1)} aria-label="لأعلى">
                      <ArrowUp size={15} />
                    </Button>
                    <Button variant="ghost" disabled={index === draft.sections.length - 1} onClick={() => move(index, 1)} aria-label="لأسفل">
                      <ArrowDown size={15} />
                    </Button>
                    <Button variant="ghost" onClick={() => remove(index)} aria-label="حذف">
                      <Trash2 size={15} />
                    </Button>
                  </div>
                </header>
                <div className="store-page-fields">
                  <label>
                    <span>{faq ? "السؤال (عربي)" : "العنوان (عربي)"}</span>
                    <input value={section.titleAr} onChange={(event) => setSection(index, { titleAr: event.target.value })} />
                  </label>
                  <label dir="ltr">
                    <span>{faq ? "Question (English)" : "Heading (English)"}</span>
                    <input value={section.titleEn} onChange={(event) => setSection(index, { titleEn: event.target.value })} />
                  </label>
                  <label>
                    <span>{faq ? "الإجابة (عربي)" : "النص (عربي)"}</span>
                    <textarea value={section.bodyAr} onChange={(event) => setSection(index, { bodyAr: event.target.value })} />
                  </label>
                  <label dir="ltr">
                    <span>{faq ? "Answer (English)" : "Body (English)"}</span>
                    <textarea value={section.bodyEn} onChange={(event) => setSection(index, { bodyEn: event.target.value })} />
                  </label>
                </div>
              </article>
            ))}
          </div>

          <div className="store-pages-foot">
            <Button variant="ghost" onClick={() => setDraft((current) => (current ? { ...current, sections: [...current.sections, blank()] } : current))}>
              <Plus size={16} />
              {faq ? "إضافة سؤال" : "إضافة قسم"}
            </Button>
            {action.error && <small className="store-pages-error">{readableError(action.error)}</small>}
          </div>
        </section>
      </div>
    </>
  );
}
