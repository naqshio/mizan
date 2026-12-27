import { hmacSha256Hex } from "@mizan/shared";

/** 16-hex verification hash printed on evidence cards (R2.17). */
export async function cardHash(secret: string, slug: string, contentHash: string, publishedAt: string): Promise<string> {
  return (await hmacSha256Hex(secret, `${slug}|${contentHash}|${publishedAt}`)).slice(0, 16);
}

export function isCardHash(value: string): boolean {
  return /^[0-9a-f]{16}$/.test(value);
}
