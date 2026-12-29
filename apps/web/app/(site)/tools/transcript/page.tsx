import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { TranscriptAnalyzer } from "@/components/tools/TranscriptAnalyzer";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/tools/transcript", title: "Video transcript claim analyzer", description: "Upload captions and check every claim in a video against scholar-verified verdicts, with timestamps." });
}

export default function TranscriptPage() {
  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-16" aria-labelledby="transcript-heading">
      <header className="flex flex-col gap-2">
        <h1 id="transcript-heading" className="font-serif text-4xl text-ivory">Video transcript analyzer</h1>
        <p className="text-mist">
          Upload the captions of a video. MIZAN extracts the checkable claims, keeps their timestamps, and matches each
          against scholar-published verdicts. The file is processed in memory and not stored.
        </p>
      </header>
      <TranscriptAnalyzer />
    </section>
  );
}
