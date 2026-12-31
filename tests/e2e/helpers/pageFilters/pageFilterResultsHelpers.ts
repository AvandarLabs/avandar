/** Reading what the blocks of the page filter specs show. */
import { expect } from "../../fixtures/e2e.fixture";
import { MEDIUM_WAIT } from "../timeouts";
import { getPageFilterBlock } from "./pageFilterBlocksHelpers";
import type { Locator, Page } from "@playwright/test";

/** The last cell of each row of a table block, without its header. */
async function _readLastColumn(block: Locator): Promise<number[]> {
  // Read in one step: a table that is being redrawn takes rows away, and a
  // row asked about afterwards would be waited for.
  const cells = await block
    .getByRole("row")
    .filter({ has: block.page().getByRole("gridcell") })
    .evaluateAll((rows) => {
      return rows.map((row) => {
        const rowCells = row.querySelectorAll('[role="gridcell"]');
        return rowCells[rowCells.length - 1]?.textContent ?? "";
      });
    });
  return cells.map(Number);
}

/** Waits for the last column of a table block to read these values. */
export async function expectLastColumn({
  block,
  values,
}: {
  block: Locator;
  values: readonly number[];
}): Promise<void> {
  await expect
    .poll(
      async () => {
        return _readLastColumn(block);
      },
      { timeout: MEDIUM_WAIT },
    )
    .toEqual(values);
}

/** Waits for the chart's marks to name each county's share. */
export async function expectShares({
  page,
  shares,
}: {
  page: Page;
  shares: Readonly<Record<string, number>>;
}): Promise<void> {
  const marks = getPageFilterBlock({ page, name: "shares" }).getByRole("img", {
    name: /, share: /,
  });
  const rounded = Object.fromEntries(
    Object.entries(shares).map(([county, share]) => {
      return [county, Math.round(share)];
    }),
  );
  await expect
    .poll(
      async () => {
        // Read in one step: a chart that is being redrawn takes marks away.
        const labels = await marks.evaluateAll((elements) => {
          return elements.map((element) => {
            return element.getAttribute("aria-label") ?? "";
          });
        });
        return Object.fromEntries(
          labels.map((label) => {
            const [county, share] = label.split(", share: ");
            return [county, Math.round(Number.parseFloat(share!))];
          }),
        );
      },
      { timeout: MEDIUM_WAIT },
    )
    .toEqual(rounded);
}
