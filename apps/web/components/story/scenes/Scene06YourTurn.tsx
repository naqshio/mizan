import Link from "next/link";
import { SceneFrame } from "../SceneFrame";

const ACTIONS = [
  { href: "#workspace", label: "Verify something now", primary: true },
  { href: "/report", label: "Report a misleading post", primary: false },
  { href: "/courses", label: "Learn to check sources", primary: false },
];

export function Scene06YourTurn() {
  return (
    <SceneFrame
      index={5}
      number="06"
      kicker="Your Turn"
      title="Before you forward, weigh it."
      aside={
        <ul className="flex flex-col gap-3">
          {ACTIONS.map((a) => (
            <li key={a.href}>
              <Link
                href={a.href}
                className={`flex min-h-14 items-center justify-between rounded-full border px-6 text-lg transition-colors ${
                  a.primary ? "border-gold bg-gold text-obsidian hover:bg-ivory" : "border-line bg-ink/80 text-ivory hover:border-gold"
                }`}
              >
                {a.label}
                <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      }
    >
      <p>
        Mizan means balance: the scale on which a claim is weighed. Paste the forward, the quote or the link, and see what
        the sources and the scholars say.
      </p>
      <p>If MIZAN does not know yet, it says so, and sends the question to scholars instead of guessing.</p>
    </SceneFrame>
  );
}
