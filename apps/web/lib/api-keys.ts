const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

function randomString(length: number): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  // 256 % 36 bias is negligible for identifiers; the secret part has 190 bits of entropy.
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export interface GeneratedKey {
  prefix: string;
  key: string;
}

/** Format: `mzn_<8 id chars>.<36 secret chars>`. Only the SHA-256 of the full key is stored. */
export function generateApiKey(): GeneratedKey {
  const prefix = `mzn_${randomString(8)}`;
  return { prefix, key: `${prefix}.${randomString(36)}` };
}

export function parseApiKey(raw: string | null): { prefix: string; key: string } | null {
  if (!raw) return null;
  const key = raw.trim();
  const match = /^(mzn_[a-z0-9]{8})\.[a-z0-9]{36}$/.exec(key);
  return match?.[1] ? { prefix: match[1], key } : null;
}
