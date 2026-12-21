import { strToU8, zipSync, Zip, ZipDeflate } from "fflate";
import { expect, it, vi } from "vitest";
import { readXlsxPart } from "../xlsxXml";

function _paddedZip(padding: number) {
  const zip = zipSync({ "sheet.xml": strToU8("<worksheet/>") });
  const view = new DataView(zip.buffer);
  const directory = view.getUint32(zip.length - 6, true);
  const compressed = view.getUint32(directory + 20, true);
  const bytes = new Uint8Array(zip.length + padding);
  bytes.set(zip.subarray(0, directory));
  bytes.set(zip.subarray(directory), directory + padding);
  const result = new DataView(bytes.buffer);
  result.setUint32(18, compressed + padding, true);
  result.setUint32(directory + padding + 20, compressed + padding, true);
  result.setUint32(bytes.length - 6, directory + padding, true);
  return { bytes, compressedSize: compressed + padding };
}

it.each([1, 256 * 1024])(
  "rejects trailing whole DEFLATE bytes (%s) in the first input chunk",
  (padding) => {
    const { bytes, compressedSize } = _paddedZip(padding);
    const slices = vi.spyOn(Uint8Array.prototype, "subarray");
    try {
      expect(() => {
        return readXlsxPart(bytes, "sheet.xml");
      }).toThrow();
      const inputChunks = slices.mock.contexts.filter((context) => {
        return (
          context instanceof Uint8Array &&
          context.buffer === bytes.buffer &&
          context.length === compressedSize
        );
      });
      expect(inputChunks.length).toBeLessThanOrEqual(1);
    } finally {
      slices.mockRestore();
    }
  },
);

it("accepts a final byte containing nonzero unused padding bits", () => {
  const bytes = zipSync({ "sheet.xml": strToU8("") });
  const view = new DataView(bytes.buffer);
  const start = 30 + view.getUint16(26, true) + view.getUint16(28, true);
  expect(bytes.slice(start, start + 2)).toEqual(new Uint8Array([3, 0]));
  bytes[start + 1] = 0x80;
  expect(readXlsxPart(bytes, "sheet.xml")).toEqual(new Uint8Array());
});

it("inflates a selected ZIP member written with a data descriptor", () => {
  const chunks: Uint8Array[] = [];
  const zip = new Zip((error, chunk) => {
    if (error) {
      throw error;
    }
    chunks.push(chunk);
  });
  const entry = new ZipDeflate("sheet.xml");
  const content = strToU8("<worksheet/>".repeat(20000));
  zip.add(entry);
  entry.push(content, true);
  zip.end();
  const bytes = new Uint8Array(
    chunks.reduce((length, chunk) => {
      return length + chunk.length;
    }, 0),
  );
  let offset = 0;
  chunks.forEach((chunk) => {
    bytes.set(chunk, offset);
    offset += chunk.length;
  });
  expect(new DataView(bytes.buffer).getUint16(6, true) & 8).toBe(8);
  expect(readXlsxPart(bytes, "sheet.xml")).toEqual(content);
});
