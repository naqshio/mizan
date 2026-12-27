import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { crc32, createZip } from "./zip";

/** Reads entries back from the central directory, as an unzip tool would. */
function readZip(zip: Buffer): Record<string, string> {
  const eocd = zip.length - 22;
  expect(zip.readUInt32LE(eocd)).toBe(0x06054b50);
  const count = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  const out: Record<string, string> = {};
  for (let i = 0; i < count; i += 1) {
    expect(zip.readUInt32LE(p)).toBe(0x02014b50);
    const crc = zip.readUInt32LE(p + 16);
    const size = zip.readUInt32LE(p + 20);
    const nameLen = zip.readUInt16LE(p + 28);
    const local = zip.readUInt32LE(p + 42);
    const name = zip.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    const dataStart = local + 30 + zip.readUInt16LE(local + 26);
    const data = inflateRawSync(zip.subarray(dataStart, dataStart + size));
    expect(crc32(data)).toBe(crc);
    out[name] = data.toString("utf8");
    p += 46 + nameLen;
  }
  return out;
}

describe("zip", () => {
  it("computes standard CRC-32", () => {
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
  });

  it("round-trips entries including UTF-8 content", () => {
    const zip = createZip([
      { name: "manifest.json", data: '{"manifest_version":3}' },
      { name: "popup.js", data: "console.log('مرحبا');" },
    ]);
    expect(zip.subarray(0, 4).toString("hex")).toBe("504b0304");
    expect(readZip(zip)).toEqual({ "manifest.json": '{"manifest_version":3}', "popup.js": "console.log('مرحبا');" });
  });

  it("rejects path traversal names", () => {
    expect(() => createZip([{ name: "../evil", data: "x" }])).toThrow();
  });
});
