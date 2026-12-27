/** Decides how the Act I story renders on this device (R1.4, R1.5, R2.32). */
export type StoryMode = "motion3d" | "motion" | "static";

export interface DeviceSignals {
  reducedMotion: boolean;
  webgl: boolean;
  deviceMemoryGb: number | null;
  saveData: boolean;
  lowBandwidthPreference: boolean;
}

export function chooseStoryMode(s: DeviceSignals): StoryMode {
  if (s.reducedMotion || s.lowBandwidthPreference || s.saveData) return "static";
  if (!s.webgl || (s.deviceMemoryGb !== null && s.deviceMemoryGb < 4)) return "motion";
  return "motion3d";
}

interface NavigatorSignals {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

/** Reads signals in the browser. Safe to call only on the client. */
export function readDeviceSignals(): DeviceSignals {
  const nav = navigator as Navigator & NavigatorSignals;
  let webgl = false;
  try {
    const canvas = document.createElement("canvas");
    webgl = Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    webgl = false;
  }
  return {
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    webgl,
    deviceMemoryGb: typeof nav.deviceMemory === "number" ? nav.deviceMemory : null,
    saveData: nav.connection?.saveData === true,
    lowBandwidthPreference: document.cookie.split("; ").includes("mizan-lb=1"),
  };
}
