import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { CALIFORNIA_CSV_PATH } from "./helpers/constants";
import { openFreshDashboardWithChat } from "./helpers/openFreshDashboardWithChat";
import { deleteDashboardsByIds } from "./helpers/seedDashboard";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { ChatDashboardBlockResponse } from "./helpers/openFreshDashboardWithChat";

/**
 * E2E coverage for hosted dashboard chat DataViz P-block generation. The
 * OpenRouter call is mocked so we verify the client-side append without
 * burning LLM credits.
 */

test.describe("dashboard chat → P-block", () => {
  test("typing a chart request in chat appends a DataViz block to the dashboard", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const dashboardIds: string[] = [];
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

    try {
      const { dashboardId, composer } = await openFreshDashboardWithChat({
        page,
        workspaceSlug: e2eWorkerDb.workspaceSlug,
      });
      dashboardIds.push(dashboardId);
      await composer.fill("add a bar chart of California cases by region");
      await composer.press("Enter");

      // The verified localized insert confirmation should appear.
      await expect(
        page.getByText(
          /Added "California cases by region" to your dashboard as a bar chart\. Remember to Save your changes\./i,
        ),
      ).toBeVisible({ timeout: MEDIUM_WAIT });

      expect(chatTurns).toBeGreaterThanOrEqual(1);

      const editorFrame = page.locator("iframe").first().contentFrame();
      await expect(editorFrame.locator(".recharts-bar").first()).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
    } finally {
      await deleteDashboardsByIds({ admin, dashboardIds });
    }
  });
});
