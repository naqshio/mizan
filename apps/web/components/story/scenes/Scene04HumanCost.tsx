import { SceneFrame } from "../SceneFrame";

const CONSEQUENCES = [
  { title: "A neighbour", body: "stops saying salaam back, because of something they read." },
  { title: "A student", body: "is asked to answer for a sentence they have never seen in their own scripture." },
  { title: "A journalist", body: "repeats the quote, because it was everywhere and the deadline was close." },
];

export function Scene04HumanCost() {
  return (
    <SceneFrame
      index={3}
      number="04"
      kicker="The Human Cost"
      title="Misinformation lands on people."
      aside={
        <ul className="flex flex-col gap-4">
          {CONSEQUENCES.map((c) => (
            <li key={c.title} className="rounded-xl border border-line bg-ink/80 p-5">
              <p className="font-serif text-xl text-gold">{c.title}</p>
              <p className="mt-1 text-mist">{c.body}</p>
            </li>
          ))}
        </ul>
      }
    >
      <p>
        A false quote does not stay on a screen. It shapes how classmates, colleagues and voters see the person next to
        them.
      </p>
      <p>
        The same mechanism works in every direction. Fabricated sayings are also used inside Muslim communities, against
        other Muslims and against other faiths. MIZAN checks them all against the same sources.
      </p>
    </SceneFrame>
  );
}
