"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";

/**
 * Learner progress for anonymous visitors, kept in localStorage (R2.36). For each finished lesson
 * it stores the quiz answers, which the server re-checks before issuing a certificate.
 */
const PROGRESS_KEY = "mizan-course-progress-v2";
const CERT_KEY = "mizan-certificates";

type Answers = Record<string, number[]>;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface ProgressContext {
  courseSlug: string;
  courseTitle: string;
  lessonIds: readonly string[];
  done: Answers;
  record: (lessonId: string, answers: number[]) => void;
}

const Ctx = createContext<ProgressContext | null>(null);

export function useCourseProgress(): ProgressContext {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCourseProgress must be used inside CourseProgressProvider");
  return ctx;
}

export function CourseProgressProvider({
  courseSlug,
  courseTitle,
  lessonIds,
  children,
}: {
  courseSlug: string;
  courseTitle: string;
  lessonIds: readonly string[];
  children: ReactNode;
}) {
  const [done, setDone] = useState<Answers>({});

  useEffect(() => {
    setDone(readJson<Record<string, Answers>>(PROGRESS_KEY, {})[courseSlug] ?? {});
  }, [courseSlug]);

  const record = useCallback(
    (lessonId: string, answers: number[]) => {
      setDone((prev) => {
        const next = { ...prev, [lessonId]: answers };
        const all = readJson<Record<string, Answers>>(PROGRESS_KEY, {});
        all[courseSlug] = next;
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
        return next;
      });
    },
    [courseSlug],
  );

  const value = useMemo(() => ({ courseSlug, courseTitle, lessonIds, done, record }), [courseSlug, courseTitle, lessonIds, done, record]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function CourseProgressBar() {
  const { lessonIds, done } = useCourseProgress();
  const completed = lessonIds.filter((id) => done[id] !== undefined).length;
  const pct = lessonIds.length === 0 ? 0 : Math.round((completed / lessonIds.length) * 100);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between text-sm">
        <span className="text-ivory">Your progress</span>
        <span className="tabular-nums text-mist">
          {completed} of {lessonIds.length} lessons
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Course progress"
        className="h-2 overflow-hidden rounded-full bg-line"
      >
        <div className="h-full rounded-full bg-gold transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Completion control for lessons without a quiz. */
export function MarkLessonRead({ lessonId }: { lessonId: string }) {
  const { done, record } = useCourseProgress();
  const finished = done[lessonId] !== undefined;
  return (
    <button
      type="button"
      disabled={finished}
      onClick={() => record(lessonId, [])}
      className={`min-h-11 self-start rounded-full border px-5 text-sm ${finished ? "border-jade text-jade" : "border-gold text-gold"}`}
    >
      {finished ? "✓ Lesson complete" : "Mark lesson as complete"}
    </button>
  );
}

type ClaimState = { kind: "idle" } | { kind: "busy" } | { kind: "error"; message: string } | { kind: "done"; code: string };

export function CertificateClaim() {
  const { courseSlug, courseTitle, lessonIds, done } = useCourseProgress();
  const [state, setState] = useState<ClaimState>({ kind: "idle" });
  const [name, setName] = useState("");
  const completed = lessonIds.filter((id) => done[id] !== undefined).length;

  useEffect(() => {
    const code = readJson<Record<string, string>>(CERT_KEY, {})[courseSlug];
    if (code) setState({ kind: "done", code });
  }, [courseSlug]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState({ kind: "busy" });
    const answers = Object.fromEntries(lessonIds.map((id) => [id, done[id] ?? []]));
    const res = await fetch(`/api/v1/courses/${courseSlug}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, answers }),
    }).catch(() => null);
    const body = res ? ((await res.json().catch(() => null)) as { code?: string; detail?: string; issues?: { message: string }[] } | null) : null;
    if (!res?.ok || !body?.code) {
      setState({ kind: "error", message: body?.issues?.[0]?.message ?? body?.detail ?? "The certificate could not be issued." });
      return;
    }
    const certs = readJson<Record<string, string>>(CERT_KEY, {});
    certs[courseSlug] = body.code;
    localStorage.setItem(CERT_KEY, JSON.stringify(certs));
    setState({ kind: "done", code: body.code });
  }

  return (
    <section aria-labelledby="certificate-heading" className="flex flex-col gap-4 rounded-2xl border border-gold/60 bg-ink p-6">
      <h2 id="certificate-heading" className="font-serif text-2xl text-ivory">
        Certificate of completion
      </h2>
      {state.kind === "done" ? (
        <div className="flex flex-col gap-4">
          <p className="text-jade">✓ Certificate issued for {courseTitle}.</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- generated image */}
          <img src={`/api/og/certificate/${state.code}`} alt={`Your certificate for ${courseTitle}`} width={1600} height={1131} className="h-auto w-full rounded-xl border border-line" />
          <div className="flex flex-wrap gap-3">
            <a href={`/api/og/certificate/${state.code}?download=1`} download className="inline-flex min-h-12 items-center rounded-full bg-gold px-6 font-semibold text-obsidian">
              Download certificate
            </a>
            <a href={`/certificates/${state.code}`} className="inline-flex min-h-12 items-center rounded-full border border-line px-6 text-ivory">
              Verification page
            </a>
          </div>
          <p className="text-sm text-mist">
            Certificate ID <code className="text-ivory">{state.code}</code>. Anyone can check it on the verification page.
          </p>
        </div>
      ) : completed < lessonIds.length ? (
        <p className="text-mist">
          Finish all {lessonIds.length} lessons and answer every quiz correctly to unlock a verifiable NAQSHIO × MIZAN certificate.
          {lessonIds.length - completed} remaining.
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <p className="text-ivory">You have completed every lesson. Enter the name to print on your certificate.</p>
          <label htmlFor="cert-name" className="text-sm font-medium text-ivory">
            Name on the certificate
          </label>
          <input
            id="cert-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
            maxLength={80}
            autoComplete="name"
            dir="auto"
            className="min-h-11 rounded-md border border-line bg-obsidian px-3 text-ivory"
          />
          <p className="text-xs text-mist">The name and date are shown to anyone who has the certificate ID.</p>
          {state.kind === "error" ? (
            <p role="alert" className="text-sm text-crimson">
              {state.message}
            </p>
          ) : null}
          <button type="submit" disabled={state.kind === "busy"} className="min-h-12 self-start rounded-full bg-gold px-8 font-semibold text-obsidian disabled:opacity-60">
            {state.kind === "busy" ? "Issuing…" : "Claim my certificate"}
          </button>
        </form>
      )}
    </section>
  );
}
