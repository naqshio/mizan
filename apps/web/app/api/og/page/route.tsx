import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { cardFonts } from "@/lib/cards/fonts";

export const runtime = "nodejs";

const C = { obsidian: "#0B1010", gold: "#D6B46E", ivory: "#F3EEE2", mist: "#A3ADA8", line: "#24302F" };
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Generic 1200x630 social card for public pages: /api/og/page?t=Title&s=Subtitle */
export async function GET(req: NextRequest): Promise<Response> {
  const title = clip((req.nextUrl.searchParams.get("t") ?? "MIZAN").trim() || "MIZAN", 120);
  const subtitle = clip((req.nextUrl.searchParams.get("s") ?? "Primary-source verification").trim(), 200);
  const fonts = await cardFonts(`${title} ${subtitle} MIZAN Engineered by NAQSHIO`);
  const image = new ImageResponse(
    (
      <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column", justifyContent: "space-between", background: C.obsidian, color: C.ivory, padding: 64, borderTop: `10px solid ${C.gold}`, fontFamily: "Manrope, 'Noto Naskh Arabic'" }}>
        <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 40, color: C.gold, letterSpacing: 6 }}>MIZAN</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 64, fontWeight: 700, lineHeight: 1.1 }}>{title}</div>
          <div style={{ display: "flex", fontSize: 30, color: C.mist, lineHeight: 1.35 }}>{subtitle}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: `2px solid ${C.line}`, paddingTop: 20, fontSize: 22, color: C.mist }}>
          <div style={{ display: "flex" }}>Scholar-verified answers with primary sources</div>
          <div style={{ display: "flex" }}>Engineered by NAQSHIO</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, ...(fonts.length > 0 ? { fonts } : {}) },
  );
  image.headers.set("cache-control", "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800");
  return image;
}
