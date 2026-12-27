import "server-only";
import { cookies, headers } from "next/headers";
import type { Language } from "@mizan/shared";
import { messagesFor, type Messages } from "./messages";
import { LOCALE_COOKIE, directionOf, resolveLocale } from "./locale";

export async function getLocale(): Promise<{ lang: Language; dir: "rtl" | "ltr"; t: Messages }> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const lang = resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value, headerStore.get("accept-language"));
  return { lang, dir: directionOf(lang), t: messagesFor(lang) };
}
