import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import {
  GIS_BOUNDARY_POLYGONS_CSV_PATH,
  GIS_BOUNDARY_POLYGONS_ROW_COUNT,
  GIS_LAT_LNG_POINTS_CSV_PATH,
  GIS_LAT_LNG_POINTS_ROW_COUNT,
} from "./helpers/constants";
import { deleteDatasetAndShares } from "./helpers/datasetSharingCleanup";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { importDatasetViaUi } from "./helpers/importDatasetViaUi";
import { seedAvaMap } from "./helpers/seedAvaMap";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import { E2E_ONLINE_TAG } from "./setup/ensureE2EViteFeatureFlags/ensureE2EViteFeatureFlags";
import type { Locator, Page } from "@playwright/test";

const BOUNDARY_DATASET_NAME = "boundary-polygons.csv";
const POINT_DATASET_NAME = "lat-lng-points.csv";
const MAP_NAME = "E2E GIS protected choropleth";

async function _selectOption({
  page,
  scope,
  label,
  option,
}: {
  page: Page;
  scope: Locator;
  label: string;
  option: string;
}): Promise<void> {
  await scope.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test(
  "classifies area values without exposing suppressed point metrics",
  { tag: E2E_ONLINE_TAG },
  async ({ page, e2eWorkerDb }) => {
    const admin = createSupabaseAdminClient();
    const { primaryUser, workspaceSlug } = e2eWorkerDb;
    const datasetIds: string[] = [];
    let mapId = "";
    try {
      const workspaceId = await getWorkspaceIdBySlug({
        supabaseAdminClient: admin,
        slug: workspaceSlug,
      });
      mapId = await seedAvaMap({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
        name: MAP_NAME,
      });
      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });
      datasetIds.push(
        await importDatasetViaUi({
          page,
          workspaceSlug,
          filePath: GIS_BOUNDARY_POLYGONS_CSV_PATH,
          expectedRowCount: GIS_BOUNDARY_POLYGONS_ROW_COUNT,
        }),
      );
      datasetIds.push(
        await importDatasetViaUi({
          page,
          workspaceSlug,
          filePath: GIS_LAT_LNG_POINTS_CSV_PATH,
          expectedRowCount: GIS_LAT_LNG_POINTS_ROW_COUNT,
        }),
      );
      await page.getByRole("link", { name: "Maps" }).click();
      await page
        .getByRole("link", { name: `Open the map ${MAP_NAME}` })
        .click();
      const mapRegion = page.getByRole("region", {
        name: new RegExp(MAP_NAME),
      });
      await mapRegion.getByRole("button", { name: "Add a layer" }).click();
      await page.getByPlaceholder("Search data sources").click();
      await page.getByRole("option", { name: POINT_DATASET_NAME }).click();

      const inspector = page.getByRole("region", {
        name: POINT_DATASET_NAME,
        exact: true,
      });
      await _selectOption({
        page,
        scope: inspector,
        label: "Geometry",
        option: "Aggregate points to boundaries",
      });
      await _selectOption({
        page,
        scope: inspector,
        label: "Boundary dataset",
        option: BOUNDARY_DATASET_NAME,
      });
      await _selectOption({
        page,
        scope: inspector,
        label: "Boundary geometry column",
        option: "geometry",
      });
      await _selectOption({
        page,
        scope: inspector,
        label: "Boundary key column",
        option: "code",
      });
      await _selectOption({
        page,
        scope: inspector,
        label: "Aggregation",
        option: "Average",
      });
      await _selectOption({
        page,
        scope: inspector,
        label: "Measure",
        option: "value",
      });
      await inspector.getByRole("button", { name: /^Sensitivity/ }).click();
      await _selectOption({
        page,
        scope: inspector,
        label: "Handling",
        option: "Aggregate only",
      });
      await inspector
        .getByRole("textbox", { name: "Suppress areas below" })
        .fill("2");

      await inspector
        .getByRole("button", { name: "Edit classification" })
        .click();
      await _selectOption({
        page,
        scope: inspector,
        label: "Color mode",
        option: "Graduated",
      });
      await _selectOption({
        page,
        scope: inspector,
        label: "Normalize by",
        option: "population (boundary)",
      });

      const legend = page.getByRole("region", { name: "Legend" });
      await expect(legend.getByText("Not reported")).toBeVisible({
        timeout: LONG_WAIT,
      });
      await expect(legend.getByText("Suppressed")).toBeVisible();
      const legendEntriesBeforeReload = await legend
        .getByRole("listitem")
        .allTextContents();
      const protectedFeatures = await page.evaluate(() => {
        const sources = window.__avandarE2EMap?.getStyle().sources ?? {};
        return Object.values(sources).flatMap((source) => {
          if (source.type !== "geojson" || typeof source.data !== "object") {
            return [];
          }
          const data = source.data as GeoJSON.FeatureCollection;
          return data.features.filter((feature) => {
            return feature.properties?.["__avandar_state"] === "suppressed";
          });
        });
      });
      expect(protectedFeatures).toHaveLength(1);
      expect(protectedFeatures[0]?.properties).not.toHaveProperty(
        "__avandar_contributor_count",
      );
      expect(protectedFeatures[0]?.properties).not.toHaveProperty(
        "__avandar_value",
      );
      await expect(
        page.getByRole("status", { name: "All changes saved" }),
      ).toBeVisible({
        timeout: MEDIUM_WAIT,
      });

      await page.reload();
      await expect(legend).toBeVisible({ timeout: LONG_WAIT });
      await expect(legend.getByRole("listitem")).toHaveText(
        legendEntriesBeforeReload,
      );
    } finally {
      await deleteMapsByIds({ admin, mapIds: mapId ? [mapId] : [] });
      for (const datasetId of datasetIds) {
        await deleteDatasetAndShares({
          supabaseAdminClient: admin,
          datasetId,
        });
      }
    }
  },
);
