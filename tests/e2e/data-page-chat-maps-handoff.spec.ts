import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { openFreshDataPageWithChat } from "./helpers/openFreshDataPageWithChat";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { seedDatasetForMap } from "./helpers/seedDatasetForMap";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { ChatDataPageBlockResponse } from "./helpers/openFreshDataPageWithChat";

/**
 * E2E coverage for a no-match Maps hand-off from data page chat. The
 * OpenRouter call is mocked so we verify the client-side link and create
 * flow without burning LLM credits.
 */

test.describe("dashboard chat → Maps hand-off", () => {
  test("opens a no-match Maps link in a separate tab", async ({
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
    const dataPageIds: string[] = [];
    const dataset = await seedDatasetForMap({
      admin,
      workspaceId,
      ownerEmail: primaryUser.email,
      name: datasetName,
    });
    const datasetId = dataset.id;
    const mapsHref = `/${workspaceSlug}/map?datasetId=${datasetId}`;

    try {
      await page.route("**/functions/v1/chat/*/messages", async (route) => {
        if (route.request().method() !== "POST") {
          await route.fallback();
          return;
        }
        const response: ChatDataPageBlockResponse = {
          assistantText: `Crea primero el mapa en [Maps](${mapsHref}) y vuelve después de guardarlo.`,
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

      const { dataPageId, composer } = await openFreshDataPageWithChat({
        admin,
        ownerEmail: primaryUser.email,
        page,
        workspaceId,
        workspaceSlug,
      });
      dataPageIds.push(dataPageId);
      const dataPageUrl = page.url();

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
      expect(page.url()).toBe(dataPageUrl);
      await mapsPage.close();
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds });
      await deleteDatasetFixture({ admin, datasetId, workspaceId });
    }
  });

  test("creates one map only after the New map click", async ({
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
    const dataPageIds: string[] = [];
    const createdMapIds: string[] = [];
    const dataset = await seedDatasetForMap({
      admin,
      workspaceId,
      ownerEmail: primaryUser.email,
      name: datasetName,
    });
    const datasetId = dataset.id;
    const mapsHref = `/${workspaceSlug}/map?datasetId=${datasetId}`;
    let mapInsertCount = 0;

    try {
      await page.route("**/functions/v1/chat/*/messages", async (route) => {
        if (route.request().method() !== "POST") {
          await route.fallback();
          return;
        }
        const response: ChatDataPageBlockResponse = {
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

      const { dataPageId, composer } = await openFreshDataPageWithChat({
        admin,
        ownerEmail: primaryUser.email,
        page,
        workspaceId,
        workspaceSlug,
      });
      dataPageIds.push(dataPageId);

      await composer.fill("¿Y un mapa de dónde vienen las solicitudes?");
      await composer.press("Enter");

      const mapsLink = page
        .getByRole("complementary")
        .getByRole("link", { name: "Maps", exact: true });
      await expect(mapsLink).toBeVisible({ timeout: MEDIUM_WAIT });
      const popupPromise = context.waitForEvent("page");
      await mapsLink.click();
      const mapsPage = await popupPromise;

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
      await deleteDataPagesByIds({ admin, dataPageIds });
      await deleteDatasetFixture({ admin, datasetId, workspaceId });
    }
  });
});
