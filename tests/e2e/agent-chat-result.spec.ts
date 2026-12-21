import { execFileSync } from "node:child_process";
import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { dismissBlockingOverlays } from "./helpers/dataExplorerFlow";
import { openAgentChat } from "./helpers/openAgentChat";
import { parseDashboardIdFromEditorUrl } from "./helpers/parseDashboardIdFromEditorUrl";
import { deleteDashboardsByIds } from "./helpers/seedDashboard";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";

/**
 * The agent answers on a dashboard page and shows its result in the chat,
 * without leaving the page. The model is mocked at the agent proxy, so the
 * test checks the browser's side: the page block reaches the proxy, the
 * query runs in DuckDB-Wasm, the result card draws, and it runs again after
 * a reload.
 */

const RESULT_SQL = `SELECT 'California' AS "state", 42 AS "cases"`;

const EXPLORER_CHART_SQL = `SELECT '2024-01-01' AS "week", 12 AS "cases" UNION ALL SELECT '2024-01-08' AS "week", 19 AS "cases"`;

const EXPLORER_FOLLOWUP_SQL = `SELECT 'REQ-101' AS "request_id", 'Duplicate' AS "match_reason"`;

/**
 * Where this spec's screenshots go: `.temp/<branch>/`, with the current
 * branch kebab-cased so it is a safe directory name.
 */
function _buildScreenshotPath(fileName: string): string {
  const branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const directory = branch
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `.temp/${directory}/${fileName}`;
}

const STREAM_USAGE = {
  input: 10,
  output: 5,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 15,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

/** Pi `streamProxy` events for one `run_query` call that ends the turn. */
function _runQueryStream(
  options: Readonly<{
    callId?: string;
    sql?: string;
    summary?: string;
    chart?: string;
  }> = {},
): string {
  const {
    callId = "call-1",
    sql = RESULT_SQL,
    summary = "Cases in California.",
    chart,
  } = options;
  const toolCall = {
    type: "toolCall",
    id: callId,
    name: "run_query",
    arguments: { sql, summary, ...(chart !== undefined ? { chart } : {}) },
  };
  const events = [
    { type: "start" },
    {
      type: "toolcall_start",
      contentIndex: 0,
      id: callId,
      toolName: "run_query",
    },
    { type: "toolcall_end", contentIndex: 0, toolCall },
    { type: "done", reason: "toolUse", usage: STREAM_USAGE },
  ];
  return events
    .map((event) => {
      return `data: ${JSON.stringify(event)}\n\n`;
    })
    .join("");
}

test.describe("agent results in the chat", () => {
  test("a question on a dashboard shows its result in the chat", async ({
    page,
    e2eWorkerDb,
  }) => {
    const proxyBodies: string[] = [];
    await page.addInitScript(() => {
      window.localStorage.setItem("avandar:data-agent", "on");
    });
    await page.route(
      "**/functions/v1/chat/*/agent/data-agent-v6/api/stream",
      async (route) => {
        proxyBodies.push(route.request().postData() ?? "");
        await route.fulfill({
          contentType: "text/event-stream",
          body: _runQueryStream(),
        });
      },
    );

    const admin = createSupabaseAdminClient();
    const createdDashboardIds: string[] = [];
    try {
      await signInWithEmailPassword(page, {
        email: e2eWorkerDb.primaryUser.email,
        password: e2eWorkerDb.primaryUser.password,
        workspaceSlug: e2eWorkerDb.workspaceSlug,
      });
      await page.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards`);
      await page
        .getByRole("button", { name: "Create a dashboard" })
        .first()
        .click();
      await expect(page).toHaveURL(/\/dashboards\/edit\//, {
        timeout: LONG_WAIT,
      });
      const dashboardUrl = page.url();
      const dashboardId = parseDashboardIdFromEditorUrl(dashboardUrl);
      if (dashboardId) {
        createdDashboardIds.push(dashboardId);
      }

      await openAgentChat(page);
      // With the agent on, the message box is a rich text editor named
      // "Message", which has no placeholder attribute.
      const composer = page.getByLabel("Message", { exact: true });
      await composer.fill("How many cases in California?");
      await composer.press("Enter");

      const card = page.getByRole("group", {
        name: "How many cases in California?",
      });
      await expect(card.getByRole("link", { name: /^Open / })).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      // The Open link shows while the result loads or after it fails, so
      // the result's own rows must show too.
      await expect(card.getByText("California", { exact: true })).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      await expect(page.getByText("Cases in California.")).toBeVisible();
      expect(page.url()).toBe(dashboardUrl);
      expect(proxyBodies[0]).toContain("<current_page>");
      expect(proxyBodies[0]).toContain("Page: Dashboard");
      await page.screenshot({
        path: _buildScreenshotPath("agent-chat-result.png"),
      });

      await page.reload();
      await openAgentChat(page);
      await expect(card.getByRole("link", { name: /^Open / })).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      await expect(card.getByText("California", { exact: true })).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
    } finally {
      await deleteDashboardsByIds({ admin, dashboardIds: createdDashboardIds });
    }
  });

  test("shows the data grid instead of validation text when a plain chat answer follows a chart answer in the Data Explorer", async ({
    page,
    e2eWorkerDb,
  }) => {
    let streamTurn = 0;
    await page.addInitScript(() => {
      window.localStorage.setItem("avandar:data-agent", "on");
    });
    await page.route(
      "**/functions/v1/chat/*/agent/data-agent-v6/api/stream",
      async (route) => {
        streamTurn += 1;
        const body =
          streamTurn === 1
            ? _runQueryStream({
                callId: "call-chart",
                sql: EXPLORER_CHART_SQL,
                summary: "Weekly cases as a line chart.",
                chart: "line",
              })
            : _runQueryStream({
                callId: "call-table",
                sql: EXPLORER_FOLLOWUP_SQL,
                summary: "Potential duplicate requests.",
              });
        await route.fulfill({
          contentType: "text/event-stream",
          body,
        });
      },
    );

    await signInWithEmailPassword(page, {
      email: e2eWorkerDb.primaryUser.email,
      password: e2eWorkerDb.primaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
    });
    await page.goto(`/${e2eWorkerDb.workspaceSlug}/data-explorer`);
    await dismissBlockingOverlays(page);
    await openAgentChat(page);

    const canvas = page.locator('[data-nux="explorer-canvas"]');
    const composer = page.getByLabel("Message", { exact: true });

    await composer.fill("Show weekly cases as a line chart");
    await composer.press("Enter");

    await expect(page.getByText("Weekly cases as a line chart.")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    await expect(canvas.locator(".recharts-wrapper")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    await page.screenshot({
      path: _buildScreenshotPath("explorer-chat-chart-turn.png"),
    });

    await composer.fill("Which requests look like duplicates?");
    await composer.press("Enter");

    await expect(page.getByText("Potential duplicate requests.")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    const grid = canvas.getByRole("grid");
    await expect(grid).toBeVisible({ timeout: MEDIUM_WAIT });
    await expect(grid.getByText("REQ-101", { exact: true })).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    await expect(grid.getByText("Duplicate", { exact: true })).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    await expect(canvas.getByText(/xAxisKey|You haven't chosen/)).toHaveCount(
      0,
    );
    await page.screenshot({
      path: _buildScreenshotPath("explorer-chat-table-fallback.png"),
    });
  });
});
