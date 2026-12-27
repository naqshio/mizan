export type DiffOp = { type: "same" | "added" | "removed"; text: string };

function tokenize(s: string): string[] {
  return s.split(/(\s+)/u).filter((t) => t.length > 0);
}

const norm = (t: string) => t.toLocaleLowerCase().replace(/[\p{P}\p{S}]/gu, "");

/**
 * Word-level LCS diff from `source` to `viral`. "added" = words present only in the viral version,
 * "removed" = words from the source that the viral version dropped. Whitespace is preserved.
 * Inputs are capped (fragments, not whole books), keeping the O(n*m) table small.
 */
export function diffWords(source: string, viral: string, maxTokens = 600): DiffOp[] {
  const a = tokenize(source).slice(0, maxTokens);
  const b = tokenize(viral).slice(0, maxTokens);
  const n = a.length;
  const m = b.length;
  const table: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    const row = table[i] as Uint16Array;
    const next = table[i + 1] as Uint16Array;
    for (let j = m - 1; j >= 0; j -= 1) {
      row[j] = norm(a[i] ?? "") === norm(b[j] ?? "") ? (next[j + 1] ?? 0) + 1 : Math.max(next[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  const ops: DiffOp[] = [];
  const push = (type: DiffOp["type"], text: string) => {
    const last = ops.at(-1);
    if (last && last.type === type) last.text += text;
    else ops.push({ type, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const ai = a[i] ?? "";
    const bj = b[j] ?? "";
    if (norm(ai) === norm(bj)) {
      push("same", bj);
      i += 1;
      j += 1;
    } else if ((table[i + 1]?.[j] ?? 0) >= (table[i]?.[j + 1] ?? 0)) {
      push("removed", ai);
      i += 1;
    } else {
      push("added", bj);
      j += 1;
    }
  }
  while (i < n) push("removed", a[i++] ?? "");
  while (j < m) push("added", b[j++] ?? "");
  return ops;
}

/** True when the viral text is a verbatim (case/punctuation-insensitive) cut of the source. */
export function isVerbatimCut(ops: readonly DiffOp[]): boolean {
  return !ops.some((o) => o.type === "added" && o.text.trim().length > 0);
}
