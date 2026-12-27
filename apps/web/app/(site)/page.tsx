import { Story } from "@/components/story/Story";
import { SkipToWorkspace } from "@/components/story/SkipToWorkspace";
import { Workspace } from "@/components/workspace/Workspace";
import { Analytics, RANGES, type RangeKey } from "@/components/analytics/Analytics";
import { getLocale } from "@/lib/i18n/server";
import { loadOverview } from "@/lib/analytics/overview";
import { loadStoryExample } from "@/lib/story/example";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function HomePage({ searchParams }: Props) {
  const sp = await searchParams;
  const range: RangeKey = typeof sp.range === "string" && sp.range in RANGES ? (sp.range as RangeKey) : "7d";
  const [{ t }, example, overview] = await Promise.all([getLocale(), loadStoryExample(), loadOverview()]);
  return (
    <>
      <Story example={example} overview={overview.data} live={overview.live} />
      <SkipToWorkspace label={t["skip.workspace"]} />
      <Workspace t={t} />
      <Analytics range={range} />
    </>
  );
}
