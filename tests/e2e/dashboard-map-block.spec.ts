/*
 * A map added to a dashboard from the GIS export sheet renders live for a
 * workspace member. Published to the web, the same kind of dashboard shows a
 * signed-out visitor the map's rendered output: points displaced, no dataset
 * downloaded.
 *
 * The dataset, the map, and its displaced point layer are built in
 * `beforeAll`, in a browser context of its own, because they are
 * preconditions rather than the behavior under test.
 */
import { expect, test } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import { signInWithEmailPassword, switchToWorkspaceUser } from "./helpers/auth";
import {
  GIS_LAT_LNG_POINTS_CSV_PATH,
  GIS_LAT_LNG_POINTS_ROW_COUNT,
} from "./helpers/constants";
import {
  buildDisplacedPointLayer,
  deleteMapBlockDashboard,
  expectAllMapBlockPointsRendered,
  isMapBlockSourceCoordinate,
  MAP_BLOCK_DATASET_NAME,
  MAP_BLOCK_MAP_NAME,
  readRenderedMapPoints,
  seedMapBlockDashboard,
} from "./helpers/dashboardMapBlockHelpers";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { importDatasetViaUi } from "./helpers/importDatasetViaUi";
import { parseDashboardIdFromEditorUrl } from "./helpers/parseDashboardIdFromEditorUrl";
import { seedAvaMap } from "./helpers/seedAvaMap";
import { deleteAllDashboardsForOwner } from "./helpers/seedDashboard";
import {
  closeShareModal,
  openShareModal,
  setGeneralAccess,
} from "./helpers/shareModalFlow";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import { installDuckDbExtensionCache } from "./setup/installDuckDbExtensionCache";

/** What `beforeAll` created, so `afterAll` removes exactly that. */
const seededWorld: {
  workspaceId: string | undefined;
  mapId: string | undefined;
  datasetId: string | undefined;
} = { workspaceId: undefined, mapId: undefined, datasetId: undefined };

test.describe("dashboard map block", () => {
  test.beforeAll(async ({ browser, e2eWorkerDb }, testInfo) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    seededWorld.workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    seededWorld.mapId = await seedAvaMap({
      admin,
      workspaceId: seededWorld.workspaceId,
      ownerEmail: primaryUser.email,
      name: MAP_BLOCK_MAP_NAME,
    });
    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      reducedMotion: "reduce",
    });
    await installDuckDbExtensionCache(context);
    try {
      const page = await context.newPage();
      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });
      await importDatasetViaUi({
        page,
        workspaceSlug,
        filePath: GIS_LAT_LNG_POINTS_CSV_PATH,
        expectedRowCount: GIS_LAT_LNG_POINTS_ROW_COUNT,
        onDatasetCreated: (datasetId) => {
          seededWorld.datasetId = datasetId;
        },
      });
      await buildDisplacedPointLayer(page);
    } finally {
      await context.close();
    }
  });

  test.afterAll(async () => {
    const admin = createSupabaseAdminClient();
    await deleteMapsByIds({
      admin,
      mapIds: seededWorld.mapId ? [seededWorld.mapId] : [],
    });
    if (seededWorld.datasetId && seededWorld.workspaceId) {
      await deleteDatasetFixture({
        admin,
        datasetId: seededWorld.datasetId,
        workspaceId: seededWorld.workspaceId,
      });
    }
  });

  test("a workspace member sees the live map added from the export sheet", async ({
    page,
    e2eWorkerDb,
    e2eViewerMembership,
  }) => {
    const { workspaceSlug, primaryUser, secondaryUser } = e2eWorkerDb;
    const { admin, workspaceId } = e2eViewerMembership;
    let dashboardId: string | undefined;
    try {
      // No dashboards, so the modal opens straight on "create".
      await deleteAllDashboardsForOwner({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
      });
      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });
      await page.getByRole("link", { name: "Maps" }).click();
      await page
        .getByRole("link", { name: `Open the map ${MAP_BLOCK_MAP_NAME}` })
        .click();
      await page.getByRole("button", { name: "Export", exact: true }).click();
      await page
        .getByRole("dialog", { name: "Export" })
        .getByRole("button", { name: "Add to dashboard" })
        .click();
      const addDialog = page.getByRole("dialog", { name: "Add to dashboard" });
      await addDialog
        .getByRole("textbox", { name: "Dashboard name" })
        .fill("E2E coverage dashboard");
      await addDialog
        .getByRole("button", { name: "Create dashboard & save" })
        .click();
      await page.getByText("Open dashboard").click();
      await expect(page).toHaveURL(/\/dashboards\/edit\//, {
        timeout: LONG_WAIT,
      });
      dashboardId = parseDashboardIdFromEditorUrl(page.url());

      const editorFrame = page.locator("iframe").first().contentFrame();
      await expect(
        editorFrame.getByRole("region", {
          name: `Map of ${MAP_BLOCK_MAP_NAME}`,
        }),
      ).toBeVisible({ timeout: LONG_WAIT });
      await expect(
        editorFrame.getByText("Dashboard filters don't apply to this map yet."),
      ).toBeVisible();

      await openShareModal(page);
      await setGeneralAccess(page, "Workspace", "viewer");
      const shareDialog = page.getByRole("dialog", { name: /^Share / });
      await shareDialog
        .getByRole("button", { name: "Publish to workspace" })
        .click();
      await expect(shareDialog).toContainText(
        "This dashboard is published to your workspace",
        { timeout: LONG_WAIT },
      );
      await closeShareModal(page);

      await switchToWorkspaceUser(page, {
        email: secondaryUser.email,
        password: secondaryUser.password,
        workspaceSlug,
      });
      await page.goto(`/${workspaceSlug}/d/${dashboardId}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(
        page.getByRole("region", { name: `Map of ${MAP_BLOCK_MAP_NAME}` }),
      ).toBeVisible({ timeout: LONG_WAIT });
      await expectAllMapBlockPointsRendered(page);
    } finally {
      await deleteMapBlockDashboard({ admin, dashboardId });
    }
  });

  test("a signed-out visitor sees the published map's displaced points and no dataset", async ({
    browser,
    page,
    e2eWorkerDb,
    e2eViewerMembership,
  }, testInfo) => {
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const { admin, workspaceId } = e2eViewerMembership;
    const mapId = seededWorld.mapId;
    if (!mapId) {
      throw new Error("beforeAll did not seed the map.");
    }
    let dashboardId: string | undefined;
    const visitorContext = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
    });
    try {
      dashboardId = await seedMapBlockDashboard({
        admin,
        mapId,
        ownerEmail: primaryUser.email,
        workspaceId,
      });

      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });
      await page.goto(`/${workspaceSlug}/dashboards/edit/${dashboardId}`, {
        waitUntil: "domcontentloaded",
      });
      await openShareModal(page);
      const shareDialog = page.getByRole("dialog", { name: /^Share / });
      await shareDialog
        .getByRole("combobox", { name: "General access" })
        .click();
      await page.getByRole("option", { name: "Anyone with the link" }).click();
      await shareDialog
        .getByRole("button", { name: "Advanced options" })
        .click();
      await expect(shareDialog).toContainText(
        `${MAP_BLOCK_DATASET_NAME}: 8 features`,
        {
          timeout: LONG_WAIT,
        },
      );
      await expect(
        shareDialog.getByLabel("Custom URL is available"),
      ).toBeVisible({ timeout: MEDIUM_WAIT });
      await shareDialog
        .getByRole("button", { name: "Publish publicly" })
        .click();
      await expect(shareDialog).toContainText("This dashboard is public", {
        timeout: LONG_WAIT,
      });

      await installDuckDbExtensionCache(visitorContext);
      const visitor = await visitorContext.newPage();
      const storageRequestUrls: string[] = [];
      visitor.on("request", (request) => {
        if (request.url().includes("/storage/v1/object/")) {
          storageRequestUrls.push(request.url());
        }
      });
      await visitor.goto(`/d/${dashboardId}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(
        visitor.getByRole("region", { name: `Map of ${MAP_BLOCK_MAP_NAME}` }),
      ).toBeVisible({ timeout: LONG_WAIT });
      await expectAllMapBlockPointsRendered(visitor);

      const publicPoints = await readRenderedMapPoints(visitor);
      expect(publicPoints.filter(isMapBlockSourceCoordinate)).toEqual([]);
      expect(
        storageRequestUrls.some((url) => {
          return url.includes(`/maps/${mapId}.json`);
        }),
      ).toBe(true);
      expect(
        storageRequestUrls.filter((url) => {
          return url.includes("/datasets/");
        }),
      ).toEqual([]);
    } finally {
      await visitorContext.close();
      await deleteMapBlockDashboard({ admin, dashboardId });
    }
  });

  test("a map that shows a column the author did not choose stops a public publish", async ({
    page,
    e2eWorkerDb,
    e2eViewerMembership,
  }) => {
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const { admin, workspaceId } = e2eViewerMembership;
    const { mapId, datasetId } = seededWorld;
    if (!mapId || !datasetId) {
      throw new Error("beforeAll did not seed the map and its dataset.");
    }
    const dashboardId = await seedMapBlockDashboard({
      admin,
      mapId,
      ownerEmail: primaryUser.email,
      workspaceId,
    });
    try {
      await admin
        .from("data_pages__publish_settings")
        .insert({
          data_page_id: dashboardId,
          settings: {
            version: 1,
            slices: {
              [datasetId]: { mode: "custom", columns: ["id"], rowFilters: [] },
            },
          },
        })
        .throwOnError();

      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });
      await page.goto(`/${workspaceSlug}/dashboards/edit/${dashboardId}`, {
        waitUntil: "domcontentloaded",
      });
      await openShareModal(page);
      const dialog = page.getByRole("dialog", { name: /^Share / });
      const generalAccess = dialog.getByRole("combobox", {
        name: "General access",
      });
      const publicOption = page.getByRole("option", {
        name: "Anyone with the link",
      });
      const publishPublicly = dialog.getByRole("button", {
        name: "Publish publicly",
      });
      const slugAvailable = dialog.getByLabel("Custom URL is available");
      const mapReason = dialog
        .getByText(`The map "${MAP_BLOCK_MAP_NAME}" shows`)
        .filter({ hasText: MAP_BLOCK_DATASET_NAME })
        .filter({ hasText: "latitude" });

      await generalAccess.click();
      await publicOption.click();
      await expect(slugAvailable).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect(mapReason).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect(publishPublicly).toBeDisabled();

      await setGeneralAccess(page, "Workspace");
      await expect(slugAvailable).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect(mapReason).toBeHidden();
      await expect(
        dialog.getByRole("button", { name: "Publish to workspace" }),
      ).toBeEnabled();

      await generalAccess.click();
      await publicOption.click();
      await dialog.getByRole("button", { name: "Advanced options" }).click();
      await dialog
        .getByRole("button", {
          name: `${MAP_BLOCK_DATASET_NAME} Custom`,
          exact: true,
        })
        .click();
      await dialog.getByRole("radio", { name: "Whole dataset" }).check();
      await expect(slugAvailable).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect(publishPublicly).toBeEnabled();
      await publishPublicly.click();
      await expect(dialog).toContainText("This dashboard is public", {
        timeout: LONG_WAIT,
      });
    } finally {
      await deleteMapBlockDashboard({ admin, dashboardId });
    }
  });
});
