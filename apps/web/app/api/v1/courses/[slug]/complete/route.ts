import { z } from "zod";
import { Slug } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { LearnerName, generateCertificateCode, validateCompletion } from "@/lib/courses/certificate";
import { getCourseWithLessons } from "@/lib/courses/repo";
import { getSiteUrl } from "@/lib/env";
import { ipRateLimit, requestIpHash } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Issues a completion certificate after checking every lesson's quiz answers on the server. */
export const POST = route({
  params: z.object({ slug: Slug }),
  body: z.object({
    name: LearnerName,
    answers: z
      .record(z.string().uuid(), z.array(z.number().int().min(0).max(10)).max(10))
      .refine((o) => Object.keys(o).length <= 100, "Too many lessons"),
  }),
  response: z.object({ code: z.string(), certificateUrl: z.string().url(), verifyUrl: z.string().url() }),
  status: 201,
  rateLimit: ipRateLimit({ bucket: "certificate", limit: 10, windowSeconds: 3600 }),
  handler: async ({ req, params, body }) => {
    const supabase = createAnonSupabase();
    const admin = createAdminSupabase();
    const ipHash = await requestIpHash(req);
    if (!supabase || !admin || !ipHash) throw new ApiError("not-configured");

    const data = await getCourseWithLessons(supabase, params.slug);
    if (!data || data.course.status !== "published") throw new ApiError("not-found", "No published course with this slug");
    const check = validateCompletion(data.lessons.map((l) => ({ id: l.id, quiz: l.quiz })), body.answers);
    if (!check.ok) throw new ApiError("validation", check.reason);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const code = generateCertificateCode();
      const { error } = await admin
        .from("course_completions")
        .insert({ certificate_code: code, course_id: data.course.id, learner_name: body.name, ip_hash: ipHash });
      if (!error) {
        const site = getSiteUrl();
        return { code, certificateUrl: `${site}/api/og/certificate/${code}`, verifyUrl: `${site}/certificates/${code}` };
      }
      if (error.code !== "23505") throw new ApiError("internal", "The certificate could not be issued");
    }
    throw new ApiError("internal", "The certificate could not be issued");
  },
});
