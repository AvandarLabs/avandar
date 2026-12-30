import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import {
  getLastChatUserMessage,
  mountMockChat,
  openChatAndSendMessage,
  selectLastScrollableClarificationOption,
} from "./helpers/chatInteractiveWorkflowHelpers";
import {
  getChatComposerInput,
  openChatPanelIfClosed,
} from "./helpers/chatPanelFlow";
import { dismissBlockingOverlays } from "./helpers/dataExplorerFlow";
import { MEDIUM_WAIT, SHORT_WAIT } from "./helpers/timeouts";

/**
 * E2E coverage for the chat clarification workflow, where the LLM asks a
 * question before it generates SQL.
 *
 * These tests mock the OpenRouter call routed through the supabase
 * edge function: every "chat/:workspaceId/messages" request is
 * intercepted and replied to from the test instead of going to the
 * real LLM. We do this for two reasons:
 *
 *   1. Money / determinism: running these against the real model
 *      would cost a fraction of a cent per turn but introduce
 *      flakiness via temperature.
 *   2. Coverage: by controlling the response we can force each
 *      `clarify` response shape to appear whenever we want.
 *
 * The "is the real LLM emitting tool calls correctly" question is
 * answered by the manual Playwright walkthrough in
 * `docs/demo-features/chat-interactive-workflows.md`.
 */

test.describe("chat interactive workflows", () => {
  test("fixed-options clarification appears inline and the answer is sent back", async ({
    page,
    e2eWorkerDb,
  }) => {
    await mountMockChat({
      page,
      responder: (turnIndex) => {
        if (turnIndex === 0) {
          return {
            assistantText: "Which region do you mean?",
            clarification: {
              question: "Which region do you mean?",
              responseShape: {
                kind: "fixed_options",
                options: ["North", "South"],
                multi: false,
              },
              turnNumber: 1,
            },
          };
        }
        return {
          assistantText: "Here is the SQL.",
          generatedSql: {
            prompt: "show me cases by region",
            sql: 'SELECT 1 AS "result"',
          },
        };
      },
    });

    await signInWithEmailPassword(page, {
      email: e2eWorkerDb.primaryUser.email,
      password: e2eWorkerDb.primaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
    });
    await page.goto(`/${e2eWorkerDb.workspaceSlug}/data-explorer`, {
      waitUntil: "domcontentloaded",
    });
    await dismissBlockingOverlays(page);

    await openChatPanelIfClosed(page);

    const composer = getChatComposerInput(page);
    await composer.fill("show me cases by region");
    await composer.press("Enter");

    // The clarification card appears (question is also echoed in the thread).
    await expect(
      page.getByText("Which region do you mean?").first(),
    ).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    await expect(page.getByRole("radio", { name: "North" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "South" })).toBeVisible();

    // Choose "North" and confirm. The chat Aside clips overflow, so Playwright
    // cannot scroll the radio into the viewport; dispatch the click in-page.
    await page.getByRole("radio", { name: "North" }).evaluate((node) => {
      (node as { click: () => void }).click();
    });
    const confirmButton = page.getByRole("button", { name: /^confirm$/i });
    await expect(confirmButton).toBeEnabled({ timeout: SHORT_WAIT });
    await confirmButton.evaluate((node) => {
      (node as { click: () => void }).click();
    });

    // The next assistant turn fires; "Here is the SQL." appears
    await expect(page.getByText("Here is the SQL.")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
  });

  test("fixed-options clarification accepts a custom Something else answer", async ({
    page,
    e2eWorkerDb,
  }) => {
    let lastUserMessage = "";

    await mountMockChat({
      page,
      responder: (turnIndex, body) => {
        if (turnIndex === 0) {
          return {
            assistantText: "Which region do you mean?",
            clarification: {
              question: "Which region do you mean?",
              responseShape: {
                kind: "fixed_options",
                options: ["North", "South"],
                multi: false,
              },
              turnNumber: 1,
            },
          };
        }
        const messages = (
          body as { messages?: Array<{ role: string; content: string }> }
        ).messages;
        const lastUser = [...(messages ?? [])].reverse().find((m) => {
          return m.role === "user";
        });
        lastUserMessage = lastUser?.content ?? "";
        return {
          assistantText: "Here is the SQL.",
          generatedSql: {
            prompt: "show me cases by region",
            sql: 'SELECT 1 AS "result"',
          },
        };
      },
    });

    await signInWithEmailPassword(page, {
      email: e2eWorkerDb.primaryUser.email,
      password: e2eWorkerDb.primaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
    });
    await page.goto(`/${e2eWorkerDb.workspaceSlug}/data-explorer`, {
      waitUntil: "domcontentloaded",
    });
    await dismissBlockingOverlays(page);

    await openChatPanelIfClosed(page);

    const composer = getChatComposerInput(page);
    await composer.fill("show me cases by region");
    await composer.press("Enter");

    await expect(
      page.getByText("Which region do you mean?").first(),
    ).toBeVisible({
      timeout: MEDIUM_WAIT,
    });

    await page
      .getByRole("radio", { name: /something else/i })
      .evaluate((node) => {
        (node as { click: () => void }).click();
      });
    const customAnswerInput = page.getByLabel("Custom clarification answer");
    await expect(customAnswerInput).toBeVisible({ timeout: SHORT_WAIT });
    await customAnswerInput.fill("Western corridor");
    await expect(customAnswerInput).toHaveValue("Western corridor");

    const confirmButton = page.getByRole("button", { name: /^confirm$/i });
    await expect(confirmButton).toBeEnabled({ timeout: SHORT_WAIT });
    await confirmButton.evaluate((node) => {
      (node as { click: () => void }).click();
    });

    await expect(page.getByText("Here is the SQL.")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    expect(lastUserMessage).toContain(
      "[Clarification answer: (custom answer: Western corridor)]",
    );
  });

  test("discovery auto-resolves one prompt-derived candidate locally", async ({
    page,
    e2eWorkerDb,
  }) => {
    let lastUserMessage = "";
    await mountMockChat({
      page,
      responder: (turnIndex, body) => {
        if (turnIndex === 0) {
          return {
            assistantText: "Checking the stored state value.",
            clarification: {
              question: "Which stored state represents California?",
              responseShape: {
                kind: "discovery",
                query:
                  "SELECT state FROM (VALUES ('Alabama'), ('California'), ('Nevada')) AS states(state)",
                column: "state",
                multi: false,
                candidateValues: ["California", "CA"],
              },
              turnNumber: 1,
            },
          };
        }
        lastUserMessage = getLastChatUserMessage(body);
        return { assistantText: "California matched." };
      },
    });

    await openChatAndSendMessage({
      page,
      email: e2eWorkerDb.primaryUser.email,
      password: e2eWorkerDb.primaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
      message: "how many deaths did california have in 2022?",
    });

    await expect(page.getByText("California matched.")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    await expect(
      page.getByText("Which stored state represents California?", {
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(
      page.getByText("[Clarification answer: California]", { exact: true }),
    ).toHaveCount(0);
    expect(lastUserMessage).toContain("[Clarification answer: California]");
  });

  test("failed discovery can request a different lookup", async ({
    page,
    e2eWorkerDb,
  }) => {
    let lastUserMessage = "";
    await mountMockChat({
      page,
      responder: (turnIndex, body) => {
        if (turnIndex === 0) {
          return {
            assistantText: "Checking available values.",
            clarification: {
              question: "Which state should I use?",
              responseShape: {
                kind: "discovery",
                query: 'SELECT "missing" FROM "missing_table"',
                column: "state",
                multi: false,
                candidateValues: ["California", "CA"],
              },
              turnNumber: 1,
            },
          };
        }
        lastUserMessage = getLastChatUserMessage(body);
        return { assistantText: "Different lookup ready." };
      },
    });

    await openChatAndSendMessage({
      page,
      email: e2eWorkerDb.primaryUser.email,
      password: e2eWorkerDb.primaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
      message: "show deaths for california",
    });
    await page.getByRole("button", { name: "Search a different way" }).click();

    await expect(page.getByText("Different lookup ready.")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    await expect(page.getByTestId("chat-action-record")).toHaveText(
      "You asked to search your data a different way",
    );
    expect(lastUserMessage).toContain("different column or lookup query");
  });

  test("large fixed-options clarification keeps its answer controls reachable", async ({
    page,
    e2eWorkerDb,
  }) => {
    const options = Array.from({ length: 50 }, (_, index) => {
      return `State ${index + 1}`;
    });

    await mountMockChat({
      page,
      responder: (turnIndex) => {
        return turnIndex > 0
          ? { assistantText: "State selected." }
          : {
              assistantText: "Which state do you mean?",
              clarification: {
                question: "Which state do you mean?",
                responseShape: {
                  kind: "fixed_options",
                  options,
                  multi: false,
                },
                turnNumber: 1,
              },
            };
      },
    });

    await openChatAndSendMessage({
      page,
      email: e2eWorkerDb.primaryUser.email,
      password: e2eWorkerDb.primaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
      message: "show me records by state",
    });
    await selectLastScrollableClarificationOption(page);
    await expect(page.getByText("State selected.")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
  });
});
