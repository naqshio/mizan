import { ScannerIntelligenceView } from "@/components/admin/ScannerIntelligenceView";
import { requireRole } from "@/lib/auth";
import { parseDays } from "@/lib/scanner/intelligence";
import { loadIntelligence } from "@/lib/scanner/intelligence-data";

export const metadata = { title: "Scanner intelligence · MIZAN" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ScannerIntelligencePage({ searchParams }: Props) {
  // The layout already requires a super admin; scholars use the same view at /scholar/scanner-intelligence.
  const user = await requireRole("scholar");
  const days = parseDays((await searchParams).days);
  return <ScannerIntelligenceView result={await loadIntelligence(days, user.id)} days={days} basePath="/admin/scanner-intelligence" />;
}
