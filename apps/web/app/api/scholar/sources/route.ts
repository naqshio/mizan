import { z } from "zod";
import { PrimarySourceSummary, sanitizeSearch } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const GET = route({
  auth: "scholar",
  query: z.object({ q: z.string().max(120).default("") }),
  response: z.object({ items: z.array(PrimarySourceSummary) }),
  handler: async ({ query }) => {
    const supabase = await createServerSupabase();
    if (!supabase) throw new ApiError("not-configured");
    const q = sanitizeSearch(query.q);
    let request = supabase.from("primary_sources").select("id, kind, reference, work_title").order("reference").limit(20);
    if (q.length > 0) request = request.or(`reference.ilike."*${q}*",work_title.ilike."*${q}*"`);
    const { data, error } = await request;
    if (error) throw new ApiError("upstream", "Source search failed");
    return { items: z.array(PrimarySourceSummary).parse(data) };
  },
});
