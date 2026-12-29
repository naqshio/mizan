"use client";

import { useRouter } from "next/navigation";
import { useId } from "react";
import { LANGUAGES, type Language } from "@mizan/shared/constants";
import { LANGUAGE_NAMES, LOCALE_COOKIE } from "@/lib/i18n/locale";

export function LanguageSwitcher({ current, label }: { current: Language; label: string }) {
  const router = useRouter();
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={current}
        onChange={(e) => {
          document.cookie = `${LOCALE_COOKIE}=${e.target.value}; path=/; max-age=31536000; samesite=lax`;
          const url = new URL(window.location.href);
          if (url.searchParams.has("lang")) {
            // On a language-pinned URL, move to the chosen language's URL.
            url.searchParams.set("lang", e.target.value);
            router.replace(`${url.pathname}${url.search}${url.hash}`);
          } else {
            router.refresh();
          }
        }}
        className="min-h-11 rounded-full border border-line bg-ink px-3 text-sm text-ivory"
      >
        {LANGUAGES.map((l) => (
          <option key={l} value={l} lang={l}>
            {LANGUAGE_NAMES[l]}
          </option>
        ))}
      </select>
    </div>
  );
}
