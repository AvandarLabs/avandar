import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { expect } from "../fixtures/e2e.fixture";
import { readDraft } from "./dataPageHelpers";
import {
  addPictureSpot,
  choosePicture,
  expectPictureWidths,
  makeSmallPicture,
} from "./dataPagePictureEditorHelpers";
import { MEDIUM_WAIT } from "./timeouts";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { Page } from "@playwright/test";

async function _failFirstPictureUpload(options: {
  page: Page;
  dataPageId: DataPage.Id;
}): Promise<() => number> {
  const { page, dataPageId } = options;
  let uploads = 0;
  const objectRoute = new RegExp(
    `/storage/v1/object/${DataPagePictures.BUCKET}/${dataPageId}/`,
  );
  await page.route(objectRoute, async (route) => {
    if (route.request().method() === "POST") {
      uploads += 1;
      if (uploads === 1) {
        await route.abort("failed");
        return;
      }
    }
    await route.fallback();
  });
  return () => {
    return uploads;
  };
}

async function _prepareFailedPictureReplacement(options: {
  page: Page;
  dataPageId: DataPage.Id;
}) {
  const { page } = options;
  const original = await makeSmallPicture({ page, width: 31, color: "red" });
  const replacement = await makeSmallPicture({
    page,
    width: 47,
    color: "blue",
  });
  const spot = await addPictureSpot(page);
  await choosePicture({ page, file: original, button: spot });
  await expectPictureWidths({ page, widths: [31] });

  const getUploadCount = await _failFirstPictureUpload(options);
  const content = page.getByLabel("Page content");
  const menu = content.getByRole("button", { name: "Change this picture" });
  await menu.click();
  await choosePicture({
    page,
    file: replacement,
    button: page.getByRole("button", { name: "Choose another picture" }),
  });
  const retry = content.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await expectPictureWidths({ page, widths: [31] });
  await expect(menu).toBeVisible();

  return { retry, getUploadCount };
}

/** Checks that a failed replacement can be retried and saved. */
export async function expectPictureReplacementRetry(options: {
  page: Page;
  dataPageId: DataPage.Id;
  admin: AvaSupabaseDBClient;
}): Promise<void> {
  const { page, dataPageId, admin } = options;
  const { retry, getUploadCount } = await _prepareFailedPictureReplacement({
    page,
    dataPageId,
  });
  await retry.click();
  await expectPictureWidths({ page, widths: [47] });
  expect(getUploadCount()).toBe(2);
  await expect
    .poll(
      async () => {
        const { blocks } = await readDraft({ admin, dataPageId });
        return blocks.filter((block) => {
          return block.type === "image";
        });
      },
      { timeout: MEDIUM_WAIT },
    )
    .toMatchObject([{ width: 47, picture: { fileId: expect.any(String) } }]);
}
