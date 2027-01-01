import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import {
  BODY_PARAGRAPH,
  expect,
  seedOfflinePictureDraft,
  test,
} from "./fixtures/e2eWithPictureDraft.fixture";
import { cleanupTestUser } from "./helpers/cleanupTestUser";
import { readDraft } from "./helpers/dataPageHelpers";
import {
  addHeaderPictureWithKeyboard,
  addPictureSpot,
  choosePicture,
  expectPictureWidths,
  FIELD_NOTES,
  makeSmallPicture,
  openDashboards,
  openPictureDraft,
  PAGE_TITLE,
  readStoredPhoto,
  sendPictureFiles,
} from "./helpers/dataPagePictureEditorHelpers";
import {
  expectPrivatePictureDownload,
  getPictureFileIds,
  listPictureNames,
  waitForPictureFile,
} from "./helpers/dataPagePictureStorageHelpers";
import { expectPictureReplacementRetry } from "./helpers/expectPictureReplacementRetry";
import { hasPictureExifGpsTag, makePhonePhoto } from "./helpers/makePhonePhoto";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import { withOfflinePictureDraft } from "./helpers/withOfflinePictureDraft";
import {
  provisionFreshE2EWorkspaceForOwner,
  teardownE2EWorkspaceBySlug,
} from "./setup/e2eTestWorkspaceLifecycle";
import { ensureAuthUserExists } from "./setup/ensureAuthUser";

test("a stored phone picture is upright, resized, and has no camera or GPS details", async ({
  page,
  pictureDraft,
}) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  const photo = await makePhonePhoto(page);
  expect(photo.includes("TestPhone")).toBe(true);
  expect(hasPictureExifGpsTag(photo)).toBe(true);

  const spot = await addPictureSpot(page);
  await choosePicture({
    page,
    file: { name: "phone.jpg", mimeType: "image/jpeg", buffer: photo },
    button: spot,
  });
  await expectPictureWidths({ page, widths: [1333] });
  const { admin } = pictureDraft;
  const fileId = await waitForPictureFile({ admin, dataPageId });
  const { data, error } = await admin.storage
    .from(DataPagePictures.BUCKET)
    .download(DataPagePictures.getDraftPath({ dataPageId, fileId }));
  if (!data) {
    throw error ?? new Error("The stored test picture could not be downloaded");
  }
  const stored = Buffer.from(await data.arrayBuffer());
  expect(stored.includes("TestPhone")).toBe(false);
  // Canvas encoders can attach color space and size information to EXIF.
  expect(hasPictureExifGpsTag(stored)).toBe(false);
  const picture = await readStoredPhoto({ page, stored, mimeType: data.type });
  expect([picture.width, picture.height]).toEqual([1333, 2000]);
  expect(picture.topRed).toBeGreaterThan(230);
  expect(picture.topBlue).toBeLessThan(25);
  expect(picture.bottomRed).toBeLessThan(25);
  expect(picture.bottomBlue).toBeGreaterThan(230);
});

test("dropped and pasted pictures stay in order and undo leaves the original text", async ({
  page,
  pictureDraft,
}) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  const content = page.getByLabel("Page content");
  const notes = content.getByText(FIELD_NOTES, { exact: true });
  const first = await makeSmallPicture({ page, width: 31, color: "red" });
  const second = await makeSmallPicture({ page, width: 47, color: "blue" });
  const third = await makeSmallPicture({ page, width: 59, color: "green" });
  await sendPictureFiles({
    target: notes,
    files: [first, second],
    gesture: "drop-above",
  });
  await expectPictureWidths({ page, widths: [31, 47] });
  await notes.click();
  await sendPictureFiles({
    target: content,
    files: [third],
    gesture: "paste",
  });
  await expectPictureWidths({ page, widths: [31, 47, 59] });
  const { admin } = pictureDraft;
  await expect
    .poll(
      async () => {
        const { blocks } = await readDraft({ admin, dataPageId });
        return blocks.flatMap((block) => {
          return block.type === "image" ? [block.width] : [];
        });
      },
      { timeout: MEDIUM_WAIT },
    )
    .toEqual([31, 47, 59]);

  await content.press("ControlOrMeta+z");
  await expectPictureWidths({ page, widths: [31, 47] });
  await content.press("ControlOrMeta+z");
  await expectPictureWidths({ page, widths: [] });
  await content.press("ControlOrMeta+z");
  await expectPictureWidths({ page, widths: [] });
  await expect(content.locator("> p")).toHaveText([FIELD_NOTES]);
  await expect
    .poll(
      async () => {
        return (await readDraft({ admin, dataPageId })).blocks;
      },
      { timeout: MEDIUM_WAIT },
    )
    .toEqual([BODY_PARAGRAPH]);
});

test("the private picture URL denies a shared viewer, an outsider, and an anonymous request", async ({
  page,
  pictureDraft,
  e2eWorkerDb,
  e2eViewerMembership,
  request,
}) => {
  const { admin, workspaceId } = pictureDraft;
  const dataPageId = await pictureDraft.seed();
  const outsider = {
    email: `e2e-picture-${dataPageId}@example.test`,
    password: crypto.randomUUID(),
  };
  const outsideWorkspace = {
    ownerEmail: outsider.email,
    workspaceSlug: `${e2eWorkerDb.workspaceSlug}-picture-other`,
  };
  const { viewerUserId } = e2eViewerMembership;
  try {
    await admin
      .from("resource_shares")
      .insert({
        resource_type: "data_page",
        resource_id: dataPageId,
        workspace_id: workspaceId,
        principal_type: "user",
        principal_id: viewerUserId,
        role: "viewer",
      })
      .throwOnError();
    await ensureAuthUserExists(outsider);
    await provisionFreshE2EWorkspaceForOwner(outsideWorkspace);
    await pictureDraft.open(dataPageId);
    const file = await makeSmallPicture({ page, width: 31, color: "red" });
    const spot = await addPictureSpot(page);
    await choosePicture({ page, file, button: spot });
    const fileId = await waitForPictureFile({ admin, dataPageId });
    const path = DataPagePictures.getDraftPath({ dataPageId, fileId });
    const {
      data: { publicUrl },
    } = admin.storage.from(DataPagePictures.BUCKET).getPublicUrl(path);
    await expectPrivatePictureDownload({
      request,
      publicUrl,
      editor: e2eWorkerDb.primaryUser,
      viewer: e2eWorkerDb.secondaryUser,
      outsider,
    });
  } finally {
    await admin
      .from("resource_shares")
      .delete()
      .eq("resource_type", "data_page")
      .eq("resource_id", dataPageId)
      .eq("principal_id", viewerUserId);
    await teardownE2EWorkspaceBySlug(outsideWorkspace);
    await cleanupTestUser(outsider.email);
  }
});

test("undo restores the old picture and both stored files survive reopening today", async ({
  page,
  pictureDraft,
}) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  const original = await makeSmallPicture({ page, width: 31, color: "red" });
  const replacement = await makeSmallPicture({
    page,
    width: 47,
    color: "blue",
  });
  const spot = await addPictureSpot(page);
  await choosePicture({ page, file: original, button: spot });
  await expectPictureWidths({ page, widths: [31] });
  const { admin } = pictureDraft;
  const originalId = await waitForPictureFile({ admin, dataPageId });

  const content = page.getByLabel("Page content");
  await content.getByRole("button", { name: "Change this picture" }).click();
  const chooseAgain = page.getByRole("button", {
    name: "Choose another picture",
  });
  await choosePicture({ page, file: replacement, button: chooseAgain });
  await expectPictureWidths({ page, widths: [47] });
  await content.press("ControlOrMeta+z");
  await expectPictureWidths({ page, widths: [31] });
  const beforeReopen = await listPictureNames({ admin, dataPageId });
  expect(beforeReopen).toHaveLength(2);
  expect(beforeReopen).toContain(originalId);
  await expect
    .poll(
      async () => {
        return getPictureFileIds(await readDraft({ admin, dataPageId }));
      },
      { timeout: MEDIUM_WAIT },
    )
    .toEqual([originalId]);

  await openDashboards(page);
  await openPictureDraft({ page, dataPageId });
  await expectPictureWidths({ page, widths: [31] });
  expect(await listPictureNames({ admin, dataPageId })).toEqual(beforeReopen);
});

test("clicking Try again replaces the picture after a failed upload", async ({
  page,
  pictureDraft,
}) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  await expectPictureReplacementRetry({
    page,
    dataPageId,
    admin: pictureDraft.admin,
  });
});

test("dropping a picture on an empty spot fills that same block alone", async ({
  page,
  pictureDraft,
}) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  const file = await makeSmallPicture({ page, width: 31, color: "red" });
  const spot = await addPictureSpot(page);
  const { admin } = pictureDraft;
  const readImage = async () => {
    return (await readDraft({ admin, dataPageId })).blocks.filter((block) => {
      return block.type === "image";
    });
  };
  await expect
    .poll(readImage, { timeout: MEDIUM_WAIT })
    .toMatchObject([{ picture: null }]);
  const [before] = await readImage();

  await sendPictureFiles({ target: spot, files: [file], gesture: "drop-on" });
  await expectPictureWidths({ page, widths: [31] });
  await expect(spot).toHaveCount(0);
  await expect
    .poll(readImage, { timeout: MEDIUM_WAIT })
    .toMatchObject([
      { id: before!.id, width: 31, picture: { fileId: expect.any(String) } },
    ]);
});

test("a GIF named as a JPEG is refused with the picture-format message", async ({
  page,
  pictureDraft,
}) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  const spot = await addPictureSpot(page);
  await choosePicture({
    page,
    file: {
      name: "photo.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from(
        "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
        "base64",
      ),
    },
    button: spot,
  });
  await expect(
    spot.getByText("Use a PNG, JPEG or WebP picture", { exact: true }),
  ).toBeVisible();
  await expectPictureWidths({ page, widths: [] });
  expect(
    await listPictureNames({ admin: pictureDraft.admin, dataPageId }),
  ).toEqual([]);
});

test("cover and logo added and described with the keyboard survive reload", async ({
  page,
  pictureDraft,
  browserName,
}) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  const cover = await makeSmallPicture({ page, width: 61, color: "red" });
  const logo = await makeSmallPicture({ page, width: 29, color: "blue" });
  // Start with a fresh editor and no title edits or mouse interaction in it.
  await page.reload();
  await expect(page.getByLabel("Page title")).toHaveValue(PAGE_TITLE, {
    timeout: LONG_WAIT,
  });
  const coverAlt = "People on the river bank";
  const logoAlt = "Blue field team logo";
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";

  await addHeaderPictureWithKeyboard({
    page,
    tab,
    label: "Cover picture",
    file: cover,
    alt: coverAlt,
  });
  await addHeaderPictureWithKeyboard({
    page,
    tab,
    backwardToSetup: true,
    label: "Logo",
    file: logo,
    alt: logoAlt,
  });
  const { admin } = pictureDraft;
  await expect
    .poll(
      async () => {
        return (await readDraft({ admin, dataPageId })).header;
      },
      { timeout: MEDIUM_WAIT },
    )
    .toMatchObject({
      cover: { alt: coverAlt, picture: { fileId: expect.any(String) } },
      logo: { alt: logoAlt, picture: { fileId: expect.any(String) } },
    });
  await page.reload();
  await expect(
    page.getByRole("img", { name: coverAlt, exact: true }),
  ).toHaveJSProperty("naturalWidth", 61, { timeout: MEDIUM_WAIT });
  await expect(
    page.getByRole("img", { name: logoAlt, exact: true }),
  ).toHaveJSProperty("naturalWidth", 29, { timeout: MEDIUM_WAIT });
});

test("a saved draft opened offline shows descriptions for uncached pictures", async ({
  page,
  context,
  pictureDraft,
}) => {
  const alt = "A footbridge across the river";
  const dataPageId = await seedOfflinePictureDraft({ page, pictureDraft, alt });
  await withOfflinePictureDraft({
    page,
    context,
    dataPageId,
    openOnline: () => {
      return pictureDraft.open(dataPageId);
    },
    verify: async (readReplayedDraftSelects) => {
      const content = page.getByLabel("Page content");
      expect(await readReplayedDraftSelects()).toEqual([
        "data_page_id",
        "data_page_id,document,revision,updated_at,updated_by,data_pages(page_type)",
      ]);
      await expect(
        content.getByRole("img", { name: alt, exact: true }),
      ).toHaveText(alt);
      const missing = "Picture without a description";
      await expect(
        content.getByRole("img", { name: missing, exact: true }),
      ).toHaveText(missing);
      await expect(content.locator("img[data-page-picture]")).toHaveCount(0);
    },
  });
});

for (const width of [1000, 390]) {
  test(`pictures and their text stay inside canvas items at ${width}px`, async ({ page, pictureDraft }) => {
    const ids = [DataPagePictures.makeFileId("image/png"), DataPagePictures.makeFileId("image/png")];
    const dataPageId = await pictureDraft.seed([{
      type: "canvas", id: crypto.randomUUID(), height: 400,
      items: ids.map((fileId, index) => ({
        id: crypto.randomUUID(), x: index * 600, y: 24, width: 480, height: 320,
        blocks: [{ type: "image", id: crypto.randomUUID(), picture: { fileId }, alt: index ? "" : "A red picture", caption: index ? undefined : "A caption", width: 31, height: 20 }],
      })),
    }]);
    const file = await makeSmallPicture({ page, width: 31, color: "red" });
    for (const fileId of ids) {
      await pictureDraft.admin.storage.from(DataPagePictures.BUCKET).throwOnError().upload(
        DataPagePictures.getDraftPath({ dataPageId, fileId }), file.buffer, { contentType: file.mimeType },
      );
    }
    await pictureDraft.open(dataPageId);
    await page.setViewportSize({ width, height: 900 });
    const items = page.locator("[data-page-canvas-item][data-lone-drawing]");
    await expect(items).toHaveCount(2);
    let previousPosition: string | undefined;
    await expect.poll(async () => {
      const bounds = await items.first().boundingBox();
      const position = bounds && `${bounds.x},${bounds.y},${bounds.width},${bounds.height}`;
      const settled = position !== undefined && position === previousPosition;
      previousPosition = position;
      return settled;
    }, { intervals: [200] }).toBe(true);
    await expect(items.nth(0).locator("figcaption")).toHaveText("A caption");
    await expect(items.nth(1).getByLabel("Describe this picture")).toBeVisible();
    for (let index = 0; index < 2; index++) {
      const item = items.nth(index);
      const content = item.locator(":scope > div").nth(1);
      const blockElement = content.locator(":scope > [data-tile-id]");
      const picture = item.locator("[data-page-image]");
      await expect(picture).toBeVisible();
      const frame = (await content.boundingBox())!;
      const block = (await blockElement.boundingBox())!;
      expect(Math.abs(block.width - frame.width)).toBeLessThanOrEqual(2);
      expect(Math.abs(block.height - frame.height)).toBeLessThanOrEqual(2);
      const pictureBox = (await picture.boundingBox())!;
      expect(pictureBox.x).toBeGreaterThanOrEqual(frame.x - 1);
      expect(pictureBox.x + pictureBox.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
      expect(pictureBox.y).toBeGreaterThanOrEqual(frame.y - 1);
      expect(pictureBox.y + pictureBox.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
      const parts = [
        item.locator("img[data-page-picture]"),
        ...(index
          ? [item.getByLabel("Describe this picture"), item.getByText("People who cannot see it will hear this.")]
          : [item.locator("figcaption")]),
      ];
      for (const part of parts) {
        await expect(part).toBeVisible();
        const box = (await part.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(frame.x - 1);
        expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
        expect(box.y).toBeGreaterThanOrEqual(frame.y - 1);
        expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
      }
    }
  });
}

test("keyboard adds a picture to a canvas and an open row spot", async ({ page, pictureDraft }) => {
  const dataPageId = await pictureDraft.seed([
    { type: "canvas", id: crypto.randomUUID(), height: 400, items: [] },
    { type: "row", id: crypto.randomUUID(), columns: [
      { id: crypto.randomUUID(), width: 600, blocks: [{ type: "paragraph", id: crypto.randomUUID(), content: [] }] },
      { id: crypto.randomUUID(), width: 600, blocks: [{ type: "paragraph", id: crypto.randomUUID(), content: [{ type: "text", text: "Other column" }] }] },
    ] },
  ]);
  await pictureDraft.open(dataPageId);
  const add = page.getByRole("toolbar", { name: "Add to this area" }).getByRole("button", { name: "Picture" });
  await add.focus();
  await page.keyboard.press("Enter");
  const canvasSpot = page.locator("[data-page-canvas-item]").getByRole("button", { name: /Choose a picture/ });
  await expect(canvasSpot).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(canvasSpot).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Page content")).toBeFocused();
  await expect(canvasSpot.locator("xpath=ancestor::*[@data-tile-id][1]")).toHaveClass(/ProseMirror-selectednode/);
  const fill = page.getByRole("toolbar", { name: "Fill this spot" }).getByRole("button", { name: "Picture" });
  await fill.focus();
  await page.keyboard.press("Enter");
  const rowSpot = page.getByRole("button", { name: /Choose a picture/ }).last();
  await expect(rowSpot).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(rowSpot).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Page content")).toBeFocused();
  await expect(rowSpot.locator("xpath=ancestor::*[@data-tile-id][1]")).toHaveClass(/ProseMirror-selectednode/);
});

test("page setup width works from the keyboard", async ({ page, pictureDraft }) => {
  await pictureDraft.open(await pictureDraft.seed());
  const setup = page.getByRole("button", { name: "Page setup" });
  await setup.focus();
  await page.keyboard.press("Enter");
  const selected = page.getByRole("radio", { name: /Standard/ });
  for (let press = 0; press < 20 && !(await selected.evaluate((element) => element === document.activeElement)); press += 1) {
    await page.keyboard.press("Tab");
  }
  await expect(selected).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("radio", { name: /Full window/ })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(setup).toBeFocused();
});


test("a picture pasted onto the focused logo survives reload", async ({ page, context, pictureDraft, browserName }) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  const logo = await makeSmallPicture({ page, width: 29, color: "blue" });
  if (browserName === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(page.url()).origin });
  }
  await page.evaluate((encoded) => {
    const button = document.createElement("button");
    button.textContent = "Copy test picture";
    Object.assign(button.style, { position: "fixed", top: "16px", right: "16px", zIndex: "2147483647" });
    document.body.append(button);
    button.addEventListener("click", () => {
      const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
      const picture = new Blob([bytes], { type: "image/png" });
      (window as typeof window & { copiedPicture: Promise<void> }).copiedPicture = navigator.clipboard.write([new ClipboardItem({ "image/png": picture })]);
    });
  }, logo.buffer.toString("base64"));
  await test.step("Write the picture to the clipboard", async () => {
    await page.getByRole("button", { name: "Copy test picture" }).click();
    await page.evaluate(() => Promise.race([
      (window as typeof window & { copiedPicture: Promise<void> }).copiedPicture,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("Writing the test picture to the clipboard timed out")), 5000);
      }),
    ]));
  });
  await page.getByRole("button", { name: "Copy test picture" }).evaluate((element) => element.remove());
  await page.getByRole("button", { name: "Page setup" }).click();
  await page.getByRole("switch", { name: "Logo", exact: true }).check();
  await page.keyboard.press("Escape");
  const spot = page.getByRole("button", { name: /Choose a picture/ });
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  for (let index = 0; index < 30 && !(await spot.evaluate((element) => element === document.activeElement)); index += 1) {
    await page.keyboard.press(tab);
  }
  await expect(spot).toBeFocused();
  await page.evaluate(() => {
    document.addEventListener("paste", (event) => {
      if (!event.isTrusted) {
        return;
      }
      const evidence = {
        trusted: event.isTrusted,
        target: event.target,
        types: Array.from(event.clipboardData?.items ?? [], (item) => item.type),
        sizes: Array.from(event.clipboardData?.files ?? [], (file) => file.size),
      };
      (window as typeof window & { picturePaste: typeof evidence }).picturePaste = evidence;
    }, { once: true, capture: true });
  });
  await page.keyboard.press("ControlOrMeta+v");
  const evidence = await page.evaluate(() => {
    const paste = (window as typeof window & { picturePaste?: { trusted: boolean; target: EventTarget | null; types: string[]; sizes: number[] } }).picturePaste;
    return paste && { trusted: paste.trusted, types: paste.types, sizes: paste.sizes };
  });
  expect(evidence?.trusted).toBe(true);
  expect(evidence?.types).toContain("image/png");
  const hasNativeBytes = evidence?.sizes.some((size) => size > 0) ?? false;
  if (browserName === "firefox" && !hasNativeBytes) {
    // Headless Firefox reports the PNG item but exposes no file bytes.
    const pasteHandled = await page.evaluate((encoded) => {
      const paste = (window as typeof window & { picturePaste: { target: EventTarget } }).picturePaste;
      const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], "logo.png", { type: "image/png" }));
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: transfer });
      paste.target.dispatchEvent(event);
      return event.defaultPrevented;
    }, logo.buffer.toString("base64"));
    expect(pasteHandled).toBe(true);
  } else {
    expect(hasNativeBytes).toBe(true);
  }
  const storedLogo = page.locator("[data-header-stored-picture] img");
  await expect(storedLogo).toHaveJSProperty("naturalWidth", 29, { timeout: MEDIUM_WAIT });
  await expect(page.getByRole("textbox", { name: "Page content" }).locator("img[data-page-picture]")).toHaveCount(0);
  await expect.poll(async () => (await readDraft({ admin: pictureDraft.admin, dataPageId })).header?.logo?.picture, { timeout: MEDIUM_WAIT }).toMatchObject({ fileId: expect.any(String) });
  await page.reload();
  await expect(storedLogo).toHaveJSProperty("naturalWidth", 29, { timeout: MEDIUM_WAIT });
});
