import Link from "next/link";
import { splitPassage } from "@/lib/story/segments";
import type { StoryExample } from "@/lib/story/example";
import { SceneFrame } from "../SceneFrame";

function Example({ example }: { example: StoryExample }) {
  const { before, fragment, after } = splitPassage(example.sourcePassage, example.fragmentStart, example.fragmentEnd);
  return (
    <figure className="flex flex-col gap-4 rounded-2xl border border-line bg-ink/90 p-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-crimson">What was shared</p>
        <blockquote dir="auto" className="mt-2 font-serif text-xl text-ivory">
          “{example.viralFragment}”
        </blockquote>
      </div>
      <div>
        <p className="text-xs uppercase tracking-widest text-jade">The full passage</p>
        <p dir="auto" className="mt-2 leading-relaxed text-mist">
          <span className="text-gold underline decoration-gold/60 decoration-dotted underline-offset-4">{before}</span>
          <mark className="rounded bg-crimson/15 px-0.5 text-ivory">{fragment}</mark>
          <span className="text-gold underline decoration-gold/60 decoration-dotted underline-offset-4">{after}</span>
        </p>
      </div>
      <figcaption className="text-sm text-mist">
        {example.reference ? `${example.reference} · ` : ""}
        <Link href={`/claims/${example.slug}`} className="text-gold underline-offset-4 hover:underline">
          Read the scholar verdict
        </Link>
      </figcaption>
    </figure>
  );
}

export function Scene03MissingLine({ example }: { example: StoryExample | null }) {
  return (
    <SceneFrame
      index={2}
      number="03"
      kicker="The Missing Line"
      title="What was left out changes everything."
      aside={
        example ? (
          <Example example={example} />
        ) : (
          <div className="rounded-2xl border border-dashed border-line p-6 text-mist">
            When scholars publish their first verdict with a recorded source passage, the real example appears here, taken
            directly from the MIZAN knowledge base.
          </div>
        )
      }
    >
      <p>
        Most misleading quotes are not invented. They are cut. The verse before it, the condition after it, the war it
        was revealed about: removed.
      </p>
      <p>
        <span className="text-ivory">Underlined in gold</span> is the context that was cut away. The{" "}
        <span className="text-ivory">highlighted</span> part is all that travelled.
      </p>
    </SceneFrame>
  );
}
