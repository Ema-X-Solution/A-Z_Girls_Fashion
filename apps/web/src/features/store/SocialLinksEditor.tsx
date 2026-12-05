import { useState } from "react";
import { Save } from "lucide-react";
import { api } from "../../api";
import { Button } from "../../components/ui/button";
import { readableError, useAction } from "../../app/notifications";
import "../settings/settings.css";
import "./store.css";
import "./store-pages.css";

type Link = { kind: string; label: string; url: string };

// One fixed row per kind: the owner pastes a link where it applies. An empty row is not
// saved, so its icon never shows on the storefront.
const fields: { kind: string; label: string; placeholder: string }[] = [
  { kind: "facebook", label: "فيسبوك", placeholder: "https://facebook.com/..." },
  { kind: "instagram", label: "إنستجرام", placeholder: "https://instagram.com/..." },
  { kind: "whatsapp", label: "واتساب", placeholder: "https://wa.me/20..." },
  { kind: "tiktok", label: "تيك توك", placeholder: "https://tiktok.com/@..." },
  { kind: "youtube", label: "يوتيوب", placeholder: "https://youtube.com/@..." },
  { kind: "x", label: "إكس", placeholder: "https://x.com/..." },
  { kind: "snapchat", label: "سناب شات", placeholder: "https://snapchat.com/add/..." },
  { kind: "linkedin", label: "لينكدإن", placeholder: "https://linkedin.com/company/..." },
  { kind: "threads", label: "ثريدز", placeholder: "https://threads.net/@..." },
  { kind: "pinterest", label: "بينترست", placeholder: "https://pinterest.com/..." },
];

const initialUrls = (initial: Link[]) =>
  Object.fromEntries(fields.map((field) => [field.kind, initial.find((link) => link.kind === field.kind)?.url ?? ""]));

export function SocialLinksEditor({ initial, onSaved }: { initial: Link[]; onSaved: () => void }) {
  const action = useAction();
  const [urls, setUrls] = useState<Record<string, string>>(initialUrls(initial));

  return (
    <section className="panel store-pages-editor store-social-panel">
      <div className="store-pages-head">
        <div>
          <h2>لينكات التواصل</h2>
          <small>حط اللينك جنب النوع اللي عايزه. اللي هيسيبه فاضي مش هيظهر في المتجر.</small>
        </div>
        <Button
          disabled={action.busy}
          onClick={() =>
            void action.run(
              () =>
                api("/store/settings", {
                  method: "PUT",
                  body: JSON.stringify({
                    socialLinks: fields
                      .map((field) => ({ kind: field.kind, label: "", url: (urls[field.kind] ?? "").trim() }))
                      .filter((link) => link.url),
                  }),
                }),
              () => onSaved(),
              true,
            )
          }
        >
          <Save size={16} />
          {action.busy ? "جاري الحفظ…" : "حفظ اللينكات"}
        </Button>
      </div>

      <div className="store-social-fields">
        {fields.map((field) => (
          <label key={field.kind}>
            <span>{field.label}</span>
            <input
              dir="ltr"
              value={urls[field.kind] ?? ""}
              placeholder={field.placeholder}
              onChange={(event) => setUrls((rows) => ({ ...rows, [field.kind]: event.target.value }))}
            />
          </label>
        ))}
      </div>

      {action.error && <small className="store-pages-error">{readableError(action.error)}</small>}
    </section>
  );
}
