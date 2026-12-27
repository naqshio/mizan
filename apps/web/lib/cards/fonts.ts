import "server-only";

export interface CardFont {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 700;
  style: "normal";
}

const cache = new Map<string, Promise<ArrayBuffer | null>>();

/**
 * Loads a Google Font subset containing only the glyphs in `text` (the pattern recommended for
 * Satori). Nothing is stored: subsets are small and cached in memory per serverless instance.
 */
async function loadGoogleFont(family: string, weight: 400 | 700, text: string): Promise<ArrayBuffer | null> {
  const key = `${family}:${weight}:${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const promise = (async () => {
    try {
      const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}&text=${encodeURIComponent(text)}`;
      const css = await (await fetch(cssUrl, { signal: AbortSignal.timeout(4000) })).text();
      const src = /src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1];
      if (!src) return null;
      const res = await fetch(src, { signal: AbortSignal.timeout(4000) });
      return res.ok ? await res.arrayBuffer() : null;
    } catch {
      return null;
    }
  })();
  cache.set(key, promise);
  if (cache.size > 200) cache.delete(cache.keys().next().value ?? key);
  return promise;
}

const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/u;

export async function cardFonts(text: string): Promise<CardFont[]> {
  const unique = [...new Set(text)].join("");
  const wanted: [string, string, 400 | 700][] = [
    ["Manrope", "Manrope", 400],
    ["Manrope", "Manrope", 700],
    ["Fraunces", "Fraunces", 700],
  ];
  if (ARABIC_SCRIPT.test(text)) wanted.push(["Noto Naskh Arabic", "Noto Naskh Arabic", 400], ["Noto Naskh Arabic", "Noto Naskh Arabic", 700]);
  const loaded = await Promise.all(wanted.map(async ([family, name, weight]) => ({ name, weight, data: await loadGoogleFont(family, weight, unique) })));
  return loaded.flatMap((f) => (f.data ? [{ name: f.name, data: f.data, weight: f.weight, style: "normal" as const }] : []));
}
