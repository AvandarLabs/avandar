import path from "node:path";
import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { deleteDatasetAndShares } from "./helpers/datasetSharingCleanup";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { importDatasetViaUi } from "./helpers/importDatasetViaUi";
import { seedAvaMap } from "./helpers/seedAvaMap";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT } from "./helpers/timeouts";
import type { Locator, Page } from "@playwright/test";

const DATASET_NAME = "stacked-points.csv";
const CSV_PATH = path.join(process.cwd(), "tests/data/gis", DATASET_NAME);

type Scenario = Readonly<{
  title: string;
  mapName: string;
  /** The style button to press, or `undefined` to keep the default. */
  style: "Cluster" | "Sized" | undefined;
  zoom: number;
  /** Where to click: R1 and R2 sit at [10, 10], R3 at [11, 11]. */
  coordinate: readonly [number, number];
  sites: readonly string[];
}>;

const SCENARIOS: readonly Scenario[] = [
  {
    title: "Circle lists both rows at one point",
    mapName: "E2E GIS stacked circle",
    style: undefined,
    zoom: 12,
    coordinate: [10, 10],
    sites: ["R1", "R2"],
  },
  {
    title: "Cluster lists both rows above zoom 14",
    mapName: "E2E GIS stacked cluster",
    style: "Cluster",
    zoom: 15,
    coordinate: [10, 10],
    sites: ["R1", "R2"],
  },
  {
    // R1 and R2 share [10, 10] and R3 is about 28 px away at this zoom, so
    // the click is about 14 px from both spots. Symbols sized by `cases`
    // reach it for R2 (radius 18) and R3 (radius 24). R1 (radius 4) does
    // not, and neither would a default circle (radius 6).
    title: "Sized symbols list the rows whose size covers the click",
    mapName: "E2E GIS stacked sized",
    style: "Sized",
    zoom: 3.8,
    coordinate: [10.5, 10.5],
    sites: ["R2", "R3"],
  },
];

/**
 * The site IDs of the layer symbols drawn under the scenario's coordinate,
 * counting only symbols painted in the scenario's style.
 */
async function _getSitesUnderCoordinate({
  page,
  scenario,
}: Readonly<{ page: Page; scenario: Scenario }>): Promise<string[]> {
  return page.evaluate(({ coordinate, zoom, style }) => {
    const map = window.__avandarE2EMap;
    if (!map || !map.loaded() || map.getZoom() !== zoom) {
      return [];
    }
    const pixel = map.project([coordinate[0], coordinate[1]]);
    const siteIds = map
      .queryRenderedFeatures(pixel)
      .filter(({ layer }) => {
        if (!layer.id.startsWith("ava-map-layer-")) {
          return false;
        }
        if (style === "Cluster") {
          return layer.id.endsWith("-unclustered");
        }
        // A sized symbol's radius is computed from the `cases` column.
        const radius = JSON.stringify(
          map.getPaintProperty(layer.id, "circle-radius"),
        );
        return style !== "Sized" || radius.includes('"cases"');
      })
      .map((feature) => {
        return String(feature.properties.site_id);
      });
    return [...new Set(siteIds)].sort();
  }, scenario);
}

/** Frames the fixture and clicks the canvas once its symbols are drawn. */
async function _clickStack({
  page,
  scenario,
}: Readonly<{ page: Page; scenario: Scenario }>): Promise<void> {
  await page.evaluate(({ zoom }) => {
    window.__avandarE2EMap?.jumpTo({ center: [10, 10], zoom });
  }, scenario);
  await expect
    .poll(
      async () => {
        return _getSitesUnderCoordinate({ page, scenario });
      },
      { timeout: LONG_WAIT },
    )
    .toEqual(scenario.sites);
  const pixel = await page.evaluate(({ coordinate }) => {
    return window.__avandarE2EMap!.project([coordinate[0], coordinate[1]]);
  }, scenario);
  const bounds = await page
    .getByRole("region", { name: new RegExp(scenario.mapName) })
    .locator(".maplibregl-canvas")
    .boundingBox();
  if (!bounds) {
    throw new Error("MapLibre canvas was not visible for the click.");
  }
  await page.mouse.click(bounds.x + pixel.x, bounds.y + pixel.y);
}

/** Switches the open layer to a style and waits for its controls. */
async function _applyStyle({
  inspector,
  style,
}: Readonly<{
  inspector: Locator;
  style: "Cluster" | "Sized";
}>): Promise<void> {
  await inspector.getByRole("button", { name: style, exact: true }).click();
  if (style === "Cluster") {
    await expect(
      inspector.getByRole("textbox", { name: "Cluster radius" }),
    ).toBeVisible();
    return;
  }
  const sizeBy = inspector.getByRole("combobox", { name: "Size by" });
  await sizeBy.click();
  await inspector
    .page()
    .getByRole("option", { name: "cases", exact: true })
    .click();
  await expect(sizeBy).toHaveValue("cases");
  // A converted circle keeps its radius as the largest, which is too small
  // for any symbol to out-reach a default circle.
  const largest = inspector.getByRole("textbox", { name: "Largest radius" });
  await largest.fill("24");
  await largest.blur();
  await expect(largest).toHaveValue("24 px");
}

/** Adds the fixture as a layer of the open map, in the scenario's style. */
async function _addStackedLayer({
  page,
  scenario,
}: Readonly<{ page: Page; scenario: Scenario }>): Promise<void> {
  await page.getByRole("link", { name: "Maps" }).click();
  await page
    .getByRole("link", { name: `Open the map ${scenario.mapName}` })
    .click();
  await page
    .getByRole("region", { name: new RegExp(scenario.mapName) })
    .getByRole("button", { name: "Add a layer" })
    .click();
  await page.getByPlaceholder("Search data sources").click();
  await page.getByRole("option", { name: DATASET_NAME }).click();
  const inspector = page.getByRole("region", {
    name: DATASET_NAME,
    exact: true,
  });
  await expect(inspector.getByText("3 of 3 rows mapped")).toBeVisible({
    timeout: LONG_WAIT,
  });
  if (scenario.style) {
    await _applyStyle({ inspector, style: scenario.style });
  }
}

/** Opens every listed row and returns to the list from each. */
async function _expectEveryRowToOpen({
  page,
  sites,
}: Readonly<{ page: Page; sites: readonly string[] }>): Promise<void> {
  const results = page.getByRole("region", {
    name: `Points here (${sites.length})`,
  });
  await expect(
    results.getByRole("button", { name: /^View details for / }),
  ).toHaveCount(sites.length);
  await expect(
    results.getByRole("button", { name: "Zoom to cluster" }),
  ).toHaveCount(0);
  // One at a time: each row's details replace the list.
  await sites.reduce(async (previous, site) => {
    await previous;
    // The row's button is named after whichever column comes first, so find
    // the row by its site instead.
    await results
      .getByRole("row")
      .filter({ has: page.getByRole("cell", { name: site, exact: true }) })
      .getByRole("button", { name: /^View details for / })
      .click();
    const detail = page.getByRole("region", { name: "Feature", exact: true });
    await expect(detail.getByText(site, { exact: true })).toBeVisible();
    await detail.getByRole("button", { name: "Back to results" }).click();
    await expect(results).toBeVisible();
  }, Promise.resolve());
}

SCENARIOS.forEach((scenario) => {
  test(scenario.title, async ({ page, e2eWorkerDb }) => {
    const admin = createSupabaseAdminClient();
    const { primaryUser, workspaceSlug } = e2eWorkerDb;
    let datasetId = "";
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
        name: scenario.mapName,
      });
      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });
      await importDatasetViaUi({
        page,
        workspaceSlug,
        filePath: CSV_PATH,
        expectedRowCount: 3,
        onDatasetCreated: (createdDatasetId) => {
          datasetId = createdDatasetId;
        },
      });
      await _addStackedLayer({ page, scenario });
      await _clickStack({ page, scenario });
      await _expectEveryRowToOpen({ page, sites: scenario.sites });
    } finally {
      await deleteMapsByIds({ admin, mapIds: mapId ? [mapId] : [] });
      if (datasetId) {
        await deleteDatasetAndShares({ supabaseAdminClient: admin, datasetId });
      }
    }
  });
});
