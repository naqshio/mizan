import { z } from "zod";
import { Language } from "@mizan/shared";
import { route } from "@/lib/api/route";
import { ipRateLimit } from "@/lib/rate-limit";
import { analyzeTranscript } from "@/lib/verify/transcript-service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 200 * 1024;

export const POST = route({
  body: z.object({
    content: z.string().min(10).max(MAX_BYTES),
    filename: z.string().regex(/\.(srt|vtt|txt)$/i, "Upload a .srt, .vtt or .txt file").max(200).optional(),
    lang: Language.default("en"),
  }),
  maxBodyBytes: MAX_BYTES + 4096,
  rateLimit: ipRateLimit({ bucket: "transcript", limit: 5, windowSeconds: 300 }),
  response: z.object({
    segments: z.number().int(),
    splitter: z.enum(["ai", "sentences"]),
    findings: z.array(
      z.object({
        text: z.string(),
        start: z.number().nullable(),
        end: z.number().nullable(),
        status: z.enum(["matched", "possible_match", "not_yet_verified", "paused"]),
        slug: z.string().nullable(),
        verdict: z.string().nullable(),
        summary: z.string().nullable(),
        similarity: z.number().nullable(),
      }),
    ),
  }),
  handler: async ({ body }) => analyzeTranscript(body.content, body.lang),
});
