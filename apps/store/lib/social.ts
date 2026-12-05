// The kinds of contact link the owner can add from the store settings, with the label
// shown for each one and the icon drawn on the contact page and in the footer.
export type SocialKind =
  | "facebook"
  | "whatsapp"
  | "instagram"
  | "tiktok"
  | "youtube"
  | "x"
  | "snapchat"
  | "linkedin"
  | "threads"
  | "pinterest"
  | "custom";

export type SocialLink = { kind: string; label: string; url: string };

export const socialKindLabels: Record<SocialKind, { ar: string; en: string }> = {
  facebook: { ar: "فيسبوك", en: "Facebook" },
  whatsapp: { ar: "واتساب", en: "WhatsApp" },
  instagram: { ar: "إنستجرام", en: "Instagram" },
  tiktok: { ar: "تيك توك", en: "TikTok" },
  youtube: { ar: "يوتيوب", en: "YouTube" },
  x: { ar: "إكس", en: "X" },
  snapchat: { ar: "سناب شات", en: "Snapchat" },
  linkedin: { ar: "لينكدإن", en: "LinkedIn" },
  threads: { ar: "ثريدز", en: "Threads" },
  pinterest: { ar: "بينترست", en: "Pinterest" },
  custom: { ar: "لينك", en: "Link" },
};

export const socialLabel = (link: SocialLink, lang: string) =>
  link.label.trim() || socialKindLabels[(link.kind as SocialKind) ?? "custom"]?.[lang === "ar" ? "ar" : "en"] || link.kind;
