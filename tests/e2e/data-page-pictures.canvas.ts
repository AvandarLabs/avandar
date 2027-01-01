import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { expect, test } from "./fixtures/e2eWithPictureDraft.fixture";
import { makeSmallPicture } from "./helpers/dataPagePictureEditorHelpers";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Locator } from "@playwright/test";

function _canvasWithPictures(ids: string[]): DataPageDocument.Block[] {
  return [
    {
      type: "canvas",
      id: crypto.randomUUID(),
      height: 400,
      items: ids.map((fileId, index) => {
        return {
          id: crypto.randomUUID(),
          x: index * 600,
          y: 24,
          width: 480,
          height: 320,
          blocks: [
            {
              type: "image",
              id: crypto.randomUUID(),
              picture: { fileId },
              alt: index ? "" : "A red picture",
              caption: index ? undefined : "A caption",
              width: 31,
              height: 20,
            },
          ],
        };
      }),
    },
  ];
}

async function _expectCanvasToSettle(items: Locator): Promise<void> {
  let previousPosition: string | undefined;
  await expect
    .poll(
      async () => {
        const bounds = await items.first().boundingBox();
        const position = bounds
          ? `${bounds.x},${bounds.y},${bounds.width},${bounds.height}`
          : undefined;
        const settled = position !== undefined && position === previousPosition;
        previousPosition = position;
        return settled;
      },
      { intervals: [200] },
    )
    .toBe(true);
}

type Bounds = NonNullable<Awaited<ReturnType<Locator["boundingBox"]>>>;

function _expectWithinFrame({
  box,
  frame,
}: {
  box: Bounds;
  frame: Bounds;
}): void {
  expect(box.x).toBeGreaterThanOrEqual(frame.x - 1);
  expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
  expect(box.y).toBeGreaterThanOrEqual(frame.y - 1);
  expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
}

async function _expectPictureInFrame({
  item,
  showsDescription,
}: {
  item: Locator;
  showsDescription: boolean;
}): Promise<void> {
  const content = item.locator(":scope > div").nth(1);
  const blockElement = content.locator(":scope > [data-tile-id]");
  const picture = item.locator("[data-page-image]");
  await expect(picture).toBeVisible();
  const frame = (await content.boundingBox())!;
  const block = (await blockElement.boundingBox())!;
  expect(Math.abs(block.width - frame.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(block.height - frame.height)).toBeLessThanOrEqual(2);
  const pictureBox = (await picture.boundingBox())!;
  _expectWithinFrame({ box: pictureBox, frame });
  const parts = [
    item.locator("img[data-page-picture]"),
    ...(showsDescription
      ? [
          item.getByLabel("Describe this picture"),
          item.getByText("People who cannot see it will hear this."),
        ]
      : [item.locator("figcaption")]),
  ];
  for (const part of parts) {
    await expect(part).toBeVisible();
    const box = (await part.boundingBox())!;
    _expectWithinFrame({ box, frame });
  }
}

[1000, 390].forEach((width) => {
  test(`pictures and their text stay inside canvas items at ${width}px`, async ({
    page,
    pictureDraft,
  }) => {
    const ids = [
      DataPagePictures.makeFileId("image/png"),
      DataPagePictures.makeFileId("image/png"),
    ];
    const dataPageId = await pictureDraft.seed(_canvasWithPictures(ids));
    const file = await makeSmallPicture({ page, width: 31, color: "red" });
    for (const fileId of ids) {
      await pictureDraft.admin.storage
        .from(DataPagePictures.BUCKET)
        .throwOnError()
        .upload(
          DataPagePictures.getDraftPath({ dataPageId, fileId }),
          file.buffer,
          { contentType: file.mimeType },
        );
    }
    await pictureDraft.open(dataPageId);
    await page.setViewportSize({ width, height: 900 });
    const items = page.locator("[data-page-canvas-item][data-lone-drawing]");
    await expect(items).toHaveCount(2);
    await _expectCanvasToSettle(items);
    await expect(items.nth(0).locator("figcaption")).toHaveText("A caption");
    await expect(
      items.nth(1).getByLabel("Describe this picture"),
    ).toBeVisible();
    for (let index = 0; index < 2; index++) {
      const item = items.nth(index);
      await _expectPictureInFrame({ item, showsDescription: index === 1 });
    }
  });
});

test("keyboard adds a picture to a canvas and an open row spot", async ({
  page,
  pictureDraft,
}) => {
  const dataPageId = await pictureDraft.seed([
    { type: "canvas", id: crypto.randomUUID(), height: 400, items: [] },
    {
      type: "row",
      id: crypto.randomUUID(),
      columns: [
        {
          id: crypto.randomUUID(),
          width: 600,
          blocks: [{ type: "paragraph", id: crypto.randomUUID(), content: [] }],
        },
        {
          id: crypto.randomUUID(),
          width: 600,
          blocks: [
            {
              type: "paragraph",
              id: crypto.randomUUID(),
              content: [{ type: "text", text: "Other column" }],
            },
          ],
        },
      ],
    },
  ]);
  await pictureDraft.open(dataPageId);
  const add = page
    .getByRole("toolbar", { name: "Add to this area" })
    .getByRole("button", { name: "Picture" });
  await add.focus();
  await page.keyboard.press("Enter");
  const canvasSpot = page
    .locator("[data-page-canvas-item]")
    .getByRole("button", { name: /Choose a picture/ });
  await expect(canvasSpot).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(canvasSpot).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Page content")).toBeFocused();
  await expect(
    canvasSpot.locator("xpath=ancestor::*[@data-tile-id][1]"),
  ).toHaveClass(/ProseMirror-selectednode/);
  const fill = page
    .getByRole("toolbar", { name: "Fill this spot" })
    .getByRole("button", { name: "Picture" });
  await fill.focus();
  await page.keyboard.press("Enter");
  const rowSpot = page.getByRole("button", { name: /Choose a picture/ }).last();
  await expect(rowSpot).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(rowSpot).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Page content")).toBeFocused();
  await expect(
    rowSpot.locator("xpath=ancestor::*[@data-tile-id][1]"),
  ).toHaveClass(/ProseMirror-selectednode/);
});
