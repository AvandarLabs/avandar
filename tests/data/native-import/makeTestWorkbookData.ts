/* oxlint-disable import/extensions -- Node needs source extensions. */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { DATE_WORKBOOKS } from "./dateWorkbooks.constants.ts";
import { LAYOUT_WORKBOOKS } from "./layoutWorkbooks.constants.ts";
import { makeWorkbookBytes } from "./makeWorkbookBytes.ts";
import { VALUE_WORKBOOKS } from "./valueWorkbooks.constants.ts";

/**
 * Writes the generated workbooks of this folder. Run it after changing a
 * sample, and then update `expected.json`, which the import tests read.
 */
export function makeTestWorkbookData(): void {
  Object.entries({
    ...DATE_WORKBOOKS,
    ...VALUE_WORKBOOKS,
    ...LAYOUT_WORKBOOKS,
  }).forEach(([name, workbook]) => {
    writeFileSync(
      path.join(import.meta.dirname, `${name}.xlsx`),
      makeWorkbookBytes(workbook),
    );
  });
}

if (import.meta.main) {
  makeTestWorkbookData();
}
