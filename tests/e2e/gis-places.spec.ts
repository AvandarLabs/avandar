/* oxlint-disable max-lines -- Place journeys share setup and cleanup. */
import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { deleteDatasetAndShares } from "./helpers/datasetSharingCleanup";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { expectAddressPreview } from "./helpers/expectAddressPreview";
import {
  expectAddressSearchReachable,
  GEOCODE_CANDIDATES,
} from "./helpers/gisAddressSearchHelpers";
import {
  expectFeatureCount,
  layerRow,
  readLayerSourceId,
} from "./helpers/gisLayerListHelpers";
import { seedAvaMap } from "./helpers/seedAvaMap";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import { E2E_ONLINE_TAG } from "./setup/ensureE2EViteFeatureFlags/ensureE2EViteFeatureFlags";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { Locator, Page } from "@playwright/test";

const MAP_NAME = "E2E GIS places";
const [GEOCODE_CANDIDATE, SECOND_GEOCODE_CANDIDATE] = GEOCODE_CANDIDATES;
type PlacesSession = {
  supabaseAdminClient: AvaSupabaseDBClient;
  workspaceId: string;
  mapId: string;
  datasetName: string;
};

function _mapRegion(page: Page): Locator {
  return page.getByRole("region", { name: new RegExp(MAP_NAME) });
}

/** Seeds an empty map and returns what cleanup needs, before any UI step. */
async function _seedMap(e2eWorkerDb: E2EWorkerDb): Promise<PlacesSession> {
  const supabaseAdminClient = createSupabaseAdminClient();
  const { primaryUser, workspaceSlug } = e2eWorkerDb;
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient,
    slug: workspaceSlug,
  });
  const mapId = await seedAvaMap({
    admin: supabaseAdminClient,
    workspaceId,
    ownerEmail: primaryUser.email,
    name: MAP_NAME,
  });
  return {
    supabaseAdminClient,
    workspaceId,
    mapId,
    datasetName: `E2E exposure sites ${Date.now()}`,
  };
}

/** Signs in and opens the seeded map. */
async function _openSeededMap({
  page,
  e2eWorkerDb,
}: {
  page: Page;
  e2eWorkerDb: E2EWorkerDb;
}): Promise<void> {
  const { primaryUser, workspaceSlug } = e2eWorkerDb;
  await signInWithEmailPassword(page, {
    email: primaryUser.email,
    password: primaryUser.password,
    workspaceSlug,
  });
  await page.getByRole("link", { name: "Maps" }).click();
  await page.getByRole("link", { name: `Open the map ${MAP_NAME}` }).click();
  await expect(_mapRegion(page)).toBeVisible({ timeout: LONG_WAIT });
}

/**
 * Creates a places dataset through the tool and waits for its layer. A new
 * layer opens its settings in the layers panel, so the test returns to the
 * layer list (which dismisses the place popover) and then reopens "Add a
 * place", which now targets the new dataset.
 */
async function _createPlacesDataset({
  page,
  datasetName,
}: {
  page: Page;
  datasetName: string;
}): Promise<void> {
  const addPlaceButton = page.getByRole("button", { name: "Add a place" });
  await addPlaceButton.click();
  await page
    .getByRole("textbox", { name: "New places dataset name" })
    .fill(datasetName);
  await page.getByRole("button", { name: "Create places dataset" }).click();
  await page.getByRole("button", { name: "Back to layers" }).click();
  await expect(layerRow({ page, layerName: datasetName })).toBeVisible({
    timeout: LONG_WAIT,
  });
  await addPlaceButton.click();
  await expect(page.getByRole("button", { name: "Click the map" })).toBeVisible(
    { timeout: MEDIUM_WAIT },
  );
}

async function _clickCanvasFraction({
  page,
  xFraction,
  yFraction,
}: {
  page: Page;
  xFraction: number;
  yFraction: number;
}): Promise<void> {
  const mapCanvas = _mapRegion(page).locator(".maplibregl-canvas");
  const canvasBox = await mapCanvas.boundingBox();
  if (!canvasBox) {
    throw new Error("MapLibre canvas was not visible for the place click.");
  }
  await mapCanvas.click({
    position: {
      x: canvasBox.width * xFraction,
      y: canvasBox.height * yFraction,
    },
    force: true,
  });
}

/**
 * Clicks the layer's only place where the map draws it. The camera can move
 * after a save (the map fits a new layer), so the place is located on screen
 * from its coordinates rather than assumed to sit at the canvas centre.
 */
async function _clickOnlyPlace({
  page,
  layerName,
}: {
  page: Page;
  layerName: string;
}): Promise<void> {
  const sourceId = await readLayerSourceId({ page, layerName });
  const placePixel = await page.evaluate((id) => {
    const map = window.__avandarE2EMap;
    const source = id ? map?.getStyle()?.sources[id] : undefined;
    if (!map || source?.type !== "geojson" || typeof source.data !== "object") {
      return undefined;
    }
    const [feature] = (source.data as GeoJSON.FeatureCollection).features;
    if (feature?.geometry.type !== "Point") {
      return undefined;
    }
    const [longitude, latitude] = feature.geometry.coordinates;
    const pixel = map.project([longitude!, latitude!]);
    return { x: pixel.x, y: pixel.y };
  }, sourceId);
  if (!placePixel) {
    throw new Error(`Layer ${layerName} has no place to click.`);
  }
  await _mapRegion(page)
    .locator(".maplibregl-canvas")
    .click({ position: placePixel, force: true });
}

/** Shows a result and checks that the map pin is visible beside the dialog. */
async function _showPreview({
  dialog,
  candidate,
  ordinal,
}: {
  dialog: Locator;
  candidate: typeof GEOCODE_CANDIDATE;
  ordinal: number;
}): Promise<void> {
  await dialog
    .getByRole("button", { name: `Show on map, match ${ordinal}` })
    .click();
  await expectAddressPreview({ dialog, candidate, ordinal });
}

/** Names the place in the open form, saves it, and waits for the save. */
async function _savePlace({
  page,
  placeName,
}: {
  page: Page;
  placeName: string;
}): Promise<void> {
  await page.getByRole("textbox", { name: /Place name/ }).fill(placeName);
  const saveButton = page.getByRole("button", { name: "Save place" });
  await saveButton.click();
  await expect(saveButton).toBeHidden({ timeout: LONG_WAIT });
  await expect(page.getByText("Place saved.").last()).toBeVisible({
    timeout: LONG_WAIT,
  });
}

/** The places dataset's stored SQL, read as an oracle. */
async function _readStoredSql(session: PlacesSession): Promise<string> {
  const { data: dataset } = await session.supabaseAdminClient
    .from("datasets")
    .select("id")
    .eq("workspace_id", session.workspaceId)
    .eq("name", session.datasetName)
    .single()
    .throwOnError();
  const { data: virtualDataset } = await session.supabaseAdminClient
    .from("datasets__virtual")
    .select("raw_sql")
    .eq("dataset_id", dataset.id)
    .single()
    .throwOnError();
  return virtualDataset.raw_sql;
}

/** Deletes the seeded map and every places dataset the UI created. */
async function _cleanUp(session: PlacesSession | undefined): Promise<void> {
  if (!session) {
    return;
  }
  const failures: unknown[] = [];
  try {
    await deleteMapsByIds({
      admin: session.supabaseAdminClient,
      mapIds: [session.mapId],
    });
  } catch (error) {
    failures.push(error);
  }
  try {
    const { data: datasets } = await session.supabaseAdminClient
      .from("datasets")
      .select("id")
      .eq("workspace_id", session.workspaceId)
      .eq("name", session.datasetName)
      .throwOnError();
    for (const dataset of datasets ?? []) {
      try {
        await deleteDatasetAndShares({
          supabaseAdminClient: session.supabaseAdminClient,
          datasetId: dataset.id,
        });
      } catch (error) {
        failures.push(error);
      }
    }
  } catch (error) {
    failures.push(error);
  }
  if (failures.length > 0) {
    throw new AggregateError(failures, "Places e2e cleanup failed.");
  }
}

test(
  "places added by a map click and by typed coordinates land in the dataset and on the map",
  { tag: E2E_ONLINE_TAG },
  async ({ page, e2eWorkerDb }) => {
    let session: PlacesSession | undefined;
    try {
      session = await _seedMap(e2eWorkerDb);
      await _openSeededMap({ page, e2eWorkerDb });
      await _createPlacesDataset({ page, datasetName: session.datasetName });

      await page.getByRole("button", { name: "Click the map" }).click();
      await _clickCanvasFraction({ page, xFraction: 0.5, yFraction: 0.5 });
      await _savePlace({ page, placeName: "Clicked restaurant" });
      await expectFeatureCount({
        page,
        layerName: session.datasetName,
        featureCount: 1,
      });

      await page.getByRole("button", { name: "Add a place" }).click();
      const coordinates = page.getByRole("textbox", {
        name: "Latitude and longitude",
      });
      await coordinates.fill("40.7603, -73.9885");
      await coordinates.press("Enter");
      await _savePlace({ page, placeName: "O'Brien's Café" });
      await expectFeatureCount({
        page,
        layerName: session.datasetName,
        featureCount: 2,
      });

      const storedSql = await _readStoredSql(session);
      expect(storedSql).toContain("'Clicked restaurant'");
      expect(storedSql).toContain("'O''Brien''s Café'");
    } finally {
      await _cleanUp(session);
    }
  },
);

test(
  "a place from address search keeps the address and credits OpenStreetMap",
  { tag: E2E_ONLINE_TAG },
  async ({ page, e2eWorkerDb }) => {
    let session: PlacesSession | undefined;
    try {
      const postBodies: unknown[] = [];
      const expectedBody = { text: "350 W 46th St", lang: "en" };
      // Only intercept POST, so the real browser adapter receives an HTTP 504.
      await page.route("**/functions/v1/geocode/search", async (route) => {
        if (route.request().method() !== "POST") {
          await route.fallback();
          return;
        }
        postBodies.push(route.request().postDataJSON());
        if (postBodies.length === 1) {
          await route.fulfill({ status: 504, body: "Gateway timeout" });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            candidates: GEOCODE_CANDIDATES,
          }),
        });
      });
      session = await _seedMap(e2eWorkerDb);
      await _openSeededMap({ page, e2eWorkerDb });
      await _createPlacesDataset({ page, datasetName: session.datasetName });
      const dialog = page.getByRole("dialog", { name: "Add a place" });
      const addPlace = page.getByRole("button", { name: "Add a place" });
      const originalViewport = page.viewportSize()!;
      await addPlace.click();
      await page.setViewportSize({ width: 1280, height: 720 });
      await page
        .getByRole("button", {
          name: `More actions for the layer ${session.datasetName}`,
        })
        .click();
      await page.getByRole("menuitem", { name: "Feature list" }).click();
      const featureList = page.getByRole("region", { name: /^Feature list:/ });
      await expect(featureList).toBeVisible();
      await addPlace.click();
      const input = dialog.getByRole("textbox", { name: "Search an address" });
      await input.fill("  350 W 46th St  ");
      // Wait past the old 400 ms automatic-search debounce.
      await page.waitForTimeout(650);
      expect.soft(postBodies).toEqual([]);
      await input.press("Enter");
      const retry = dialog.getByRole("button", { name: "Try again" });
      await expect(retry).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect(dialog.getByRole("status")).toContainText(
        "Search took too long",
      );
      expect(postBodies).toEqual([expectedBody]);
      await retry.click();
      await expect(
        dialog.getByRole("link", { name: "© OpenStreetMap contributors" }),
      ).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect(
        dialog.getByRole("link", { name: "Powered by Geoapify" }),
      ).toBeVisible();
      await expectAddressSearchReachable(dialog);
      expect(postBodies).toEqual([expectedBody, expectedBody]);
      const chooseSecond = dialog.getByRole("button", {
        name: `${GEOCODE_CANDIDATE.label}, match 2`,
      });
      await _showPreview({
        dialog,
        candidate: GEOCODE_CANDIDATE,
        ordinal: 1,
      });
      await _showPreview({
        dialog,
        candidate: SECOND_GEOCODE_CANDIDATE,
        ordinal: 2,
      });
      const previewPins = _mapRegion(page)
        .locator(".maplibregl-marker")
        .filter({ hasText: /^[12]$/ });
      await expect(previewPins.filter({ hasText: /^1$/ })).toHaveCount(0);
      await chooseSecond.click();
      await expect(
        dialog.getByRole("textbox", { name: "Address" }),
      ).toHaveValue(GEOCODE_CANDIDATE.label);
      await expect(
        dialog.getByRole("link", { name: "© OpenStreetMap contributors" }),
      ).toBeVisible();
      await expect(
        dialog.getByRole("link", { name: "Powered by Geoapify" }),
      ).toBeVisible();
      await expect(
        dialog.getByText(
          `Location: ${SECOND_GEOCODE_CANDIDATE.latitude.toFixed(5)}, ${SECOND_GEOCODE_CANDIDATE.longitude.toFixed(5)}`,
        ),
      ).toBeVisible();
      await expect(previewPins).toHaveCount(0);
      expect(postBodies).toEqual([expectedBody, expectedBody]);
      await addPlace.click();
      await expect(dialog).toBeHidden();
      await featureList.getByRole("button", { name: "Close" }).click();
      await page.setViewportSize(originalViewport);
      await expect(
        layerRow({ page, layerName: session.datasetName }).getByText(
          /no rows/i,
        ),
      ).toBeVisible();
      await addPlace.click();
      await input.fill("350 W 46th St");
      await expect(chooseSecond).toHaveCount(0);
      await dialog.getByRole("button", { name: "Search", exact: true }).click();
      await chooseSecond.click();
      expect(postBodies).toEqual([expectedBody, expectedBody, expectedBody]);
      await _savePlace({ page, placeName: "Restaurant, W 46th St" });
      await expectFeatureCount({
        page,
        layerName: session.datasetName,
        featureCount: 1,
      });
      await _clickOnlyPlace({ page, layerName: session.datasetName });
      await page.getByRole("button", { name: "Edit place" }).click();
      const editDialog = page.getByRole("dialog", { name: "Edit place" });
      await expect(
        editDialog.getByRole("textbox", { name: "Address" }),
      ).toHaveValue(GEOCODE_CANDIDATE.label);
      await expect(
        editDialog.getByText(
          `Location: ${SECOND_GEOCODE_CANDIDATE.latitude.toFixed(5)}, ${SECOND_GEOCODE_CANDIDATE.longitude.toFixed(5)}`,
        ),
      ).toBeVisible();
    } finally {
      await _cleanUp(session);
    }
  },
);

test(
  "a place clicked on the map can be renamed and then deleted",
  { tag: E2E_ONLINE_TAG },
  async ({ page, e2eWorkerDb }) => {
    let session: PlacesSession | undefined;
    try {
      session = await _seedMap(e2eWorkerDb);
      await _openSeededMap({ page, e2eWorkerDb });
      const openSession = session;
      await _createPlacesDataset({ page, datasetName: session.datasetName });
      await page.getByRole("button", { name: "Click the map" }).click();
      await _clickCanvasFraction({ page, xFraction: 0.5, yFraction: 0.5 });
      await _savePlace({ page, placeName: "Clinic" });
      await expectFeatureCount({
        page,
        layerName: session.datasetName,
        featureCount: 1,
      });

      await _clickOnlyPlace({ page, layerName: session.datasetName });
      await page.getByRole("button", { name: "Edit place" }).click();
      const nameField = page.getByRole("textbox", { name: /Place name/ });
      await expect(nameField).toHaveValue("Clinic");
      await _savePlace({ page, placeName: "Clinic, side door" });
      await expect
        .poll(
          async () => {
            return await _readStoredSql(openSession);
          },
          { timeout: LONG_WAIT },
        )
        .toContain("'Clinic, side door'");

      await _clickOnlyPlace({ page, layerName: session.datasetName });
      await page.getByRole("button", { name: "Delete place" }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Delete" })
        .click();
      // An empty dataset draws no source at all, so the layer row says so.
      await expect(
        layerRow({ page, layerName: session.datasetName }).getByText(
          /no rows/i,
        ),
      ).toBeVisible({ timeout: LONG_WAIT });
      expect(await _readStoredSql(session)).not.toContain(
        "'Clinic, side door'",
      );
    } finally {
      await _cleanUp(session);
    }
  },
);
