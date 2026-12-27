import { describe, expect, it } from "vitest";
import { chooseStoryMode, type DeviceSignals } from "./capabilities";

const capable: DeviceSignals = { reducedMotion: false, webgl: true, deviceMemoryGb: 8, saveData: false, lowBandwidthPreference: false };

describe("chooseStoryMode", () => {
  it("uses 3D on capable devices", () => {
    expect(chooseStoryMode(capable)).toBe("motion3d");
  });
  it("respects reduced motion", () => {
    expect(chooseStoryMode({ ...capable, reducedMotion: true })).toBe("static");
  });
  it("respects Save-Data and the text-only preference", () => {
    expect(chooseStoryMode({ ...capable, saveData: true })).toBe("static");
    expect(chooseStoryMode({ ...capable, lowBandwidthPreference: true })).toBe("static");
  });
  it("drops 3D without WebGL or on low-memory devices", () => {
    expect(chooseStoryMode({ ...capable, webgl: false })).toBe("motion");
    expect(chooseStoryMode({ ...capable, deviceMemoryGb: 2 })).toBe("motion");
  });
});
