/** Guards the shared container width for stacking a data page. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { PAGE_STACKING_LIMIT } from "./PageStacking";

it("uses the same stacking width in page container queries", () => {
  // Vitest stubs CSS imports, so use the glob to find the source paths.
  const sheets = Object.keys(import.meta.glob("../../**/*.module.css"));
  const queries = sheets.flatMap((path) => {
    const source = readFileSync(new URL(path, import.meta.url), "utf8");
    return [
      ...source.matchAll(/@container\s+page\s*\(width\s*<\s*([\d.]+)px\s*\)/g),
    ].map(([, width]) => {
      return { path, width: Number(width) };
    });
  });
  expect(queries.length).toBeGreaterThan(0);
  expect(
    queries.filter(({ width }) => {
      return width !== PAGE_STACKING_LIMIT;
    }),
  ).toEqual([]);
});
