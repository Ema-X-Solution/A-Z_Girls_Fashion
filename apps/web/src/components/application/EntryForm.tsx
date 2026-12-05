import { SmartSelect } from "./SmartSelect";
import { validationMessage } from "./arabicFormValidation";
import { useState } from "react";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { ar } from "../../i18n";
import { Button } from "../ui/button";
import { Field } from "./Primitives";
import { type Row } from "../../app/types";

export type FieldSpec = {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  pickerEndpoint?: string;
  options?: { value: string; label: string }[];
  default?: string;
  min?: number;
  max?: number;
  step?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  hint?: string;
  wide?: boolean;
};

export function EntryForm({
  fields,
  submit,
  busy,
  initial = {},
  error = "",
  inlineSubmit = false,
}: {
  fields: FieldSpec[];
  submit: (value: Row) => void;
  busy: boolean;
  initial?: Row;
  error?: string;
  inlineSubmit?: boolean;
}) {
  const [visiblePasswords, setVisiblePasswords] = useState<
    Record<string, boolean>
  >({});
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  return (
    <form
      className="entry-form"
      onInput={() => setFormError("")}
      onInvalid={(e) => {
        e.preventDefault();
        const input = e.target as HTMLInputElement;
        const label =
          fields.find((field) => field.key === input.name)?.label ?? "الحقل";
        setFormError(validationMessage(input, label));
        input.focus();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const data: Row = Object.fromEntries(form);
        for (const f of fields)
          if (f.type === "multicheck")
            data[f.key] = form.getAll(f.key).map(String);
        if (
          typeof data.password === "string" &&
          data.password.length > 0 &&
          data.password.length < 8
        ) {
          setFormError("كلمة المرور يجب أن تكون 8 أحرف على الأقل");
          return;
        }
        setFormError("");
        submit(data);
      }}
    >
      <div className="form-grid">
        {fields.map((f) =>
          f.type === "section" ? (
            <div key={f.key} className="form-section" role="presentation">
              {f.label}
            </div>
          ) : f.type === "multicheck" ? null : f.type === "switch" ? (
            <div key={f.key} className="field field-switch">
              <div className="switch-copy">
                <strong>{f.label}</strong>
                {f.hint && <small>{f.hint}</small>}
              </div>
              <input
                name={f.key}
                type="checkbox"
                role="switch"
                value="true"
                defaultChecked={String(initial[f.key] ?? f.default) === "true"}
              />
            </div>
          ) : (
            <Field key={f.key} label={f.label} hint={f.hint} wide={f.wide}>
              {f.pickerEndpoint ? (
                <SmartSelect
                  id={f.key}
                  name={f.key}
                  required={f.required !== false}
                  label={f.label}
                  value={picked[f.key] ?? initial[f.key] ?? ""}
                  endpoint={f.pickerEndpoint}
                  optionLabel={(v) =>
                    v.sku ? `${v.productNameAr ?? v.name} • ${v.sku}` : v.name
                  }
                  onChange={(v) =>
                    setPicked((old) => ({ ...old, [f.key]: v.id }))
                  }
                />
              ) : f.options ? (
                <select
                  name={f.key}
                  required={f.required !== false}
                  defaultValue={initial[f.key] ?? f.default ?? ""}
                >
                  <option value="">اختر...</option>
                  {f.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea
                  name={f.key}
                  minLength={f.minLength}
                  maxLength={f.maxLength}
                  required={f.required !== false}
                  defaultValue={initial[f.key] ?? f.default}
                />
              ) : f.type === "checkbox" ? (
                <input
                  name={f.key}
                  type="checkbox"
                  role="switch"
                  value="true"
                  defaultChecked={
                    String(initial[f.key] ?? f.default) === "true"
                  }
                />
              ) : f.type === "password" ? (
                <div className="password-field">
                  <input
                    name={f.key}
                    type={visiblePasswords[f.key] ? "text" : "password"}
                    required={f.required !== false}
                    defaultValue={initial[f.key] ?? f.default}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={
                      visiblePasswords[f.key]
                        ? "إخفاء كلمة المرور"
                        : "إظهار كلمة المرور"
                    }
                    onClick={() =>
                      setVisiblePasswords((old) => ({
                        ...old,
                        [f.key]: !old[f.key],
                      }))
                    }
                  >
                    {visiblePasswords[f.key] ? (
                      <EyeOff size={17} />
                    ) : (
                      <Eye size={17} />
                    )}
                  </button>
                </div>
              ) : (
                <input
                  name={f.key}
                  type={f.type ?? "text"}
                  dir={f.key === "phone" ? "ltr" : undefined}
                  style={f.key === "phone" ? { textAlign: "right" } : undefined}
                  min={f.min ?? (f.type === "number" ? "0" : undefined)}
                  max={f.max}
                  minLength={f.minLength}
                  maxLength={f.maxLength}
                  pattern={f.pattern}
                  title={f.hint}
                  step={f.step ?? (f.type === "number" ? "0.01" : undefined)}
                  required={f.required !== false}
                  defaultValue={initial[f.key] ?? f.default}
                  autoComplete={
                    f.type === "password" ? "new-password" : undefined
                  }
                />
              )}
            </Field>
          ),
        )}
        {fields
          .filter((f) => f.type === "multicheck")
          .map((f) => (
            <div key={f.key} className="field field-multicheck">
              <span className="multicheck-title">{f.label}</span>
              {f.hint && <small>{f.hint}</small>}
              <div className="multicheck-options">
                {(f.options ?? []).map((o) => (
                  <label key={o.value} className="multicheck-option">
                    <input
                      type="checkbox"
                      name={f.key}
                      value={o.value}
                      defaultChecked={(initial[f.key] ?? []).includes(o.value)}
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            </div>
          ))}
        {inlineSubmit && (
          <div className="field field-submit">
            <label aria-hidden="true">&nbsp;</label>
            <Button className="form-submit" disabled={busy}>
              {busy ? ar.loading : ar.save}
            </Button>
          </div>
        )}
      </div>
      {(formError || error) && (
        <p className="form-error" role="alert">
          <CircleAlert size={16} />
          {formError || error}
        </p>
      )}
      {!inlineSubmit && (
        <Button className="form-submit" disabled={busy}>
          {busy ? ar.loading : ar.save}
        </Button>
      )}
    </form>
  );
}

export const simple = (
  key: string,
  label: string,
  type = "text",
  required = true,
): FieldSpec => ({ key, label, type, required });
