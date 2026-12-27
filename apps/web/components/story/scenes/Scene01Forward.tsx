import { SceneFrame } from "../SceneFrame";

export function Scene01Forward() {
  return (
    <SceneFrame
      index={0}
      number="01"
      kicker="The Forward"
      title="It arrives as a screenshot."
      aside={
        <figure className="rounded-2xl border border-line bg-ink/90 p-6 shadow-xl">
          <figcaption className="mb-3 text-xs uppercase tracking-widest text-mist">Forwarded many times</figcaption>
          <p className="font-serif text-2xl leading-snug text-ivory">“Read what their book really says…”</p>
          <p className="mt-4 text-sm text-mist">No reference. No surrounding verses. No date. Just a sentence and a warning.</p>
        </figure>
      }
    >
      <p>
        Late at night, a message lands in a family group. It quotes a verse, or a hadith, or a famous scholar. It sounds
        certain. It asks to be shared.
      </p>
      <p>Nobody who forwards it has seen the page it came from.</p>
    </SceneFrame>
  );
}
