import { Story } from "@/components/story/Story";
import { SkipToWorkspace } from "@/components/story/SkipToWorkspace";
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
      <section id="workspace" tabIndex={-1} aria-labelledby="workspace-heading" className="mx-auto max-w-6xl px-6 py-24 outline-none">
        <h2 id="workspace-heading" className="font-serif text-4xl">
          {t["verify.heading"]}
        </h2>
      </section>
    </>
  );
}
