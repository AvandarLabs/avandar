/*
 * The agent asks before it reads the values a column uses, names the ones it
 * counted, and stops sending them once the user withdraws. The model is
 * mocked at the agent proxy, so the test checks what leaves the browser.
 */
import { expect, test as base } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import {
  COMMUNITY_REQUESTS_CSV_EXPECTED_ROW_COUNT,
  COMMUNITY_REQUESTS_CSV_PATH,
} from "./helpers/constants";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { importDatasetViaUi } from "./helpers/importDatasetViaUi";
import { openAgentChat } from "./helpers/openAgentChat";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { Page } from "@playwright/test";

/** A status no mocked query names, so only a shared list can send it. */
const UNQUERIED_LABEL = "Duplicada";

type MockedToolCall = Readonly<{
  id: string;
  name: string;
  arguments: Readonly<Record<string, unknown>>;
}>;

/** What the mocked model does: reads the column, counts, then counts again. */
const TOOL_CALLS: readonly MockedToolCall[] = [
  {
    id: "call-1",
    name: "describe_columns",
    arguments: { table: "t0", columns: ["Estado"], labels: true },
  },
  {
    id: "call-2",
    name: "run_query",
    arguments: {
      sql: `SELECT "Responsable", count(*) AS "total" FROM "t0" WHERE "Estado" IN ('En revisión', 'Recibida', 'Requiere información') GROUP BY 1 ORDER BY 2 DESC LIMIT 1`,
      summary: "Nerea has the most.",
    },
  },
  {
    id: "call-3",
    name: "run_query",
    arguments: { sql: `SELECT count(*) AS "total" FROM "t0"`, summary: "All." },
  },
];

/** Pi `streamProxy` events for one tool call that ends the model's turn. */
function _buildToolCallStream(toolCall: MockedToolCall): string {
  const usage = {
    input: 10,
    output: 5,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 15,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  };
  const events = [
    { type: "start" },
    {
      type: "toolcall_start",
      contentIndex: 0,
      id: toolCall.id,
      toolName: toolCall.name,
    },
    {
      type: "toolcall_end",
      contentIndex: 0,
      toolCall: { type: "toolCall", ...toolCall },
    },
    { type: "done", reason: "toolUse", usage },
  ];
  return events
    .map((event) => {
      return `data: ${JSON.stringify(event)}\n\n`;
    })
    .join("");
}

/** Mocks the agent proxy and returns every request body it received. */
async function _mockAgentProxy(page: Page): Promise<string[]> {
  const requestBodies: string[] = [];
  await page.addInitScript(() => {
    window.localStorage.setItem("avandar:data-agent", "on");
  });
  await page.route(
    "**/functions/v1/chat/*/agent/data-agent-v8/api/stream",
    async (route) => {
      const toolCall =
        TOOL_CALLS[requestBodies.length] ?? TOOL_CALLS[TOOL_CALLS.length - 1]!;
      requestBodies.push(route.request().postData() ?? "");
      await route.fulfill({
        contentType: "text/event-stream",
        body: _buildToolCallStream(toolCall),
      });
    },
  );
  return requestBodies;
}

async function _ask({
  page,
  question,
}: {
  page: Page;
  question: string;
}): Promise<void> {
  const composer = page.getByLabel("Message", { exact: true });
  await composer.fill(question);
  await composer.press("Enter");
}

const test = base.extend<{ importRequests: () => Promise<void> }>({
  importRequests: async ({ page, e2eWorkerDb }, use) => {
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const admin = createSupabaseAdminClient();
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    const datasetIds: string[] = [];
    try {
      await use(async () => {
        await signInWithEmailPassword(page, {
          email: primaryUser.email,
          password: primaryUser.password,
          workspaceSlug,
        });
        await importDatasetViaUi({
          page,
          filePath: COMMUNITY_REQUESTS_CSV_PATH,
          expectedRowCount: COMMUNITY_REQUESTS_CSV_EXPECTED_ROW_COUNT,
          workspaceSlug,
          onDatasetCreated: (datasetId) => {
            datasetIds.push(datasetId);
          },
        });
      });
    } finally {
      await Promise.all(
        datasetIds.map((datasetId) => {
          return deleteDatasetFixture({ admin, datasetId, workspaceId });
        }),
      );
    }
  },
});

test("a column's values reach the AI only while the user shares them", async ({
  page,
  importRequests,
}) => {
  const requestBodies = await _mockAgentProxy(page);
  await importRequests();
  await openAgentChat(page);

  await _ask({ page, question: "quien tiene mas cosas pendientes?" });
  const prompt = page.getByRole("dialog", {
    name: "Share these values with the AI?",
  });
  await expect(prompt.getByText(UNQUERIED_LABEL)).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  expect(requestBodies.join("")).not.toContain(UNQUERIED_LABEL);

  await prompt.getByRole("button", { name: "Share", exact: true }).click();
  await expect(
    page.getByText("Estado: En revisión, Recibida, Requiere información"),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
  expect(requestBodies).toHaveLength(2);
  expect(requestBodies[1]).toContain(UNQUERIED_LABEL);

  await page.getByRole("button", { name: "Shared with the AI" }).click();
  await page.getByRole("button", { name: /^Stop sharing/ }).click();
  await _ask({ page, question: "y en total?" });
  await expect
    .poll(
      () => {
        return requestBodies.length;
      },
      { timeout: MEDIUM_WAIT },
    )
    .toBe(3);
  expect(requestBodies[2]).not.toContain(UNQUERIED_LABEL);
});
