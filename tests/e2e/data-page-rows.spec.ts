import { expect, test } from "./fixtures/e2e.fixture";
import { createLayoutPage } from "./helpers/createLayoutPage";
import {
  dragMouse,
  getColumnWidths,
  getPointIn,
  makeSampleGadgets,
} from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { LayoutPage } from "./helpers/createLayoutPage";
import type { Page } from "@playwright/test";

/** A row of gadgets with these widths, whose ids start with its own. */
function _makeRow({ id, widths }: { id: string; widths: readonly number[] }) {
  return {
    type: "row",
    id,
    columns: widths.map((width, index) => {
      const column = `${id}-${index}`;
      return {
        id: column,
        width,
        blocks: makeSampleGadgets([`${column}-gadget`]),
      };
    }),
  };
}

/** A gap of a row, by the column it comes before. */
type GapPlace = { row: "above" | "below"; column: number };

type LinedUp = {
  layout: LayoutPage;
  dragged: GapPlace;
  target: GapPlace;
  rtl?: boolean;
};

/** Where a column starts to be read, on screen. */
async function _getEdge(
  options: Readonly<{ layout: LayoutPage; place: GapPlace; rtl?: boolean }>,
): Promise<number> {
  const { layout, place, rtl } = options;
  const column = layout
    .getBlock(place.row)
    .locator(":scope > [data-page-column]")
    .nth(place.column);
  return (await getPointIn(column, { x: rtl ? 1 : 0, y: 0 })).x;
}

/** How far apart the edges of two columns are on screen. */
async function _getEdgeDistance(options: Readonly<LinedUp>): Promise<number> {
  const { dragged, target } = options;
  const edge = await _getEdge({ ...options, place: dragged });
  return Math.abs(edge - (await _getEdge({ ...options, place: target })));
}

function _getGap({ layout, dragged }: Readonly<LinedUp>) {
  return layout
    .getBlock(dragged.row)
    .getByRole("separator")
    .nth(dragged.column - 1);
}

/** Drags a gap until its column is a few pixels past another row's. */
async function _dragInLine({
  page,
  ...options
}: Readonly<LinedUp & { page: Page }>): Promise<void> {
  const { dragged, target } = options;
  const from = await getPointIn(_getGap(options), { x: 0.5, y: 0.5 });
  const edge = await _getEdge({ ...options, place: dragged });
  const targetEdge = await _getEdge({ ...options, place: target });
  await dragMouse(page, {
    from,
    to: { x: from.x + targetEdge - edge + 4, y: from.y },
  });
}

test.describe("Data page: rows that line up", () => {
  test("a gap stops on the edge of a column in the row above", async ({
    page,
    e2eWorkerDb,
  }) => {
    const [a, b, c, d] = makeSampleGadgets(["a", "b", "c", "d"]);
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "row",
          id: "row-1",
          columns: [
            { id: "column-1", width: 505, blocks: [a] },
            { id: "column-2", width: 695, blocks: [b] },
          ],
        },
        {
          type: "row",
          id: "row-2",
          columns: [
            { id: "column-3", width: 700, blocks: [c] },
            { id: "column-4", width: 500, blocks: [d] },
          ],
        },
      ],
    });
    const gaps = page.getByRole("separator", { name: /Column width/ });
    const dragNear = async () => {
      const above = await getPointIn(gaps.nth(0), { x: 0.5, y: 0.5 });
      const from = await getPointIn(gaps.nth(1), { x: 0.5, y: 0.5 });
      await dragMouse(page, { from, to: { x: above.x + 4, y: from.y } });
    };
    const getWidths = async () => {
      return getColumnWidths((await devPage.read()).blocks);
    };

    await dragNear();
    expect(await getWidths()).toEqual([
      [505, 695],
      [505, 695],
    ]);

    await page.keyboard.press("ControlOrMeta+z");
    await page.keyboard.down("Alt");
    await dragNear();
    await page.keyboard.up("Alt");
    const width = (await getWidths())[1]![0]!;
    expect(width).toBeGreaterThan(505);
    expect(width).toBeLessThan(520);

    // The row above lines up with the one below it in the same way.
    await page.keyboard.press("ControlOrMeta+z");
    const below = await getPointIn(gaps.nth(1), { x: 0.5, y: 0.5 });
    const from = await getPointIn(gaps.nth(0), { x: 0.5, y: 0.5 });
    await dragMouse(page, { from, to: { x: below.x - 4, y: from.y } });
    expect(await getWidths()).toEqual([
      [700, 500],
      [700, 500],
    ]);
  });

  test("a gap lines up on screen with a row of four columns", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        _makeRow({ id: "above", widths: [300, 300, 300, 300] }),
        _makeRow({ id: "below", widths: [600, 600] }),
      ],
    });
    const layout = createLayoutPage({ page, devPage });
    const dragged: GapPlace = { row: "below", column: 1 };
    const quarter: LinedUp = {
      layout,
      dragged,
      target: { row: "above", column: 1 },
    };
    const threeQuarters: LinedUp = {
      ...quarter,
      target: { row: "above", column: 3 },
    };
    const getBelow = async () => {
      return (await layout.getWidths())[1];
    };

    // The arrow keys stop on the row above, and so does a drag.
    await _getGap(quarter).focus();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    expect(await getBelow()).toEqual([300, 900]);
    expect(await _getEdgeDistance(quarter)).toBeLessThan(1);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    expect(await getBelow()).toEqual([600, 600]);

    await _dragInLine({ page, ...quarter });
    expect(await getBelow()).toEqual([300, 900]);
    expect(await _getEdgeDistance(quarter)).toBeLessThan(1);

    await _dragInLine({ page, ...threeQuarters });
    expect(await getBelow()).toEqual([900, 300]);
    expect(await _getEdgeDistance(threeQuarters)).toBeLessThan(1);
  });

  test("a gap lines up with another gap of a three column row", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        _makeRow({ id: "above", widths: [150, 150, 900] }),
        _makeRow({ id: "below", widths: [600, 300, 300] }),
      ],
    });
    const layout = createLayoutPage({ page, devPage });
    const second: LinedUp = {
      layout,
      dragged: { row: "below", column: 1 },
      target: { row: "above", column: 2 },
    };

    await _dragInLine({ page, ...second });
    expect((await layout.getWidths())[1]).toEqual([300, 600, 300]);
    expect(await _getEdgeDistance(second)).toBeLessThan(1);
  });

  test("an Arabic gap lines up on screen with the row above", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      language: "ar",
      blocks: [
        _makeRow({ id: "above", widths: [300, 300, 300, 300] }),
        _makeRow({ id: "below", widths: [600, 600] }),
      ],
    });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const layout = createLayoutPage({ page, devPage });
    const quarter: LinedUp = {
      layout,
      dragged: { row: "below", column: 1 },
      target: { row: "above", column: 1 },
      rtl: true,
    };

    await _dragInLine({ page, ...quarter });
    expect((await layout.getWidths())[1]).toEqual([300, 900]);
    expect(await _getEdgeDistance(quarter)).toBeLessThan(1);
  });
});
