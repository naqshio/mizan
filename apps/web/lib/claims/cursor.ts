/** Opaque keyset cursor over (published_at desc, id desc). */
export interface Cursor {
  publishedAt: string;
  id: string;
}

export function encodeCursor(c: Cursor): string {
  return Buffer.from(`${c.publishedAt}|${c.id}`, "utf8").toString("base64url");
}

export function decodeCursor(raw: string | undefined): Cursor | null {
  if (!raw) return null;
  try {
    const [publishedAt, id] = Buffer.from(raw, "base64url").toString("utf8").split("|");
    if (!publishedAt || !id || Number.isNaN(Date.parse(publishedAt))) return null;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    return { publishedAt, id };
  } catch {
    return null;
  }
}
