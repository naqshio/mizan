import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { EXTENSION_VERSION } from "@/lib/extension/bundle.generated";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/extension", title: "Quick Lookup extension for Chrome and Edge", description: "Select text on any page and check it against scholar-verified MIZAN verdicts with primary sources." });
}

const STEPS = [
  "Download mizan-chrome-extension.zip and unzip it into a folder you will keep.",
  "Open chrome://extensions in Chrome, or edge://extensions in Edge.",
  "Turn on Developer mode (top right in Chrome, left sidebar in Edge).",
  "Choose “Load unpacked” and select the unzipped folder.",
  "Open the extension’s Settings. This site’s address is filled in; press Save and allow access.",
];

const PERMISSIONS: [string, string][] = [
  ["Context menu", "Adds “Verify with MIZAN” when you right-click selected text."],
  ["Active tab", "Reads only the text you selected, only when you use the menu."],
  ["Storage", "Remembers the MIZAN address and the last result on this browser."],
  ["One site", "Contacts only the MIZAN address you approve. No content scripts, no browsing history."],
];

export default function ExtensionPage() {
  return (
    <article className="mx-auto flex max-w-4xl flex-col gap-12 px-6 py-16">
      <header className="flex flex-col gap-4">
        <p className="text-sm uppercase tracking-[0.3em] text-gold">Chrome · Edge · Manifest V3</p>
        <h1 className="font-serif text-4xl text-ivory md:text-5xl">MIZAN Quick Lookup extension</h1>
        <p className="max-w-2xl text-lg text-mist">
          Select a quote or claim on any page, right-click, and choose “Verify with MIZAN” to see the scholar-verified
          verdict, its primary sources and the evidence card.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <a
            href="/api/extension/download"
            download="mizan-chrome-extension.zip"
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-gold px-8 font-semibold text-obsidian hover:bg-ivory"
          >
            <span aria-hidden="true">↓</span> Download mizan-chrome-extension.zip
          </a>
          <span className="text-sm text-mist">Version {EXTENSION_VERSION} · free, open source</span>
        </div>
      </header>

      <section aria-labelledby="install-heading" className="flex flex-col gap-4">
        <h2 id="install-heading" className="font-serif text-2xl text-ivory">Install in about a minute</h2>
        <ol className="flex flex-col gap-3">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-4 rounded-xl border border-line bg-ink p-4">
              <span aria-hidden="true" className="font-serif text-xl text-gold">{String(i + 1).padStart(2, "0")}</span>
              <span className="text-ivory">{step}</span>
            </li>
          ))}
        </ol>
        <p className="text-sm text-mist">
          The extension is installed in developer mode until it is listed in the Chrome Web Store and Edge Add-ons.
        </p>
      </section>

      <section aria-labelledby="perm-heading" className="flex flex-col gap-4">
        <h2 id="perm-heading" className="font-serif text-2xl text-ivory">What it can access</h2>
        <dl className="grid gap-4 md:grid-cols-2">
          {PERMISSIONS.map(([name, why]) => (
            <div key={name} className="rounded-xl border border-line bg-ink p-4">
              <dt className="font-semibold text-ivory">{name}</dt>
              <dd className="text-sm text-mist">{why}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-mist">
          Source code:{" "}
          <a href="https://github.com/naqshio/mizan/tree/main/extension" className="text-gold underline underline-offset-4">
            github.com/naqshio/mizan/extension
          </a>
        </p>
      </section>
    </article>
  );
}
