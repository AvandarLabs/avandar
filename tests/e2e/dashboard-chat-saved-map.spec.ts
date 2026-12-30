import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { openFreshDashboardWithChat } from "./helpers/openFreshDashboardWithChat";
import { seedAvaMap } from "./helpers/seedAvaMap";
import { deleteDashboardsByIds } from "./helpers/seedDashboard";
import { seedDatasetForMap } from "./helpers/seedDatasetForMap";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { ChatDashboardBlockResponse } from "./helpers/openFreshDashboardWithChat";

/**
 * E2E coverage for hosted dashboard chat saved-map offers and unsaved Map
 * appends. The OpenRouter call is mocked so we verify the client-side flow
 * without burning LLM credits.
 */

test.describe("dashboard chat → saved Map", () => {
  test("offers a saved map in Spanish from dashboard chat", async ({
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
    const datasetName = `Requests ${crypto.randomUUID().slice(0, 6)}`;
    const mapIds: string[] = [];
    const dashboardIds: string[] = [];
    let seededDatasetId: string | undefined;
    const postedBodies: Array<{ supportsDashboardMaps?: boolean }> = [];

    await page.addInitScript((targetWorkspaceId: string) => {
      window.localStorage.setItem(
        `avandar:workspace-language:${targetWorkspaceId}`,
        "es",
      );
    }, workspaceId);

    try {
      const sourceDataset = await seedDatasetForMap({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
        name: datasetName,
      });
      seededDatasetId = sourceDataset.id;
      const mapId = await seedAvaMap({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
        name: mapName,
        sourceDataset,
      });
      mapIds.push(mapId);

      await page.route("**/functions/v1/chat/*/messages", async (route) => {
        if (route.request().method() !== "POST") {
          await route.fallback();
          return;
        }
        postedBodies.push(JSON.parse(route.request().postData() ?? "{}"));
        await route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({
            assistantText: `Tengo el mapa ${mapName}. ¿Quieres que lo añada al tablero?`,
          } satisfies ChatDashboardBlockResponse),
        });
      });

      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });

      const { dashboardId, composer } = await openFreshDashboardWithChat({
        page,
        workspaceSlug,
      });
      dashboardIds.push(dashboardId);

      await composer.fill("¿Y un mapa de dónde vienen las solicitudes?");
      await composer.press("Enter");
      await expect(page.getByText(mapName)).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      expect(postedBodies[0]?.supportsDashboardMaps).toBe(true);
    } finally {
      await deleteDashboardsByIds({ admin, dashboardIds });
      await deleteMapsByIds({ admin, mapIds });
      if (seededDatasetId) {
        await deleteDatasetFixture({
          admin,
          datasetId: seededDatasetId,
          workspaceId,
        });
      }
    }
  });

  test("appends one unsaved Map block after Spanish confirmation", async ({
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
    const datasetName = `Requests ${crypto.randomUUID().slice(0, 6)}`;
    const mapIds: string[] = [];
    const dashboardIds: string[] = [];
    let seededDatasetId: string | undefined;
    const postedBodies: Array<{ supportsDashboardMaps?: boolean }> = [];

    await page.addInitScript((targetWorkspaceId: string) => {
      window.localStorage.setItem(
        `avandar:workspace-language:${targetWorkspaceId}`,
        "es",
      );
    }, workspaceId);

    try {
      const sourceDataset = await seedDatasetForMap({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
        name: datasetName,
      });
      seededDatasetId = sourceDataset.id;
      const mapId = await seedAvaMap({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
        name: mapName,
        sourceDataset,
      });
      mapIds.push(mapId);

      await page.route("**/functions/v1/chat/*/messages", async (route) => {
        if (route.request().method() !== "POST") {
          await route.fallback();
          return;
        }
        postedBodies.push(JSON.parse(route.request().postData() ?? "{}"));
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

      const { dashboardId, composer } = await openFreshDashboardWithChat({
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

      await composer.fill("Sí, añádelo");
      await composer.press("Enter");

      await expect(
        page.getByText(
          "Se agregó el mapa a tu panel (sin guardar). Guarda el panel para conservarlo.",
        ),
      ).toBeVisible({ timeout: MEDIUM_WAIT });

      const editorFrame = page.locator("iframe").first().contentFrame();
      await expect(
        editorFrame.getByText(
          "Los filtros del panel aún no se aplican a este mapa.",
        ),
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
      if (seededDatasetId) {
        await deleteDatasetFixture({
          admin,
          datasetId: seededDatasetId,
          workspaceId,
        });
      }
    }
  });
});
