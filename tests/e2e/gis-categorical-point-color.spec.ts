import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import {
  GIS_CATEGORICAL_POINTS_CSV_PATH,
  GIS_CATEGORICAL_POINTS_ROW_COUNT,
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
import type { Locator, Page } from "@playwright/test";

const DATASET_NAME = "categorical-points.csv";
const MAP_NAME = "E2E GIS categorical point color";

/** Selects one Mantine option by its visible label. */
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

test("colors a point layer by a categorical text column, edits labels and colors, groups overflow into Other, and persists across reload", async ({
  page,
  e2eWorkerDb,
}) => {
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
      name: MAP_NAME,
    });
    await signInWithEmailPassword(page, {
      email: primaryUser.email,
      password: primaryUser.password,
      workspaceSlug,
    });
    datasetId = await importDatasetViaUi({
      page,
      workspaceSlug,
      filePath: GIS_CATEGORICAL_POINTS_CSV_PATH,
      expectedRowCount: GIS_CATEGORICAL_POINTS_ROW_COUNT,
    });

    await page.getByRole("link", { name: "Maps" }).click();
    await page.getByRole("link", { name: `Open the map ${MAP_NAME}` }).click();
    const mapRegion = page.getByRole("region", { name: new RegExp(MAP_NAME) });
    await mapRegion.getByRole("button", { name: "Add a layer" }).click();
    await page.getByPlaceholder("Search data sources").click();
    await page.getByRole("option", { name: DATASET_NAME }).click();

    const inspector = page.getByRole("region", {
      name: DATASET_NAME,
      exact: true,
    });
    await expect(inspector.getByText("14 of 14 rows mapped")).toBeVisible({
      timeout: LONG_WAIT,
    });

    await inspector
      .getByRole("button", { name: "Edit classification" })
      .click();
    await _selectOption({
      page,
      scope: inspector,
      label: "Color mode",
      option: "Categories",
    });

    const columnSelect = inspector.getByRole("combobox", { name: "Column" });
    await expect(columnSelect).toHaveValue("facility_type", {
      timeout: LONG_WAIT,
    });

    await expect(inspector.getByLabel("Clinic label")).toBeVisible({
      timeout: LONG_WAIT,
    });
    await expect(inspector.getByLabel("Hospital label")).toBeVisible();
    await expect(inspector.getByLabel("Lab label")).toBeVisible();

    const legend = page.getByRole("region", { name: "Legend" });
    const legendItems = legend.getByRole("listitem");
    await expect(legendItems).toHaveText(["Clinic6", "Hospital5", "Lab3"], {
      timeout: LONG_WAIT,
    });
    await expect(legend.getByText("Other")).toHaveCount(0);

    await inspector.getByLabel("Clinic label").fill("Health clinic");
    await inspector.getByRole("button", { name: "Clinic color" }).click();
    await page.getByRole("button", { name: "#d55e00", exact: true }).click();
    await page.keyboard.press("Escape");

    await expect(legendItems).toHaveText(
      ["Health clinic6", "Hospital5", "Lab3"],
      { timeout: MEDIUM_WAIT },
    );

    await _selectOption({
      page,
      scope: inspector,
      label: "Column",
      option: "district_code",
    });
    await expect(
      inspector.getByText(
        "Showing top 10 of 12 values. Remaining values are grouped as Other.",
      ),
    ).toBeVisible({ timeout: LONG_WAIT });
    await expect(legendItems).toHaveCount(11, { timeout: LONG_WAIT });
    await expect(legendItems.last()).toHaveText("Other2");

    await _selectOption({
      page,
      scope: inspector,
      label: "Column",
      option: "facility_type",
    });
    await expect(inspector.getByLabel("Clinic label")).toBeVisible({
      timeout: LONG_WAIT,
    });
    await inspector.getByLabel("Clinic label").fill("Health clinic");
    await inspector.getByRole("button", { name: "Clinic color" }).click();
    await page.getByRole("button", { name: "#d55e00", exact: true }).click();
    await page.keyboard.press("Escape");

    await expect(legendItems).toHaveText(
      ["Health clinic6", "Hospital5", "Lab3"],
      { timeout: MEDIUM_WAIT },
    );
    await expect(legend.getByLabel("Health clinic")).toHaveCSS(
      "background-color",
      "rgb(213, 94, 0)",
    );
    await expect(
      page.getByRole("status", { name: "All changes saved" }),
    ).toBeVisible({ timeout: MEDIUM_WAIT });

    await page.reload();
    await expect(legend).toBeVisible({ timeout: LONG_WAIT });
    await expect(legendItems).toHaveText(
      ["Health clinic6", "Hospital5", "Lab3"],
      { timeout: LONG_WAIT },
    );
    await expect(legend.getByText("Other")).toHaveCount(0);
    await expect(legend.getByLabel("Health clinic")).toHaveCSS(
      "background-color",
      "rgb(213, 94, 0)",
    );

    const reloadedMapRegion = page.getByRole("region", {
      name: new RegExp(MAP_NAME),
    });
    await reloadedMapRegion
      .getByRole("button", { name: new RegExp(`^${DATASET_NAME}`) })
      .click();
    const reloadedInspector = page.getByRole("region", {
      name: DATASET_NAME,
      exact: true,
    });
    await reloadedInspector
      .getByRole("button", { name: "Edit classification" })
      .click();
    await expect(
      reloadedInspector.getByRole("combobox", { name: "Column" }),
    ).toHaveValue("facility_type", { timeout: LONG_WAIT });
    await expect(reloadedInspector.getByLabel("Clinic label")).toHaveValue(
      "Health clinic",
    );
    await expect(
      reloadedInspector.getByRole("button", { name: "Clinic color" }),
    ).toHaveCSS("background-color", "rgb(213, 94, 0)");
  } finally {
    await deleteMapsByIds({ admin, mapIds: mapId ? [mapId] : [] });
    if (datasetId) {
      await deleteDatasetAndShares({ supabaseAdminClient: admin, datasetId });
    }
  }
});
