import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { CALIFORNIA_CSV_PATH } from "./helpers/constants";
import { openFreshDataPageWithChat } from "./helpers/openFreshDataPageWithChat";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { ChatDataPageBlockResponse } from "./helpers/openFreshDataPageWithChat";

/**
 * E2E coverage for hosted data page chat DataViz P-block generation. The
 * OpenRouter call is mocked so we verify the client-side append without
 * burning LLM credits.
 */

test.describe("dashboard chat → P-block", () => {
  test("typing a chart request in chat appends a DataViz block to the dashboard", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const { primaryUser, workspaceSlug } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    const dataPageIds: string[] = [];
    let chatTurns = 0;
    await page.route("**/functions/v1/chat/*/messages", async (route) => {
      if (route.request().method() !== "POST") {
        await route.fallback();
        return;
      }
      chatTurns += 1;
      const response: ChatDataPageBlockResponse = {
        assistantText: "Added a bar chart of California cases.",
        dataPageBlock: {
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
      email: primaryUser.email,
      password: primaryUser.password,
      workspaceSlug,
    });

    // Upload a CSV so the editor has data to reference.
    await page.goto(`/${workspaceSlug}/data-manager/data-import`);
    const uploadPanel = page.getByRole("tabpanel", { name: "Upload" });
    await uploadPanel
      .locator('input[type="file"]')
      .setInputFiles(CALIFORNIA_CSV_PATH);
    await expect(page.getByText(/First \d+ rows/)).toBeVisible({
      timeout: LONG_WAIT,
    });

    try {
      const { dataPageId, composer } = await openFreshDataPageWithChat({
        admin,
        ownerEmail: primaryUser.email,
        page,
        workspaceId,
        workspaceSlug,
      });
      dataPageIds.push(dataPageId);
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
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds });
    }
  });
});
