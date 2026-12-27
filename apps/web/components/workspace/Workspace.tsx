import Link from "next/link";
import type { Messages } from "@/lib/i18n/messages";
import { Verifier } from "./Verifier";

const TOOLS = [
  { href: "/tools/transcript", title: "Video transcript analyzer", body: "Upload captions (.srt, .vtt, .txt) and check each claim with timestamps." },
  { href: "/tools/reel-script", title: "Reel script generator", body: "Turn a verified answer into a 15, 30 or 60 second script with its source line." },
  { href: "/misconceptions", title: "Misconception library", body: "Common claims about Islam, answered by scholars with primary sources." },
  { href: "/timeline", title: "Historical context", body: "The events and dates behind verses and narrations that get quoted out of context." },
  { href: "/research", title: "Research portal", body: "Citation exports, permalinks and aggregate datasets for students and journalists." },
  { href: "/digest", title: "Weekly digest", body: "A printable summary for mosques and community groups." },
  { href: "/courses", title: "Micro-courses", body: "Short scholar-written lessons on checking sources." },
  { href: "/report", title: "Report a post", body: "Send a misleading post to the scholar review queue." },
];

export function Workspace({ t }: { t: Messages }) {
  return (
    <section id="workspace" tabIndex={-1} aria-labelledby="workspace-heading" className="relative z-10 bg-obsidian outline-none">
      <div className="mx-auto flex max-w-6xl flex-col gap-12 px-6 py-24">
        <header className="flex flex-col gap-3">
          <p className="text-sm uppercase tracking-[0.3em] text-gold">Act II · Workspace</p>
          <h2 id="workspace-heading" className="font-serif text-4xl text-ivory md:text-5xl">
            {t["verify.heading"]}
          </h2>
          <p className="max-w-3xl text-mist">
            MIZAN looks for an exact match first, then a close match among scholar-published verdicts. It never writes a
            verdict itself: anything unknown goes to the scholar review queue.
          </p>
        </header>
        <Verifier
          labels={{
            placeholder: t["verify.placeholder"],
            submit: t["verify.submit"],
            checking: t["verify.checking"],
            matched: t["verify.matched"],
            possible: t["verify.possible"],
            unknown: t["verify.unknown"],
            unknownBody: t["verify.unknownBody"],
            paused: t["verify.paused"],
            sources: t["common.sources"],
          }}
        />
        <nav aria-labelledby="tools-heading">
          <h3 id="tools-heading" className="mb-4 text-lg font-semibold text-ivory">
            Research and education tools
          </h3>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TOOLS.map((tool) => (
              <li key={tool.href}>
                <Link href={tool.href} className="flex h-full flex-col gap-2 rounded-xl border border-line bg-ink p-5 hover:border-gold">
                  <span className="font-semibold text-ivory">{tool.title}</span>
                  <span className="text-sm text-mist">{tool.body}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  );
}
