import "server-only";
import { EngineeringTelemetry } from "@mizan/shared";
import { createAnonSupabase } from "@/lib/supabase/server";

export async function loadTelemetry(): Promise<EngineeringTelemetry | null> {
  const supabase = createAnonSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("engineering_telemetry");
  if (error) return null;
  const parsed = EngineeringTelemetry.safeParse(data);
  return parsed.success ? parsed.data : null;
}
