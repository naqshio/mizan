import "server-only";
import { z } from "zod";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isCertificateCode } from "./certificate";
import { CourseLevel } from "./schema";

const Row = z.object({
  certificate_code: z.string(),
  learner_name: z.string(),
  completed_at: z.string(),
  course: z.object({ slug: z.string(), title: z.record(z.string(), z.string()), level: CourseLevel.catch("beginner") }),
});
export type Certificate = z.infer<typeof Row>;

export type CertificateLookup = { status: "found"; certificate: Certificate } | { status: "missing" } | { status: "not-configured" };

/** Server-side lookup with the service role; course_completions is not readable by clients. */
export async function findCertificate(code: string): Promise<CertificateLookup> {
  if (!isCertificateCode(code)) return { status: "missing" };
  const admin = createAdminSupabase();
  if (!admin) return { status: "not-configured" };
  const { data } = await admin
    .from("course_completions")
    .select("certificate_code, learner_name, completed_at, course:courses(slug, title, level)")
    .eq("certificate_code", code)
    .maybeSingle();
  const parsed = Row.safeParse(data);
  return parsed.success ? { status: "found", certificate: parsed.data } : { status: "missing" };
}
