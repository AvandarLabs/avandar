import { createHash } from "node:crypto";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import {
  expect,
  test as viewerTest,
} from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import { cleanupTestUser } from "./helpers/cleanupTestUser";
import { readDraft, seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import {
  hasJpegExifGpsTag,
  hasPictureExif,
  makePhonePhoto,
} from "./helpers/makePhonePhoto";
import { parseDataPageIdFromEditorUrl } from "./helpers/parseDataPageIdFromEditorUrl";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { signInToDataPageWorkspace } from "./helpers/signInToDataPageWorkspace";
import {
  createE2ESupabaseViewerClient,
  getSupabaseAnonKeyFromEnv,
  getSupabaseUrlFromEnv,
} from "./helpers/supabase";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import {
  provisionFreshE2EWorkspaceForOwner,
  teardownE2EWorkspaceBySlug,
} from "./setup/e2eTestWorkspaceLifecycle";
import { ensureAuthUserExists } from "./setup/ensureAuthUser";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { E2EWorkerCredentials } from "./fixtures/e2e.fixture";
import type { Locator, Page } from "@playwright/test";

const PAGE_TITLE = "Field report pictures";
const FIELD_NOTES = "Field notes stay here.";
const BODY_PARAGRAPH: DataPageDocument.Block = {
  type: "paragraph",
  id: "00000000-0000-4000-8000-000000000001",
  content: [{ type: "text", text: FIELD_NOTES }],
};

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;
type PictureFile = { name: string; mimeType: string; buffer: Buffer };
type PictureDraft = {
  admin: AdminClient;
  workspaceId: string;
  seed: (blocks?: DataPageDocument.Block[]) => Promise<DataPage.Id>;
  open: (dataPageId: DataPage.Id) => Promise<void>;
};

const test = viewerTest.extend<{ pictureDraft: PictureDraft }>({
  pictureDraft: async ({ page, e2eWorkerDb }, use) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    const dataPageIds: DataPage.Id[] = [];
    try {
      await use({
        admin,
        workspaceId,
        seed: async (blocks = [BODY_PARAGRAPH]) => {
          const id = (await seedDataPageWithDraft({
            admin,
            workspaceId,
            ownerEmail: primaryUser.email,
            document: {
              ...DataPageDocument.makeEmpty(),
              header: { title: PAGE_TITLE },
              blocks,
            },
          })) as DataPage.Id;
          dataPageIds.push(id);
          return id;
        },
        open: async (dataPageId) => {
          await signInToDataPageWorkspace({
            page,
            options: { ...primaryUser, workspaceSlug },
          });
          await _openDashboards(page);
          await _openPictureDraft({ page, dataPageId });
        },
      });
    } finally {
      try {
        await Promise.all(
          dataPageIds.map(async (id) => {
            const files = await _listPictureNames({ admin, dataPageId: id });
            if (files.length > 0) {
              const paths = files.map((name) => {
                return `${id}/${name}`;
              });
              await admin.storage
                .from(DataPagePictures.BUCKET)
                .throwOnError()
                .remove(paths);
            }
          }),
        );
      } finally {
        await deleteDataPagesByIds({ admin, dataPageIds });
      }
    }
  },
});

test("a stored phone picture is upright, resized, and has no camera or GPS details", async ({
  page,
  pictureDraft,
}) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  const photo = await makePhonePhoto(page);
  expect(photo.includes("TestPhone")).toBe(true);
  expect(hasJpegExifGpsTag(photo)).toBe(true);

  const spot = await _addPictureSpot(page);
  await _choosePicture({
    page,
    file: { name: "phone.jpg", mimeType: "image/jpeg", buffer: photo },
    openChooser: () => {
      return spot.click();
    },
  });
  await _expectPictureWidths(page, [1333]);
  const { admin } = pictureDraft;
  const fileId = await _waitForPictureFile({ admin, dataPageId });
  const { data, error } = await admin.storage
    .from(DataPagePictures.BUCKET)
    .download(DataPagePictures.getDraftPath({ dataPageId, fileId }));
  if (!data) {
    throw error ?? new Error("The stored test picture could not be downloaded");
  }
  const stored = Buffer.from(await data.arrayBuffer());
  expect(stored.includes("TestPhone")).toBe(false);
  expect(hasPictureExif(stored)).toBe(false);
  const picture = await _readStoredPhoto({ page, stored, mimeType: data.type });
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
  const first = await _makeSmallPicture({ page, width: 31, color: "red" });
  const second = await _makeSmallPicture({ page, width: 47, color: "blue" });
  const third = await _makeSmallPicture({ page, width: 59, color: "green" });
  await _sendPictureFiles({
    target: notes,
    files: [first, second],
    gesture: "drop-above",
  });
  await _expectPictureWidths(page, [31, 47]);
  await notes.click();
  await _sendPictureFiles({
    target: content,
    files: [third],
    gesture: "paste",
  });
  await _expectPictureWidths(page, [31, 47, 59]);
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
  await _expectPictureWidths(page, [31, 47]);
  await content.press("ControlOrMeta+z");
  await _expectPictureWidths(page, []);
  await content.press("ControlOrMeta+z");
  await _expectPictureWidths(page, []);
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
    const file = await _makeSmallPicture({ page, width: 31, color: "red" });
    const spot = await _addPictureSpot(page);
    await _choosePicture({
      page,
      file,
      openChooser: () => {
        return spot.click();
      },
    });
    const fileId = await _waitForPictureFile({ admin, dataPageId });
    const path = DataPagePictures.getDraftPath({ dataPageId, fileId });
    const {
      data: { publicUrl },
    } = admin.storage.from(DataPagePictures.BUCKET).getPublicUrl(path);
    const storageUrl = publicUrl.replace("/object/public/", "/object/");
    const apiKey = getSupabaseAnonKeyFromEnv();

    const editorToken = await _getStorageToken(e2eWorkerDb.primaryUser);
    const allowed = await request.get(storageUrl, {
      headers: { apikey: apiKey, Authorization: `Bearer ${editorToken}` },
    });
    expect(allowed.status()).toBe(200);
    expect(allowed.headers()["content-type"]).toMatch(/^image\//);
    const bytes = await allowed.body();
    const viewerToken = await _getStorageToken(e2eWorkerDb.secondaryUser);
    const outsiderToken = await _getStorageToken(outsider);
    const deniedRequests = await Promise.all([
      request.get(storageUrl, {
        headers: { apikey: apiKey, Authorization: `Bearer ${viewerToken}` },
      }),
      request.get(storageUrl, {
        headers: { apikey: apiKey, Authorization: `Bearer ${outsiderToken}` },
      }),
      request.get(storageUrl, {
        headers: { apikey: apiKey, Authorization: `Bearer ${apiKey}` },
      }),
      request.get(publicUrl),
    ]);
    await Promise.all(
      deniedRequests.map(async (response) => {
        expect([400, 404]).toContain(response.status());
        expect(response.headers()["content-type"]).not.toMatch(/^image\//);
        expect(await response.body()).not.toEqual(bytes);
      }),
    );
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
  const original = await _makeSmallPicture({ page, width: 31, color: "red" });
  const replacement = await _makeSmallPicture({
    page,
    width: 47,
    color: "blue",
  });
  const spot = await _addPictureSpot(page);
  await _choosePicture({
    page,
    file: original,
    openChooser: () => {
      return spot.click();
    },
  });
  await _expectPictureWidths(page, [31]);
  const { admin } = pictureDraft;
  const originalId = await _waitForPictureFile({ admin, dataPageId });

  const content = page.getByLabel("Page content");
  await content.getByRole("button", { name: "Change this picture" }).click();
  const chooseAgain = page.getByRole("button", {
    name: "Choose another picture",
  });
  await _choosePicture({
    page,
    file: replacement,
    openChooser: () => {
      return chooseAgain.click();
    },
  });
  await _expectPictureWidths(page, [47]);
  await content.press("ControlOrMeta+z");
  await _expectPictureWidths(page, [31]);
  const beforeReopen = await _listPictureNames({ admin, dataPageId });
  expect(beforeReopen).toHaveLength(2);
  expect(beforeReopen).toContain(originalId);
  await expect
    .poll(
      async () => {
        return _getPictureFileIds(await readDraft({ admin, dataPageId }));
      },
      { timeout: MEDIUM_WAIT },
    )
    .toEqual([originalId]);

  await _openDashboards(page);
  await _openPictureDraft({ page, dataPageId });
  await _expectPictureWidths(page, [31]);
  expect(await _listPictureNames({ admin, dataPageId })).toEqual(beforeReopen);
});

test("dropping a picture on an empty spot fills that same block alone", async ({
  page,
  pictureDraft,
}) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  const file = await _makeSmallPicture({ page, width: 31, color: "red" });
  const spot = await _addPictureSpot(page);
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

  await _sendPictureFiles({ target: spot, files: [file], gesture: "drop-on" });
  await _expectPictureWidths(page, [31]);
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
  const spot = await _addPictureSpot(page);
  await _choosePicture({
    page,
    file: {
      name: "photo.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from(
        "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
        "base64",
      ),
    },
    openChooser: () => {
      return spot.click();
    },
  });
  await expect(
    spot.getByText("Use a PNG, JPEG or WebP picture", { exact: true }),
  ).toBeVisible();
  await _expectPictureWidths(page, []);
  expect(
    await _listPictureNames({ admin: pictureDraft.admin, dataPageId }),
  ).toEqual([]);
});

test("cover and logo added and described with the keyboard survive reload", async ({
  page,
  pictureDraft,
  browserName,
}) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  const cover = await _makeSmallPicture({ page, width: 61, color: "red" });
  const logo = await _makeSmallPicture({ page, width: 29, color: "blue" });
  // Start with a fresh editor and no title edits or mouse interaction in it.
  await page.reload();
  await expect(page.getByLabel("Page title")).toHaveValue(PAGE_TITLE, {
    timeout: LONG_WAIT,
  });
  const coverAlt = "People on the river bank";
  const logoAlt = "Blue field team logo";
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";

  await _addHeaderPictureWithKeyboard({
    page,
    tab,
    label: "Add a cover picture",
    file: cover,
    alt: coverAlt,
  });
  await _addHeaderPictureWithKeyboard({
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
  const { admin } = pictureDraft;
  const alt = "A footbridge across the river";
  const described = DataPagePictures.makeFileId("image/png");
  const undescribed = DataPagePictures.makeFileId("image/png");
  const dataPageId = await pictureDraft.seed([
    BODY_PARAGRAPH,
    {
      type: "image",
      id: crypto.randomUUID(),
      picture: { fileId: described },
      alt,
      width: 31,
      height: 20,
    },
    {
      type: "image",
      id: crypto.randomUUID(),
      picture: { fileId: undescribed },
      alt: "",
      width: 31,
      height: 20,
    },
  ]);
  const file = await _makeSmallPicture({ page, width: 31, color: "red" });
  const bucket = admin.storage.from(DataPagePictures.BUCKET).throwOnError();
  await Promise.all(
    [described, undescribed].map(async (fileId) => {
      await bucket.upload(
        DataPagePictures.getDraftPath({ dataPageId, fileId }),
        file.buffer,
        { contentType: file.mimeType },
      );
    }),
  );

  const downloads = new Set<string>();
  const release = Promise.withResolvers<void>();
  const pictureRequests = new RegExp(
    `/storage/v1/object/(?:authenticated/)?${DataPagePictures.BUCKET}/${dataPageId}/`,
  );
  let offline = false;
  try {
    const finishCapturingDraftReads = await _capturePictureDraftReads({
      page,
      dataPageId,
    });
    // Leave the online picture requests pending so their bytes never enter the
    // cache.
    await page.route(pictureRequests, async (route) => {
      if (!offline) {
        downloads.add(route.request().url());
        await release.promise;
      }
      await route.fallback();
    });
    await pictureDraft.open(dataPageId);
    await expect
      .poll(
        () => {
          return downloads.size;
        },
        { timeout: MEDIUM_WAIT },
      )
      .toBe(2);
    const content = page.getByLabel("Page content");
    await expect(
      content.locator('[data-page-picture-placeholder][aria-busy="true"]'),
    ).toHaveCount(2);
    await _openDashboards(page);
    await expect(content).toHaveCount(0);
    const cachedReads = await finishCapturingDraftReads();
    await context.setOffline(true);
    await page.waitForFunction(() => {
      return !navigator.onLine;
    });
    offline = true;
    const readReplayedDraftSelects = await _replayPictureDraftReadsOffline({
      page,
      cachedReads,
    });

    await _openPictureDraft({ page, dataPageId });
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
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    release.resolve();
    await context.setOffline(false);
  }
});

type CachedPictureDraftRead = {
  bearerDigest: string;
  body: string;
  contentType: string;
  status: number;
};

async function _capturePictureDraftReads({
  page,
  dataPageId,
}: Readonly<{
  page: Page;
  dataPageId: DataPage.Id;
}>): Promise<() => Promise<ReadonlyMap<string, CachedPictureDraftRead>>> {
  const supabaseOrigin = new URL(getSupabaseUrlFromEnv()).origin;
  const pageFilter = `eq.${dataPageId}`;
  const cachedReads = new Map<string, CachedPictureDraftRead>();
  const isFixtureRead = (url: URL) => {
    const isPage =
      url.pathname === "/rest/v1/data_pages" &&
      url.searchParams.get("id") === pageFilter;
    const isDraft =
      url.pathname === "/rest/v1/data_pages__drafts" &&
      url.searchParams.get("data_page_id") === pageFilter;
    return url.origin === supabaseOrigin && (isPage || isDraft);
  };
  await page.route(isFixtureRead, async (route) => {
    const request = route.request();
    const authorization = await request.headerValue("authorization");
    if (request.method() !== "GET" || !authorization?.startsWith("Bearer ")) {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    if (response.ok()) {
      cachedReads.set(request.url(), {
        bearerDigest: createHash("sha256").update(authorization).digest("hex"),
        body: await response.text(),
        contentType: response.headers()["content-type"] ?? "application/json",
        status: response.status(),
      });
    }
    await route.fulfill({ response });
  });
  return async () => {
    await page.unroute(isFixtureRead);
    return cachedReads;
  };
}

type PictureDraftReplayWindow = Window & {
  replayedPictureDraftSelects?: Set<string>;
};

async function _replayPictureDraftReadsOffline({
  page,
  cachedReads,
}: Readonly<{
  page: Page;
  cachedReads: ReadonlyMap<string, CachedPictureDraftRead>;
}>): Promise<() => Promise<string[]>> {
  // Vite does not run Workbox in development. Serve this page's cached reads
  // before the browser needs a network connection to make the request.
  await page.evaluate(
    (reads) => {
      const browser: PictureDraftReplayWindow = window;
      const fetchFromNetwork = browser.fetch.bind(browser);
      const cached = new Map(reads);
      const replayedDraftSelects = new Set<string>();
      browser.replayedPictureDraftSelects = replayedDraftSelects;

      browser.fetch = async (input, init) => {
        const request = input instanceof Request ? input : undefined;
        const url = new URL(request?.url ?? String(input), location.href);
        const method = init?.method ?? request?.method ?? "GET";
        const response = cached.get(url.href);
        if (
          navigator.onLine ||
          method.toUpperCase() !== "GET" ||
          response === undefined
        ) {
          return fetchFromNetwork(input, init);
        }
        const headers = new Headers(init?.headers ?? request?.headers);
        const authorization = headers.get("authorization");
        if (!authorization?.startsWith("Bearer ")) {
          return fetchFromNetwork(input, init);
        }
        const digest = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(authorization),
        );
        const bearerDigest = Array.from(new Uint8Array(digest), (byte) => {
          return byte.toString(16).padStart(2, "0");
        }).join("");
        if (bearerDigest !== response.bearerDigest) {
          return fetchFromNetwork(input, init);
        }
        const select = url.searchParams.get("select");
        if (url.pathname === "/rest/v1/data_pages__drafts" && select !== null) {
          replayedDraftSelects.add(select);
        }
        return new Response(response.body, {
          status: response.status,
          headers: { "Content-Type": response.contentType },
        });
      };
    },
    [...cachedReads],
  );

  return () => {
    return page.evaluate(() => {
      const browser: PictureDraftReplayWindow = window;
      return [...(browser.replayedPictureDraftSelects ?? [])].sort();
    });
  };
}

async function _openDashboards(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Dashboards", exact: true }).click();
}

async function _openPictureDraft({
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

async function _listPictureNames({
  admin,
  dataPageId,
}: Readonly<{ admin: AdminClient; dataPageId: DataPage.Id }>): Promise<
  string[]
> {
  const { data } = await admin.storage
    .from(DataPagePictures.BUCKET)
    .throwOnError()
    .list(dataPageId, { sortBy: { column: "name", order: "asc" } });
  return (
    data?.map(({ name }) => {
      return name;
    }) ?? []
  );
}

async function _addPictureSpot(page: Page): Promise<Locator> {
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
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    openChooser(),
  ]);
  await chooser.setFiles(file);
}

async function _makeSmallPicture({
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

async function _sendPictureFiles({
  target,
  files,
  gesture,
}: Readonly<{
  target: Locator;
  files: readonly PictureFile[];
  gesture: "paste" | "drop-above" | "drop-on";
}>): Promise<void> {
  if (gesture !== "paste") {
    await target.scrollIntoViewIfNeeded();
  }
  await target.evaluate(
    (element, { pictures, action }) => {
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
        const options = {
          dataTransfer: transfer,
          bubbles: true,
          cancelable: true,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + (action === "drop-above" ? 1 : rect.height / 2),
        };
        element.dispatchEvent(new DragEvent("dragover", options));
        element.dispatchEvent(new DragEvent("drop", options));
      }
    },
    {
      action: gesture,
      pictures: files.map(({ name, mimeType, buffer }) => {
        return {
          name,
          mimeType,
          encoded: buffer.toString("base64"),
        };
      }),
    },
  );
}

async function _expectPictureWidths(
  page: Page,
  widths: readonly number[],
): Promise<void> {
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

function _getPictureFileIds(document: DataPageDocument.T): string[] {
  return DataPageDocument.getPictures(document).flatMap(({ picture }) => {
    return "fileId" in picture ? [picture.fileId] : [];
  });
}

async function _waitForPictureFile({
  admin,
  dataPageId,
}: Readonly<{ admin: AdminClient; dataPageId: DataPage.Id }>): Promise<string> {
  const readFiles = async () => {
    return _getPictureFileIds(await readDraft({ admin, dataPageId }));
  };
  await expect.poll(readFiles, { timeout: MEDIUM_WAIT }).toHaveLength(1);
  return (await readFiles())[0]!;
}

type ReadStoredPhotoResult = {
  width: number;
  height: number;
  topRed: number;
  topBlue: number;
  bottomRed: number;
  bottomBlue: number;
};

async function _readStoredPhoto({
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

async function _getStorageToken(
  credentials: E2EWorkerCredentials,
): Promise<string> {
  const client = await createE2ESupabaseViewerClient(credentials);
  const {
    data: { session },
    error,
  } = await client.auth.getSession();
  if (!session || error) {
    throw error ?? new Error("Missing Storage session");
  }
  return session.access_token;
}

type AddHeaderPictureWithKeyboardOptions = {
  page: Page;
  tab: "Alt+Tab" | "Tab";
  label: string;
  file: PictureFile;
  alt: string;
};

async function _addHeaderPictureWithKeyboard({
  page,
  tab,
  label,
  file,
  alt,
}: Readonly<AddHeaderPictureWithKeyboardOptions>): Promise<void> {
  const add = page.getByRole("button", { name: label, exact: true });
  await expect(add).toBeEnabled();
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

async function _tabTo({
  page,
  target,
  tab,
}: Readonly<{
  page: Page;
  target: Locator;
  tab: "Alt+Tab" | "Tab";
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
