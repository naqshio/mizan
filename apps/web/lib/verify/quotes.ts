import type { QuoteVerdict, Verdict } from "@mizan/shared";

export interface QuoteCandidate {
  quote: string;
  attributedTo: string | null;
}

const QUOTE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["\u201C", "\u201D"], // “ ”
  ["\u00AB", "\u00BB"], // « »
  ['"', '"'],
  ["\u2018", "\u2019"], // ‘ ’
];

// "... — Name", "... - Name", "... ~ Name", "Name said: ..."
const TRAILING_ATTRIBUTION = /^(.{12,}?)\s+[—–~-]\s*([\p{L}][\p{L}\p{M} .'()-]{1,80})$/u;
const LEADING_ATTRIBUTION = /^([\p{L}][\p{L}\p{M} .'()-]{1,80}?)\s+(?:said|says|wrote|stated|once said|قال|نے کہا)\s*[:,]?\s*(.{12,})$/iu;

function clean(s: string): string {
  return s.replace(/\s+/gu, " ").trim();
}

/**
 * Extracts possible quotations and attributions from pasted text. Returns the whole text as the
 * last candidate so exact quote fingerprints still match when no quote marks are used.
 */
export function extractQuoteCandidates(text: string): QuoteCandidate[] {
  const input = clean(text);
  const out: QuoteCandidate[] = [];

  for (const [open, close] of QUOTE_PAIRS) {
    const start = input.indexOf(open);
    const end = start >= 0 ? input.indexOf(close, start + 1) : -1;
    if (start >= 0 && end > start + 1) {
      const quote = clean(input.slice(start + 1, end));
      const rest = clean(input.slice(end + 1)).replace(/^[—–~,:-]\s*/u, "");
      if (quote.length >= 4) out.push({ quote, attributedTo: rest.length > 1 && rest.length <= 80 ? rest : null });
      break;
    }
  }

  const trailing = TRAILING_ATTRIBUTION.exec(input);
  if (trailing?.[1] && trailing[2]) out.push({ quote: clean(trailing[1]), attributedTo: clean(trailing[2]) });

  const leading = LEADING_ATTRIBUTION.exec(input);
  if (leading?.[1] && leading[2]) out.push({ quote: clean(leading[2]), attributedTo: clean(leading[1]) });

  out.push({ quote: input, attributedTo: null });

  const seen = new Set<string>();
  return out.filter((c) => (seen.has(c.quote) ? false : (seen.add(c.quote), true)));
}

/** True when the input is shaped like an attributed quotation. */
export function looksLikeQuote(text: string): boolean {
  return extractQuoteCandidates(text).some((c) => c.attributedTo !== null);
}

export function quoteVerdictFor(verdict: Verdict): QuoteVerdict {
  switch (verdict) {
    case "authentic":
    case "sound":
      return "authentic";
    case "misattributed":
      return "misattributed";
    case "fabricated":
      return "fabricated";
    case "out_of_context":
    case "distorted":
      return "out_of_context";
    case "unsupported":
      return "unverified";
  }
}
