import type { ReactElement } from "react";

export interface CertificateData {
  learnerName: string;
  courseTitle: string;
  levelLabel: string;
  dateLabel: string;
  code: string;
  verifyUrl: string;
}

const C = { obsidian: "#0B1010", ink: "#141B1B", gold: "#D6B46E", emerald: "#075C49", ivory: "#F3EEE2", mist: "#A3ADA8", line: "#24302F" };

/** Satori-compatible certificate (flexbox and inline styles only). */
export function CertificateLayout({ data, width, height }: { data: CertificateData; width: number; height: number }): ReactElement {
  return (
    <div style={{ width, height, display: "flex", background: C.obsidian, padding: 36, fontFamily: "Manrope, 'Noto Naskh Arabic'" }}>
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
          border: `3px solid ${C.gold}`,
          borderRadius: 16,
          padding: "56px 72px",
          background: C.ink,
          color: C.ivory,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 34, color: C.gold, letterSpacing: 8 }}>MIZAN ACADEMY</div>
          <div style={{ display: "flex", fontSize: 22, color: C.mist, letterSpacing: 4 }}>NAQSHIO × MIZAN</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, textAlign: "center" }}>
          <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 52, fontWeight: 700 }}>Certificate of Completion</div>
          <div style={{ display: "flex", fontSize: 26, color: C.mist }}>This certifies that</div>
          <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 68, fontWeight: 700, color: C.gold }}>{data.learnerName}</div>
          <div style={{ display: "flex", fontSize: 26, color: C.mist }}>has completed the course</div>
          <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 44, fontWeight: 700, maxWidth: 1000, justifyContent: "center" }}>{data.courseTitle}</div>
          <div style={{ display: "flex", fontSize: 24, color: C.ivory }}>
            {data.levelLabel} · {data.dateLabel}
          </div>
        </div>
        <div style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 20, color: C.mist }}>
            <div style={{ display: "flex", color: C.ivory, fontWeight: 700 }}>Certificate ID {data.code}</div>
            <div style={{ display: "flex" }}>Verify at {data.verifyUrl}</div>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              width: 170,
              height: 170,
              borderRadius: 999,
              border: `4px solid ${C.gold}`,
              background: C.emerald,
              color: C.ivory,
              textAlign: "center",
            }}
          >
            <div style={{ display: "flex", fontSize: 17, fontWeight: 700 }}>Engineered by</div>
            <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 28, fontWeight: 700, color: C.gold }}>NAQSHIO</div>
          </div>
        </div>
      </div>
    </div>
  );
}
