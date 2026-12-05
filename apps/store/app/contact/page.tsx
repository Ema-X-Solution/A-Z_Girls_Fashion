import type { Metadata } from "next";
import Link from "next/link";
import { getStore } from "@/lib/api";
import { getLang } from "@/lib/lang";
import { contactCopy } from "@/lib/legal";
import { socialLabel, type SocialLink } from "@/lib/social";
import { SocialIcon } from "@/components/SocialIcon";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return { title: `${contactCopy[lang].title} — A&Z Girls Fashion` };
}

// Egypt numbers are stored locally (01xxxxxxxxx); wa.me wants the country code.
function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("20")) return digits;
  if (digits.startsWith("0")) return `20${digits.slice(1)}`;
  return digits;
}

function Row({
  label,
  value,
  href,
  icon,
  primary,
  external,
}: {
  label: string;
  value: string;
  href: string;
  icon: React.ReactNode;
  primary?: boolean;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
      className={`group flex items-center gap-4 rounded-2xl border px-5 py-4 transition ${
        primary
          ? "border-gold bg-gold text-ink hover:bg-gold-soft"
          : "border-line/80 bg-surface text-cream hover:border-gold"
      }`}
    >
      <span
        className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${
          primary ? "bg-ink/15 text-ink" : "border border-gold/40 bg-gold/10 text-gold"
        }`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-6 w-6">
          {icon}
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[11px] ${primary ? "text-ink/70" : "text-muted"}`}>{label}</span>
        <span className="block truncate text-base font-bold text-start">
          <span dir="ltr">{value}</span>
        </span>
      </span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`contact-chevron h-5 w-5 shrink-0 transition ${primary ? "text-ink" : "text-muted"}`}>
        <path d="M14 6l-6 6 6 6" />
      </svg>
    </a>
  );
}

export default async function ContactPage() {
  const lang = await getLang();
  const copy = contactCopy[lang];
  let phone = "";
  let email = "";
  let social: SocialLink[] = [];
  try {
    const store = await getStore();
    phone = store.supportPhone ?? "";
    email = store.supportEmail ?? "";
    social = (store.socialLinks ?? []).filter((link) => link.url.trim());
  } catch {
    /* store info unavailable: the page still explains reply times */
  }
  const wa = waNumber(phone);
  return (
    <article className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <header className="text-center">
        <h1 className="text-3xl font-bold text-cream sm:text-4xl">{copy.title}</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">{copy.intro}</p>
        <div className="gold-rule mx-auto mt-6 w-24" />
      </header>

      {phone || email ? (
        <div className="flex flex-col gap-3">
          {wa && (
            <Row
              primary
              label={copy.whatsapp}
              value={phone}
              href={`https://wa.me/${wa}`}
              external
              icon={<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.9-.9L3 20.5l1.6-4.9A8.4 8.4 0 0 1 3.6 11.5 8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4Z" />}
            />
          )}
          {phone && (
            <Row
              label={copy.call}
              value={phone}
              href={`tel:${phone}`}
              icon={<path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7 2 2 0 0 1 6.5 3.5Z" />}
            />
          )}
          {email && (
            <Row
              label={copy.email}
              value={email}
              href={`mailto:${email}`}
              icon={
                <>
                  <rect x="3" y="5" width="18" height="14" rx="2.5" />
                  <path d="m3.5 7 8.5 6 8.5-6" />
                </>
              }
            />
          )}
        </div>
      ) : (
        <p className="rounded-2xl border border-line/80 bg-surface p-5 text-center text-xs leading-relaxed text-muted">{copy.missing}</p>
      )}

      {social.length > 0 && (
        <div className="flex flex-col items-center gap-3">
          <span className="text-[11px] text-muted">{lang === "ar" ? "تابعنا" : "Follow us"}</span>
          <div className="flex items-center gap-3">
            {social.map((link) => (
              <a
                key={`${link.kind}-${link.url}`}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                aria-label={socialLabel(link, lang)}
                title={socialLabel(link, lang)}
                className="grid h-11 w-11 place-items-center rounded-full border border-line/80 bg-surface text-cream transition hover:border-gold hover:text-gold"
              >
                <SocialIcon kind={link.kind} />
              </a>
            ))}
          </div>
        </div>
      )}

      <p className="text-center text-xs leading-relaxed text-muted">{copy.hours}</p>

      <div className="flex items-center justify-center gap-5 text-xs">
        <Link href="/faq" className="text-muted transition hover:text-gold">
          {copy.faqLink}
        </Link>
        <span className="text-line">·</span>
        <Link href="/track" className="text-muted transition hover:text-gold">
          {copy.trackLink}
        </Link>
      </div>
    </article>
  );
}
