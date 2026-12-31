import { expect, test } from "./fixtures/e2e.fixture";
import {
  describeLayout,
  dragBlock,
  dragMouse,
  getColumnWidths,
  getPointIn,
  makeSampleGadgets,
} from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Page } from "@playwright/test";

/** What a block is: the kind of a gadget, or else its type. */
function _getKind(block: DataPageDocument.Block): string {
  return block.type === "gadget" ? String(block.kind) : block.type;
}

type RowOptions = Readonly<{ page: Page; name: string }>;

/** Adds a block where the caret is, by typing its name. */
async function _addByName({ page, name }: RowOptions): Promise<void> {
  await page.keyboard.type(`/${name}`);
  await page.keyboard.press("Enter");
}

/**
 * Deletes the row being worked in. Selecting everything would not do, because
 * deleting a selection keeps the gadgets in it.
 */
async function _deleteRow(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  await expect(page.locator("[data-page-row]")).toHaveCount(0);
}

/** The heights of all gadgets on screen, from the start of a row to its end. */
async function _getGadgetHeights(page: Page): Promise<number[]> {
  return page.locator("[data-page-gadget]").evaluateAll((gadgets) => {
    return gadgets.map((gadget) => {
      return Math.round(gadget.getBoundingClientRect().height);
    });
  });
}

/** The ready-made rows' names, and the columns each one makes. */
const ROW_NAMES = [
  {
    language: "fr",
    names: [
      ["Deux colonnes égales", 2],
      ["Deux tiers, un tiers", 2],
      ["Quatre nombres", 4],
      ["Carte et deux graphiques", 2],
    ],
  },
  {
    language: "pt",
    names: [
      ["Duas colunas iguais", 2],
      ["Dois terços, um terço", 2],
      ["Quatro números", 4],
      ["Mapa e dois gráficos", 2],
    ],
  },
] as const;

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

  test("ready-made rows come with spots to fill", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, { e2eWorkerDb });
    const spots = page.getByRole("toolbar", { name: "Fill this spot" });
    const getColumns = async () => {
      const [row] = (await devPage.read()).blocks;
      return row?.type === "row"
        ? row.columns.map(({ width, blocks }) => {
            return [width, blocks.map(_getKind)];
          })
        : [];
    };
    await page.getByLabel("Page content").focus();

    await _addByName({ page, name: "two equal" });
    expect(await getColumns()).toEqual([
      [600, ["paragraph"]],
      [600, ["paragraph"]],
    ]);
    await expect(spots).toHaveCount(2);
    await expect(spots.nth(0).getByRole("button").first()).toHaveText("Text");
    await spots.nth(1).getByRole("button", { name: "Chart" }).click();
    await page.keyboard.press("Escape");
    await expect(spots).toHaveCount(1);
    await spots.getByRole("button", { name: "Text" }).click();
    await page.keyboard.type("What the chart says");
    await expect(spots).toHaveCount(0);
    expect(await getColumns()).toEqual([
      [600, ["paragraph"]],
      [600, ["chart"]],
    ]);

    await _deleteRow(page);
    await _addByName({ page, name: "two thirds" });
    expect(await getColumns()).toEqual([
      [800, ["paragraph"]],
      [400, ["paragraph"]],
    ]);

    await _deleteRow(page);
    await _addByName({ page, name: "four numbers" });
    expect(await getColumns()).toEqual(
      Array.from({ length: 4 }, () => {
        return [300, ["number"]];
      }),
    );

    await _deleteRow(page);
    await _addByName({ page, name: "map and two" });
    expect(await getColumns()).toEqual([
      [600, ["map"]],
      [600, ["chart", "chart"]],
    ]);
  });

  test("four empty numbers show what to choose without scrolling", async ({
    page,
    e2eWorkerDb,
  }) => {
    await openDevDataPage(page, { e2eWorkerDb });
    await page.getByLabel("Page content").focus();

    await _addByName({ page, name: "four numbers" });
    await expect(
      page.getByRole("button", { name: "Ask in your own words" }),
    ).toHaveCount(4);

    // How much of each setup card is out of sight.
    const hidden = await page
      .getByText("Which number?")
      .evaluateAll((titles) => {
        return titles.map((title) => {
          const card = title.parentElement!;
          return card.scrollHeight - card.clientHeight;
        });
      });
    expect(hidden).toEqual([0, 0, 0, 0]);
    expect(new Set(await _getGadgetHeights(page)).size).toBe(1);
  });

  test("a row stays level, in whatever order it is filled", async ({
    page,
    e2eWorkerDb,
  }) => {
    await openDevDataPage(page, { e2eWorkerDb });
    const spots = page.getByRole("toolbar", { name: "Fill this spot" });
    const fillFirstSpot = async (name: string) => {
      await spots.first().getByRole("button", { name }).click();
      await page.keyboard.press("Escape");
    };
    await page.getByLabel("Page content").focus();

    await _addByName({ page, name: "two equal" });
    await fillFirstSpot("Chart");
    const [chartHeight] = await _getGadgetHeights(page);
    await fillFirstSpot("Map");
    const [grown, mapHeight] = await _getGadgetHeights(page);
    expect(mapHeight).toBeGreaterThan(chartHeight!);
    expect(grown).toBe(mapHeight);

    await page.keyboard.press("ControlOrMeta+z");
    expect(await _getGadgetHeights(page)).toEqual([chartHeight]);
    await expect(spots).toHaveCount(1);

    await _deleteRow(page);
    await _addByName({ page, name: "two equal" });
    await fillFirstSpot("Map");
    await fillFirstSpot("Chart");
    expect(await _getGadgetHeights(page)).toEqual([mapHeight, mapHeight]);

    await _deleteRow(page);
    await _addByName({ page, name: "two equal" });
    await fillFirstSpot("Map");
    await spots.getByRole("button", { name: "Text" }).click();
    await _addByName({ page, name: "chart" });
    await page.keyboard.press("Escape");
    expect(await _getGadgetHeights(page)).toEqual([mapHeight, mapHeight]);
  });

  test("a gadget dropped into an empty column lines up", async ({
    page,
    e2eWorkerDb,
  }) => {
    const [tall, moved] = makeSampleGadgets(["tall", "moved"]);
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "row",
          id: "row",
          columns: [
            { id: "column-1", width: 600, blocks: [{ ...tall, height: 300 }] },
            {
              id: "column-2",
              width: 600,
              blocks: [{ type: "paragraph", id: "blank", content: [] }],
            },
          ],
        },
        moved!,
      ],
    });
    const spot = page.getByRole("toolbar", { name: "Fill this spot" });

    await dragBlock(page, {
      block: page.locator("[data-page-gadget]").nth(1),
      getTarget: () => {
        return getPointIn(spot, { x: 0.5, y: 0.5 });
      },
    });

    const [row] = describeLayout((await devPage.read()).blocks);
    expect(row).toEqual({ row: [["tall"], ["moved"]] });
    expect(await _getGadgetHeights(page)).toEqual([300, 300]);
  });

  ROW_NAMES.forEach(({ language, names }) => {
    test(`ready-made rows are found by their whole name in ${language}`, async ({
      page,
      e2eWorkerDb,
    }) => {
      await openDevDataPage(page, { e2eWorkerDb, language });
      await page.locator(".ProseMirror[contenteditable]").focus();

      await names.reduce(async (previous, [name, columnCount]) => {
        await previous;
        await _addByName({ page, name });
        await expect(page.locator("[data-page-column]")).toHaveCount(
          columnCount,
        );
        await _deleteRow(page);
      }, Promise.resolve());
    });
  });
});
