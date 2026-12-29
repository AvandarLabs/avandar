import { expect, test } from "./fixtures/e2e.fixture";
import {
  mountMockChat,
  openChatAndSendMessage,
} from "./helpers/chatInteractiveWorkflowHelpers";
import {
  getChatComposerInput,
  openChatPanelIfClosed,
} from "./helpers/chatPanelFlow";
import { dismissBlockingOverlays } from "./helpers/dataExplorerFlow";
import { MEDIUM_WAIT, SHORT_WAIT } from "./helpers/timeouts";
import type { MockChatResponse } from "./helpers/chatInteractiveWorkflowHelpers";
import type { Locator, Page } from "@playwright/test";

/**
 * E2E coverage for what the chat keeps after the user answers a question
 * card, and for the words it shows while a reply is on its way. Chat replies
 * are mocked in the same way as in `chat-interactive-workflows.spec.ts`.
 */

const QUESTION = "Which region do you mean?";

/**
 * Clicks in the page, because the chat panel clips its overflow and
 * Playwright cannot scroll the control into view.
 */
async function _clickInPage(control: Locator): Promise<void> {
  await control.evaluate((node) => {
    (node as { click: () => void }).click();
  });
}

async function _expectAnswerRecord(page: Page): Promise<void> {
  const record = page.getByTestId("chat-action-record");
  await expect(record).toHaveCount(1, { timeout: MEDIUM_WAIT });
  await expect(record).toContainText(QUESTION);
  await expect(record).toContainText('You chose "North"');
  await expect(page.getByText(QUESTION)).toHaveCount(1);
  await expect(page.getByText("[Clarification answer")).toHaveCount(0);
}

test.describe("chat answer record", () => {
  test("keeps the question and the answer in the chat after a reload", async ({
    page,
    e2eWorkerDb,
  }) => {
    await mountMockChat({
      page,
      responder: (turnIndex) => {
        return turnIndex > 0
          ? { assistantText: "North has 12 cases." }
          : {
              assistantText: "I need one more detail.",
              clarification: {
                question: QUESTION,
                responseShape: {
                  kind: "fixed_options",
                  options: ["North", "South"],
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
      message: "show me cases by region",
    });

    const northOption = page.getByRole("radio", { name: "North" });
    await expect(northOption).toBeVisible({ timeout: MEDIUM_WAIT });
    await _clickInPage(northOption);
    const confirmButton = page.getByRole("button", { name: /^confirm$/i });
    await expect(confirmButton).toBeEnabled({ timeout: SHORT_WAIT });
    await _clickInPage(confirmButton);

    await expect(page.getByText("North has 12 cases.")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    await _expectAnswerRecord(page);

    await page.reload({ waitUntil: "domcontentloaded" });
    await dismissBlockingOverlays(page);
    await openChatPanelIfClosed(page);

    await expect(page.getByText("North has 12 cases.")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    await _expectAnswerRecord(page);
  });

  test("says what it is doing until the reply arrives", async ({
    page,
    e2eWorkerDb,
  }) => {
    const reply = Promise.withResolvers<MockChatResponse>();
    await mountMockChat({
      page,
      responder: () => {
        return reply.promise;
      },
    });
    await openChatAndSendMessage({
      page,
      email: e2eWorkerDb.primaryUser.email,
      password: e2eWorkerDb.primaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
      message: "how many cases are there?",
    });

    const progress = page
      .getByRole("status")
      .filter({ hasText: "Working on your question…" });
    await expect(progress).toBeVisible({ timeout: MEDIUM_WAIT });

    reply.resolve({ assistantText: "There are 12 cases." });
    await expect(page.getByText("There are 12 cases.")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    await expect(progress).toHaveCount(0);
    await expect(getChatComposerInput(page)).toBeVisible();
  });
});
