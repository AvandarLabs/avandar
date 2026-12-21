import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { CALIFORNIA_CSV_PATH } from "./helpers/constants";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { parseDashboardIdFromEditorUrl } from "./helpers/parseDashboardIdFromEditorUrl";
import { seedAvaMap } from "./helpers/seedAvaMap";
import { deleteDashboardsByIds } from "./helpers/seedDashboard";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { Locator, Page } from "@playwright/test";

/**
 * E2E coverage for hosted dashboard chat P-block generation (DataViz and
 * saved Maps). The OpenRouter call is mocked so we verify the client-side
 * opt-in, unsaved editor queueing, and safe Maps hand-off without burning
 * LLM credits.
 */

type ChatDashboardBlockResponse = {
  assistantText: string;
  mapUnavailable?: true;
  dashboardBlock?:
    | {
        kind: "DataViz";
        prompt: string;
        sql: string;
        vizType: "bar" | "line" | "area" | "scatter" | "pie" | "table";
      }
    | {
        kind: "Map";
        mapId: string;
      };
};

async function _openFreshDashboardWithChat(options: {
  page: Page;
  workspaceSlug: string;
}): Promise<{ dashboardId: string; composer: Locator }> {
  const { page, workspaceSlug } = options;
  await page.goto(`/${workspaceSlug}/dashboards`);
  await page
    .getByRole("button", { name: "Create a dashboard" })
    .first()
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/${workspaceSlug}/dashboards/edit/`),
    { timeout: LONG_WAIT },
  );
  const dashboardId = parseDashboardIdFromEditorUrl(page.url());
  if (!dashboardId) {
    throw new Error(`[e2e] missing dashboard id in ${page.url()}`);
  }
  const chatToggle = page.getByRole("button", { name: /^chat$/i });
  if (await chatToggle.isVisible()) {
    await chatToggle.click();
  }
  const composer = page
    .getByPlaceholder(/Ask me to add a chart/i)
    .or(page.locator('[data-testid="composer-input"]'))
    .first();
  return { dashboardId, composer };
}

async function _seedMapSourceDataset(options: {
  admin: AvaSupabaseDBClient;
  workspaceId: string;
  name: string;
}): Promise<string> {
  const { admin, workspaceId, name } = options;
  const { data: workspace, error: workspaceError } = await admin
    .from("workspaces")
    .select("owner_id")
    .eq("id", workspaceId)
    .single();
  if (workspaceError || !workspace.owner_id) {
    throw new Error(`[e2e] owner missing: ${workspaceError?.message}`);
  }
  const { data: profile, error: profileError } = await admin
    .from("user_profiles")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", workspace.owner_id)
    .single();
  if (profileError) {
    throw new Error(`[e2e] profile missing: ${profileError.message}`);
  }
  const { data: dataset, error: datasetError } = await admin
    .from("datasets")
    .insert({
      workspace_id: workspaceId,
      owner_id: workspace.owner_id,
      owner_profile_id: profile.id,
      name,
      source_type: "csv_file",
    })
    .select("id")
    .single();
  if (datasetError) {
    throw new Error(`[e2e] dataset insert failed: ${datasetError.message}`);
  }
  return dataset.id;
}

test.describe("dashboard chat → P-block", () => {
  test("typing a chart request in chat appends a DataViz block to the dashboard", async ({
    page,
    e2eWorkerDb,
  }) => {
    let chatTurns = 0;
    await page.route("**/functions/v1/chat/*/messages", async (route) => {
      if (route.request().method() !== "POST") {
        await route.fallback();
        return;
      }
      chatTurns += 1;
      const response: ChatDashboardBlockResponse = {
        assistantText: "Added a bar chart of California cases.",
        dashboardBlock: {
          kind: "DataViz",
          prompt: "California cases by region",
          sql: 'SELECT 1 AS "state", 1 AS "total_cases"',
          vizType: "bar",
        },
      };
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(response),
      });
    });

    await signInWithEmailPassword(page, {
      email: e2eWorkerDb.primaryUser.email,
      password: e2eWorkerDb.primaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
    });

    // Upload a CSV so the editor has data to reference.
    await page.goto(`/${e2eWorkerDb.workspaceSlug}/data-manager/data-import`);
    const uploadPanel = page.getByRole("tabpanel", { name: "Upload" });
    await uploadPanel
      .locator('input[type="file"]')
      .setInputFiles(CALIFORNIA_CSV_PATH);
    await expect(page.getByText(/First \d+ rows/)).toBeVisible({
      timeout: LONG_WAIT,
    });

    const { composer } = await _openFreshDashboardWithChat({
      page,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
    });
    await composer.fill("add a bar chart of California cases by region");
    await composer.press("Enter");

    await expect(
      page.getByText(/Added a bar chart of California cases/i),
    ).toBeVisible({ timeout: MEDIUM_WAIT });

    expect(chatTurns).toBeGreaterThanOrEqual(1);

    const editorFrame = page.locator("iframe").first().contentFrame();
    await expect(editorFrame.locator(".recharts-bar").first()).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
  });

  test("offers a saved map in Spanish and appends one unsaved Map block on confirmation", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const { primaryUser, workspaceSlug } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    const mapName = `Origins ${crypto.randomUUID().slice(0, 6)}`;
    const mapIds: string[] = [];
    const dashboardIds: string[] = [];
    const postedBodies: Array<{ supportsDashboardMaps?: boolean }> = [];

    try {
      const mapId = await seedAvaMap({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
        name: mapName,
      });
      mapIds.push(mapId);

      await page.route("**/functions/v1/chat/*/messages", async (route) => {
        if (route.request().method() !== "POST") {
          await route.fallback();
          return;
        }
        postedBodies.push(
          JSON.parse(route.request().postData() ?? "{}") as {
            supportsDashboardMaps?: boolean;
          },
        );
        const turnIndex = postedBodies.length;
        const response: ChatDashboardBlockResponse =
          turnIndex === 1
            ? {
                assistantText: `Tengo el mapa ${mapName}. ¿Quieres que lo añada al tablero?`,
              }
            : {
                assistantText: "Added a map to your dashboard.",
                dashboardBlock: { kind: "Map", mapId },
              };
        await route.fulfill({
          contentType: "application/json",
          body: JSON.stringify(response),
        });
      });

      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });

      const { dashboardId, composer } = await _openFreshDashboardWithChat({
        page,
        workspaceSlug,
      });
      dashboardIds.push(dashboardId);

      const { data: beforeSave } = await admin
        .from("dashboards")
        .select("config")
        .eq("id", dashboardId)
        .single();

      await composer.fill("¿Y un mapa de dónde vienen las solicitudes?");
      await composer.press("Enter");
      await expect(page.getByText(mapName)).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      expect(postedBodies[0]?.supportsDashboardMaps).toBe(true);

      await composer.fill("Sí, añádelo");
      await composer.press("Enter");

      const editorFrame = page.locator("iframe").first().contentFrame();
      await expect(
        editorFrame.getByText("Dashboard filters don't apply to this map yet."),
      ).toHaveCount(1, { timeout: LONG_WAIT });

      const { data: afterQueue } = await admin
        .from("dashboards")
        .select("config")
        .eq("id", dashboardId)
        .single();
      expect(afterQueue?.config).toEqual(beforeSave?.config);
    } finally {
      await deleteDashboardsByIds({ admin, dashboardIds });
      await deleteMapsByIds({ admin, mapIds });
    }
  });

  test("opens a no-match Maps link in a separate tab and creates one map only on click", async ({
    page,
    context,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const { primaryUser, workspaceSlug } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    const datasetName = `Requests ${crypto.randomUUID().slice(0, 6)}`;
    const dashboardIds: string[] = [];
    const createdMapIds: string[] = [];
    const datasetId = await _seedMapSourceDataset({
      admin,
      workspaceId,
      name: datasetName,
    });
    const mapsHref = `/${workspaceSlug}/map?datasetId=${datasetId}`;
    let mapInsertCount = 0;

    try {
      await page.route("**/functions/v1/chat/*/messages", async (route) => {
        if (route.request().method() !== "POST") {
          await route.fallback();
          return;
        }
        const response: ChatDashboardBlockResponse = {
          assistantText: `Crea primero el mapa en [Maps](${mapsHref}) y vuelve después de guardarlo.`,
        };
        await route.fulfill({
          contentType: "application/json",
          body: JSON.stringify(response),
        });
      });

      await context.route("**/rest/v1/maps**", async (route) => {
        if (route.request().method() === "POST") {
          mapInsertCount += 1;
        }
        await route.continue();
      });

      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });

      const { dashboardId, composer } = await _openFreshDashboardWithChat({
        page,
        workspaceSlug,
      });
      dashboardIds.push(dashboardId);
      const dashboardUrl = page.url();

      await composer.fill("¿Y un mapa de dónde vienen las solicitudes?");
      await composer.press("Enter");

      const mapsLink = page
        .getByRole("complementary")
        .getByRole("link", { name: "Maps", exact: true });
      await expect(mapsLink).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect(mapsLink).toHaveAttribute("href", mapsHref);
      await expect(mapsLink).toHaveAttribute("target", "_blank");
      await expect(mapsLink).toHaveAttribute("rel", /noopener/);
      const popupPromise = context.waitForEvent("page");
      await mapsLink.click();
      const mapsPage = await popupPromise;

      await expect(mapsPage).toHaveURL(
        new RegExp(`/${workspaceSlug}/map\\?datasetId=${datasetId}$`),
        { timeout: LONG_WAIT },
      );
      expect(page.url()).toBe(dashboardUrl);

      await mapsPage.reload();
      const createAction = mapsPage.getByRole("button", {
        name: `New map with ${datasetName}`,
      });
      await expect(createAction).toBeVisible({ timeout: LONG_WAIT });
      expect(mapInsertCount).toBe(0);

      await createAction.click();
      await expect(mapsPage).toHaveURL(
        new RegExp(`/${workspaceSlug}/map/[0-9a-f-]{36}$`),
        { timeout: LONG_WAIT },
      );
      expect(mapInsertCount).toBe(1);

      const newMapId = mapsPage.url().split("/").at(-1);
      if (newMapId) {
        createdMapIds.push(newMapId);
        const { data: createdMap } = await admin
          .from("maps")
          .select("config")
          .eq("id", newMapId)
          .single();
        const layers = (
          createdMap?.config as {
            layers?: Array<{ source?: { dataSource?: { id?: string } } }>;
          }
        )?.layers;
        expect(layers).toHaveLength(1);
        expect(layers?.[0]?.source?.dataSource?.id).toBe(datasetId);
      }
      await mapsPage.close();
    } finally {
      await deleteMapsByIds({ admin, mapIds: createdMapIds });
      await deleteDashboardsByIds({ admin, dashboardIds });
      await deleteDatasetFixture({ admin, datasetId, workspaceId });
    }
  });
});
