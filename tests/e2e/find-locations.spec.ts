import { expect, test } from "./fixtures/findLocationsRun.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import {
  FIND_LOCATIONS_CSV_PATH,
  FIND_LOCATIONS_EXCLUSIVE_QUEUE_ENV,
  FIND_LOCATIONS_ROW_COUNT,
} from "./helpers/constants";
import { deleteDatasetAndShares } from "./helpers/datasetSharingCleanup";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { assertSafeToStartJobServer } from "./helpers/findLocations/assertSafeToStartJobServer";
import { retireGeocodingWork } from "./helpers/findLocations/geocodingUsageHelpers";
import {
  refuseExternalRequests,
  routeLocationsEdgeFunctions,
} from "./helpers/findLocations/locationsEdgeFunctionHelpers";
import { startJobServerForE2E } from "./helpers/findLocations/startJobServerForE2E";
import { importDatasetViaUi } from "./helpers/importDatasetViaUi";
import { seedAvaMap } from "./helpers/seedAvaMap";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import { E2E_ONLINE_TAG } from "./setup/ensureE2EViteFeatureFlags/ensureE2EViteFeatureFlags";
import type { FindLocationsRun } from "./fixtures/findLocationsRun.fixture";
import type { LocationsEdgeCalls } from "./helpers/findLocations/locationsEdgeFunctionHelpers";
import type { E2EJobServer } from "./helpers/findLocations/startJobServerForE2E";
import type { BrowserContext, Locator, Page, Request } from "@playwright/test";

const DATASET_NAME = "find-locations-addresses.csv";
const MAP_NAME = "E2E found locations";

/** The request that starts a run, and so can spend lookups. */
const START_RUN_PATH =
  "/rest/v1/rpc/rpc_background_jobs__start_geocode_dataset";

/** Site C's address is used by no other row, so its point stands alone. */
const SITE_C_COORDINATE = [-3.25, 40.75] as const;

/** Latitude, longitude and match of each row once the run finished. */
const EXPECTED_LOCATIONS = [
  ["Site A", "40.25", "-3.75", "address"],
  ["Site B", "40.25", "-3.75", "address"],
  ["Site C", "40.75", "-3.25", "address"],
  ["Site D", "39.75", "-2.75", "district"],
  ["Site E", "", "", "not found"],
  ["Site F", "39.25", "-4.25", "district"],
  ["Site G", "41.25", "-4.75", "address"],
  ["Site H", "", "", ""],
] as const;

/** Picks street then city, moving a column to prove the order is the user's. */
async function _chooseAddress({
  page,
  dialog,
}: Readonly<{ page: Page; dialog: Locator }>): Promise<void> {
  await dialog.getByRole("button", { name: "Remove street" }).click();
  await dialog.getByPlaceholder("Choose a column").click();
  await page.getByRole("option", { name: "street", exact: true }).click();
  await dialog.getByRole("button", { name: "Move street up" }).click();
  await expect(
    dialog
      .getByRole("list", { name: "Address columns, most specific first" })
      .getByRole("listitem"),
  ).toHaveText(["street", "city"]);
  await dialog.getByPlaceholder("Choose a country").click();
  await page.getByRole("option", { name: "Spain", exact: true }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
}

/** Goes to the agreement, back and forth once, then agrees. */
async function _agreeAndPreview(
  options: Readonly<{ dialog: Locator; calls: LocationsEdgeCalls }>,
): Promise<void> {
  const { calls, dialog } = options;
  await dialog.getByRole("button", { name: "Back" }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  const facts = dialog.getByRole("table", { name: "What this run covers" });
  await expect(facts.getByRole("row", { name: "Rows 8" })).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  await expect(
    facts.getByRole("row", { name: "Distinct addresses 6" }),
  ).toBeVisible();
  expect(calls.searchedTexts).toHaveLength(0);

  await dialog.getByRole("button", { name: "Agree and preview" }).click();
  await expect(
    dialog
      .getByRole("list", { name: "Previewed addresses" })
      .getByRole("listitem"),
  ).toHaveCount(5, { timeout: MEDIUM_WAIT });
}

/** Moves between the preview and the run page, then starts the run. */
async function _startRun(
  options: Readonly<{
    dialog: Locator;
    calls: LocationsEdgeCalls;
    stub: FindLocationsRun["stub"];
  }>,
): Promise<void> {
  const { calls, dialog, stub } = options;
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: "Back" }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  expect(calls.searchedTexts.length).toBeLessThanOrEqual(5);
  expect(new Set(calls.searchedTexts).size).toBe(calls.searchedTexts.length);
  expect(stub.submittedBatches).toHaveLength(0);
  await dialog.getByRole("button", { name: "Find locations" }).click();
  await expect(dialog).toBeHidden({ timeout: MEDIUM_WAIT });
}

/** Checks all three location columns. `moment` leads each failure message. */
async function _expectLocations(
  options: Readonly<{ page: Page; moment: "before reload" | "after reload" }>,
): Promise<void> {
  const { moment, page } = options;
  for (const [site, latitude, longitude, locationMatch] of EXPECTED_LOCATIONS) {
    const row = page.locator(".ag-row").filter({
      has: page.getByRole("gridcell", { name: site, exact: true }),
    });
    const label = `${moment}, ${site}`;
    await expect(
      row.locator('[col-id="latitude"]'),
      `${label}: latitude`,
    ).toHaveText(latitude, { timeout: LONG_WAIT });
    await expect(
      row.locator('[col-id="longitude"]'),
      `${label}: longitude`,
    ).toHaveText(longitude);
    await expect(
      row.locator('[col-id="location_match"]'),
      `${label}: match`,
    ).toHaveText(locationMatch);
  }
}

/** Adds the dataset as a layer and opens the point at Site C's coordinates. */
async function _expectPointOnMap(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Maps" }).click();
  await page.getByRole("link", { name: `Open the map ${MAP_NAME}` }).click();
  const mapRegion = page.getByRole("region", { name: new RegExp(MAP_NAME) });
  await mapRegion.getByRole("button", { name: "Add a layer" }).click();
  await page.getByPlaceholder("Search data sources").click();
  await page.getByRole("option", { name: DATASET_NAME }).click();
  await page
    .getByRole("region", { name: DATASET_NAME, exact: true })
    .getByRole("button", { name: "Back to layers" })
    .click();
  await expect(
    page.getByRole("region", { name: "Layers" }).getByRole("listitem"),
  ).toContainText("2 rows unmapped", { timeout: LONG_WAIT });
  const canvas = mapRegion.locator(".maplibregl-canvas");
  const feature = page.getByRole("region", { name: "Feature", exact: true });
  // The point can still be drawing when the layer's counts appear.
  await expect(async () => {
    const point = await page.evaluate((coordinate) => {
      return window.__avandarE2EMap!.project([coordinate[0], coordinate[1]]);
    }, SITE_C_COORDINATE);
    await canvas.click({ position: { x: point.x, y: point.y } });
    await expect(feature).toContainText("Site C", { timeout: 1_000 });
  }).toPass({ timeout: MEDIUM_WAIT });
}

/** Seeds an empty map, without tiles, looking at the fixture's places. */
async function _seedMap(
  options: Readonly<{
    workspaceId: string;
    ownerEmail: string;
    addCleanup: FindLocationsRun["addCleanup"];
  }>,
): Promise<void> {
  const { addCleanup, ownerEmail, workspaceId } = options;
  const admin = createSupabaseAdminClient();
  const mapId = await seedAvaMap({
    admin,
    workspaceId,
    ownerEmail,
    name: MAP_NAME,
  });
  addCleanup(() => {
    return deleteMapsByIds({ admin, mapIds: [mapId] });
  });
  const { error } = await admin
    .from("maps")
    .update({
      config: {
        __type: "AvaMapConfig",
        version: 1,
        basemap: { type: "none", background: "#ffffff" },
        view: { center: [-3.5, 40.25], zoom: 6 },
        bookmarks: [],
        layers: [],
      },
    })
    .eq("id", mapId);
  if (error) {
    throw new Error(`[e2e] map update failed: ${error.message}`);
  }
}

/** Collects every start request any page of `context` sends. */
function _recordStartRequests(context: BrowserContext): readonly Request[] {
  const startRequests: Request[] = [];
  context.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() === "POST" && pathname === START_RUN_PATH) {
      startRequests.push(request);
    }
  });
  return startRequests;
}

/**
 * Follows the run in the progress panel, from unfinished to its outcome. The
 * outcome counts distinct addresses, not rows.
 */
async function _expectRunToFinish(page: Page): Promise<void> {
  const progress = page.getByRole("status", { name: "Finding locations" });
  await expect(progress).toContainText(
    /Waiting to start…|This keeps going if you close the tab\./,
    { timeout: MEDIUM_WAIT },
  );
  await expect(progress).toContainText("Found 5 of 6 locations", {
    timeout: LONG_WAIT,
  });
}

type FlowOptions = Readonly<{
  page: Page;
  calls: LocationsEdgeCalls;
  run: FindLocationsRun;
}>;

/** Goes from the dataset page to a finished run. */
async function _findLocations(options: FlowOptions): Promise<void> {
  const { calls, page, run } = options;
  const dialog = page.getByRole("dialog", {
    name: "Find locations from addresses",
  });
  await run.stage("choose the address", async () => {
    await page.getByRole("button", { name: "More dataset actions" }).click();
    await page
      .getByRole("menuitem", { name: /Find locations from addresses/ })
      .click();
    await _chooseAddress({ page, dialog });
  });
  await run.stage("agree and preview", () => {
    return _agreeAndPreview({ dialog, calls });
  });
  await run.stage("start the run", () => {
    return _startRun({ dialog, calls, stub: run.stub });
  });
  await run.stage("wait for the run", () => {
    return _expectRunToFinish(page);
  });
}

/** Runs the flow from the dataset page to the reloaded, mapped results. */
async function _followFlow(options: FlowOptions): Promise<void> {
  const { page, run } = options;
  const startRequests = _recordStartRequests(page.context());
  await _findLocations(options);
  await run.stage("rows before reload", () => {
    return _expectLocations({ page, moment: "before reload" });
  });
  expect(startRequests).toHaveLength(1);

  const batchCount = run.stub.submittedBatches.length;
  await run.stage("rows after reload", async () => {
    await page.reload();
    await _expectLocations({ page, moment: "after reload" });
    // A run still unfinished would be listed again after a reload.
    await expect(
      page.getByRole("status", { name: "Finding locations" }),
    ).toHaveCount(0);
  });
  await run.stage("point on the map", () => {
    return _expectPointOnMap(page);
  });
  expect(startRequests).toHaveLength(1);
  expect(run.stub.submittedBatches).toHaveLength(batchCount);
  expect(run.stub.rejectedRequests).toEqual([]);
}

/** Starts the job server and routes the browser to it and the stand-in. */
async function _startHarness(
  options: Readonly<{ page: Page; run: FindLocationsRun }>,
): Promise<{ jobServer: E2EJobServer; calls: LocationsEdgeCalls }> {
  const { page, run } = options;
  const jobServer = await startJobServerForE2E({
    stub: run.stub,
    onSpawned: run.addCleanup,
  });
  const calls = await routeLocationsEdgeFunctions({ page, jobServer });
  return { jobServer, calls };
}

type ImportAddressesOptions = {
  page: Page;
  workspaceSlug: string;
  workspaceId: string;
  jobServer: E2EJobServer;
  addCleanup: FindLocationsRun["addCleanup"];
};

/** Uploads the fixture, and has its dataset and all its runs removed after. */
async function _importAddresses(
  options: Readonly<ImportAddressesOptions>,
): Promise<void> {
  const { addCleanup, jobServer, page, workspaceId, workspaceSlug } = options;
  const admin = createSupabaseAdminClient();
  await importDatasetViaUi({
    page,
    workspaceSlug,
    filePath: FIND_LOCATIONS_CSV_PATH,
    expectedRowCount: FIND_LOCATIONS_ROW_COUNT,
    onDatasetCreated: (datasetId) => {
      // The newest runs first. The job server has to stop before its rows go.
      addCleanup(() => {
        return deleteDatasetAndShares({
          supabaseAdminClient: admin,
          datasetId,
        });
      });
      addCleanup(() => {
        return retireGeocodingWork({ admin, workspaceId, datasetId });
      });
      addCleanup(jobServer.stop);
    },
  });
}

test.describe("find locations from addresses", () => {
  test.skip(
    process.env[FIND_LOCATIONS_EXCLUSIVE_QUEUE_ENV] !== "1",
    `Pending: set ${FIND_LOCATIONS_EXCLUSIVE_QUEUE_ENV}=1 only when nothing ` +
      "else uses this local stack's job queue.",
  );
  test.use({ viewport: { width: 1600, height: 900 } });

  test(
    "fills three location columns after one agreed run",
    { tag: E2E_ONLINE_TAG },
    async ({ page, context, e2eWorkerDb, baseURL, findLocationsRun: run }) => {
      const { primaryUser, workspaceSlug } = e2eWorkerDb;
      const { addCleanup } = run;
      const workspaceId = await run.stage("check the stack", async () => {
        await assertSafeToStartJobServer(baseURL!);
        return await getWorkspaceIdBySlug({
          supabaseAdminClient: createSupabaseAdminClient(),
          slug: workspaceSlug,
        });
      });
      const refusedHostnames = await refuseExternalRequests(context);
      await run.stage("seed the map", () => {
        const ownerEmail = primaryUser.email;
        return _seedMap({ workspaceId, ownerEmail, addCleanup });
      });
      const { calls, jobServer } = await run.stage("start job server", () => {
        return _startHarness({ page, run });
      });
      await run.stage("sign in", () => {
        return signInWithEmailPassword(page, { ...primaryUser, workspaceSlug });
      });
      await run.stage("import the addresses", () => {
        return _importAddresses({
          page,
          workspaceSlug,
          workspaceId,
          jobServer,
          addCleanup,
        });
      });
      await _followFlow({ page, calls, run });
      expect([...refusedHostnames]).not.toContain("api.geoapify.com");
    },
  );
});
