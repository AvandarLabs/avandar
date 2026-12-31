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
  const original = await makeSmallPicture({ page, width: 31, color: "red" });
  const replacement = await makeSmallPicture({ page, width: 47, color: "blue" });
  const spot = await addPictureSpot(page);
  await choosePicture({ page, file: original, button: spot });
  await expectPictureWidths({ page, widths: [31] });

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

  await retry.click();
  await expectPictureWidths({ page, widths: [47] });
  expect(uploads).toBe(2);
  const { admin } = pictureDraft;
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
    label: "Add a cover picture",
    file: cover,
    alt: coverAlt,
  });
  await addHeaderPictureWithKeyboard({
    page,
    tab,
    label: "Add a logo",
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
        "data_page_id,document,revision,updated_at,updated_by",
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
