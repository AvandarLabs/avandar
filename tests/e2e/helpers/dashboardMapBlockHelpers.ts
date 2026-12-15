import { expect } from "@playwright/test";
import { DashboardSeedHelpers } from "./DashboardSeedHelpers";
import { deleteDashboardsByIds } from "./seedDashboard";
import { LONG_WAIT, MEDIUM_WAIT } from "./timeouts";
import type { Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Map block dataset name available to helpers tests. */
export const MAP_BLOCK_DATASET_NAME = "lat-lng-points.csv";
/** Map block map name available to helpers tests. */
export const MAP_BLOCK_MAP_NAME = "E2E map block";
const PUBLIC_SNAPSHOT_BUCKET = "published";

/** The fixture's eight points, `[longitude, latitude]`. */
const SOURCE_COORDINATES: ReadonlyArray<readonly [number, number]> = [
  [0.5, 0.5],
  [0.7, 0.7],
  [0.9, 0.9],
  [1.1, 1.1],
  [1.3, 1.3],
  [2.5, 0.5],
  [4.5, 0.5],
  [2.7, 0.7],
];

/** Every point coordinate in the page's map sources. */
export async function readRenderedMapPoints(
  page: Page,
): Promise<Array<[number, number]>> {
  return page.evaluate(() => {
    const sources = window.__avandarE2EMap?.getStyle()?.sources ?? {};
    return Object.values(sources).flatMap((source) => {
      if (source.type !== "geojson" || typeof source.data !== "object") {
        return [];
      }
      const data = source.data as GeoJSON.FeatureCollection;
      return data.features.flatMap((feature) => {
        return feature.geometry.type === "Point"
          ? [
              [
                feature.geometry.coordinates[0]!,
                feature.geometry.coordinates[1]!,
              ] as [number, number],
            ]
          : [];
      });
    });
  });
}

/** Waits until the page's map draws one point per fixture row. */
export async function expectAllMapBlockPointsRendered(
  page: Page,
): Promise<void> {
  await expect
    .poll(
      async () => {
        return (await readRenderedMapPoints(page)).length;
      },
      { timeout: LONG_WAIT },
    )
    .toBe(SOURCE_COORDINATES.length);
}

/** Returns whether a rendered coordinate matches an original source point. */
export function isMapBlockSourceCoordinate(
  coordinate: readonly [number, number],
): boolean {
  return SOURCE_COORDINATES.some(([longitude, latitude]) => {
    return (
      Math.abs(coordinate[0] - longitude) < 1e-9 &&
      Math.abs(coordinate[1] - latitude) < 1e-9
    );
  });
}

/** Adds the dataset as a layer and sets its handling to Displace. */
export async function buildDisplacedPointLayer(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Maps" }).click();
  await page
    .getByRole("link", { name: `Open the map ${MAP_BLOCK_MAP_NAME}` })
    .click();
  const mapRegion = page.getByRole("region", {
    name: new RegExp(MAP_BLOCK_MAP_NAME),
  });
  await mapRegion.getByRole("button", { name: "Add a layer" }).click();
  await page.getByPlaceholder("Search data sources").click();
  await page.getByRole("option", { name: MAP_BLOCK_DATASET_NAME }).click();
  const inspector = page.getByRole("region", { name: "Layer" });
  await expect(inspector.getByText("8 of 8 rows mapped")).toBeVisible({
    timeout: LONG_WAIT,
  });
  await inspector.getByRole("button", { name: /^Sensitivity/ }).click();
  await inspector.getByRole("combobox", { name: "Handling" }).click();
  await page.getByRole("option", { name: "Displace" }).click();
  await expect(
    page.getByRole("status", { name: "All changes saved" }),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
}

/** Removes a dashboard, its shares, and its published map snapshots. */
export async function deleteMapBlockDashboard(
  options: Readonly<{ admin: SupabaseClient; dashboardId: string | undefined }>,
): Promise<void> {
  const { admin, dashboardId } = options;
  if (dashboardId === undefined) {
    return;
  }
  const { data: dashboard } = await admin
    .from("dashboards")
    .select("snapshot_revision")
    .eq("id", dashboardId)
    .maybeSingle();
  if (dashboard?.snapshot_revision) {
    const mapsFolder = `dashboards/${dashboardId}/revisions/${dashboard.snapshot_revision}/maps`;
    const { data: objects } = await admin.storage
      .from(PUBLIC_SNAPSHOT_BUCKET)
      .list(mapsFolder);
    const objectPaths = (objects ?? []).map((object) => {
      return `${mapsFolder}/${object.name}`;
    });
    if (objectPaths.length > 0) {
      await admin.storage.from(PUBLIC_SNAPSHOT_BUCKET).remove(objectPaths);
    }
  }
  await admin
    .from("resource_shares")
    .delete()
    .eq("resource_type", "dashboard")
    .eq("resource_id", dashboardId);
  await deleteDashboardsByIds({ admin, dashboardIds: [dashboardId] });
}

type SeedMapBlockDashboardOptions = {
  admin: SupabaseClient;
  mapId: string;
  ownerEmail: string;
  workspaceId: string;
};

/** Inserts a draft dashboard whose only block shows the seeded map. */
export async function seedMapBlockDashboard(
  options: Readonly<SeedMapBlockDashboardOptions>,
): Promise<string> {
  const { admin, mapId, ownerEmail, workspaceId } = options;
  const owner = await DashboardSeedHelpers.getOwner({
    admin,
    ownerEmail,
    workspaceId,
  });
  return DashboardSeedHelpers.insertDashboard({
    admin,
    config: DashboardSeedHelpers.makeDashboardConfigFromContent({
      content: [
        {
          type: "Map",
          props: {
            id: "Map-e2e",
            mapId,
            view: { type: "saved" },
            heightPx: 420,
            showLegend: true,
            isInteractive: true,
          },
        },
      ],
      title: "E2E public map",
    }),
    failureMessage: "Failed to seed the map dashboard",
    isRestricted: false,
    missingRowMessage: "Map dashboard seed returned no row",
    name: "E2E public map",
    owner,
    slug: `e2e-map-${crypto.randomUUID().slice(0, 8)}`,
    workspaceId,
    visibility: "draft",
  });
}
