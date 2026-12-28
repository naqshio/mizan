"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { SCHOOLS, VERDICTS } from "@mizan/shared/constants";
import type { PrimarySourceSummary, PublishClaimRawInput, School } from "@mizan/shared";
import { SCHOOL_LABELS, VERDICT_LABELS } from "@/lib/labels";
import { slugFromText } from "@/lib/slug";
import { ReadAloudButton } from "@/components/ui/ReadAloudButton";
import { CitationPicker } from "./CitationPicker";

interface Perspective {
  school: School;
  text: string;
  citationIds: string[];
}

/** Values from an existing draft, used to prefill the studio. */
export interface StudioDraft {
  id: string;
  slug: string;
  verdict: (typeof VERDICTS)[number];
  claimClass: "muttafiqa" | "ikhtilafi";
  summary: string;
  commonGround: string;
  counterNarrative: string;
  individualAct: boolean;
  individualVsReligion: string;
  viralFragment: string;
  categoryId: string;
  isMisconception: boolean;
  agreeingSchools: School[];
  reviewNotes: string | null;
}

interface StudioProps {
  alertId: string | null;
  initialText: string;
  categories: { id: string; label: string }[];
  draft?: StudioDraft;
}

type Result = { kind: "idle" } | { kind: "busy" } | { kind: "error"; message: string } | { kind: "done"; slug: string; status: string };

const input = "min-h-11 w-full rounded-md border border-line bg-ink px-3 py-2 text-ivory";
const label = "text-sm font-medium text-ivory";

/**
 * N06 "Resolve Alert and Train AI" studio. Publishing writes the verdict, citations, perspectives and
 * embedding in one transaction and closes the alert, so the scanner can answer matching posts next run.
 */
export function Studio({ alertId, initialText, categories, draft }: StudioProps) {
  const [claimText, setClaimText] = useState(initialText);
  const [slug, setSlug] = useState(draft?.slug ?? slugFromText(initialText));
  const [verdict, setVerdict] = useState<(typeof VERDICTS)[number]>(draft?.verdict ?? "fabricated");
  const [claimClass, setClaimClass] = useState<"muttafiqa" | "ikhtilafi">(draft?.claimClass ?? "muttafiqa");
  const [summary, setSummary] = useState(draft?.summary ?? "");
  const [commonGround, setCommonGround] = useState(draft?.commonGround ?? "");
  const [agreeing, setAgreeing] = useState<School[]>(draft?.agreeingSchools ?? []);
  const [perspectives, setPerspectives] = useState<Perspective[]>([]);
  const [citations, setCitations] = useState<PrimarySourceSummary[]>([]);
  const [counter, setCounter] = useState(draft?.counterNarrative ?? "");
  const [individualAct, setIndividualAct] = useState(draft?.individualAct ?? false);
  const [individualText, setIndividualText] = useState(draft?.individualVsReligion ?? "");
  const [viralFragment, setViralFragment] = useState(draft?.viralFragment ?? "");
  const [sourcePassage, setSourcePassage] = useState("");
  const [range, setRange] = useState<[number, number] | null>(null);
  const [categoryId, setCategoryId] = useState(draft?.categoryId ?? "");
  const [quoteAuthor, setQuoteAuthor] = useState("");
  const [quoteText, setQuoteText] = useState("");
  const [flags, setFlags] = useState({ misconception: draft?.isMisconception ?? false, highSensitivity: false, autoReply: false });
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [result, setResult] = useState<Result>({ kind: "idle" });
  const passageRef = useRef<HTMLTextAreaElement>(null);

  const citedIds = useMemo(() => citations.map((c) => c.id), [citations]);

  function addPerspective() {
    const used = new Set(perspectives.map((p) => p.school));
    const school = SCHOOLS.find((s) => !used.has(s));
    if (school) setPerspectives([...perspectives, { school, text: "", citationIds: [] }]);
  }

  async function draftCounter() {
    setDraftNote("Drafting…");
    const res = await fetch("/api/scholar/drafts/counter-narrative", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ claimText, verdictSummary: summary, sourceIds: citedIds }),
    });
    const body = (await res.json().catch(() => null)) as { text?: string; refusal?: string; detail?: string } | null;
    if (!res.ok) return setDraftNote(body?.detail ?? "Drafting failed.");
    if (body?.text) {
      setCounter(body.text);
      setDraftNote("AI draft inserted. Edit it; it is published only as you approve it.");
    } else setDraftNote(body?.refusal ?? "The model declined to draft from these sources.");
  }

  async function publish() {
    setResult({ kind: "busy" });
    const payload: PublishClaimRawInput = {
      alertId,
      ...(draft ? { draftId: draft.id } : {}),
      slug,
      claimText,
      claimClass,
      verdict,
      verdictSummary: { en: summary },
      citations: citations.map((c, i) => ({ sourceId: c.id, position: i })),
      perspectives: claimClass === "ikhtilafi" ? perspectives.map((p) => ({ school: p.school, positionText: { en: p.text }, citationIds: p.citationIds })) : [],
      agreeingSchools: claimClass === "muttafiqa" ? agreeing : [],
      isMisconception: flags.misconception,
      individualAct,
      highSensitivity: flags.highSensitivity,
      autoReplyEnabled: flags.autoReply,
      quotes: quoteAuthor && quoteText ? [{ attributedTo: quoteAuthor, quoteText }] : [],
      ...(claimClass === "ikhtilafi" && commonGround ? { commonGround: { en: commonGround } } : {}),
      ...(counter ? { counterNarrative: { en: counter } } : {}),
      ...(individualAct && individualText ? { individualVsReligion: { en: individualText } } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(viralFragment && sourcePassage && range ? { viralFragment, sourcePassage, fragmentStart: range[0], fragmentEnd: range[1] } : {}),
    };
    const res = await fetch("/api/scholar/publish", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const body = (await res.json().catch(() => null)) as { slug?: string; status?: string; detail?: string; issues?: { path: string; message: string }[] } | null;
    if (!res.ok || !body?.slug) {
      const issue = body?.issues?.[0];
      setResult({ kind: "error", message: issue ? `${issue.path.replace(/^body\./, "")}: ${issue.message}` : body?.detail ?? "Publishing failed." });
      return;
    }
    setResult({ kind: "done", slug: body.slug, status: body.status ?? "published" });
  }

  if (result.kind === "done") {
    return (
      <div role="status" className="flex flex-col gap-3 rounded-xl border border-jade bg-ink p-6">
        <p className="font-semibold text-jade">
          {result.status === "in_review" ? "Saved for second-scholar approval." : "Published. The knowledge base is updated and the alert is closed."}
        </p>
        <p className="text-mist">The scanner will answer matching posts on its next run{flags.autoReply ? "" : " once auto-reply is enabled for this verdict"}.</p>
        <div className="flex gap-3">
          <Link href={`/claims/${result.slug}`} className="text-gold">View public page</Link>
          <Link href="/scholar/alerts" className="text-gold">Back to the queue</Link>
        </div>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(e) => {
        e.preventDefault();
        void publish();
      }}
    >
      {draft?.reviewNotes ? (
        <aside aria-label="Review notes" className="flex flex-col gap-2 rounded-xl border border-gold/60 bg-ink p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-gold">Draft for scholar review: notes</p>
          <p className="whitespace-pre-line text-sm text-ivory">{draft.reviewNotes}</p>
        </aside>
      ) : null}
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 font-serif text-xl text-ivory">1 · The claim</legend>
        <label className={label} htmlFor="st-claim">Claim as it circulates</label>
        <textarea id="st-claim" dir="auto" className={input} rows={3} value={claimText} onChange={(e) => setClaimText(e.target.value)} required minLength={8} />
        <div className="grid gap-4 md:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <label className={label} htmlFor="st-slug">URL slug</label>
            <input id="st-slug" className={input} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} pattern="[a-z0-9-]{3,90}" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={label} htmlFor="st-verdict">Verdict</label>
            <select id="st-verdict" className={input} value={verdict} onChange={(e) => setVerdict(e.target.value as (typeof VERDICTS)[number])}>
              {VERDICTS.map((v) => (
                <option key={v} value={v}>{VERDICT_LABELS[v]}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={label} htmlFor="st-cat">Narrative category</label>
            <select id="st-cat" className={input} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">None</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 font-serif text-xl text-ivory">2 · Primary sources</legend>
        <CitationPicker name="citations" label="Quran, hadith and historical citations" onChange={setCitations} />
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 font-serif text-xl text-ivory">3 · Classification</legend>
        <div role="radiogroup" aria-label="Classification" className="flex flex-wrap gap-3">
          {(["muttafiqa", "ikhtilafi"] as const).map((c) => (
            <label key={c} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 ${claimClass === c ? "border-gold text-gold" : "border-line text-ivory"}`}>
              <input type="radio" name="claimClass" value={c} checked={claimClass === c} onChange={() => setClaimClass(c)} className="accent-gold" />
              {c === "muttafiqa" ? "Muttafiqa (consensus)" : "Multi-Perspective Fiqh (ikhtilaf)"}
            </label>
          ))}
        </div>
        <label className={label} htmlFor="st-summary">Verified response (English)</label>
        <textarea id="st-summary" dir="auto" className={input} rows={5} value={summary} onChange={(e) => setSummary(e.target.value)} required minLength={8} />
        {summary.trim().length >= 8 ? (
          <div className="flex flex-col gap-3 rounded-xl border border-gold/50 bg-obsidian p-4" aria-label="Public preview">
            <p className="text-xs uppercase tracking-widest text-gold">Preview · {VERDICT_LABELS[verdict]}</p>
            <p dir="auto" className="font-serif text-lg text-ivory">{claimText}</p>
            <p dir="auto" className="text-ivory">{summary}</p>
            <ReadAloudButton text={`${claimText}. ${summary}`} lang="en" label="Listen / Read aloud" />
          </div>
        ) : null}
        {claimClass === "muttafiqa" ? (
          <fieldset className="flex flex-col gap-2">
            <legend className={label}>Schools in agreement</legend>
            <div className="flex flex-wrap gap-2">
              {SCHOOLS.map((s) => (
                <label key={s} className="flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-sm text-ivory">
                  <input type="checkbox" checked={agreeing.includes(s)} onChange={(e) => setAgreeing(e.target.checked ? [...agreeing, s] : agreeing.filter((x) => x !== s))} className="accent-gold" />
                  {SCHOOL_LABELS[s]}
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <div className="flex flex-col gap-4">
            <label className={label} htmlFor="st-ground">Common ground (shown first)</label>
            <textarea id="st-ground" dir="auto" className={input} rows={3} value={commonGround} onChange={(e) => setCommonGround(e.target.value)} required />
            {perspectives.map((p, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-lg border border-line p-4">
                <div className="flex items-center justify-between gap-2">
                  <label className="sr-only" htmlFor={`st-school-${i}`}>School</label>
                  <select
                    id={`st-school-${i}`}
                    className={input}
                    value={p.school}
                    onChange={(e) => setPerspectives(perspectives.map((x, j) => (j === i ? { ...x, school: e.target.value as School } : x)))}
                  >
                    {SCHOOLS.map((s) => (
                      <option key={s} value={s}>{SCHOOL_LABELS[s]}</option>
                    ))}
                  </select>
                  <button type="button" onClick={() => setPerspectives(perspectives.filter((_, j) => j !== i))} className="min-h-11 rounded-full border border-line px-3 text-sm text-mist">
                    Remove
                  </button>
                </div>
                <label className="sr-only" htmlFor={`st-ptext-${i}`}>Position</label>
                <textarea
                  id={`st-ptext-${i}`}
                  dir="auto"
                  className={input}
                  rows={3}
                  placeholder="Neutral statement of this school's position and reasoning"
                  value={p.text}
                  onChange={(e) => setPerspectives(perspectives.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                />
                <div className="flex flex-wrap gap-2" role="group" aria-label="Citations for this position">
                  {citations.length === 0 ? <span className="text-xs text-mist">Attach sources in step 2 first.</span> : null}
                  {citations.map((c) => (
                    <label key={c.id} className="flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-xs text-ivory">
                      <input
                        type="checkbox"
                        checked={p.citationIds.includes(c.id)}
                        onChange={(e) =>
                          setPerspectives(
                            perspectives.map((x, j) =>
                              j === i ? { ...x, citationIds: e.target.checked ? [...x.citationIds, c.id] : x.citationIds.filter((id) => id !== c.id) } : x,
                            ),
                          )
                        }
                        className="accent-gold"
                      />
                      {c.reference}
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <button type="button" onClick={addPerspective} className="min-h-11 self-start rounded-full border border-gold px-4 text-sm text-gold">
              Add a school&apos;s perspective
            </button>
          </div>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 font-serif text-xl text-ivory">4 · Missing context (optional)</legend>
        <label className={label} htmlFor="st-viral">Text as it circulated</label>
        <textarea id="st-viral" dir="auto" className={input} rows={2} value={viralFragment} onChange={(e) => setViralFragment(e.target.value)} />
        <label className={label} htmlFor="st-passage">Complete source passage</label>
        <textarea id="st-passage" ref={passageRef} dir="auto" className={input} rows={5} value={sourcePassage} onChange={(e) => { setSourcePassage(e.target.value); setRange(null); }} />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const el = passageRef.current;
              if (el && el.selectionEnd > el.selectionStart) setRange([el.selectionStart, el.selectionEnd]);
            }}
            className="min-h-11 rounded-full border border-line px-4 text-sm text-ivory"
          >
            Mark selected text as the quoted part
          </button>
          <span className="text-xs text-mist" aria-live="polite">
            {range ? `Quoted part: characters ${range[0]}–${range[1]}` : "Select the quoted words in the passage, then press the button."}
          </span>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 font-serif text-xl text-ivory">5 · Narrative (optional)</legend>
        <label className={label} htmlFor="st-counter">Respectful counter-narrative</label>
        <textarea id="st-counter" dir="auto" className={input} rows={5} value={counter} onChange={(e) => setCounter(e.target.value)} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={citations.length === 0 || summary.length < 8} onClick={() => void draftCounter()} className="min-h-11 rounded-full border border-line px-4 text-sm text-ivory disabled:opacity-50">
            Draft from the attached sources with AI
          </button>
          {draftNote ? <span className="text-xs text-mist" aria-live="polite">{draftNote}</span> : null}
        </div>
        <label className="flex min-h-11 items-center gap-2 text-ivory">
          <input type="checkbox" checked={individualAct} onChange={(e) => setIndividualAct(e.target.checked)} className="accent-gold" />
          This claim blames the religion for an individual&apos;s act
        </label>
        {individualAct ? (
          <>
            <label className={label} htmlFor="st-ind">The person and the teaching</label>
            <textarea id="st-ind" dir="auto" className={input} rows={3} value={individualText} onChange={(e) => setIndividualText(e.target.value)} />
          </>
        ) : null}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label className={label} htmlFor="st-qa">Quote attributed to (fake-quote index)</label>
            <input id="st-qa" className={input} value={quoteAuthor} onChange={(e) => setQuoteAuthor(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={label} htmlFor="st-qt">Exact quote text</label>
            <input id="st-qt" dir="auto" className={input} value={quoteText} onChange={(e) => setQuoteText(e.target.value)} />
          </div>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-serif text-xl text-ivory">6 · Publishing</legend>
        {([
          ["misconception", "List in the public Misconception Library"],
          ["highSensitivity", "High sensitivity: require a second scholar's approval"],
          ["autoReply", "Allow the scanner to auto-reply with this verdict"],
        ] as const).map(([key, text]) => (
          <label key={key} className="flex min-h-11 items-center gap-2 text-ivory">
            <input type="checkbox" checked={flags[key]} onChange={(e) => setFlags({ ...flags, [key]: e.target.checked })} className="accent-gold" />
            {text}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col gap-3">
        {result.kind === "error" ? <p role="alert" className="text-crimson">{result.message}</p> : null}
        <button type="submit" disabled={result.kind === "busy"} className="min-h-12 self-start rounded-full bg-gold px-8 font-semibold text-obsidian disabled:opacity-60">
          {result.kind === "busy" ? "Publishing…" : alertId ? "Publish verdict and close alert" : "Publish verdict"}
        </button>
      </div>
    </form>
  );
}
