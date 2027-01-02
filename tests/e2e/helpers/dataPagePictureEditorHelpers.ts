import { expect } from "../fixtures/e2e.fixture";
import { parseDataPageIdFromEditorUrl } from "./parseDataPageIdFromEditorUrl";
import { LONG_WAIT, MEDIUM_WAIT } from "./timeouts";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Locator, Page } from "@playwright/test";

/** Fixed title that `openPictureDraft` uses to find seeded pages. */
export const PAGE_TITLE = "Field report pictures";

/** Text the picture scenarios use to anchor inserts and verify undo. */
export const FIELD_NOTES = "Field notes stay here.";

type PictureFile = { name: string; mimeType: string; buffer: Buffer };
type EncodedPictureFile = { name: string; mimeType: string; encoded: string };
type PictureGesture = "paste" | "drop-above" | "drop-on";

type AddHeaderPictureWithKeyboardOptions = {
  page: Page;
  tab: "Alt+Tab" | "Tab";
  backwardToSetup?: boolean;
  label: string;
  file: PictureFile;
  alt: string;
};

function _dispatchPictureFiles(
  element: Element,
  options: Readonly<{
    pictures: readonly EncodedPictureFile[];
    action: PictureGesture;
  }>,
): void {
  const { pictures, action } = options;
  const transfer = new DataTransfer();
  pictures.forEach(({ name, mimeType, encoded }) => {
    const bytes = Uint8Array.from(atob(encoded), (character) => {
      return character.charCodeAt(0);
    });
    transfer.items.add(new File([bytes], name, { type: mimeType }));
  });
  if (action === "paste") {
    // Firefox empties the data of a paste event that a script makes.
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: transfer });
    element.dispatchEvent(event);
  } else {
    const rect = element.getBoundingClientRect();
    const dragOptions = {
      dataTransfer: transfer,
      bubbles: true,
      cancelable: true,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + (action === "drop-above" ? 1 : rect.height / 2),
    };
    element.dispatchEvent(new DragEvent("dragover", dragOptions));
    element.dispatchEvent(new DragEvent("drop", dragOptions));
  }
}

/** Returns picture scenarios to the dashboard list through app navigation. */
export async function openDashboards(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Dashboards", exact: true }).click();
}

/** Opens the seeded picture draft by its title and confirms its identity. */
export async function openPictureDraft({
  page,
  dataPageId,
}: Readonly<{ page: Page; dataPageId: DataPage.Id }>): Promise<void> {
  await page.getByText(PAGE_TITLE, { exact: true }).click();
  await expect(page).toHaveURL(
    (url) => {
      return parseDataPageIdFromEditorUrl(url.href) === dataPageId;
    },
    { timeout: LONG_WAIT },
  );
  await expect(page.getByLabel("Page title")).toHaveValue(PAGE_TITLE, {
    timeout: LONG_WAIT,
  });
}

/** Inserts an empty picture spot after the seeded field notes. */
export async function addPictureSpot(page: Page): Promise<Locator> {
  const content = page.getByLabel("Page content");
  await content.getByText(FIELD_NOTES, { exact: true }).click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/picture");
  await page.getByRole("option", { name: "Picture", exact: true }).click();
  const spot = content.getByRole("button", { name: /^Choose a picture/ });
  await expect(spot).toBeEnabled();
  return spot;
}

async function _choosePicture({
  page,
  file,
  openChooser,
}: Readonly<{
  page: Page;
  file: PictureFile;
  openChooser: () => Promise<void>;
}>): Promise<void> {
  // Waiting for the event asks the browser to catch the file chooser, but
  // does not wait until the page has taken that request. A slow page can
  // open a native chooser first, and no event arrives. The chooser opens
  // only after a round trip through the page, which runs after the request,
  // so the chooser is caught. Both steps share one Promise.all, so a page
  // that closes during the round trip leaves no wait unhandled.
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page
      .evaluate(() => {
        return undefined;
      })
      .then(openChooser),
  ]);
  await chooser.setFiles(file);
}

/** Selects the test file by clicking the editor's picture chooser button. */
export async function choosePicture({
  page,
  file,
  button,
}: Readonly<{
  page: Page;
  file: PictureFile;
  button: Locator;
}>): Promise<void> {
  await _choosePicture({
    page,
    file,
    openChooser: () => {
      return button.click();
    },
  });
}

/** Makes distinct solid PNGs for picture placement and dimension checks. */
export async function makeSmallPicture({
  page,
  width,
  color,
}: Readonly<{
  page: Page;
  width: number;
  color: string;
}>): Promise<PictureFile> {
  const encoded = await page.evaluate(
    ({ width: canvasWidth, color: fill }) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvasWidth;
      canvas.height = 20;
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Could not draw a test picture");
      }
      context.fillStyle = fill;
      context.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/png").split(",", 2)[1]!;
    },
    { width, color },
  );
  return {
    name: `${color}.png`,
    mimeType: "image/png",
    buffer: Buffer.from(encoded, "base64"),
  };
}

/** Sends files through the editor's paste or drop interface. */
export async function sendPictureFiles({
  target,
  files,
  gesture,
}: Readonly<{
  target: Locator;
  files: readonly PictureFile[];
  gesture: PictureGesture;
}>): Promise<void> {
  if (gesture !== "paste") {
    await target.scrollIntoViewIfNeeded();
  }
  await target.evaluate(_dispatchPictureFiles, {
    action: gesture,
    pictures: files.map(({ name, mimeType, buffer }) => {
      return {
        name,
        mimeType,
        encoded: buffer.toString("base64"),
      };
    }),
  });
}

/** Checks that the decoded body pictures have the expected order and widths. */
export async function expectPictureWidths(
  options: Readonly<{ page: Page; widths: readonly number[] }>,
): Promise<void> {
  const { page, widths } = options;
  const pictures = page
    .getByLabel("Page content")
    .locator("img[data-page-picture]");
  await expect
    .poll(
      async () => {
        return pictures.evaluateAll((images) => {
          return images.map((image) => {
            return (image as HTMLImageElement).naturalWidth;
          });
        });
      },
      { timeout: MEDIUM_WAIT },
    )
    .toEqual(widths);
}

type ReadStoredPhotoResult = {
  width: number;
  height: number;
  topRed: number;
  topBlue: number;
  bottomRed: number;
  bottomBlue: number;
};

/** Decodes and samples stored bytes for the upload sanitization scenario. */
export async function readStoredPhoto({
  page,
  stored,
  mimeType,
}: Readonly<{
  page: Page;
  stored: Buffer;
  mimeType: string;
}>): Promise<ReadStoredPhotoResult> {
  return page.evaluate(
    async (source) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const { naturalWidth: width, naturalHeight: height } = image;
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 2;
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Could not sample the stored picture");
      }
      context.drawImage(image, width / 2, height / 4, 1, 1, 0, 0, 1, 1);
      context.drawImage(image, width / 2, (height * 3) / 4, 1, 1, 0, 1, 1, 1);
      const colors = context.getImageData(0, 0, 1, 2).data;
      return {
        width,
        height,
        topRed: colors[0]!,
        topBlue: colors[2]!,
        bottomRed: colors[4]!,
        bottomBlue: colors[6]!,
      };
    },
    `data:${mimeType};base64,${stored.toString("base64")}`,
  );
}

async function _tabTo({
  page,
  target,
  tab,
}: Readonly<{
  page: Page;
  target: Locator;
  tab: "Alt+Tab" | "Shift+Alt+Tab" | "Shift+Tab" | "Tab";
}>): Promise<void> {
  const isFocused = () => {
    return target.evaluate((element) => {
      return element === document.activeElement;
    });
  };
  for (let press = 0; press < 40 && !(await isFocused()); press += 1) {
    await page.keyboard.press(tab);
  }
  await expect(target).toBeFocused();
}

/** Completes and describes a header picture using the keyboard. */
export async function addHeaderPictureWithKeyboard({
  page,
  tab,
  backwardToSetup = false,
  label,
  file,
  alt,
}: Readonly<AddHeaderPictureWithKeyboardOptions>): Promise<void> {
  const setup = page.getByRole("button", { name: "Page setup" });
  await _tabTo({
    page,
    target: setup,
    tab: backwardToSetup ? `Shift+${tab}` : tab,
  });
  await page.keyboard.press("Enter");
  const toggle = page.getByRole("switch", { name: label, exact: true });
  await _tabTo({ page, target: toggle, tab });
  await page.keyboard.press("Space");
  await page.keyboard.press("Escape");
  const add = page.getByRole("button", { name: /Choose a picture/ });
  await _tabTo({ page, target: add, tab });
  await _choosePicture({
    page,
    file,
    openChooser: () => {
      return page.keyboard.press("Enter");
    },
  });
  const description = page.getByRole("textbox", {
    name: "Describe this picture",
    exact: true,
  });
  await expect(description).toBeVisible({ timeout: MEDIUM_WAIT });
  await _tabTo({ page, target: description, tab });
  await page.keyboard.type(alt);
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("img", { name: alt, exact: true }),
  ).toHaveAttribute("src", /^blob:/, { timeout: MEDIUM_WAIT });
}
