import { SceneFrame } from "../SceneFrame";

const HOPS = ["A family group", "A community page", "A short video", "A comment thread", "A headline"];

export function Scene02Echo() {
  return (
    <SceneFrame
      index={1}
      number="02"
      kicker="The Echo"
      title="Repetition starts to feel like proof."
      aside={
        <ol aria-label="How a forward spreads" className="flex flex-col gap-3">
          {HOPS.map((hop, i) => (
            <li
              key={hop}
              className="flex items-center gap-4 rounded-xl border border-line bg-ink/80 px-5 py-3"
              style={{ marginInlineStart: `${i * 1.25}rem` }}
            >
              <span aria-hidden="true" className="font-serif text-gold">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="text-ivory">{hop}</span>
            </li>
          ))}
        </ol>
      }
    >
      <p>
        Each share strips away a little more: the sender, the source, the date. What remains is the sentence, now carried
        by people we trust.
      </p>
      <p>By the time it reaches a stranger, it no longer looks like a rumour. It looks like something everyone knows.</p>
    </SceneFrame>
  );
}
