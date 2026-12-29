import { buildLlmsFullTxt } from "@/lib/seo/llms";
import { loadLlmsInput, markdownResponse } from "@/lib/seo/llms-data";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return markdownResponse(buildLlmsFullTxt(await loadLlmsInput()));
}
