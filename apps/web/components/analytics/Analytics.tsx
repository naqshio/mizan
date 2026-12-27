import Link from "next/link";
import { z } from "zod";
import type { NarrativeKind, PlatformRow, RegionRow, SeriesRow, SpikeRow } from "@mizan/shared";
import { loadPlatforms, loadRegions, loadSeries, loadSpikes, rangeForDays } from "@/lib/analytics/series";
import { sum } from "@/lib/analytics/chart";
import { PLATFORM_LABELS, formatCount } from "@/lib/labels";
import { createAnonSupabase } from "@/lib/supabase/server";
import { BarList } from "./BarList";
import { LiveRefresh } from "./LiveRefresh";
import { RegionHeatmap } from "./RegionHeatmap";
import { StackedArea } from "./StackedArea";

export const RANGES = { "24h": { days: 1, bucket: "hour" }, "7d": { days: 7, bucket: "day" }, "30d": { days: 30, bucket: "day" } } as const;
export type RangeKey = keyof typeof RANGES;

interface KindData {
  series: SeriesRow[];
  platforms: PlatformRow[];
  spikes: SpikeRow[];
}

async function loadKind(kind: NarrativeKind, range: RangeKey): Promise<KindData | null> {
  const supabase = createAnonSupabase();
  if (!supabase) return null;
  const r = rangeForDays(RANGES[range].days);
  try {
    const [series, platforms, spikes] = await Promise.all([
      loadSeries(supabase, kind, r, RANGES[range].bucket),
      loadPlatforms(supabase, kind, r),
      loadSpikes(supabase, kind),
    ]);
    return { series, platforms, spikes };
  } catch {
    return null;
  }
}

async function loadCategoryLabels(): Promise<Record<string, string>> {
  const supabase = createAnonSupabase();
  if (!supabase) return {};
  const { data } = await supabase.from("narrative_categories").select("slug, label");
  const rows = z.array(z.object({ slug: z.string(), label: z.record(z.string(), z.string()) })).catch([]).parse(data);
  return Object.fromEntries([...rows.map((r) => [r.slug, r.label.en ?? r.slug] as const), ["other", "Other (small categories)"], ["uncategorized", "Uncategorized"]]);
}

function Totals({ data }: { data: KindData }) {
  const detected = sum(data.series.map((s) => s.detected));
  const replied = sum(data.series.map((s) => s.replied));
  const verified = sum(data.series.map((s) => s.verified));
  return (
    <dl className="grid grid-cols-3 gap-3">
      {[
        ["Detected", detected],
        ["Auto-replied", replied],
        ["Matched to a verdict", verified],
      ].map(([label, value]) => (
        <div key={label} className="rounded-lg border border-line bg-ink p-4">
          <dt className="text-xs uppercase tracking-wider text-mist">{label}</dt>
          <dd className="font-serif text-3xl tabular-nums text-ivory">{formatCount(Number(value))}</dd>
        </div>
      ))}
    </dl>
  );
}

function Spikes({ spikes, labels }: { spikes: SpikeRow[]; labels: Record<string, string> }) {
  return (
    <BarList
      title="Trending in the last 24 hours"
      empty="0 categories with at least 5 detections in the last 24 hours."
      items={spikes.map((s) => ({
        key: s.category_slug,
        label: labels[s.category_slug] ?? s.category_slug,
        value: s.last_24h,
        secondary: s.ratio !== null ? [{ label: "× weekly average", value: s.ratio }] : [],
      }))}
    />
  );
}

function Panel({ id, title, intro, data, labels, unit }: { id: string; title: string; intro: string; data: KindData | null; labels: Record<string, string>; unit: string }) {
  return (
    <section aria-labelledby={`${id}-heading`} className="flex flex-col gap-6 rounded-2xl border border-line p-6">
      <header>
        <h3 id={`${id}-heading`} className="font-serif text-3xl text-ivory">{title}</h3>
        <p className="mt-1 text-mist">{intro}</p>
      </header>
      {data === null ? (
        <p className="rounded-lg border border-dashed border-line p-6 text-mist">
          Analytics are unavailable: the database is not connected on this deployment. No numbers are shown rather than
          placeholder numbers.
        </p>
      ) : (
        <>
          <Totals data={data} />
          {data.series.length === 0 ? (
            <p className="text-sm text-mist">The scanner has not recorded events in this period yet. Counts will appear after its next run.</p>
          ) : null}
          <StackedArea rows={data.series} labels={labels} title={`${title}: detections over time`} unit={unit} />
          <div className="grid gap-6 md:grid-cols-2">
            <BarList
              title="Platform distribution"
              empty="0 platforms with at least 5 detections in this period."
              items={data.platforms.map((p) => ({
                key: p.platform,
                label: PLATFORM_LABELS[p.platform],
                value: p.detected,
                secondary: [
                  { label: "replied", value: p.replied },
                  { label: "verified", value: p.verified },
                ],
              }))}
            />
            <Spikes spikes={data.spikes} labels={labels} />
          </div>
        </>
      )}
    </section>
  );
}

/** Act III: dual public analytics fed only by aggregate RPCs (R3.1-R3.7). */
export async function Analytics({ range }: { range: RangeKey }) {
  const [radar, pulse, labels, regions] = await Promise.all([
    loadKind("misinformation", range),
    loadKind("islamophobia", range),
    loadCategoryLabels(),
    (async (): Promise<RegionRow[] | null> => {
      const supabase = createAnonSupabase();
      if (!supabase) return null;
      return loadRegions(supabase, rangeForDays(RANGES[range].days)).catch(() => null);
    })(),
  ]);

  return (
    <section id="radar" aria-labelledby="radar-heading" className="relative z-10 bg-obsidian">
      <LiveRefresh />
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-24">
        <header className="flex flex-col gap-4">
          <p className="text-sm uppercase tracking-[0.3em] text-gold">Act III · Intelligence</p>
          <h2 id="radar-heading" className="font-serif text-4xl text-ivory md:text-5xl">What the scanner is seeing</h2>
          <p className="max-w-3xl text-mist">
            Live aggregates from the MIZAN scanner. Only counts are public: no post text, links or account identities.
            Categories with fewer than 5 events in an interval are merged into “Other”.
          </p>
          <nav aria-label="Time range" className="flex gap-2">
            {(Object.keys(RANGES) as RangeKey[]).map((k) => (
              <Link
                key={k}
                href={`/?range=${k}#radar`}
                scroll={false}
                aria-current={k === range ? "true" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm ${k === range ? "border-gold bg-gold text-obsidian" : "border-line text-ivory"}`}
              >
                {k}
              </Link>
            ))}
          </nav>
        </header>
        <Panel
          id="radar-mis"
          title="Global Narrative and Misinformation Radar"
          intro="For journalists and researchers: fabricated quotes, misquoted verses and history out of context, by platform and region."
          data={radar}
          labels={labels}
          unit="detections"
        />
        {regions === null ? null : <RegionHeatmap rows={regions} />}
        <Panel
          id="radar-pulse"
          title="Islamophobia and Ummah Pulse"
          intro="Active anti-Muslim narrative categories: detected, answered with a verified reply, and matched to scholar verdicts."
          data={pulse}
          labels={labels}
          unit="detections"
        />
      </div>
    </section>
  );
}
