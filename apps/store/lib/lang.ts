import { cookies } from "next/headers";
import type { Lang } from "./i18n";

// The switcher writes this cookie, so the server renders the same language the client shows.
export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get("az_lang")?.value;
  return value === "en" ? "en" : "ar";
}
