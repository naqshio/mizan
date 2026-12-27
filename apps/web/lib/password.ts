const LOWER = "abcdefghijkmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "-_.!@#";
const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

function pick(alphabet: string, random: number): string {
  return alphabet[random % alphabet.length] ?? "x";
}

/**
 * Cryptographically random temporary password that satisfies the provisioning policy
 * (>= 14 chars, lower, upper, digit). Ambiguous glyphs (l, I, O, 0, 1) are excluded.
 */
export function generateTemporaryPassword(length = 20): string {
  const size = Math.max(14, length);
  const random = new Uint32Array(size + 4);
  globalThis.crypto.getRandomValues(random);
  const chars = [
    pick(LOWER, random[0] ?? 0),
    pick(UPPER, random[1] ?? 0),
    pick(DIGITS, random[2] ?? 0),
    pick(SYMBOLS, random[3] ?? 0),
  ];
  for (let i = 4; i < size; i += 1) chars.push(pick(ALL, random[i] ?? 0));
  // Fisher-Yates shuffle with the remaining random words.
  const shuffle = new Uint32Array(size);
  globalThis.crypto.getRandomValues(shuffle);
  for (let i = size - 1; i > 0; i -= 1) {
    const j = (shuffle[i] ?? 0) % (i + 1);
    const a = chars[i] ?? "";
    chars[i] = chars[j] ?? "";
    chars[j] = a;
  }
  return chars.join("");
}

/** URL-safe slug from a person's name with a random suffix to keep it unique. */
export function scholarSlug(fullName: string): string {
  const base = fullName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = new Uint32Array(1);
  globalThis.crypto.getRandomValues(suffix);
  const tail = ((suffix[0] ?? 0) % 0xffff).toString(16).padStart(4, "0");
  return `${base.length >= 2 ? base : "scholar"}-${tail}`;
}
