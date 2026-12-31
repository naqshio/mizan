import { ScannerIntelligenceView } from "@/components/admin/ScannerIntelligenceView";
import { requireRole } from "@/lib/auth";
import { parseDays } from "@/lib/scanner/intelligence";
import { loadIntelligence } from "@/lib/scanner/intelligence-data";

export const metadata = { title: "Scanner intelligence · MIZAN" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ScholarScannerIntelligencePage({ searchParams }: Props) {
  const user = await requireRole("scholar");
  const days = parseDays((await searchParams).days);
  return <ScannerIntelligenceView result={await loadIntelligence(days, user.id)} days={days} basePath="/scholar/scanner-intelligence" />;
}
