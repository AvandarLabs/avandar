import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { createDataPageWithDataVizBlock } from "./helpers/createDataPageWithDataVizBlock";
import { VIZ_TYPE_CASES } from "./helpers/dataVizTypeCases";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { Page } from "@playwright/test";

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

async function _blockAiGeneration(page: Page): Promise<void> {
  await page.route("**/queries/*/generate*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ sql: `SELECT 1 AS mocked_column` }),
    });
  });
}

type AssertEveryVisualizationOptions = {
  admin: AdminClient;
  dataPageIds: string[];
  ownerEmail: string;
  page: Page;
  workspaceId: string;
  workspaceSlug: string;
};

async function _assertEveryVisualization(
  options: Readonly<AssertEveryVisualizationOptions>,
): Promise<void> {
  for (const vizCase of VIZ_TYPE_CASES) {
    await test.step(`renders ${vizCase.vizType}`, async () => {
      const dataPageId = await createDataPageWithDataVizBlock({
        admin: options.admin,
        workspaceId: options.workspaceId,
        ownerEmail: options.ownerEmail,
        rawSql: vizCase.sql,
        vizConfig: vizCase.vizConfig,
      });
      options.dataPageIds.push(dataPageId);
      await options.page.goto(
        `/${options.workspaceSlug}/dashboards/edit/${dataPageId}`,
      );
      const editorFrame = options.page.locator("iframe").first().contentFrame();
      const chartElement = editorFrame.locator(vizCase.visibleSelector);
      await expect(chartElement.first()).toBeVisible({ timeout: MEDIUM_WAIT });
    });
  }
}

test.describe("DataViz PBlock - every visualization", () => {
  test("renders every supported visualization in the dashboard editor", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const seededDataPageIds: string[] = [];

    try {
      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });

      await _blockAiGeneration(page);
      const workspaceId = await getWorkspaceIdBySlug({
        supabaseAdminClient: admin,
        slug: workspaceSlug,
      });
      await _assertEveryVisualization({
        admin,
        dataPageIds: seededDataPageIds,
        ownerEmail: primaryUser.email,
        page,
        workspaceId,
        workspaceSlug,
      });
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: seededDataPageIds });
    }
  });
});
