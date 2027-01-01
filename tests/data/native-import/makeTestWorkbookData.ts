/* oxlint-disable import/extensions -- Node needs source extensions. */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { DATE_WORKBOOKS } from "./dateWorkbooks.ts";
import { LAYOUT_WORKBOOKS } from "./layoutWorkbooks.ts";
import { makeWorkbookBytes } from "./makeWorkbookBytes.ts";
import { VALUE_WORKBOOKS } from "./valueWorkbooks.ts";
import type { Workbook } from "./workbookCells.ts";

/** The workbooks of this folder by name. */
const WORKBOOKS: Readonly<Record<string, Workbook>> = {
  ...DATE_WORKBOOKS,
  ...VALUE_WORKBOOKS,
  ...LAYOUT_WORKBOOKS,
};

/**
 * Writes the generated workbooks of this folder. Run it after changing a
 * sample, and then update `expected.json`, which the import tests read.
 */
export function makeTestWorkbookData(): void {
  Object.entries(WORKBOOKS).forEach(([name, workbook]) => {
    writeFileSync(
      path.join(import.meta.dirname, `${name}.xlsx`),
      makeWorkbookBytes(workbook),
    );
  });
}

if (import.meta.main) {
  makeTestWorkbookData();
}
