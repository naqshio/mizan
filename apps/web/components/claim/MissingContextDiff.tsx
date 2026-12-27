import { diffWords, isVerbatimCut } from "@/lib/diff/words";
import { ReadAloudButton } from "@/components/ui/ReadAloudButton";
import { splitPassage } from "@/lib/story/segments";

interface Props {
  lang?: string;
  viralFragment: string;
  sourcePassage: string;
  fragmentStart: number;
  fragmentEnd: number;
  reference: string | null;
}

/**
 * N04 split-pane forensic comparison. Meaning is carried by labels and patterns as well as colour
 * (R2.10): striped crimson = what circulated, dotted gold underline = context that was cut,
 * emerald box = the matching words in the original.
 */
export function MissingContextDiff({ lang = "en", viralFragment, sourcePassage, fragmentStart, fragmentEnd, reference }: Props) {
  const { before, fragment, after } = splitPassage(sourcePassage, fragmentStart, fragmentEnd);
  const ops = diffWords(fragment, viralFragment);
  const verbatim = isVerbatimCut(ops);

  return (
    <section aria-labelledby="diff-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="diff-heading" className="font-serif text-2xl text-ivory">
          Missing context
        </h2>
        <p className="text-sm text-mist">{verbatim ? "The viral text is a verbatim cut." : "The viral text also changes the wording."}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <figure className="flex flex-col gap-3 rounded-xl border border-crimson/60 bg-ink p-5">
          <figcaption className="text-xs font-semibold uppercase tracking-widest text-crimson">What circulated</figcaption>
          <blockquote dir="auto" className="leading-relaxed">
            {ops.map((op, i) =>
              op.type === "removed" ? null : (
                <span
                  key={i}
                  className={
                    op.type === "added"
                      ? "rounded bg-crimson/25 px-0.5 text-ivory underline decoration-crimson decoration-wavy underline-offset-4"
                      : "bg-[repeating-linear-gradient(135deg,rgba(240,106,106,0.18)_0_6px,transparent_6px_12px)] text-ivory"
                  }
                >
                  {op.type === "added" ? <span className="sr-only">[added in viral version] </span> : null}
                  {op.text}
                </span>
              ),
            )}
          </blockquote>
        </figure>
        <figure className="flex flex-col gap-3 rounded-xl border border-jade/60 bg-ink p-5">
          <figcaption className="text-xs font-semibold uppercase tracking-widest text-jade">
            Complete source{reference ? ` · ${reference}` : ""}
          </figcaption>
          <p dir="auto" className="leading-relaxed text-mist">
            {before ? (
              <span className="text-gold underline decoration-gold decoration-dotted decoration-2 underline-offset-4">
                <span className="sr-only">[context before, omitted] </span>
                {before}
              </span>
            ) : null}
            <span className="rounded border border-jade/70 bg-emerald/40 px-0.5 text-ivory">
              <span className="sr-only">[quoted part] </span>
              {ops.map((op, i) =>
                op.type === "added" ? null : (
                  <span key={i} className={op.type === "removed" ? "font-semibold text-gold underline decoration-gold decoration-dotted decoration-2 underline-offset-4" : ""}>
                    {op.type === "removed" ? <span className="sr-only">[dropped from viral version] </span> : null}
                    {op.text}
                  </span>
                ),
              )}
            </span>
            {after ? (
              <span className="text-gold underline decoration-gold decoration-dotted decoration-2 underline-offset-4">
                <span className="sr-only">[context after, omitted] </span>
                {after}
              </span>
            ) : null}
          </p>
        </figure>
      </div>
      <ReadAloudButton
        lang={lang}
        label="Listen / Read aloud"
        text={`What circulated: ${viralFragment}. The complete source${reference ? `, ${reference}` : ""}: ${sourcePassage}`}
      />
      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-mist" aria-label="Legend">
        <li><span aria-hidden="true" className="me-2 inline-block h-3 w-6 bg-[repeating-linear-gradient(135deg,rgba(240,106,106,0.6)_0_3px,transparent_3px_6px)] align-middle" />Circulated text</li>
        <li><span aria-hidden="true" className="me-2 inline-block h-3 w-6 border-b-2 border-dotted border-gold align-middle" />Context that was cut</li>
        <li><span aria-hidden="true" className="me-2 inline-block h-3 w-6 rounded border border-jade bg-emerald/40 align-middle" />The quoted words in the original</li>
        <li><span aria-hidden="true" className="me-2 inline-block w-6 align-middle underline decoration-crimson decoration-wavy">{"\u00a0".repeat(4)}</span>Words added or changed</li>
      </ul>
    </section>
  );
}
