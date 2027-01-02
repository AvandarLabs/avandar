import { writeFile } from "node:fs/promises";
import { expect } from "./fixtures/e2e.fixture";
import { getDifferentPixelShare } from "./helpers/getDifferentPixelShare";
import { readBlockBoxes } from "./helpers/readBlockBoxes";
import { getTextDiagnostics, takeBlockPicture } from "./readerScreenshotChecks";
import type { BlockBox } from "./helpers/readBlockBoxes";
import type { Page, TestInfo } from "@playwright/test";

type EditorCapture = {
  editorBoxes: BlockBox[];
  pictures: Map<string, Buffer>;
  editorText: Map<string, object>;
  editorPhases: Map<string, object>;
};

/** Captures editor blocks before switching to reader view. */
export async function captureEditorBlocks(page: Page): Promise<EditorCapture> {
  const editorBoxes = await readBlockBoxes(page);
  expect(editorBoxes.length).toBeGreaterThan(0);
  const pictures = new Map<string, Buffer>();
  const editorText = new Map<string, object>();
  const editorPhases = new Map<string, object>();
  for (const box of editorBoxes) {
    const block = page.locator(`[data-tile-id="${box.id}"]:visible`).first();
    const captured = await takeBlockPicture(page, block, box);
    pictures.set(box.id, captured.image);
    editorPhases.set(box.id, captured.phase);
    if (/^(heading|paragraph|list|quote|code)/.test(box.id)) {
      editorText.set(box.id, await getTextDiagnostics(block));
    }
  }
  return { editorBoxes, pictures, editorText, editorPhases };
}

async function _attachDifference({
  box,
  first,
  second,
  testInfo,
}: Readonly<{
  box: BlockBox;
  first: Buffer;
  second: Buffer;
  testInfo: TestInfo;
}>): Promise<void> {
  const name = box.id.replace(/[^a-zA-Z0-9_-]/g, "_");
  const firstPath = testInfo.outputPath(`${name}-editor.png`);
  const secondPath = testInfo.outputPath(`${name}-reader.png`);
  await writeFile(firstPath, first);
  await writeFile(secondPath, second);
  await testInfo.attach(`${box.id}-editor`, {
    path: firstPath,
    contentType: "image/png",
  });
  await testInfo.attach(`${box.id}-reader`, {
    path: secondPath,
    contentType: "image/png",
  });
}

type BlockComparison = {
  box: BlockBox;
  page: Page;
  blankPage: Page;
  editor: EditorCapture;
  testInfo: TestInfo;
  differences: object[];
  measurements: object[];
};
function _measureDelta({
  box,
  original,
}: Readonly<{ box: BlockBox; original: BlockBox }>): Record<string, number> {
  return Object.fromEntries(
    (["x", "y", "width", "height"] as const).map((key) => {
      return [key, box[key] - original[key]];
    }),
  );
}

type BlockDifferenceOptions = {
  box: BlockBox;
  delta: Record<string, number>;
  share: number;
  block: ReturnType<Page["locator"]>;
  editorText: Map<string, object>;
};

async function _getBlockDifference({
  box,
  delta,
  share,
  block,
  editorText,
}: Readonly<BlockDifferenceOptions>): Promise<object> {
  return {
    id: box.id,
    delta,
    share,
    ...(editorText.has(box.id)
      ? {
          editorText: editorText.get(box.id),
          readerText: await getTextDiagnostics(block),
        }
      : {}),
  };
}

async function _compareBlock({
  box,
  page,
  blankPage,
  editor,
  testInfo,
  differences,
  measurements,
}: Readonly<BlockComparison>): Promise<void> {
  const original = editor.editorBoxes.find((item) => {
    return item.id === box.id;
  })!;
  const delta = _measureDelta({ box, original });
  const block = page.locator(`[data-tile-id="${box.id}"]:visible`).first();
  const captured = await takeBlockPicture(page, block, original);
  const second = captured.image;
  const first = editor.pictures.get(box.id)!;
  const share = await getDifferentPixelShare({ blankPage, first, second });
  measurements.push({
    id: box.id,
    delta,
    share,
    editorPhase: editor.editorPhases.get(box.id),
    readerPhase: captured.phase,
  });
  if (
    share > 0.002 ||
    Object.values(delta).some((value) => {
      return Math.abs(value) > 1;
    })
  ) {
    await _attachDifference({ box, first, second, testInfo });
    differences.push(
      await _getBlockDifference({
        box,
        delta,
        share,
        block,
        editorText: editor.editorText,
      }),
    );
  }
}

/** Compares reader blocks with the editor captures. */
export async function compareReaderBlocks({
  page,
  editor,
  testInfo,
}: Readonly<{
  page: Page;
  editor: EditorCapture;
  testInfo: TestInfo;
}>): Promise<void> {
  const { editorBoxes } = editor;
  const readerBoxes = await readBlockBoxes(page);
  expect(
    readerBoxes
      .map((box) => {
        return box.id;
      })
      .toSorted(),
  ).toEqual(
    editorBoxes
      .map((box) => {
        return box.id;
      })
      .toSorted(),
  );
  const blankPage = await page.context().newPage();
  const differences: object[] = [];
  const measurements: object[] = [];
  for (const box of readerBoxes) {
    await _compareBlock({
      box,
      page,
      blankPage,
      editor,
      testInfo,
      differences,
      measurements,
    });
  }
  await blankPage.close();
  await testInfo.attach("parity-measurements", {
    body: JSON.stringify(measurements, null, 2),
    contentType: "application/json",
  });
  expect(differences).toEqual([]);
}
