import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { getSiteUrl } from "@/lib/env";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/developers", title: "Public API, widget and extension", description: "Verify claims from your product with the MIZAN public API, embed citations, or check text in the browser." });
}

/** Scrollable code sample; focusable so keyboard users can scroll it (WCAG 2.1.1). */
function Code({ children, label }: { children: string; label: string }) {
  return (
    <pre tabIndex={0} role="region" aria-label={label} className="overflow-x-auto rounded-lg border border-line bg-ink p-4 text-sm text-ivory">
      <code>{children}</code>
    </pre>
  );
}

export default function DevelopersPage() {
  const site = getSiteUrl();
  return (
    <article className="mx-auto flex max-w-4xl flex-col gap-12 px-6 py-16">
      <header className="flex flex-col gap-2">
        <h1 className="font-serif text-4xl text-ivory">Developers</h1>
        <p className="text-mist">
          Verify claims from your own product, embed scholar-verified citations, or check text in the browser. The API
          returns only scholar-published verdicts; unknown claims are queued for review, never guessed.
        </p>
      </header>

      <section aria-labelledby="api-heading" className="flex flex-col gap-4">
        <h2 id="api-heading" className="font-serif text-2xl text-ivory">Public verification API</h2>
        <p className="text-mist">
          OpenAPI 3.1: <a href="/api/v1/openapi.json" className="text-gold underline underline-offset-4">/api/v1/openapi.json</a>. Anonymous calls are
          limited per IP. Partners can request an API key with a daily quota, sent as <code>x-api-key</code>.
        </p>
        <Code label="Example: verify a claim with curl">{`curl -X POST ${site}/api/v1/verify \\
  -H "content-type: application/json" \\
  -d '{"text": "Paste the viral claim here", "lang": "en"}'`}</Code>
        <Code label="Example: search published claims with curl">{`curl ${site}/api/v1/claims?q=jihad&limit=5`}</Code>
      </section>

      <section aria-labelledby="widget-heading" className="flex flex-col gap-4">
        <h2 id="widget-heading" className="font-serif text-2xl text-ivory">Embeddable citation widget</h2>
        <p className="text-mist">
          Shows a verdict with its sources and scholar inside a Shadow DOM, so your site&apos;s styles are unaffected.
        </p>
        <Code label="Example: embed the citation widget">{`<div data-mizan-claim="your-claim-slug"></div>
<script src="${site}/widget.js" async></script>`}</Code>
      </section>

      <section id="extension" aria-labelledby="ext-heading" className="flex flex-col gap-4">
        <h2 id="ext-heading" className="font-serif text-2xl text-ivory">Chrome and Edge extension</h2>
        <p className="text-mist">
          Select text, right-click, choose “Verify with MIZAN”. The extension uses only the context-menu, active-tab and
          storage permissions, and contacts only the MIZAN address you approve. Source:{" "}
          <a href="https://github.com/naqshio/mizan/tree/main/extension" className="text-gold underline underline-offset-4">extension/</a>.
        </p>
        <p className="text-mist">
          Download and install steps:{" "}
          <a href="/extension" className="text-gold underline underline-offset-4">
            MIZAN extension page
          </a>
          .
        </p>
      </section>
    </article>
  );
}
