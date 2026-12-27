import { NextResponse } from "next/server";
import { getSiteUrl } from "@/lib/env";
import { buildOpenApi } from "@/lib/openapi";

export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(buildOpenApi(getSiteUrl()), {
    headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" },
  });
}
