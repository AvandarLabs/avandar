import { propEq } from "@avandar/utils";
import { expect } from "@playwright/test";
import { signInWithEmailPassword } from "./auth";
import { getChatComposerInput, openChatPanelIfClosed } from "./chatPanelFlow";
import { dismissBlockingOverlays } from "./dataExplorerFlow";
import { MEDIUM_WAIT, SHORT_WAIT } from "./timeouts";
import type { Page } from "@playwright/test";

/** Mocked response payload returned by the chat edge function in E2E tests. */
export type MockChatResponse = {
  assistantText: string;
  generatedSql?: { sql: string; prompt: string };
  clarification?: {
    question: string;
    rationale?: string;
    responseShape:
      | { kind: "free_text"; placeholder?: string }
      | { kind: "fixed_options"; options: string[]; multi: boolean }
      | {
          kind: "discovery";
          query: string;
          column: string;
          multi: boolean;
          candidateValues: string[];
        };
    turnNumber: 1 | 2 | 3;
  };
};

/** Options for signing in, opening chat, and sending a prompt. */
export type OpenChatAndSendMessageParameters = {
  page: Page;
  email: string;
  password: string;
  workspaceSlug: string;
  message: string;
};

/**
 * Intercepts the chat edge-function routes with a local responder. A
 * responder that returns a promise holds the reply back until it settles.
 * For example, holding a chat reply until the spec asserts the progress
 * line.
 */
export async function mountMockChat(options: {
  page: Page;
  responder: (
    turnIndex: number,
    body: unknown,
  ) => MockChatResponse | Promise<MockChatResponse>;
}): Promise<void> {
  const { page, responder } = options;
  let turnIndex = 0;

  await page.route("**/functions/v1/chat/*/session-secret", async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        sessionSecret: Buffer.alloc(32, 0x42).toString("base64"),
        issuedAt: Date.now(),
      }),
    });
  });

  await page.route("**/functions/v1/chat/*/messages", async (route) => {
    if (route.request().method() !== "POST") {
      await route.fallback();
      return;
    }
    const body = JSON.parse(route.request().postData() ?? "{}");
    const currentTurnIndex = turnIndex;
    turnIndex += 1;
    const response = await responder(currentTurnIndex, body);
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(response),
    });
  });
}

/** Extracts the most recent user message from a mocked chat request body. */
export function getLastChatUserMessage(body: unknown): string {
  const messages = (
    body as { messages?: Array<{ role: string; content: string }> }
  ).messages;
  return (
    [...(messages ?? [])].reverse().find(propEq("role", "user"))?.content ?? ""
  );
}

/** Signs in, navigates to Data Explorer, opens chat, and submits a prompt. */
export async function openChatAndSendMessage(
  options: Readonly<OpenChatAndSendMessageParameters>,
): Promise<void> {
  const { page, email, password, workspaceSlug, message } = options;
  await signInWithEmailPassword(page, { email, password, workspaceSlug });
  await page.getByRole("link", { name: "Data Explorer", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${workspaceSlug}/data-explorer`), {
    timeout: MEDIUM_WAIT,
  });
  await dismissBlockingOverlays(page);
  await openChatPanelIfClosed(page);
  const composer = getChatComposerInput(page);
  await composer.fill(message);
  await composer.press("Enter");
}

/** Scrolls a large clarification card to its last option and confirms. */
export async function selectLastScrollableClarificationOption(
  page: Page,
): Promise<void> {
  const clarificationBody = page.getByTestId("clarification-card-body");
  await expect(clarificationBody).toBeVisible({ timeout: MEDIUM_WAIT });
  await expect(
    page.getByRole("radio", { name: "State 1", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^confirm$/i })).toBeVisible();
  const scrollMetrics = await clarificationBody.evaluate((element) => {
    return {
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    };
  });
  expect(scrollMetrics.scrollHeight).toBeGreaterThan(
    scrollMetrics.clientHeight,
  );
  await clarificationBody.hover();
  await page.mouse.wheel(0, scrollMetrics.scrollHeight);
  const lastOption = page.getByRole("radio", {
    name: "State 50",
    exact: true,
  });
  await expect(lastOption).toBeInViewport();
  await lastOption.click();
  const confirmButton = page.getByRole("button", { name: /^confirm$/i });
  await expect(confirmButton).toBeInViewport();
  await expect(confirmButton).toBeEnabled({ timeout: SHORT_WAIT });
  await confirmButton.click();
}
