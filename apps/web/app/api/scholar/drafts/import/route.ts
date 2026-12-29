import { z } from "zod";
import { fingerprint } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { DraftImportBody, toDraftRow } from "@/lib/scholar/draft-import";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Structured JSON bulk-draft upload. Creates private drafts authored by the caller. */
export const POST = route({
  auth: "scholar",
  body: DraftImportBody,
  maxBodyBytes: 512 * 1024,
  response: z.object({ inserted: z.number().int(), skipped: z.array(z.string()) }),
  status: 201,
  handler: async ({ body }) => {
    const supabase = await createServerSupabase();
    if (!supabase) throw new ApiError("not-configured");
    const rows = await Promise.all(body.drafts.map(async (d) => toDraftRow(d, await fingerprint(d.claimText))));
    const { data, error } = await supabase.rpc("create_claim_drafts", { p: rows });
    if (error) throw new ApiError(error.code === "42501" ? "forbidden" : "validation", `Import failed: ${error.message}`);
    return z.object({ inserted: z.number().int(), skipped: z.array(z.string()) }).parse(data);
  },
});
