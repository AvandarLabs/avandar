import { expect, test } from "./fixtures/e2e.fixture";
import { createLayoutPage } from "./helpers/createLayoutPage";
import {
  dragMouse,
  getColumnWidths,
  getPointIn,
} from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { Page } from "@playwright/test";

function _makeCompactScrollColumns() {
  return Array.from({ length: 20 }, (_, index) => {
    const block =
      index === 19
        ? {
            type: "list",
            id: "wide-list",
            list: {
              ordered: false,
              items: [{ content: [{ type: "text", text: "i" }] }],
            },
          }
        : {
            type: "paragraph",
            id: `text-${index}`,
            content: [{ type: "text", text: "i" }],
          };
    return { id: `column-${index}`, width: 60, blocks: [block] };
  });
}

async function _verifyScrolledCompactColumn(options: {
  page: Page;
  e2eWorkerDb: E2EWorkerDb;
  language: "ar" | undefined;
}): Promise<void> {
  const { page, e2eWorkerDb, language } = options;
  const rtl = language === "ar";
  const direction = rtl ? -1 : 1;
  await page.setViewportSize({ width: 1440, height: 900 });
  const devPage = await openDevDataPage(page, {
    e2eWorkerDb,
    language,
    blocks: [
      { type: "row", id: "scroll-row", columns: _makeCompactScrollColumns() },
    ],
  });
  const layout = createLayoutPage({ page, devPage });
  const column = layout.getBlock("column-19");
  const content = column.locator("[data-page-column-content]");
  const list = layout.getBlock("wide-list");
  const grip = page
    .locator('[data-block-handles="inner"]')
    .getByRole("button", { name: rtl ? "تحريك وخيارات" : "Move and options" });
  const columnBefore = await column.boundingBox();
  const listBefore = (await list.boundingBox())!;
  const pointer = await getPointIn(content, { x: 0.5, y: 0.35 });
  await page.mouse.move(pointer.x, pointer.y);
  await expect(grip).toBeVisible();
  await page.mouse.wheel(direction * 10, 0);
  await expect
    .poll(async () => {
      return (listBefore.x - (await list.boundingBox())!.x) * direction;
    })
    .toBeGreaterThan(8);
  expect(await column.boundingBox()).toEqual(columnBefore);
  await page.mouse.move(0, 0);
  await expect(grip).toBeHidden();
  await page.mouse.move(pointer.x, pointer.y);
  await expect(grip).toBeVisible();
  await _verifyCompactTargets({ page, layout, column, grip, rtl });
}

type VerifyCompactTargetsOptions = {
  page: Page;
  layout: ReturnType<typeof createLayoutPage>;
  column: ReturnType<Page["locator"]>;
  grip: ReturnType<Page["locator"]>;
  rtl: boolean;
};

async function _verifyCompactTargets(
  options: VerifyCompactTargetsOptions,
): Promise<void> {
  const { page, layout, column, grip, rtl } = options;
  const direction = rtl ? -1 : 1;
  const gap = column.getByRole("separator");
  const gripPoint = await getPointIn(grip, { x: 0.5, y: 0.5 });
  const { x: gapX } = await getPointIn(gap, {
    x: rtl ? 0.35 : 0.65,
    y: 0.5,
  });
  const gapPoint = { x: gapX, y: gripPoint.y };
  await page.mouse.move(gapPoint.x, gapPoint.y);
  expect(
    await gap.evaluate((separator, { x, y }) => {
      const hit = document.elementFromPoint(x, y);
      return hit === separator
        ? "separator"
        : hit?.closest("button")?.getAttribute("aria-label");
    }, gapPoint),
  ).toBe("separator");
  await page.mouse.move(gripPoint.x, gripPoint.y);
  expect(
    await grip.evaluate((button, { x, y }) => {
      return button.contains(document.elementFromPoint(x, y));
    }, gripPoint),
  ).toBe(true);
  await page.mouse.click(gripPoint.x, gripPoint.y);
  await expect(
    page.getByRole("menu", { name: rtl ? "خيارات الكتلة" : "Block options" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await dragMouse(page, {
    from: gapPoint,
    to: { x: gapPoint.x + 4 * direction, y: gapPoint.y },
  });
  const resized = (await layout.getWidths())[0]!;
  expect(resized[18]).toBeGreaterThan(60);
  expect(resized[18]! + resized[19]!).toBe(120);
}

test.describe("Data page: dense rows and RTL gaps", () => {
  test("an Arabic short row keeps its column gap and inner grip reachable", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      language: "ar",
      blocks: [
        {
          type: "row",
          id: "row",
          columns: [
            {
              id: "left",
              width: 600,
              blocks: [
                {
                  type: "paragraph",
                  id: "left-text",
                  content: [{ type: "text", text: "Left" }],
                },
              ],
            },
            {
              id: "right",
              width: 600,
              blocks: [
                {
                  type: "paragraph",
                  id: "right-text",
                  content: [{ type: "text", text: "Right" }],
                },
              ],
            },
          ],
        },
      ],
    });
    const gap = page.getByRole("separator", { name: /عرض العمود/ });
    for (const x of [0.05, 0.25, 0.5, 0.75, 0.95]) {
      const point = await getPointIn(gap, { x, y: 0.5 });
      await page.mouse.move(point.x, point.y);
      expect(
        await page.evaluate(({ x: px, y: py }) => {
          return document.elementFromPoint(px, py)?.getAttribute("role");
        }, point),
      ).toBe("separator");
    }
    const firstBlock = page.locator('[data-tile-id="left-text"]');
    const secondBlock = page.locator('[data-tile-id="right-text"]');
    await secondBlock.hover();
    const innerGrip = page
      .locator('[data-block-handles="inner"]')
      .getByRole("button", { name: "تحريك وخيارات" });
    await expect(innerGrip).toBeVisible();
    const gripBounds = (await innerGrip.boundingBox())!;
    const blockBounds = (await secondBlock.boundingBox())!;
    const gapBounds = (await gap.boundingBox())!;
    const firstBounds = (await firstBlock.boundingBox())!;
    expect(gapBounds.width).toBe(32);
    expect(gripBounds.width).toBe(24);
    expect(Math.abs(firstBounds.width - blockBounds.width)).toBeLessThan(1);
    expect(gapBounds.x + gapBounds.width).toBeLessThanOrEqual(firstBounds.x);
    expect(blockBounds.x + blockBounds.width).toBeLessThanOrEqual(gripBounds.x);
    expect(gripBounds.x + gripBounds.width).toBeLessThanOrEqual(gapBounds.x);
    await innerGrip.click();
    await expect(
      page.getByRole("menu", { name: "خيارات الكتلة" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");

    const from = await getPointIn(gap, { x: 0.9, y: 0.5 });
    // A share of a row is of its width and one more gutter.
    const gutter = firstBounds.x - blockBounds.x - blockBounds.width;
    const sharedWidth = firstBounds.width + blockBounds.width + 2 * gutter;
    const to = { x: from.x - sharedWidth / 6 - 5, y: from.y };
    await dragMouse(page, { from, to });
    expect(getColumnWidths((await devPage.read()).blocks)).toEqual([
      [800, 400],
    ]);
    const firstAfter = (await firstBlock.boundingBox())!;
    const secondAfter = (await secondBlock.boundingBox())!;
    expect(
      Math.abs(firstAfter.width - 2 * secondAfter.width - gutter),
    ).toBeLessThan(1);
  });

  test("six columns fit inside nested callouts on a desktop page", async ({
    page,
    e2eWorkerDb,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const columns = Array.from({ length: 6 }, (_, index) => {
      return {
        id: `column-${index}`,
        width: 200,
        blocks: [
          {
            type: "paragraph",
            id: `text-${index}`,
            content: [{ type: "text", text: "Word" }],
          },
        ],
      };
    });
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "container",
          id: "outer",
          surface: "info",
          maxWidth: "narrow",
          blocks: [
            {
              type: "container",
              id: "inner",
              surface: "info",
              blocks: [{ type: "row", id: "nested", columns }],
            },
          ],
        },
      ],
    });
    const layout = createLayoutPage({ page, devPage });
    const row = layout.getBlock("nested");
    const rowBounds = (await row.boundingBox())!;
    expect(rowBounds.width).toBeLessThan(380);
    const blocks = row.locator("[data-page-column] p");
    await expect(blocks).toHaveCount(6);
    const first = (await blocks.first().boundingBox())!;
    for (const block of await blocks.all()) {
      const bounds = (await block.boundingBox())!;
      expect(bounds.y).toBe(rowBounds.y);
      expect(bounds.width).toBeGreaterThan(0);
      expect(bounds.width).toBeCloseTo(first.width, 0);
      expect(
        bounds.x + bounds.width - rowBounds.x - rowBounds.width,
      ).toBeLessThan(1);
    }
    const gaps = row.getByRole("separator", { name: /Column width/ });
    await expect(gaps).toHaveCount(5);
    await gaps.last().focus();
    await page.keyboard.press("Shift+ArrowLeft");
    const stored = (await devPage.read()).blocks[0];
    const adjusted = [200, 200, 200, 200, 188, 212];
    expect(stored).toMatchObject({
      blocks: [
        {
          blocks: [
            {
              columns: adjusted.map((width) => {
                return { width };
              }),
            },
          ],
        },
      ],
    });
  });

  test("padded callouts fit in dense columns with reachable controls", async ({
    page,
    e2eWorkerDb,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const columns = Array.from({ length: 20 }, (_, index) => {
      const paragraph = {
        type: "paragraph",
        id: `text-${index}`,
        content: [
          { type: "text", text: index === 17 ? "Keep this note" : "i" },
        ],
      };
      const block =
        index === 17 || index === 19
          ? {
              type: "container",
              id: `box-${index}`,
              surface: "info",
              blocks: [paragraph],
            }
          : paragraph;
      return { id: `column-${index}`, width: 60, blocks: [block] };
    });
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [{ type: "row", id: "padded-row", columns }],
    });
    const layout = createLayoutPage({ page, devPage });
    const row = layout.getBlock("padded-row");
    const track = (index: number) => {
      return layout.getBlock(`column-${index}`);
    };
    for (const index of [17, 19]) {
      const column = (await track(index).boundingBox())!;
      for (const id of [`box-${index}`, `text-${index}`]) {
        const child = (await layout.getBlock(id).boundingBox())!;
        expect(child.width).toBeGreaterThan(0);
        expect(child.x).toBeGreaterThanOrEqual(column.x);
        expect(child.x + child.width - column.x - column.width).toBeLessThan(
          0.5,
        );
      }
    }

    await layout.getBlock("text-19").hover();
    const grip = page
      .locator('[data-block-handles="inner"]')
      .getByRole("button", { name: "Move and options" });
    const gap = track(19).getByRole("separator");
    const [gripBounds, gapBounds] = await Promise.all([
      grip.boundingBox(),
      gap.boundingBox(),
    ]);
    expect(gapBounds!.x + gapBounds!.width - gripBounds!.x).toBeLessThan(0.5);
    for (const index of [18, 19]) {
      const separator = track(index).getByRole("separator");
      const point = await getPointIn(separator, { x: 0.5, y: 0.5 });
      expect(
        await page.evaluate(({ x, y }) => {
          return document.elementFromPoint(x, y)?.getAttribute("role");
        }, point),
      ).toBe("separator");
    }
    await grip.click();
    await expect(
      page.getByRole("menu", { name: "Block options" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await layout.getBlock("box-19").hover({ position: { x: 5, y: 20 } });
    await page
      .locator('[data-block-handles="inner"]')
      .getByRole("button", { name: "Move callout or change its look" })
      .click();
    await expect(
      page.getByRole("menuitemradio", { name: "Info" }),
    ).toBeVisible();
    await expect(row.locator(":scope > [data-page-column]")).toHaveCount(20);
    expect(await layout.getWidths()).toEqual([
      Array.from({ length: 20 }, () => {
        return 60;
      }),
    ]);
  });

  ([undefined, "ar"] as const).forEach((language) => {
    const label = language === "ar" ? "RTL" : "LTR";
    test(`a scrolled compact column keeps separate targets in ${label}`, async ({
      page,
      e2eWorkerDb,
    }) => {
      await _verifyScrolledCompactColumn({ page, e2eWorkerDb, language });
    });
  });
});
