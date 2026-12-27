export interface Segment {
  index: number;
  /** Seconds from the start, or null for plain text. */
  start: number | null;
  end: number | null;
  text: string;
}

const TIME = /(\d{1,2}:)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;

export function parseTimestamp(value: string): number | null {
  const m = TIME.exec(value.trim());
  if (!m) return null;
  const hours = m[1] ? Number(m[1].slice(0, -1)) : 0;
  return hours * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number((m[4] ?? "0").padEnd(3, "0")) / 1000;
}

function cleanCueText(lines: string[]): string {
  return lines
    .join(" ")
    .replace(/<[^>]+>/g, "") // VTT voice/styling tags
    .replace(/\{\\[^}]*\}/g, "") // SSA-style overrides sometimes left in SRT
    .replace(/\s+/g, " ")
    .trim();
}

/** Parses SRT, WebVTT or plain text into ordered segments (F11). */
export function parseTranscript(content: string): Segment[] {
  const text = content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const hasCues = /-->/.test(text);
  if (!hasCues) {
    return text
      .split(/\n{2,}|(?<=[.!?؟۔])\s+/u)
      .map((t) => t.replace(/\s+/g, " ").trim())
      .filter((t) => t.length > 0)
      .map((t, i) => ({ index: i + 1, start: null, end: null, text: t }));
  }
  const segments: Segment[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const timingIndex = lines.findIndex((l) => l.includes("-->"));
    if (timingIndex === -1) continue; // WEBVTT header, NOTE or STYLE blocks
    const [from = "", to = ""] = (lines[timingIndex] ?? "").split("-->");
    const cue = cleanCueText(lines.slice(timingIndex + 1));
    if (!cue) continue;
    segments.push({ index: segments.length + 1, start: parseTimestamp(from), end: parseTimestamp(to), text: cue });
  }
  return segments;
}

export interface CandidateClaim {
  text: string;
  start: number | null;
  end: number | null;
}

/**
 * Deterministic fallback when AI claim splitting is unavailable: merges cues into sentences and
 * keeps sentences long enough to be checkable claims.
 */
export function sentenceCandidates(segments: readonly Segment[], minWords = 8, max = 25): CandidateClaim[] {
  const out: CandidateClaim[] = [];
  let buffer = "";
  let start: number | null = null;
  let end: number | null = null;
  for (const seg of segments) {
    if (!buffer) start = seg.start;
    buffer = `${buffer} ${seg.text}`.trim();
    end = seg.end;
    const parts = buffer.split(/(?<=[.!?؟۔])\s+/u);
    buffer = parts.pop() ?? "";
    for (const p of parts) if (p.split(/\s+/).length >= minWords) out.push({ text: p, start, end });
    if (parts.length > 0) start = seg.start;
  }
  if (buffer.split(/\s+/).length >= minWords) out.push({ text: buffer, start, end });
  return out.slice(0, max);
}

export function formatSeconds(s: number | null): string {
  if (s === null) return "";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}
