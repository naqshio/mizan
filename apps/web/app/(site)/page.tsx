import type { Metadata } from "next";
import { Story } from "@/components/story/Story";
import { pageMetadata } from "@/lib/seo/metadata";
import { SkipToWorkspace } from "@/components/story/SkipToWorkspace";
import { Workspace } from "@/components/workspace/Workspace";
import { Analytics, RANGES, type RangeKey } from "@/components/analytics/Analytics";
import { getLocale } from "@/lib/i18n/server";
import { loadOverview } from "@/lib/analytics/overview";
import { loadStoryExample } from "@/lib/story/example";

export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    path: "/",
    title: "Scholar-verified answers about Islam, with primary sources",
    description:
      "Check viral forwards, quotes and posts about Islam against verdicts approved by named scholars, with the Quran, hadith and historical sources behind each one.",
  });
}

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
