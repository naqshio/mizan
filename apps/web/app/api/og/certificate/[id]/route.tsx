import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { problemResponse } from "@/lib/api/problem";
import { CertificateLayout, type CertificateData } from "@/lib/cards/CertificateLayout";
import { cardFonts } from "@/lib/cards/fonts";
import { pickText } from "@/lib/claims/localize";
import { findCertificate } from "@/lib/courses/certificates-repo";
import { LEVEL_LABELS } from "@/lib/courses/schema";
import { getSiteUrl } from "@/lib/env";

export const runtime = "nodejs";

const WIDTH = 1600;
const HEIGHT = 1131; // A4 landscape proportions

/** Certificate image for /certificates/[code]. `?download=1` serves it as an attachment. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  const lookup = await findCertificate(id);
  if (lookup.status === "not-configured") return problemResponse("not-configured");
  if (lookup.status === "missing") return problemResponse("not-found", "No certificate with this ID");
  const cert = lookup.certificate;

  const date = new Date(cert.completed_at);
  const data: CertificateData = {
    learnerName: cert.learner_name,
    courseTitle: pickText(cert.course.title, "en"),
    levelLabel: `${LEVEL_LABELS[cert.course.level]} level`,
    dateLabel: new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(date),
    code: cert.certificate_code,
    verifyUrl: `${getSiteUrl().replace(/^https?:\/\//, "")}/certificates/${cert.certificate_code}`,
  };
  const fonts = await cardFonts(`${Object.values(data).join(" ")} MIZAN ACADEMY NAQSHIO × Certificate of Completion This certifies that has completed the course Engineered by Verify at ID ·`);
  const image = new ImageResponse(<CertificateLayout data={data} width={WIDTH} height={HEIGHT} />, {
    width: WIDTH,
    height: HEIGHT,
    ...(fonts.length > 0 ? { fonts } : {}),
  });
  // Certificates never change once issued.
  image.headers.set("cache-control", "public, max-age=86400, s-maxage=31536000, immutable");
  if (req.nextUrl.searchParams.get("download") === "1") {
    image.headers.set("content-disposition", `attachment; filename="mizan-certificate-${cert.certificate_code}.png"`);
  }
  return image;
}
