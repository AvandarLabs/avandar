import { propEq } from "@avandar/utils";
import { DashboardParsers } from "$/models/Dashboard/Dashboard";
import { expect, test } from "./fixtures/e2e.fixture";
import { makeAddBlockStream } from "./helpers/agentDashboardStreams";
import { signInWithEmailPassword } from "./helpers/auth";
import { buildScreenshotPath } from "./helpers/buildScreenshotPath";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { openAgentChat } from "./helpers/openAgentChat";
import { seedAvaMap } from "./helpers/seedAvaMap";
import { deleteDashboardsByIds, seedDashboard } from "./helpers/seedDashboard";
import { seedDatasetForMap } from "./helpers/seedDatasetForMap";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";

/**
 * The agent adds a chart to a dashboard the user names, from the Data
 * Explorer, through a card the user confirms. The model is mocked at the
 * agent proxy, so the test checks the browser's side: the name resolves on
 * the device, the chart's SQL runs in DuckDB-Wasm, the card waits for
 * Confirm, and the saved dashboard shows the block.
 */

type ParsedMapBlockProps = {
  mapId?: string;
  heightPx?: number;
  showLegend?: boolean;
  isInteractive?: boolean;
  view?: { type?: string };
};

test.describe("agent dashboard blocks", () => {
  test("adds a chart to a named dashboard after the user confirms", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const { primaryUser, workspaceSlug } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    const dashboardName = `Agent target ${crypto.randomUUID().slice(0, 6)}`;
    const dashboardIds: string[] = [];
    await page.addInitScript(() => {
      window.localStorage.setItem("avandar:data-agent", "on");
    });
    await page.route(
      "**/functions/v1/chat/*/agent/data-agent-v9/api/stream",
      async (route) => {
        await route.fulfill({
          contentType: "text/event-stream",
          body: makeAddBlockStream({ dashboardName }),
        });
      },
    );
    try {
      dashboardIds.push(
        await seedDashboard({
          admin,
          workspaceId,
          ownerEmail: primaryUser.email,
          name: dashboardName,
        }),
      );
      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });
      await page.goto(`/${workspaceSlug}/data-explorer`);
      await openAgentChat(page);
      const composer = page.getByLabel("Message", { exact: true });
      await composer.fill(`Add a chart of cases by state to ${dashboardName}`);
      await composer.press("Enter");

      const card = page.getByRole("group", { name: "Add to dashboard" });
      await expect(card.getByText(dashboardName)).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      await expect(card.getByText("California", { exact: true })).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      await page.screenshot({
        path: buildScreenshotPath("agent-dashboard-card.png"),
      });
      await card.getByRole("button", { name: "Confirm" }).click();

      const openLink = card.getByRole("link", {
        name: `Open ${dashboardName}`,
      });
      await expect(openLink).toBeVisible({ timeout: MEDIUM_WAIT });
      expect(page.url()).toContain("/data-explorer");
      await openLink.click();
      await expect(page).toHaveURL(/\/dashboards\/edit\//, {
        timeout: LONG_WAIT,
      });
      // The chat card also shows "California", so the saved block is found
      // inside the editor's own frame, where only the dashboard draws.
      const editorFrame = page.locator("iframe").first().contentFrame();
      await expect(editorFrame.locator(".recharts-bar").first()).toBeVisible({
        timeout: LONG_WAIT,
      });
      await page.screenshot({
        path: buildScreenshotPath("agent-dashboard-saved.png"),
      });
    } finally {
      await deleteDashboardsByIds({ admin, dashboardIds });
    }
  });

  test("adds a saved Map block to a named dashboard only after the user confirms", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const { primaryUser, workspaceSlug } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    const dashboardName = `Map target ${crypto.randomUUID().slice(0, 6)}`;
    const mapName = `Origins ${crypto.randomUUID().slice(0, 6)}`;
    const datasetName = `Requests ${crypto.randomUUID().slice(0, 6)}`;
    const dashboardIds: string[] = [];
    const mapIds: string[] = [];
    let seededDatasetId: string | undefined;
    const capturedStreamUrls: string[] = [];

    await page.addInitScript(() => {
      window.localStorage.setItem("avandar:data-agent", "on");
    });

    try {
      const dashboardId = await seedDashboard({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
        name: dashboardName,
      });
      dashboardIds.push(dashboardId);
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

      // Version-neutral glob so a prompt mismatch cannot reach a live provider.
      await page.route(
        "**/functions/v1/chat/*/agent/*/api/stream",
        async (route) => {
          capturedStreamUrls.push(route.request().url());
          await route.fulfill({
            contentType: "text/event-stream",
            body: makeAddBlockStream({
              dashboardName,
              block: { kind: "Map", mapId },
            }),
          });
        },
      );

      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });
      await page.goto(`/${workspaceSlug}/data-explorer`);
      await openAgentChat(page);
      const composer = page.getByLabel("Message", { exact: true });
      await composer.fill(`Add ${mapName} to ${dashboardName}`);
      await composer.press("Enter");

      const card = page.getByRole("group", { name: "Add to dashboard" });
      await expect(card.getByText(mapName, { exact: true })).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      expect(capturedStreamUrls[0]).toContain(
        "/agent/data-agent-v9/api/stream",
      );

      const { data: beforeConfirm } = await admin
        .from("dashboards")
        .select("config")
        .eq("id", dashboardId)
        .single();
      const beforeBlocks =
        (beforeConfirm?.config as { content?: Array<{ type?: string }> })
          ?.content ?? [];
      expect(beforeBlocks).toHaveLength(0);

      await card.getByRole("button", { name: "Confirm" }).click();
      const openLink = card.getByRole("link", {
        name: `Open ${dashboardName}`,
      });
      await expect(openLink).toBeVisible({ timeout: MEDIUM_WAIT });

      const { data: afterConfirm, error: readError } = await admin
        .from("dashboards")
        .select("*")
        .eq("id", dashboardId)
        .single();
      expect(readError).toBeNull();

      // Raw Postgres JSON stores snake_case keys via `DashboardParsers`.
      const rawMaps = (
        (
          afterConfirm?.config as {
            content?: Array<{
              type?: string;
              props?: { id?: string; map_id?: string };
            }>;
          }
        )?.content ?? []
      ).filter(propEq("type", "Map"));
      expect(rawMaps).toHaveLength(1);
      expect(rawMaps[0]?.props?.map_id).toBe(mapId);
      expect(rawMaps[0]?.props?.id).toMatch(/^Map-card-/);

      // Verify the real DB->model parser round-trips to usable camelCase props.
      const parsedDashboard = DashboardParsers.fromDBReadToModelRead(
        DashboardParsers.DBReadSchema.parse(afterConfirm),
      );
      const parsedMaps = (
        (
          parsedDashboard.config as {
            content?: Array<{ type?: string; props?: ParsedMapBlockProps }>;
          }
        )?.content ?? []
      ).filter(propEq("type", "Map"));
      expect(parsedMaps).toHaveLength(1);
      expect(parsedMaps[0]?.props).toMatchObject({
        mapId,
        heightPx: 480,
        showLegend: true,
        isInteractive: true,
        view: { type: "saved" },
      });

      await openLink.click();
      await expect(page).toHaveURL(/\/dashboards\/edit\//, {
        timeout: LONG_WAIT,
      });
      const editorFrame = page.locator("iframe").first().contentFrame();
      await expect(
        editorFrame.getByText("Dashboard filters don't apply to this map yet."),
      ).toHaveCount(1, { timeout: LONG_WAIT });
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
