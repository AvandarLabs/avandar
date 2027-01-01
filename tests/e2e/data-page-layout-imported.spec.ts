import { expect, test } from "./fixtures/e2e.fixture";
import { createLayoutPage } from "./helpers/createLayoutPage";
import { dragBlock, getPointIn } from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { LayoutPage } from "./helpers/createLayoutPage";
import type { DevDataPage } from "./helpers/openDevDataPage";
import type { Locator, Page } from "@playwright/test";

type ImportedCase = {
  count: number;
  width: "narrow" | "standard";
  rowWidth: number;
  language: "ar" | undefined;
};

type ColumnBox = { left: number; right: number; top: number; width: number };

type ImportedRowCtx = {
  page: Page;
  devPage: DevDataPage;
  layout: LayoutPage;
  row: Locator;
  columns: Locator;
  laterBlock: Locator;
  ids: string[];
  share: number;
  rowWidth: number;
  rtl: boolean;
};

type GripCtx = ImportedRowCtx & {
  gap: Locator;
  grip: Locator;
  gripBox: { width: number };
  gripName: string;
};

function _makeParagraph(id: string) {
  return {
    type: "paragraph" as const,
    id,
    content: [{ type: "text", text: "i" }],
  };
}

async function _measureColumns(columns: Locator): Promise<ColumnBox[]> {
  return columns.evaluateAll((elements) => {
    return elements.map((element) => {
      const { left, right, top, width } = element.getBoundingClientRect();
      return { left, right, top, width };
    });
  });
}

async function _assertRowGeometry(ctx: ImportedRowCtx): Promise<ColumnBox> {
  const { row, columns, layout, rowWidth, ids, share, rtl } = ctx;
  await expect(columns).toHaveCount(ids.length);
  const rowBox = (await row.boundingBox())!;
  expect(rowBox.width).toBeCloseTo(rowWidth, 0);
  const boxes = await _measureColumns(columns);
  const first = boxes[0]!;
  const last = boxes.at(-1)!;
  const left = rtl ? last.left : first.left;
  const right = rtl ? first.right : last.right;
  expect(left).toBeGreaterThanOrEqual(0);
  expect(right).toBeLessThanOrEqual(1440);
  expect(Math.abs(right - rowBox.x - rowBox.width)).toBeLessThan(1);
  expect(Math.abs(rowBox.x - left)).toBeLessThan(1);
  boxes.forEach((box) => {
    expect(box.top).toBe(first.top);
    expect(box.width).toBeGreaterThan(0);
    expect(box.width).toBeCloseTo(first.width, 0);
  });
  expect(await layout.getWidths()).toEqual([
    ids.map(() => {
      return share;
    }),
  ]);
  return last;
}

async function _assertGripAndGap(options: {
  ctx: ImportedRowCtx;
  last: ColumnBox;
}): Promise<GripCtx> {
  const { ctx, last } = options;
  const { page, row, laterBlock, ids, rtl } = ctx;
  const gripName = rtl ? "تحريك وخيارات" : "Move and options";
  const gaps = row.getByRole("separator", {
    name: rtl ? /عرض العمود/ : /Column width/,
  });
  await expect(gaps).toHaveCount(ids.length - 1);
  const gap = gaps.last();
  await laterBlock.hover();
  const grip = page
    .locator('[data-block-handles="inner"]')
    .getByRole("button", { name: gripName });
  const gripBox = (await grip.boundingBox())!;
  const gapBox = (await gap.boundingBox())!;
  expect(gripBox.width).toBeGreaterThanOrEqual(16);
  expect(gripBox.height).toBe(24);
  expect(gapBox.width).toBeGreaterThanOrEqual(16);
  if (rtl) {
    expect(last.right - gripBox.x).toBeLessThan(0.5);
    expect(gripBox.x + gripBox.width - gapBox.x).toBeLessThan(0.5);
  } else {
    expect(gripBox.x + gripBox.width - last.left).toBeLessThan(0.5);
    expect(gapBox.x + gapBox.width - gripBox.x).toBeLessThan(0.5);
  }
  const point = await getPointIn(gap, { x: 0.5, y: 0.5 });
  expect(
    await page.evaluate(({ x, y }) => {
      return document.elementFromPoint(x, y)?.getAttribute("role");
    }, point),
  ).toBe("separator");
  await grip.click();
  await expect(
    page.getByRole("menu", { name: rtl ? "خيارات الكتلة" : "Block options" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  return { ...ctx, gap, grip, gripBox, gripName };
}

async function _assertKeyboardResize(ctx: GripCtx): Promise<void> {
  const { page, gap, columns, layout, ids, share, rtl } = ctx;
  const count = ids.length;
  await gap.focus();
  await page.keyboard.press("Shift+ArrowRight");
  const adjusted = ids.map(() => {
    return share;
  });
  adjusted[count - 2] = share + (rtl ? -12 : 12);
  adjusted[count - 1] = share + (rtl ? 12 : -12);
  expect(await layout.getWidths()).toEqual([adjusted]);
  const resized = await _measureColumns(columns);
  expect(resized.at(-1)!.width / resized.at(-2)!.width).toBeCloseTo(
    adjusted.at(-1)! / adjusted.at(-2)!,
    2,
  );
  await page.keyboard.press("ControlOrMeta+z");
  expect(await layout.getWidths()).toEqual([
    ids.map(() => {
      return share;
    }),
  ]);
}

async function _assertMouseResize(ctx: GripCtx): Promise<void> {
  const { page, gap, layout, ids, share, rtl } = ctx;
  const count = ids.length;
  const from = await getPointIn(gap, { x: 0.5, y: 0.5 });
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (const dx of [3, 4]) {
    await page.mouse.move(from.x + dx, from.y);
    await expect
      .poll(async () => {
        const current = await getPointIn(gap, { x: 0.5, y: 0.5 });
        return Math.abs(current.x - from.x - dx);
      })
      .toBeLessThan(0.65);
  }
  await page.mouse.up();
  const widthsAfterDrag = (await layout.getWidths())[0]!;
  expect(widthsAfterDrag.slice(0, -2)).toEqual(
    ids.slice(0, -2).map(() => {
      return share;
    }),
  );
  expect(
    (widthsAfterDrag[count - 2]! - share) * (rtl ? -1 : 1),
  ).toBeGreaterThan(0);
  expect(widthsAfterDrag[count - 2]! + widthsAfterDrag[count - 1]!).toBe(
    2 * share,
  );
  await page.keyboard.press("ControlOrMeta+z");
  expect(await layout.getWidths()).toEqual([
    ids.map(() => {
      return share;
    }),
  ]);
}

async function _assertDrops(ctx: GripCtx): Promise<void> {
  const { page, devPage, layout, laterBlock, gripName, ids, share, rtl } = ctx;
  const startEdge = { x: rtl ? 0.98 : 0.02, y: 0.5 };
  const firstBlock = layout.getBlock(ids[0]!);
  await dragBlock(page, {
    block: laterBlock,
    gripName,
    getTarget: () => {
      return getPointIn(firstBlock, startEdge);
    },
  });
  const movedIds = [ids.at(-1)!, ...ids.slice(0, -1)];
  const findRow = async () => {
    return (await devPage.read()).blocks.find((block) => {
      return "id" in block && block.id === "dense-row";
    });
  };
  expect(await findRow()).toMatchObject({
    columns: movedIds.map((id) => {
      return {
        id: `column-${id}`,
        width: share,
        blocks: [expect.objectContaining({ id })],
      };
    }),
  });
  await dragBlock(page, {
    block: layout.getBlock("source"),
    gripName,
    getTarget: () => {
      return getPointIn(laterBlock, startEdge);
    },
  });
  expect(await findRow()).toMatchObject({
    columns: movedIds.map((id) => {
      return { id: `column-${id}`, width: share };
    }),
  });
}

async function _assertRtlResize(ctx: GripCtx): Promise<void> {
  const { page, layout, row, grip, gripBox, ids, rowWidth } = ctx;
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect
    .poll(async () => {
      return (await row.boundingBox())!.width;
    })
    .toBeLessThan(rowWidth);
  const middleBlock = layout.getBlock(ids[10]!);
  await middleBlock.hover({ position: { x: 1, y: 10 } });
  const blockBox = (await middleBlock.boundingBox())!;
  const adaptedGrip = (await grip.boundingBox())!;
  expect(Math.abs(adaptedGrip.x - blockBox.x - blockBox.width)).toBeLessThan(
    0.5,
  );
  expect(adaptedGrip.width).toBeLessThan(gripBox.width);
  await grip.click();
  await expect(page.getByRole("menu", { name: "خيارات الكتلة" })).toBeVisible();
}

async function _openImportedRow(options: {
  page: Page;
  e2eWorkerDb: E2EWorkerDb;
  testCase: ImportedCase;
}): Promise<ImportedRowCtx> {
  const { page, e2eWorkerDb, testCase } = options;
  const { count, width, rowWidth, language } = testCase;
  const share = 1200 / count;
  const ids = Array.from({ length: count }, (_, i) => {
    return `tile-${i}`;
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  const columns = ids.map((id) => {
    return { id: `column-${id}`, width: share, blocks: [_makeParagraph(id)] };
  });
  const devPage = await openDevDataPage(page, {
    e2eWorkerDb,
    language,
    width,
    blocks: [
      _makeParagraph("source"),
      { type: "row", id: "dense-row", columns },
    ],
  });
  const layout = createLayoutPage({ page, devPage });
  const row = layout.getBlock("dense-row");
  return {
    page,
    devPage,
    layout,
    row,
    columns: row.locator(":scope > [data-page-column]"),
    laterBlock: layout.getBlock(ids.at(-1)!),
    ids,
    share,
    rowWidth,
    rtl: language === "ar",
  };
}

async function _runImportedRowTest(options: {
  page: Page;
  e2eWorkerDb: E2EWorkerDb;
  testCase: ImportedCase;
}): Promise<void> {
  const ctx = await _openImportedRow(options);
  const last = await _assertRowGeometry(ctx);
  const gripCtx = await _assertGripAndGap({ ctx, last });
  await _assertKeyboardResize(gripCtx);
  await _assertMouseResize(gripCtx);
  await _assertDrops(gripCtx);
  if (ctx.rtl) {
    await _assertRtlResize(gripCtx);
  }
}

test.describe("Data page: imported multi-column rows", () => {
  (
    [
      { count: 12, width: "narrow", rowWidth: 680, language: undefined },
      { count: 20, width: "standard", rowWidth: 880, language: "ar" },
    ] as const
  ).forEach((testCase) => {
    test(`an imported ${testCase.count}-column row fits and stays editable`, async ({
      page,
      e2eWorkerDb,
    }) => {
      await _runImportedRowTest({ page, e2eWorkerDb, testCase });
    });
  });
});
