import type { ReactElement } from "react";

export interface CardData {
  verdictLabel: string;
  claimText: string;
  summary: string;
  reference: string | null;
  scholarLine: string | null;
  hash: string | null;
  url: string;
  rtl: boolean;
}

const C = { obsidian: "#0B1010", ink: "#141B1B", gold: "#D6B46E", emerald: "#075C49", ivory: "#F3EEE2", mist: "#A3ADA8", line: "#24302F" };

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

/** Satori-compatible tree (flexbox + inline styles only). */
export function CardLayout({ data, width, height }: { data: CardData; width: number; height: number }): ReactElement {
  const portrait = height > width;
  return (
    <div
      style={{
        width,
        height,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: C.obsidian,
        color: C.ivory,
        padding: portrait ? 72 : 56,
        fontFamily: "Manrope, 'Noto Naskh Arabic'",
        borderTop: `10px solid ${C.gold}`,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 40, color: C.gold, letterSpacing: 4 }}>MIZAN</div>
        <div style={{ display: "flex", background: C.emerald, color: C.ivory, padding: "10px 22px", borderRadius: 999, fontSize: 26, fontWeight: 700 }}>
          {data.verdictLabel}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24, alignItems: data.rtl ? "flex-end" : "flex-start", textAlign: data.rtl ? "right" : "left" }}>
        <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: portrait ? 58 : 46, lineHeight: 1.15, fontWeight: 700 }}>
          “{clip(data.claimText, portrait ? 180 : 140)}”
        </div>
        <div style={{ display: "flex", fontSize: portrait ? 34 : 28, lineHeight: 1.4, color: C.mist }}>{clip(data.summary, portrait ? 320 : 200)}</div>
        {data.reference ? (
          <div style={{ display: "flex", fontSize: 26, color: C.gold }}>Source: {data.reference}</div>
        ) : null}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderTop: `2px solid ${C.line}`, paddingTop: 24, fontSize: 22, color: C.mist }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {data.scholarLine ? <div style={{ display: "flex", color: C.ivory, fontWeight: 700 }}>{data.scholarLine}</div> : null}
          <div style={{ display: "flex" }}>{data.url}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
          <div style={{ display: "flex" }}>{data.hash ? `Verification #${data.hash}` : "Unsigned preview"}</div>
          <div style={{ display: "flex", fontSize: 18 }}>Engineered by NAQSHIO</div>
        </div>
      </div>
    </div>
  );
}
