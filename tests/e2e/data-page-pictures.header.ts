import {
  expect,
  seedOfflinePictureDraft,
  test,
} from "./fixtures/e2eWithPictureDraft.fixture";
import { readDraft } from "./helpers/dataPageHelpers";
import {
  addHeaderPictureWithKeyboard,
  makeSmallPicture,
  PAGE_TITLE,
} from "./helpers/dataPagePictureEditorHelpers";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import { withOfflinePictureDraft } from "./helpers/withOfflinePictureDraft";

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
