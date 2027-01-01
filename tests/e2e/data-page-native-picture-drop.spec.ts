/** Exercises window-level file drags with the app import overlay and editor. */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { expect, test } from "./fixtures/e2eWithPictureDraft.fixture";
import {
  addPictureSpot,
  expectPictureWidths,
  FIELD_NOTES,
  makeSmallPicture,
  openDashboards,
} from "./helpers/dataPagePictureEditorHelpers";
import type { Locator, Page, TestInfo } from "@playwright/test";

async function _writeDropFile({
  info,
  file,
}: {
  info: TestInfo;
  file: { name: string; buffer: Buffer };
}): Promise<string> {
  const path = info.outputPath(file.name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, file.buffer);
  return path;
}

function _waitForDragEnterPaint(page: Page): Promise<void> {
  // Give the document's drag-enter handler a paint before moving the file.
  return page.evaluate(() => {
    return new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    });
  });
}

async function _dropLocalFile({
  target,
  filePath,
  above,
  expectImportOverlay,
}: {
  target: Locator;
  filePath: string;
  above?: boolean;
  expectImportOverlay?: boolean;
}): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  const point = await target.boundingBox();
  if (!point) {
    throw new Error("The file drop target is not on screen");
  }
  const page = target.page();
  const session = await page.context().newCDPSession(page);
  const coordinates = {
    x: point.x + point.width / 2,
    y: point.y + (above ? 1 : point.height / 2),
  };
  const data = { items: [], files: [filePath], dragOperationsMask: 1 };
  const dispatchDragEvent = (type: "dragEnter" | "dragOver" | "drop") => {
    return session.send("Input.dispatchDragEvent", {
      type,
      ...coordinates,
      data,
    });
  };
  try {
    await dispatchDragEvent("dragEnter");
    await _waitForDragEnterPaint(page);
    if (expectImportOverlay) {
      await expect(
        page.locator(".mantine-DropzoneFullScreen-fullScreen"),
      ).toHaveCSS("opacity", "1");
    }
    await dispatchDragEvent("dragOver");
    await dispatchDragEvent("drop");
  } finally {
    await session.detach();
  }
}

async function _expectCanceledFileDrop({
  target,
  filePath,
  eventName = "drop",
}: {
  target: Locator;
  filePath: string;
  eventName?: "drop" | "dragover";
}): Promise<void> {
  await target.evaluate((element, observedEventName) => {
    element.removeAttribute("data-observed-file-drop");
    window.addEventListener(
      observedEventName,
      (event) => {
        if (event.isTrusted && event.composedPath().includes(element)) {
          element.setAttribute(
            "data-observed-file-drop",
            event.defaultPrevented ? "canceled" : "uncanceled",
          );
        }
        // Preserve the document so an uncanceled drop can fail the assertion.
        if (observedEventName === "drop") {
          event.preventDefault();
        }
      },
      { once: true },
    );
  }, eventName);
  await _dropLocalFile({ target, filePath });
  await expect(target).toHaveAttribute("data-observed-file-drop", "canceled");
}

test("native PNG drops reach the text, empty spot and page ending", async ({
  browserName,
  page,
  pictureDraft,
}, info) => {
  test.skip(browserName !== "chromium", "Native file drag uses Chromium input");
  await pictureDraft.open(await pictureDraft.seed());
  const filePath = await _writeDropFile({
    info,
    file: await makeSmallPicture({ page, width: 31, color: "red" }),
  });
  const editor = page.getByRole("textbox", { name: "Page content" });
  await _dropLocalFile({
    target: editor.getByText(FIELD_NOTES, { exact: true }),
    filePath,
    above: true,
  });
  await expectPictureWidths({ page, widths: [31] });

  await _dropLocalFile({ target: await addPictureSpot(page), filePath });
  await expectPictureWidths({ page, widths: [31, 31] });

  await _dropLocalFile({
    target: page.locator('[class*="pageBodyEnd"]'),
    filePath,
  });
  await expectPictureWidths({ page, widths: [31, 31, 31] });
});

test("a native PNG drop adds a cover and is canceled on the title and stopped page", async ({
  browser,
  browserName,
  context,
  page,
  pictureDraft,
}, info) => {
  test.skip(browserName !== "chromium", "Native file drag uses Chromium input");
  await pictureDraft.open(await pictureDraft.seed());
  const filePath = await _writeDropFile({
    info,
    file: await makeSmallPicture({ page, width: 31, color: "red" }),
  });
  const title = page.getByRole("textbox", { name: "Page title" });
  await page.getByRole("button", { name: "Page setup" }).click();
  await page.getByRole("switch", { name: "Cover picture" }).check();
  await page.keyboard.press("Escape");
  const cover = page.getByRole("button", { name: /Choose a picture/ });
  const editor = page.getByRole("textbox", { name: "Page content" });

  await _expectCanceledFileDrop({ target: title, filePath });
  await cover.hover();
  await _dropLocalFile({ target: cover, filePath });
  await expectPictureWidths({ page, widths: [] });
  await expect(page.locator("[data-page-wide] img")).toBeVisible();

  const other = await browser.newContext({
    storageState: await context.storageState(),
  });
  try {
    const competingPage = await other.newPage();
    await competingPage.goto(page.url());
    const competingTitle = competingPage.getByRole("textbox", {
      name: "Page title",
    });
    await expect(competingTitle).toHaveValue(await title.inputValue());
    const saved = competingPage.waitForResponse((response) => {
      return (
        response.url().endsWith("/rpc/rpc_data_pages__save_draft") &&
        response.request().method() === "POST" &&
        response.ok()
      );
    });
    await competingTitle.fill("Title from the other tab");
    await saved;
  } finally {
    await other.close();
  }
  await title.fill("Revised title");
  await expect(editor).toHaveAttribute("contenteditable", "false");
  await _expectCanceledFileDrop({ target: title, filePath });
  await _expectCanceledFileDrop({
    target: editor,
    filePath,
    eventName: "dragover",
  });
  await expectPictureWidths({ page, widths: [] });
});

test("native CSV drops show picture feedback only while the editor is open", async ({
  browserName,
  page,
  pictureDraft,
}, info) => {
  test.skip(browserName !== "chromium", "Native file drag uses Chromium input");
  await pictureDraft.open(await pictureDraft.seed());
  const filePath = await _writeDropFile({
    info,
    file: {
      name: "records.csv",
      buffer: Buffer.from("Name,Count\nBread,3\n"),
    },
  });
  await _dropLocalFile({
    target: page.getByText(FIELD_NOTES, { exact: true }),
    filePath,
    above: true,
  });
  await expect(page.getByText("Use a PNG, JPEG or WebP picture")).toBeVisible();

  await openDashboards(page);
  await _dropLocalFile({
    target: page.getByRole("link", { name: "Dashboards", exact: true }),
    filePath,
    expectImportOverlay: true,
  });
  await expect(
    page.getByText('Do you want to import "records.csv" as a new dataset?'),
  ).toBeVisible();
});
