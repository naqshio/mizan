import { describe, expect, it } from "vitest";
import { formatSeconds, parseTimestamp, parseTranscript, sentenceCandidates } from "./transcript";

const SRT = `1
00:00:01,000 --> 00:00:04,500
They say the Quran was written

2
00:00:04,500 --> 00:00:08,000
three hundred years after the Prophet died, which proves it was changed.
`;

const VTT = `WEBVTT

NOTE generated captions

00:01.000 --> 00:03.000
<v Speaker>Hello everyone.</v>

00:03.000 --> 00:07.250
Islam forbids women from <b>ever</b> leaving the house without permission in every case.
`;

describe("parseTranscript", () => {
  it("parses SRT cues with timestamps", () => {
    const s = parseTranscript(SRT);
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ start: 1, end: 4.5, text: "They say the Quran was written" });
  });
  it("parses WebVTT and strips tags, headers and notes", () => {
    const s = parseTranscript(VTT);
    expect(s.map((x) => x.text)).toEqual(["Hello everyone.", "Islam forbids women from ever leaving the house without permission in every case."]);
    expect(s[1]?.end).toBe(7.25);
  });
  it("splits plain text into sentences", () => {
    expect(parseTranscript("One claim here. Another one!")).toHaveLength(2);
  });
});

describe("sentenceCandidates", () => {
  it("joins cues into checkable sentences with time ranges", () => {
    const c = sentenceCandidates(parseTranscript(SRT));
    expect(c).toHaveLength(1);
    expect(c[0]?.text).toContain("three hundred years");
    expect(c[0]?.start).toBe(1);
    expect(c[0]?.end).toBe(8);
  });
  it("drops short filler", () => {
    expect(sentenceCandidates(parseTranscript(VTT)).map((c) => c.text)).toEqual([
      "Islam forbids women from ever leaving the house without permission in every case.",
    ]);
  });
});

describe("timestamps", () => {
  it("parses hours, minutes and milliseconds", () => {
    expect(parseTimestamp("01:02:03,450")).toBeCloseTo(3723.45);
    expect(formatSeconds(75.9)).toBe("1:15");
  });
});
