import { Story } from "@/components/story/Story";
import { SkipToWorkspace } from "@/components/story/SkipToWorkspace";
import { Workspace } from "@/components/workspace/Workspace";
import { getLocale } from "@/lib/i18n/server";
import { loadOverview } from "@/lib/analytics/overview";
import { loadStoryExample } from "@/lib/story/example";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [{ t }, example, overview] = await Promise.all([getLocale(), loadStoryExample(), loadOverview()]);
  return (
    <>
      <Story example={example} overview={overview.data} live={overview.live} />
      <SkipToWorkspace label={t["skip.workspace"]} />
      <Workspace t={t} />
    </>
  );
}
