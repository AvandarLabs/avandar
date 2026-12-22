import { expect, it } from "vitest";
import { makeXlsxCsvWriter } from "./makeXlsxCsvWriter";

it("bounds the encoded byte total, including multibyte Unicode and the final chunk", () => {
  const writer = makeXlsxCsvWriter(8);
  writer.append("😀😀");
  expect(writer.finish().size).toBe(8);
  const oversized = makeXlsxCsvWriter(8);
  oversized.append("😀😀a");
  expect(() => {
    return oversized.finish();
  }).toThrow("exceeds");
});
