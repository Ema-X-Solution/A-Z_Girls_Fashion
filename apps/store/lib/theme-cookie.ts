import { cookies } from "next/headers";
import type { Theme } from "./theme";

// The toggle writes this cookie so the server renders the theme the user picked.
export async function getTheme(): Promise<Theme> {
  const value = (await cookies()).get("az_theme")?.value;
  return value === "light" ? "light" : "dark";
}
